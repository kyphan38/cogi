"use client";

import { useCallback, useEffect, useState } from "react";
import { deleteDoc, onSnapshot } from "firebase/firestore";
import { COGI_COLLECTIONS, userDocRef } from "@/lib/db/firestore";
import { isE2EAuthBypass } from "@/lib/db/e2e-firestore-memory";

export type AiJobStatus = "pending" | "done" | "error";

export interface AiJobRecord<T = unknown> {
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

export function aiJobDocId(key: string): string {
  return `aiJob__${key.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120)}`;
}

/** Delete a job doc by key, even when no hook is subscribed to it. */
export async function deleteAiJob(key: string): Promise<void> {
  if (isE2EAuthBypass()) return;
  await deleteDoc(userDocRef(COGI_COLLECTIONS.settings, aiJobDocId(key))).catch(() => {});
}

export function useAiJob<T = unknown>(jobKey: string | null) {
  const [job, setJob] = useState<AiJobRecord<T> | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!jobKey || isE2EAuthBypass()) {
      setJob(null);
      return;
    }
    let active = true;
    const unsub = onSnapshot(
      userDocRef(COGI_COLLECTIONS.settings, aiJobDocId(jobKey)),
      (snap) => {
        if (!active) return;
        setJob(snap.exists() ? (snap.data() as AiJobRecord<T>) : null);
        setNow(Date.now());
      },
      () => {
        // H3: degrade cleanly without retry loop if permissions/offline fail.
        if (active) setJob(null);
      },
    );
    return () => {
      active = false;
      unsub();
    };
  }, [jobKey]);

  // C4: re-evaluate at expiresAt + 500ms so an abandoned pending job stops spinning.
  useEffect(() => {
    if (!job || job.status !== "pending") return;
    const ms = job.expiresAt + 500 - Date.now();
    if (ms <= 0) {
      setNow(Date.now());
      return;
    }
    const t = setTimeout(() => setNow(Date.now()), ms);
    return () => clearTimeout(t);
  }, [job]);

  const clearJob = useCallback(async () => {
    if (!jobKey || isE2EAuthBypass()) return;
    await deleteDoc(userDocRef(COGI_COLLECTIONS.settings, aiJobDocId(jobKey))).catch(() => {});
  }, [jobKey]);

  const isPending = job?.status === "pending" && now < job.expiresAt;
  const isTimedOut = job?.status === "pending" && now >= job.expiresAt;

  return {
    job,
    isPending,
    isTimedOut,
    isDone: job?.status === "done",
    isError: job?.status === "error" || isTimedOut,
    clearJob,
  };
}
