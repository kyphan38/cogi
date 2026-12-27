"use client";

import { useEffect } from "react";

import { listCompletedExercises, listIncompleteExercises } from "@/lib/db/exercises";
import { logFirestoreQueryError } from "@/lib/db/firestore";
import { EXERCISES_KEPT, TERM_STATES_KEPT } from "@/lib/db/kept-keys";
import { getTermReviewStates } from "@/lib/db/term-review";
import type { TermReviewStates } from "@/lib/exercise/term-review";
import { useKeptLoad } from "@/lib/hooks/useKeptLoad";
import type { Exercise } from "@/lib/types/exercise";

export type ExerciseLists = { completed: Exercise[]; incomplete: Exercise[] };

async function loadLists(): Promise<ExerciseLists> {
  const [completed, incomplete] = await Promise.all([listCompletedExercises(), listIncompleteExercises()]);
  return { completed, incomplete };
}

/** Finished and unfinished exercises, shared by Today, Tracks and My terms: one visit warms the others. */
export function useExerciseLists(source: string) {
  const lists = useKeptLoad<ExerciseLists>(`${EXERCISES_KEPT}lists`, loadLists);
  const { error } = lists;
  useEffect(() => {
    if (error) logFirestoreQueryError(source, "listExercises", error);
  }, [error, source]);
  return lists;
}

/** Review state of "My terms". */
export function useTermStates() {
  return useKeptLoad<TermReviewStates>(TERM_STATES_KEPT, getTermReviewStates);
}
