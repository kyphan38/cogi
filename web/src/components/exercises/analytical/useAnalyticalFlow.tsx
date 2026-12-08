"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { practicePhase } from "@/components/shared/ExerciseShell";
import { useToast } from "@/components/ui/toast";
import type {
  AnalyticalExerciseRow,
  UserHighlight,
} from "@/lib/types/exercise";
import { patchExercise, putExercise } from "@/lib/db/exercises";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import {
  useDebouncedSave,
  useExerciseFlow,
} from "@/components/exercises/flow/useExerciseFlow";
import { sanitizeRealDataText } from "@/lib/text/sanitizeRealData";
import { listRecentDomains } from "@/lib/db/exercises";
import { isAnalyticalExercise } from "@/lib/types/exercise";
import { analyticalResultOf } from "@/lib/exercise/analytical-score";
import {
  guidedCandidatesFor,
  guidedPart,
} from "@/components/exercises/GuidedWalkthrough";
import {
  ANALYTICAL_LEVELS,
  GEO_ANALYTICAL_LEVELS,
} from "@/lib/exercise/analytical-levels";
import { type PracticeLevel } from "@/lib/exercise/levels";
import {
  FlowStep,
  FEEDBACK_STEP,
  analyticalResumeStep,
} from "@/components/exercises/analytical/shared";
import { useAnalyticalSetup } from "@/components/exercises/analytical/useAnalyticalSetup";
import { useAnalyticalWork } from "@/components/exercises/analytical/useAnalyticalWork";

/** State, effects and actions of the Analytical flow; the steps only render. */
export function useAnalyticalFlow({
  resumeId,
  initialDomain,
  initialSource,
  autoGenerate,
}: {
  resumeId?: string;
  initialDomain?: string;
  initialSource?: "generated" | "real_data" | "custom_scenario";
  autoGenerate?: boolean;
} = {}) {
  const { show: showToast } = useToast();
  const flow = useExerciseFlow<AnalyticalExerciseRow, FlowStep>({
    type: "analytical",
    resumeId,
    isRow: isAnalyticalExercise,
    onResume: (row) => {
      setHighlights(row.userHighlights ?? []);
      if (row.aiPerspective) setPerspectiveText(row.aiPerspective);
      setUserPerspectiveGuess(row.userPerspectiveGuess ?? "");
      const actors = row.userMissingActorsGuess ?? [];
      setMissingActorGuess1(actors[0] ?? "");
      setMissingActorGuess2(actors[1] ?? "");
      if (row.domain) setDomain(row.domain);
      if (row.source === "real_data") {
        setMode("real_data");
        if (row.originalUserText) setRealText(row.originalUserText);
      } else if (row.customScenario) {
        setMode("custom_scenario");
        setCustomScenarioText(row.customScenario);
      }
      setStep(
        analyticalResumeStep(row.currentStep, row.isGeopolitics === true),
      );
    },
  });
  const {
    step,
    setStep,
    level,
    exercise,
    setExercise,
    error,
    setError,
    loading,
    setLoading,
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
    createJobResult,
    createJobRunId,
    clearCreateJob,
    oneAtATime,
  } = flow;
  const [domain, setDomain] = useState(initialDomain?.trim() ?? "");
  const [domainSuggestions, setDomainSuggestions] = useState<string[]>([]);

  const [highlights, setHighlights] = useState<UserHighlight[]>([]);
  const [perspectiveText, setPerspectiveText] = useState<string | null>(null);

  const [userPerspectiveGuess, setUserPerspectiveGuess] = useState("");
  const [missingActorGuess1, setMissingActorGuess1] = useState("");
  const [missingActorGuess2, setMissingActorGuess2] = useState("");

  const [mode, setMode] = useState<
    "generated" | "real_data" | "custom_scenario"
  >(initialSource ?? "generated");
  const [entryMode, setEntryMode] = useState<"suggested" | "manual">(
    initialDomain ? "manual" : "suggested",
  );
  const [customScenarioText, setCustomScenarioText] = useState("");
  const [realText, setRealText] = useState("");
  const [realWordCount, setRealWordCount] = useState(0);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const realTextareaRef = useRef<HTMLTextAreaElement>(null);

  const realSanitizedPreview = useMemo(
    () => sanitizeRealDataText(realText),
    [realText],
  );

  const setupDraft = useLocalDraftSync<{
    domain: string;
    mode: "generated" | "real_data" | "custom_scenario";
    entryMode: "suggested" | "manual";
    customScenarioText: string;
    realText: string;
  }>(
    step === 0 && !resumeId && !initialDomain && !initialSource ? "setup_analytical" : null,
    step === 0 && !resumeId && !initialDomain && !initialSource,
    { domain, mode, entryMode, customScenarioText, realText },
    (s) => {
      if (s.domain) setDomain(s.domain);
      if (s.mode) setMode(s.mode);
      if (s.entryMode) setEntryMode(s.entryMode);
      if (s.customScenarioText) setCustomScenarioText(s.customScenarioText);
      if (s.realText) setRealText(s.realText);
    },
  );

  useEffect(() => {
    void listRecentDomains(20).then(setDomainSuggestions);
  }, []);

  const chooseLevel = (next: PracticeLevel) => {
    flow.chooseLevel(next);
  };

  useEffect(() => {
    if (resumeId) return;
    const d = initialDomain?.trim();
    if (d) setDomain(d);
  }, [initialDomain, resumeId]);

  useDebouncedSave(
    pendingSave,
    exercise && step !== 0 && step !== 7
      ? () =>
          void patchExercise(exercise.id, {
            userHighlights: highlights,
            userPerspectiveGuess,
            userMissingActorsGuess: [missingActorGuess1, missingActorGuess2].filter(Boolean),
            currentStep: step,
          })
      : null,
    2000,
    [highlights, userPerspectiveGuess, missingActorGuess1, missingActorGuess2, step],
  );

  const {
    startGenerate,
    autoGenerateTriggered,
    autoGenerateReady,
    setAutoGenerateReady,
    handoffRead,
    regenerate,
  } = useAnalyticalSetup({
    step,
    setStep,
    level,
    exercise,
    setExercise,
    setError,
    setLoading,
    setPerspectiveStructured,
    setTakeaway,
    usePlan,
    setUsePlan,
    createJobResult,
    createJobRunId,
    clearCreateJob,
    oneAtATime,
    resumeId,
    initialDomain,
    autoGenerate,
    domain,
    highlights,
    setHighlights,
    setPerspectiveText,
    setUserPerspectiveGuess,
    setMissingActorGuess1,
    setMissingActorGuess2,
    mode,
    setMode,
    setEntryMode,
    customScenarioText,
    setCustomScenarioText,
    realText,
    setRealText,
    setRealWordCount,
    setPasteNotice,
    setupDraft,
  });

  const phase = practicePhase(step, FEEDBACK_STEP);
  // Older rows have no level: they were made before levels, with sentence taps.
  // Geopolitics rows made before levels ran at Expert.
  const exerciseLevel: PracticeLevel | null = exercise
    ? exercise.isGeopolitics
      ? (exercise.level ?? "expert")
      : (exercise.level ?? "standard")
    : null;
  const geoCfg =
    exercise?.isGeopolitics && exerciseLevel
      ? GEO_ANALYTICAL_LEVELS[exerciseLevel]
      : null;
  const { submitHighlightsAndConfidence, finishExercise, submitMetaGuess } =
    useAnalyticalWork({
      exercise,
      setExercise,
      setStep,
      setError,
      setLoading,
      confidence,
      perspectiveStructured,
      setPerspectiveStructured,
      finishing,
      pendingSave,
      advance,
      finish,
      highlights,
      perspectiveText,
      setPerspectiveText,
      userPerspectiveGuess,
      missingActorGuess1,
      missingActorGuess2,
      geoCfg,
    });
  const plainConfig = exerciseLevel ? ANALYTICAL_LEVELS[exerciseLevel] : null;
  // Geopolitics uses its own selection, hints and check questions, and no walkthrough.
  const levelConfig = geoCfg
    ? {
        ...plainConfig!,
        walkthrough: false,
        selectionMode: geoCfg.selectionMode,
        countHint: geoCfg.countHint,
        checkQuestions: geoCfg.checkQuestions,
      }
    : plainConfig;
  const saveRow = (patch: Partial<AnalyticalExerciseRow>) => {
    if (!exercise) return;
    const updated = { ...exercise, ...patch, userHighlights: highlights };
    setExercise(updated);
    void putExercise(updated);
  };
  const walkCandidates = useMemo(
    () =>
      exercise && levelConfig?.walkthrough ? guidedCandidatesFor(exercise) : [],
    [exercise, levelConfig?.walkthrough],
  );
  const walkPart =
    exercise && levelConfig?.walkthrough
      ? guidedPart(exercise, walkCandidates.length)
      : null;
  /** Save walkthrough progress (and the answer it just recorded) right away. */
  const onWalkProgress = (
    patch: { mainClaimAnswer?: number; guidedIndex?: number },
    nextHighlights?: UserHighlight[],
  ) => {
    if (!exercise) return;
    if (nextHighlights) setHighlights(nextHighlights);
    const updated: AnalyticalExerciseRow = {
      ...exercise,
      ...patch,
      userHighlights: nextHighlights ?? highlights,
    };
    setExercise(updated);
    void putExercise(updated);
  };
  const feedbackStructured =
    perspectiveStructured ?? exercise?.aiPerspectiveStructured ?? null;
  const feedbackResult = useMemo(
    () =>
      exercise
        ? analyticalResultOf({ ...exercise, userHighlights: highlights })
        : null,
    [exercise, highlights],
  );
  // Geopolitics splits the work into highlight + perspective guess.
  const partLabel =
    phase === 1 && exercise?.isGeopolitics
      ? exercise.learnDone === false
        ? "Part 1 of 3 · Learn first"
        : step === 1
          ? exercise.concepts?.length
            ? "Part 2 of 3 · Highlight & tag"
            : "Part 1 of 2 · Highlight & tag"
          : exercise.concepts?.length
            ? "Part 3 of 3 · Viewpoint & lenses"
            : "Part 2 of 2 · Perspective guess"
      : phase === 1 && walkPart
        ? walkPart === "main-claim"
          ? "Part 1 of 2 · Main claim"
          : "Part 2 of 2 · Check each sentence"
        : undefined;

  return {
    domain,
    setDomain,
    domainSuggestions,
    setDomainSuggestions,
    highlights,
    setHighlights,
    perspectiveText,
    setPerspectiveText,
    userPerspectiveGuess,
    setUserPerspectiveGuess,
    missingActorGuess1,
    setMissingActorGuess1,
    missingActorGuess2,
    setMissingActorGuess2,
    mode,
    setMode,
    entryMode,
    setEntryMode,
    customScenarioText,
    setCustomScenarioText,
    realText,
    setRealText,
    realWordCount,
    setRealWordCount,
    pasteNotice,
    setPasteNotice,
    autoGenerateReady,
    setAutoGenerateReady,
    showToast,
    step,
    setStep,
    level,
    exercise,
    setExercise,
    error,
    setError,
    loading,
    setLoading,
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
    flow,
    realTextareaRef,
    realSanitizedPreview,
    chooseLevel,
    startGenerate,
    autoGenerateTriggered,
    handoffRead,
    regenerate,
    submitHighlightsAndConfidence,
    finishExercise,
    submitMetaGuess,
    phase,
    exerciseLevel,
    geoCfg,
    plainConfig,
    levelConfig,
    saveRow,
    walkCandidates,
    walkPart,
    onWalkProgress,
    feedbackStructured,
    feedbackResult,
    partLabel,
  };
}

export type AnalyticalFlowState = ReturnType<typeof useAnalyticalFlow>;
