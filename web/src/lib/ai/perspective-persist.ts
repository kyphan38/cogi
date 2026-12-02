import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { getUserDocPath } from "@/lib/firebaseAdminFirestore";
import { stripUndefinedDeep } from "@/lib/db/strip-undefined-deep";
import type { JobTx } from "@/lib/ai/ai-jobs-server";

const SAFE_EXERCISE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidExerciseId(id: string | undefined): id is string {
  return typeof id === "string" && SAFE_EXERCISE_ID_RE.test(id);
}

export function extractPerspectiveExerciseId(b: Record<string, unknown>): string | undefined {
  if (typeof b.exerciseId === "string" && isValidExerciseId(b.exerciseId.trim())) {
    return b.exerciseId.trim();
  }
  const ex = b.exercise as { id?: unknown } | undefined;
  if (ex && typeof ex.id === "string" && isValidExerciseId(ex.id.trim())) {
    return ex.id.trim();
  }
  return undefined;
}

/**
 * Merges server-generated AI perspective fields onto `users/{uid}/exercises/{exerciseId}`
 * inside the job completion transaction (C1/C2). Reads first so deleted docs are not resurrected.
 */
export async function persistPerspectiveOnExercise(
  tx: JobTx,
  db: Firestore,
  uid: string,
  exerciseId: string,
  body: Record<string, unknown>,
  json: Record<string, unknown>,
): Promise<void> {
  if (!isValidExerciseId(exerciseId)) return;
  const exRef = db.doc(getUserDocPath(uid, "exercises", exerciseId));
  const snap = await tx.get(exRef);
  if (!snap.exists) return;

  const patch: Record<string, unknown> = {};
  if (typeof json.text === "string") patch.aiPerspective = json.text;
  if (json.structured !== undefined) patch.aiPerspectiveStructured = json.structured;
  if (json.result !== undefined) {
    patch.result = json.result;
    if (typeof json.text !== "string") {
      const r = json.result as { overall?: unknown; score?: unknown };
      if (typeof r.overall === "string" && r.overall.trim()) {
        patch.aiPerspective = r.overall;
      } else if (typeof r.score === "number") {
        patch.aiPerspective = `Score ${Math.round(r.score * 100)}%`;
      }
    }
  }
  const cb =
    typeof body.confidenceBefore === "number"
      ? body.confidenceBefore
      : typeof (body.exercise as { confidenceBefore?: unknown } | undefined)?.confidenceBefore === "number"
        ? (body.exercise as { confidenceBefore: number }).confidenceBefore
        : undefined;
  if (cb !== undefined && Number.isFinite(cb)) patch.confidenceBefore = cb;
  if (typeof body.nextStep === "number") patch.currentStep = body.nextStep;

  if (Object.keys(patch).length > 0) {
    tx.set(exRef, stripUndefinedDeep(patch) as Record<string, unknown>, { merge: true });
  }
}
