"use client";

import {
  useCallback,
  useEffect,
  useState,
  type DependencyList,
  type SetStateAction,
} from "react";
import { completePracticeExercise } from "@/lib/db/complete-exercise";
import { deleteAiJob, useAiJob } from "@/lib/db/ai-jobs";
import { getExercise, patchExercise, putExercise } from "@/lib/db/exercises";
import { getPracticeLevel, setPracticeLevel } from "@/lib/db/settings";
import { commonResumeState, DEFAULT_CONFIDENCE, DONE_STEP, resumableRow, scheduleSave } from "@/lib/exercise/flow";
import { levelSuggestionFor } from "@/lib/exercise/level-suggestion";
import { createOneAtATime } from "@/lib/exercise/one-at-a-time";
import {
  DEFAULT_PRACTICE_LEVEL,
  type LevelledExerciseType,
  type LevelSuggestion,
  type PracticeLevel,
} from "@/lib/exercise/levels";
import { useSaveOnLeave, type PendingSave } from "@/lib/hooks/useSaveOnLeave";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import type { Exercise } from "@/lib/types/exercise";
import type { AIPerspectiveStructured } from "@/lib/types/perspective";

/**
 * State and steps every practice flow shares: level, resume, step changes, the
 * pending save and Finish. Each flow keeps its own answers and screens.
 */
export function useExerciseFlow<Row extends Exercise, Step extends number>(opts: {
  type: LevelledExerciseType;
  resumeId?: string;
  isRow: (ex: Exercise) => ex is Row;
  /** Restore the flow's own state from a resumed row. It must also set the step. */
  onResume: (row: Row) => void;
  /** False when the flow loads the saved level itself (e.g. after a scenario handoff). */
  loadLevel?: boolean;
}) {
  const { type, resumeId, isRow, loadLevel = true } = opts;
  const [step, setStepState] = useState<Step>(0 as Step);
  const [level, setLevel] = useState<PracticeLevel>(DEFAULT_PRACTICE_LEVEL);
  const [exercise, setExercise] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confidence, setConfidence] = useState(DEFAULT_CONFIDENCE);
  const [perspectiveStructured, setPerspectiveStructured] = useState<AIPerspectiveStructured | null>(null);
  const [takeaway, setTakeaway] = useState("");
  const [usePlan, setUsePlan] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [levelSuggestion, setLevelSuggestion] = useState<LevelSuggestion>(null);
  const pendingSave = useSaveOnLeave();
  const feedbackPending = useSaveOnLeave();

  const hasServerPerspective = Boolean(
    exercise && (exercise.aiPerspective || ("result" in exercise && Boolean(exercise.result))),
  );
  const createJob = useAiJob<{ ok: boolean; data?: unknown }>(
    step === 0 && !resumeId && !exercise ? `create_${type}` : null,
  );
  const perspectiveJob = useAiJob(
    exercise && step > 0 && step !== DONE_STEP && !hasServerPerspective
      ? `perspective_${exercise.id}`
      : null,
  );

  const feedbackDraftMinAt = exercise?.createdAt ? Date.parse(exercise.createdAt) : undefined;
  const feedbackDraft = useLocalDraftSync<{ confidence: number; takeaway: string; usePlan: string }>(
    exercise && step > 0 && step !== DONE_STEP ? `feedback_${exercise.id}` : null,
    Boolean(exercise && step > 0 && step !== DONE_STEP),
    { confidence, takeaway, usePlan },
    (saved) => {
      if (
        typeof saved.confidence === "number" &&
        (exercise?.confidenceBefore === null || exercise?.confidenceBefore === undefined)
      ) {
        setConfidence(saved.confidence);
      }
      if (saved.takeaway) setTakeaway((prev) => prev || saved.takeaway);
      if (saved.usePlan) setUsePlan((prev) => prev || saved.usePlan);
    },
    Number.isFinite(feedbackDraftMinAt) ? feedbackDraftMinAt : undefined,
  );

  const feedbackDirty = Boolean(
    exercise &&
      step > 0 &&
      step !== DONE_STEP &&
      (confidence !== (exercise.confidenceBefore ?? DEFAULT_CONFIDENCE) ||
        takeaway !== ((exercise as { takeaway?: string }).takeaway ?? "") ||
        usePlan !== ((exercise as { usePlan?: string }).usePlan ?? "")),
  );
  useDebouncedSave(
    feedbackPending,
    feedbackDirty && exercise
      ? () => void patchExercise(exercise.id, { confidenceBefore: confidence, takeaway, usePlan })
      : null,
    1000,
    [exercise?.id, feedbackDirty, confidence, takeaway, usePlan],
  );

  useEffect(() => {
    if (!exercise || !perspectiveJob.isDone || loading) return;
    let cancelled = false;
    void (async () => {
      const row = resumableRow(await getExercise(exercise.id), isRow);
      if (cancelled || !row) return;
      if (row.aiPerspective || ("result" in row && row.result)) {
        const common = commonResumeState(row);
        setExercise(row);
        setConfidence(common.confidence);
        setTakeaway((prev) => prev || common.takeaway);
        setUsePlan((prev) => prev || common.usePlan);
        if (common.perspectiveStructured) setPerspectiveStructured(common.perspectiveStructured);
        opts.onResume(row);
        await perspectiveJob.clearJob();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exercise?.id, perspectiveJob.isDone, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A new step clears the last error, so an old one never shows on the next screen. */
  const setStep = useCallback((next: SetStateAction<Step>) => {
    setError(null);
    setStepState(next);
  }, []);

  // One generate at a time (see createOneAtATime).
  const [oneAtATime] = useState(createOneAtATime);

  useEffect(() => {
    if (loadLevel) void getPracticeLevel(type).then(setLevel);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!resumeId) return;
    void (async () => {
      const row = resumableRow(await getExercise(resumeId), isRow);
      if (!row) return;
      const common = commonResumeState(row);
      setExercise(row);
      setConfidence(common.confidence);
      setTakeaway(common.takeaway);
      setUsePlan(common.usePlan);
      if (common.perspectiveStructured) setPerspectiveStructured(common.perspectiveStructured);
      opts.onResume(row);
    })();
    // Resume once per id; onResume only calls state setters.
  }, [resumeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseLevel = useCallback(
    (next: PracticeLevel) => {
      setLevel(next);
      void setPracticeLevel(type, next);
    },
    [type],
  );

  /** Go to `next` and save it as the step to resume at. `row`: one just updated, before state catches up. */
  const advance = useCallback(
    (next: Step, row?: Row) => {
      const r = row ?? exercise;
      if (r) void patchExercise(r.id, { currentStep: next });
      setStep(next);
    },
    [exercise],
  );

  /** Save the finished row with the takeaway, show "Saved", then ask about the level. */
  const finish = async (row: Row, doneStep: Step = DONE_STEP as Step) => {
    if (finishing) return;
    pendingSave.clear();
    feedbackPending.clear();
    setFinishing(true);
    try {
      const saved = (await completePracticeExercise({ exercise: row, takeaway, usePlan })) as Row;
      feedbackDraft.clear();
      void deleteAiJob(`perspective_${row.id}`);
      setExercise(saved);
      setStep(doneStep);
      const rowLevel = (row as { level?: PracticeLevel }).level;
      if (rowLevel) {
        void levelSuggestionFor(type, rowLevel)
          .then(setLevelSuggestion)
          .catch(() => setLevelSuggestion(null));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setFinishing(false);
    }
  };

  const effectiveLoading = loading || createJob.isPending || perspectiveJob.isPending;
  const effectiveError =
    error ??
    (perspectiveJob.isTimedOut
      ? "Previous feedback request timed out. Please try again."
      : createJob.isTimedOut
        ? "Previous request timed out. Please try again."
        : null);

  return {
    step,
    setStep,
    level,
    setLevel,
    chooseLevel,
    exercise,
    setExercise,
    error: effectiveError,
    setError,
    loading: effectiveLoading,
    setLoading,
    createJobResult: !loading && createJob.isDone ? createJob.job?.result : null,
    createJobRunId: createJob.job?.runId ?? null,
    clearCreateJob: createJob.clearJob,
    clearPerspectiveJob: perspectiveJob.clearJob,
    confidence,
    setConfidence,
    perspectiveStructured,
    setPerspectiveStructured,
    takeaway,
    setTakeaway,
    usePlan,
    setUsePlan,
    finishing,
    levelSuggestion,
    setLevelSuggestion,
    pendingSave,
    advance,
    finish,
    oneAtATime,
  };
}

/**
 * Autosave: `save` runs `delayMs` after the last change in `deps`, or at once when the
 * page is left. Pass null when nothing should be saved (setup step, finished).
 */
export function useDebouncedSave(
  pending: PendingSave,
  save: (() => void) | null,
  delayMs: number,
  deps: DependencyList,
): void {
  useEffect(() => {
    if (!save) {
      pending.clear();
      return;
    }
    return scheduleSave(pending, save, delayMs);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
