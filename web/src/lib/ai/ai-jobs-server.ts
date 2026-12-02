// ai-jobs helper v1 - keep copies in sync across apps

import "server-only";
import { NextResponse, after } from "next/server";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { getFirebaseAdminFirestore, getUserDocPath } from "@/lib/firebaseAdminFirestore";
import { stripUndefinedDeep } from "@/lib/db/strip-undefined-deep";

export type AiJobStatus = "pending" | "done" | "error";

export interface AiJobDoc<T = unknown> {
  kind: string;
  status: AiJobStatus;
  runId: string;
  startedAt: number;
  expiresAt: number;
  updatedAt: number;
  targetId?: string;
  inputHash?: string;
  result?: T;
  error?: string;
}

/** Minimal Firestore subset needed for transactional job locks (easy to unit-test). */
export interface JobDocSnap {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface JobDocRef {
  path?: string;
}

export interface JobTx {
  get(ref: JobDocRef): Promise<JobDocSnap>;
  set(ref: JobDocRef, data: Record<string, unknown>, opts?: { merge?: boolean }): void;
  update?(ref: JobDocRef, data: Record<string, unknown>): void;
}

export interface JobDb {
  runTransaction<R>(fn: (tx: JobTx) => Promise<R>): Promise<R>;
}

export type ClaimResult<T = unknown> =
  | { claimed: true; runId: string }
  | { claimed: false; status: "pending"; runId: string; inputHash?: string }
  | { claimed: false; status: "done"; runId: string; result?: T; targetId?: string };

export interface ClaimOptions {
  kind: string;
  ttlMs: number;
  inputHash?: string;
  targetId?: string;
  allowCachedDone?: boolean;
  now?: number;
  newRunId?: () => string;
}

/** Stable short FNV-1a hash of normalized JSON input for C5 mismatch checks. */
export function hashJobInput(value: unknown): string {
  const str = JSON.stringify(value) ?? "";
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Keep Next.js serverless function alive if the client disconnects (C3). */
export function keepAlive(work: Promise<unknown>): void {
  try {
    after(() => work.catch(() => {}));
  } catch {
    // Outside Next.js request scope (e.g. unit tests).
  }
}

export function tryGetAdminJobDb(): Firestore | null {
  if (process.env.VITEST || process.env.E2E_AUTH_BYPASS === "1") return null;
  try {
    return getFirebaseAdminFirestore();
  } catch {
    return null;
  }
}

/** Cogi stores AI jobs inside the existing `settings` collection (`aiJob__<key>`). */
export function cogiAiJobRef(db: Firestore, uid: string, key: string): DocumentReference {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return db.doc(getUserDocPath(uid, "settings", `aiJob__${safeKey}`));
}

export async function claimAiJob<T = unknown>(
  db: JobDb,
  ref: JobDocRef,
  opts: ClaimOptions,
): Promise<ClaimResult<T>> {
  const now = opts.now ?? Date.now();
  const makeId = opts.newRunId ?? (() => crypto.randomUUID());

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? (snap.data() as Partial<AiJobDoc<T>> | undefined) : undefined;

    if (existing?.status === "pending" && typeof existing.expiresAt === "number" && now < existing.expiresAt) {
      return {
        claimed: false,
        status: "pending",
        runId: existing.runId ?? "",
        ...(existing.inputHash ? { inputHash: existing.inputHash } : {}),
      };
    }

    if (
      opts.allowCachedDone !== false &&
      existing?.status === "done" &&
      opts.inputHash &&
      existing.inputHash === opts.inputHash &&
      existing.result !== undefined
    ) {
      return {
        claimed: false,
        status: "done",
        runId: existing.runId ?? "",
        result: existing.result,
        ...(existing.targetId ? { targetId: existing.targetId } : {}),
      };
    }

    const runId = makeId();
    const doc: AiJobDoc<T> = {
      kind: opts.kind,
      status: "pending",
      runId,
      startedAt: now,
      expiresAt: now + opts.ttlMs,
      updatedAt: now,
      ...(opts.targetId ? { targetId: opts.targetId } : {}),
      ...(opts.inputHash ? { inputHash: opts.inputHash } : {}),
    };
    tx.set(ref, doc as unknown as Record<string, unknown>);
    return { claimed: true, runId };
  });
}

/**
 * Atomically completes a job ONLY if `runId` still matches the active claim (C1).
 * Optional `domainWrite` runs inside the same transaction so late runs cannot overwrite newer domain data.
 */
export async function completeAiJob<T = unknown>(
  db: JobDb,
  ref: JobDocRef,
  runId: string,
  patch: { result?: T; targetId?: string; now?: number } = {},
  domainWrite?: (tx: JobTx) => void | Promise<void>,
): Promise<boolean> {
  const now = patch.now ?? Date.now();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? (snap.data() as Partial<AiJobDoc<T>> | undefined) : undefined;
    if (!existing || existing.runId !== runId) {
      return false;
    }
    if (domainWrite) {
      await domainWrite(tx);
    }
    const next: Record<string, unknown> = {
      status: "done",
      updatedAt: now,
    };
    if (patch.result !== undefined) next.result = stripUndefinedDeep(patch.result);
    if (patch.targetId !== undefined) next.targetId = patch.targetId;
    tx.set(ref, next, { merge: true });
    return true;
  });
}

/** Marks a claimed job as failed ONLY if `runId` still matches the active claim (C1). */
export async function failAiJob(
  db: JobDb,
  ref: JobDocRef,
  runId: string,
  errorMessage: string,
  now = Date.now(),
): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? (snap.data() as Partial<AiJobDoc> | undefined) : undefined;
    if (!existing || existing.runId !== runId) {
      return false;
    }
    tx.set(
      ref,
      {
        status: "error",
        error: errorMessage.slice(0, 500),
        updatedAt: now,
      },
      { merge: true },
    );
    return true;
  });
}

export interface TrackedRouteOptions {
  uid: string;
  jobKey: string | null;
  kind: string;
  ttlMs: number;
  inputHash?: string;
  targetId?: string;
  persistResult?: boolean;
  /** Keep cached done result when true; false always starts a fresh run unless currently pending. */
  allowCachedDone?: boolean;
  run: () => Promise<NextResponse>;
  onSuccess?: (tx: JobTx, db: Firestore, json: Record<string, unknown>) => void | Promise<void>;
}

/**
 * Wraps an App Router AI POST handler with C1 runId lock, C3 Vercel after() survival,
 * and atomic Firestore persistence so client disconnects never lose AI results.
 */
function withoutServerSavedFlags(json: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...json };
  delete copy.savedBrief;
  delete copy.savedReview;
  return copy;
}

export async function runTrackedJsonResponse(opts: TrackedRouteOptions): Promise<NextResponse> {
  const db = tryGetAdminJobDb();
  if (!db || !opts.jobKey) {
    const res = await opts.run();
    if (!opts.onSuccess || !res.ok) return res;
    try {
      const json = (await res.clone().json()) as Record<string, unknown>;
      if (json && ("savedBrief" in json || "savedReview" in json)) {
        return NextResponse.json(withoutServerSavedFlags(json), { status: res.status });
      }
    } catch {
      // non-JSON response
    }
    return res;
  }

  const ref = cogiAiJobRef(db, opts.uid, opts.jobKey);
  const claim = await claimAiJob(db, ref, {
    kind: opts.kind,
    ttlMs: opts.ttlMs,
    inputHash: opts.inputHash,
    allowCachedDone: opts.allowCachedDone,
    targetId: opts.targetId,
  });

  if (!claim.claimed) {
    if (claim.status === "pending") {
      const mismatch =
        Boolean(claim.inputHash && opts.inputHash && claim.inputHash !== opts.inputHash);
      return NextResponse.json(
        {
          ok: false,
          pending: true,
          ...(claim.inputHash ? { inputHash: claim.inputHash } : {}),
          error: mismatch ? "Previous request still running." : "Request already in progress.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(claim.result as Record<string, unknown>);
  }

  const persistResult = opts.persistResult !== false;
  const exec = (async (): Promise<NextResponse> => {
    try {
      const res = await opts.run();
      let json: Record<string, unknown> | null = null;
      try {
        json = (await res.clone().json()) as Record<string, unknown>;
      } catch {
        json = null;
      }
      if (res.ok && json?.ok) {
        const completed = await completeAiJob(
          db,
          ref,
          claim.runId,
          {
            ...(persistResult ? { result: json } : {}),
            ...(opts.targetId ? { targetId: opts.targetId } : {}),
          },
          opts.onSuccess ? (tx) => opts.onSuccess!(tx, db, json!) : undefined,
        );
        if (!completed) {
          // A newer run owns the lock; the client must not write this result or clear that lock.
          return NextResponse.json(
            { ok: false, stale: true, pending: true, error: "A newer request replaced this one." },
            { status: 409 },
          );
        }
      } else {
        const msg =
          typeof json?.error === "string" ? json.error : `Request failed (${res.status})`;
        await failAiJob(db, ref, claim.runId, msg);
      }
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      await failAiJob(db, ref, claim.runId, msg).catch(() => {});
      throw err;
    }
  })();

  keepAlive(exec);
  return await exec;
}

export type FirestoreTx = Transaction;
