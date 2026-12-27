import { Unsubscribe, deleteDoc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import {
  COGI_COLLECTIONS,
  listCollectionRows,
  subscribeCollectionRows,
  userDocRef,
  type RowQuery,
} from "@/lib/db/firestore";
import { isSideExercise, type Exercise, type UseCheck } from "@/lib/types/exercise";
import type { AnalyticalDeepDive } from "@/lib/types/perspective";
import { PRACTICE_EXERCISE_TYPES } from "@/lib/exercise/exercise-mode-cards";
import { e2eDeleteDoc, e2eGetDoc, e2eSetDoc, isE2EAuthBypass } from "@/lib/db/e2e-firestore-memory";
import { EXERCISES_KEPT } from "@/lib/db/kept-keys";
import { stripUndefinedDeep } from "@/lib/db/strip-undefined-deep";
import { dropKept } from "@/shared/data/kept";

export async function putExercise(ex: Exercise): Promise<void> {
  dropKept(EXERCISES_KEPT);
  const data = stripUndefinedDeep(ex) as Exercise;
  if (isE2EAuthBypass()) {
    await e2eSetDoc(COGI_COLLECTIONS.exercises, ex.id, data as unknown as Record<string, unknown>);
    return;
  }
  await setDoc(userDocRef<Exercise>(COGI_COLLECTIONS.exercises, ex.id), data);
}

/**
 * C2 single-writer autosave: updates ONLY the provided user-owned fields so concurrent
 * server-side AI writes (`aiPerspective`, `deepDives`, `criteriaFeedback`) are never wiped.
 */
export async function patchExercise(id: string, patch: Record<string, unknown>): Promise<void> {
  const clean = stripUndefinedDeep(patch) as Record<string, unknown>;
  if (Object.keys(clean).length === 0) return;
  dropKept(EXERCISES_KEPT);
  if (isE2EAuthBypass()) {
    const row = await e2eGetDoc<Record<string, unknown>>(COGI_COLLECTIONS.exercises, id);
    if (!row) return;
    await e2eSetDoc(COGI_COLLECTIONS.exercises, id, { ...row, ...clean });
    return;
  }
  await updateDoc(userDocRef<Exercise>(COGI_COLLECTIONS.exercises, id), clean).catch((err) => {
    const code = (err as { code?: string })?.code;
    if (code === "not-found") return;
    throw err;
  });
}

/** Strips server-owned AI fields so client autosave never overwrites server AI results (C2). */
export async function patchExerciseUserFields(ex: Exercise): Promise<void> {
  const { id } = ex;
  if (typeof id !== "string" || !id) return;
  const userFields = { ...(ex as unknown as Record<string, unknown>) };
  delete userFields.id;
  delete userFields.aiPerspective;
  delete userFields.aiPerspectiveStructured;
  delete userFields.result;
  delete userFields.deepDives;
  delete userFields.criteriaFeedback;
  // The feedback step autosaves these on its own; a stale copy here would overwrite them.
  delete userFields.confidenceBefore;
  delete userFields.takeaway;
  delete userFields.usePlan;
  await patchExercise(id, userFields);
}

/**
 * Save one "Go deeper" analysis without touching the rest of the row, so two
 * requests that finish close together cannot overwrite each other.
 */
export async function saveDeepDive(exerciseId: string, ref: string, deepDive: AnalyticalDeepDive): Promise<void> {
  dropKept(EXERCISES_KEPT);
  const patch = stripUndefinedDeep({ deepDives: { [ref]: deepDive } }) as Record<string, unknown>;
  if (isE2EAuthBypass()) {
    const row = await e2eGetDoc<Exercise & { deepDives?: Record<string, AnalyticalDeepDive> }>(
      COGI_COLLECTIONS.exercises,
      exerciseId,
    );
    if (!row) return;
    await e2eSetDoc(COGI_COLLECTIONS.exercises, exerciseId, {
      ...row,
      deepDives: { ...row.deepDives, [ref]: deepDive },
    } as unknown as Record<string, unknown>);
    return;
  }
  await setDoc(userDocRef(COGI_COLLECTIONS.exercises, exerciseId), patch, { merge: true });
}

/** Save the answer to "Did you use it?" without touching the rest of the row. */
export async function saveUseCheck(exerciseId: string, useCheck: UseCheck): Promise<void> {
  dropKept(EXERCISES_KEPT);
  if (isE2EAuthBypass()) {
    const row = await e2eGetDoc<Exercise>(COGI_COLLECTIONS.exercises, exerciseId);
    if (!row) return;
    await e2eSetDoc(COGI_COLLECTIONS.exercises, exerciseId, { ...row, useCheck } as unknown as Record<string, unknown>);
    return;
  }
  await setDoc(userDocRef(COGI_COLLECTIONS.exercises, exerciseId), { useCheck }, { merge: true });
}

export async function getExercise(id: string): Promise<Exercise | undefined> {
  if (isE2EAuthBypass()) {
    return e2eGetDoc<Exercise>(COGI_COLLECTIONS.exercises, id);
  }
  const snapshot = await getDoc(userDocRef<Exercise>(COGI_COLLECTIONS.exercises, id));
  return snapshot.exists() ? (snapshot.data() as Exercise) : undefined;
}

/** Remove one exercise. Its takeaway and confidence live on the doc itself. */
export async function deleteExercise(id: string): Promise<void> {
  dropKept(EXERCISES_KEPT);
  if (isE2EAuthBypass()) {
    await e2eDeleteDoc(COGI_COLLECTIONS.exercises, id);
    return;
  }
  await deleteDoc(userDocRef(COGI_COLLECTIONS.exercises, id));
}

export type CompletedExerciseFilter = {
  type?: Exercise["type"] | "all";
  domainContains?: string;
  completedAfter?: string;
  completedBefore?: string;
};

/** Completed exercises only, newest first; Firestore does the filter and the order. */
function completedQuery(limit?: number): RowQuery {
  return {
    where: { field: "completedAt", op: "!=", value: null },
    orderBy: { field: "completedAt", direction: "desc" },
    limit,
  };
}

/** Type, domain and date filters stay in the client, so no composite index is needed. */
function applyCompletedFilter(rows: Exercise[], filter?: CompletedExerciseFilter): Exercise[] {
  const f = filter ?? {};
  let next = rows;
  if (f.type && f.type !== "all") {
    next = next.filter((e) => e.type === f.type);
  }
  if (f.domainContains?.trim()) {
    const q = f.domainContains.trim().toLowerCase();
    next = next.filter((e) => e.domain.toLowerCase().includes(q));
  }
  if (f.completedAfter?.trim()) {
    next = next.filter((e) => e.completedAt! >= f.completedAfter!);
  }
  if (f.completedBefore?.trim()) {
    next = next.filter((e) => e.completedAt! <= f.completedBefore!);
  }
  return next;
}

/** Completed exercises, newest first by `completedAt`. `limit` applies before the filter. */
export async function listCompletedExercises(
  filter?: CompletedExerciseFilter,
  limit?: number,
): Promise<Exercise[]> {
  const rows = await listCollectionRows<Exercise>(COGI_COLLECTIONS.exercises, completedQuery(limit));
  return applyCompletedFilter(rows, filter);
}

export function subscribeCompletedExercises(
  filter: CompletedExerciseFilter | undefined,
  onData: (rows: Exercise[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return subscribeCollectionRows<Exercise>(
    COGI_COLLECTIONS.exercises,
    (rows) => onData(applyCompletedFilter(rows, filter)),
    onError,
    completedQuery(),
  );
}

/**
 * Started but unfinished exercises of the types that can still be opened, newest first.
 * Rows of removed types are left out: their pages no longer exist.
 */
export async function listIncompleteExercises(): Promise<Exercise[]> {
  const rows = await listCollectionRows<Exercise>(COGI_COLLECTIONS.exercises, {
    where: { field: "completedAt", op: "==", value: null },
  });
  const openable = new Set<string>(PRACTICE_EXERCISE_TYPES);
  return rows
    .filter((e) => (e.currentStep ?? 0) > 0 && openable.has(e.type))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** How many recent exercises feed the domain suggestions. */
const RECENT_DOMAIN_WINDOW = 100;

/** Domains used most often (ties: most recent first) among recent exercises. */
export async function listRecentDomains(limit: number = 20): Promise<string[]> {
  const rows = await listCollectionRows<Exercise>(COGI_COLLECTIONS.exercises, {
    orderBy: { field: "createdAt", direction: "desc" },
    limit: RECENT_DOMAIN_WINDOW,
  });
  const freq = new Map<string, { count: number; latest: string }>();
  for (const ex of rows) {
    // Geo Lab and 5-minute rows have a fixed domain, not a topic the user picked.
    if (isSideExercise(ex)) continue;
    const d = ex.domain.trim();
    if (!d) continue;
    const prev = freq.get(d);
    if (!prev) {
      freq.set(d, { count: 1, latest: ex.createdAt });
    } else {
      prev.count += 1;
      if (ex.createdAt > prev.latest) prev.latest = ex.createdAt;
    }
  }
  return [...freq.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].latest.localeCompare(a[1].latest))
    .slice(0, limit)
    .map(([domain]) => domain);
}
