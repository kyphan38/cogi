"use client";

import { useEffect, useRef, useState } from "react";

import { logFirestoreQueryError } from "@/lib/db/firestore";
import { EXERCISES_KEPT } from "@/lib/db/kept-keys";
import type { ExerciseLists } from "@/lib/hooks/useExerciseLists";
import { useKept } from "@/shared/data/useKept";
import { markAdaptiveRecapSeen, skipAdaptiveStep, syncAdaptiveTrack } from "@/lib/tracks/sync";
import type { AdaptiveTracksDoc } from "@/lib/tracks/adaptive";

/**
 * The adaptive track for Today: loaded (and closed or built when due) once the
 * exercise lists are in. Until then the track of the last visit shows, or null.
 * A sync writes the track, so it only ever uses lists loaded on this visit.
 */
export function useAdaptiveTrack(fresh: () => Promise<ExerciseLists | null>) {
  const [doc, setDoc] = useKept<AdaptiveTracksDoc | null>(`${EXERCISES_KEPT}track`, null);
  const [busy, setBusy] = useState(false);

  const syncing = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let cancelled = false;
    syncing.current = fresh()
      .then(async (lists) => {
        if (cancelled || !lists) return;
        const next = await syncAdaptiveTrack(lists.completed, lists.incomplete);
        if (!cancelled) setDoc(next);
      })
      .catch((e) => logFirestoreQueryError("useAdaptiveTrack", "syncAdaptiveTrack", e));
    return () => {
      cancelled = true;
    };
  }, [fresh, setDoc]);

  const run = async (task: (lists: ExerciseLists) => Promise<AdaptiveTracksDoc>) => {
    if (busy) return;
    setBusy(true);
    try {
      // A tap on the kept track waits for the sync, so the two never write at once.
      await syncing.current;
      const lists = await fresh();
      if (lists) setDoc(await task(lists));
    } catch (e) {
      logFirestoreQueryError("useAdaptiveTrack", "update", e);
    } finally {
      setBusy(false);
    }
  };

  return {
    doc,
    busy,
    skip: (stepId: string) => run((l) => skipAdaptiveStep(stepId, l.completed, l.incomplete)),
    closeStale: () => run((l) => syncAdaptiveTrack(l.completed, l.incomplete, { closeStale: true })),
    markSeen: (recapId: string) => run(() => markAdaptiveRecapSeen(recapId)),
  };
}
