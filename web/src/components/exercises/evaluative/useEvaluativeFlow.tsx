"use client";

import { useEffect, useState } from "react";
import {
  practicePhase,
  EVALUATIVE_EXERCISE_STEP_LABELS,
  GEOPOLITICS_EVALUATIVE_STEP_LABELS,
  EVALUATIVE_UNCERTAINTY_STEP_LABELS,
} from "@/components/shared/ExerciseShell";
import { EVALUATIVE_LEVELS } from "@/lib/exercise/evaluative-levels";
import { type PracticeLevel } from "@/lib/exercise/levels";
import type {
  EvaluativeCriteriaFeedback,
  EvaluativeExerciseRow,
  EvaluativeQuadrant,
} from "@/lib/types/exercise";
import { type EvaluativeTaskType } from "@/lib/ai/validators/evaluative";
import { useAiJob } from "@/lib/db/ai-jobs";
import { listRecentDomains, patchExercise } from "@/lib/db/exercises";
import {
  useDebouncedSave,
  useExerciseFlow,
} from "@/components/exercises/flow/useExerciseFlow";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import { isEvaluativeExercise } from "@/lib/types/exercise";
import {
  FlowStep,
  FEEDBACK_STEP,
  resumeStep,
  isGeopoliticsEvaluativeExercise,
} from "@/components/exercises/evaluative/shared";
import { useEvaluativeSetup } from "@/components/exercises/evaluative/useEvaluativeSetup";
import { useEvaluativeWork } from "@/components/exercises/evaluative/useEvaluativeWork";

/** State, effects and actions of the Evaluative flow; the steps only render. */
export function useEvaluativeFlow({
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
  const [domain, setDomain] = useState(initialDomain?.trim() ?? "");
  const [setupMode, setSetupMode] = useState<"generated" | "custom_scenario">(
    initialSource === "custom_scenario" ? "custom_scenario" : "generated",
  );
  const [evaluativeTaskType, setEvaluativeTaskType] =
    useState<EvaluativeTaskType>("auto");
  const flow = useExerciseFlow<EvaluativeExerciseRow, FlowStep>({
    type: "evaluative",
    resumeId,
    isRow: isEvaluativeExercise,
    onResume: (row) => {
      if (row.variant === "matrix") {
        setPlacements(row.placements ?? {});
      } else if (row.variant === "uncertainty") {
        setUserProbabilities(row.userProbabilities ?? {});
        setUserPayoffs(row.userPayoffs ?? {});
        setOutcomeIntuitionText(row.outcomeIntuitionText ?? "");
      } else {
        setCriterionWeights(row.criterionWeights ?? {});
        setScores(row.scores ?? {});
      }
      if (
        row.variant !== "uncertainty" &&
        row.userProposedCriteria &&
        row.userProposedCriteria.length > 0
      ) {
        setUserProposedCriteria(row.userProposedCriteria);
        setCriteriaPhase("compare");
      }
      if (row.variant !== "uncertainty" && row.criteriaFeedback) {
        setCriteriaFeedback(row.criteriaFeedback);
      }
      if (row.variant === "scoring" && isGeopoliticsEvaluativeExercise(row)) {
        if (
          row.userStakeholderMapping &&
          row.userStakeholderMapping.length > 0
        ) {
          setUserStakeholderMapping(row.userStakeholderMapping);
        }
        setStakeholderMappingRevealed(row.stakeholderMappingRevealed === true);
      }
      if (row.aiPerspective) setPerspectiveText(row.aiPerspective);
      setStep(resumeStep(row.currentStep));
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
    clearPerspectiveJob,
    oneAtATime,
  } = flow;

  const chooseLevel = (next: PracticeLevel) => {
    flow.chooseLevel(next);
    // Task types the new level does not offer fall back to auto.
    if (!EVALUATIVE_LEVELS[next].taskTypes.includes(evaluativeTaskType))
      setEvaluativeTaskType("auto");
  };
  const [entryMode, setEntryMode] = useState<"suggested" | "manual">(
    initialDomain ? "manual" : "suggested",
  );
  const [customScenarioText, setCustomScenarioText] = useState("");
  const [domainSuggestions, setDomainSuggestions] = useState<string[]>([]);

  const [placements, setPlacements] = useState<
    Partial<Record<string, EvaluativeQuadrant>>
  >({});
  const [criterionWeights, setCriterionWeights] = useState<
    Record<string, number>
  >({});
  const [scores, setScores] = useState<Record<string, Record<string, number>>>(
    {},
  );
  const [userProposedCriteria, setUserProposedCriteria] = useState<
    { name: string; rationale: string }[]
  >(() => Array.from({ length: 4 }, () => ({ name: "", rationale: "" })));
  const [criteriaPhase, setCriteriaPhase] = useState<"input" | "compare">(
    "input",
  );
  const [criteriaFeedback, setCriteriaFeedback] =
    useState<EvaluativeCriteriaFeedback | null>(null);
  const [criteriaFeedbackLoading, setCriteriaFeedbackLoading] = useState(false);
  const [userStakeholderMapping, setUserStakeholderMapping] = useState<
    { name: string; wants: string }[]
  >(() => Array.from({ length: 4 }, () => ({ name: "", wants: "" })));
  const [stakeholderMappingRevealed, setStakeholderMappingRevealed] =
    useState(false);

  const [outcomeIntuitionText, setOutcomeIntuitionText] = useState("");
  const [userProbabilities, setUserProbabilities] = useState<
    Record<string, Record<string, number>>
  >({});
  const [userPayoffs, setUserPayoffs] = useState<
    Record<string, Record<string, number>>
  >({});

  const [perspectiveText, setPerspectiveText] = useState<string | null>(null);

  useEffect(() => {
    void listRecentDomains(20).then(setDomainSuggestions);
  }, []);

  useEffect(() => {
    if (resumeId) return;
    const d = initialDomain?.trim();
    if (d) setDomain(d);
  }, [initialDomain, resumeId]);

  const setupDraft = useLocalDraftSync<{
    domain: string;
    setupMode: "generated" | "custom_scenario";
    entryMode: "suggested" | "manual";
    customScenarioText: string;
    evaluativeTaskType: EvaluativeTaskType;
  }>(
    step === 0 && !resumeId && !initialDomain && !initialSource ? "setup_evaluative" : null,
    step === 0 && !resumeId && !initialDomain && !initialSource,
    { domain, setupMode, entryMode, customScenarioText, evaluativeTaskType },
    (s) => {
      if (s.domain) setDomain(s.domain);
      if (s.setupMode) setSetupMode(s.setupMode);
      if (s.entryMode) setEntryMode(s.entryMode);
      if (s.customScenarioText) setCustomScenarioText(s.customScenarioText);
      if (s.evaluativeTaskType) setEvaluativeTaskType(s.evaluativeTaskType);
    },
  );

  const criteriaJob = useAiJob<{ text?: string; saved?: { savedAt?: string } }>(
    exercise && step > 0 && exercise.variant !== "uncertainty" && !criteriaFeedback
      ? `criteria_${exercise.id}`
      : null,
  );

  useEffect(() => {
    if (!criteriaJob.isDone || criteriaFeedback || !exercise || exercise.variant === "uncertainty") return;
    const text = criteriaJob.job?.result?.text;
    if (!text) return;
    const fb: EvaluativeCriteriaFeedback = {
      text,
      generatedAt: criteriaJob.job?.result?.saved?.savedAt ?? new Date().toISOString(),
    };
    setCriteriaPhase("compare");
    setCriteriaFeedback(fb);
    setExercise((prev) => (prev ? { ...prev, criteriaFeedback: fb } : prev));
    void criteriaJob.clearJob();
  }, [criteriaJob.isDone]); // eslint-disable-line react-hooks/exhaustive-deps

  const autosave =
    !exercise || step === 0 || step === 7
      ? null
      : () => {
          const cleanedCriteria =
            exercise.variant !== "uncertainty"
              ? userProposedCriteria
                  .map((c) => ({ name: c.name.trim(), rationale: c.rationale.trim() }))
                  .filter((c) => c.name || c.rationale)
              : undefined;
          const patch: Record<string, unknown> =
            exercise.variant === "matrix"
              ? {
                  placements,
                  ...(cleanedCriteria?.length ? { userProposedCriteria: cleanedCriteria } : {}),
                  currentStep: step,
                }
              : exercise.variant === "uncertainty"
                ? {
                    userProbabilities,
                    userPayoffs,
                    outcomeIntuitionText,
                    currentStep: step,
                  }
                : {
                    criterionWeights,
                    scores,
                    ...(cleanedCriteria?.length ? { userProposedCriteria: cleanedCriteria } : {}),
                    ...(isGeopoliticsEvaluativeExercise(exercise)
                      ? {
                          userStakeholderMapping: userStakeholderMapping
                            .map((e) => ({ name: e.name.trim(), wants: e.wants.trim() }))
                            .filter((e) => e.name || e.wants),
                          stakeholderMappingRevealed,
                        }
                      : {}),
                    currentStep: step,
                  };
          void patchExercise(exercise.id, patch);
        };
  useDebouncedSave(pendingSave, autosave, 2000, [
    placements,
    scores,
    criterionWeights,
    userProposedCriteria,
    userStakeholderMapping,
    stakeholderMappingRevealed,
    userProbabilities,
    userPayoffs,
    outcomeIntuitionText,
    step,
  ]);

  const {
    startGenerate,
    autoGenerateTriggered,
    autoGenerateReady,
    setAutoGenerateReady,
    handoffRead,
    regenerate,
  } = useEvaluativeSetup({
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
    setupMode,
    setSetupMode,
    evaluativeTaskType,
    setEntryMode,
    customScenarioText,
    setCustomScenarioText,
    placements,
    setPlacements,
    setCriterionWeights,
    setScores,
    setUserProposedCriteria,
    setCriteriaPhase,
    setCriteriaFeedback,
    setCriteriaFeedbackLoading,
    setUserStakeholderMapping,
    setStakeholderMappingRevealed,
    setOutcomeIntuitionText,
    setUserProbabilities,
    setUserPayoffs,
    setPerspectiveText,
    setupDraft,
  });

  const {
    mergedMatrixExercise,
    mergedScoringExercise,
    matrixReady,
    mergedUncertaintyExercise,
    uncertaintyReady,
    submitPerspective,
    weightedRowTotal,
    finishExercise,
    scoringBreakdown,
    perspectiveHighlightTerms,
  } = useEvaluativeWork({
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
    placements,
    criterionWeights,
    scores,
    userProposedCriteria,
    criteriaPhase,
    criteriaFeedback,
    setCriteriaFeedback,
    criteriaFeedbackLoading,
    setCriteriaFeedbackLoading,
    criteriaJob,
    userStakeholderMapping,
    stakeholderMappingRevealed,
    outcomeIntuitionText,
    userProbabilities,
    userPayoffs,
    perspectiveText,
    setPerspectiveText,
  });

  const isGeoExercise = exercise
    ? isGeopoliticsEvaluativeExercise(exercise)
    : false;
  const evaluativeFeedback =
    perspectiveStructured ?? exercise?.aiPerspectiveStructured ?? null;
  // Older rows have no level: they had the criteria list (Standard).
  // Geopolitics rows made before levels ran at Expert.
  const exerciseLevel: PracticeLevel = exercise
    ? (exercise.level ?? (isGeoExercise ? "expert" : "standard"))
    : level;
  const exLevel = EVALUATIVE_LEVELS[exerciseLevel];
  // Internal steps 1-2 are the two parts of the work; 4 is AI feedback, 7 saved.
  const partLabels =
    exercise?.variant === "uncertainty"
      ? EVALUATIVE_UNCERTAINTY_STEP_LABELS
      : isGeoExercise
        ? GEOPOLITICS_EVALUATIVE_STEP_LABELS
        : EVALUATIVE_EXERCISE_STEP_LABELS;
  const phase = practicePhase(step, FEEDBACK_STEP);
  const partLabel =
    phase === 1 ? `Part ${step} of 2 · ${partLabels[step]}` : undefined;

  return {
    domain,
    setDomain,
    setupMode,
    setSetupMode,
    evaluativeTaskType,
    setEvaluativeTaskType,
    entryMode,
    setEntryMode,
    customScenarioText,
    setCustomScenarioText,
    domainSuggestions,
    setDomainSuggestions,
    placements,
    setPlacements,
    criterionWeights,
    setCriterionWeights,
    scores,
    setScores,
    userProposedCriteria,
    setUserProposedCriteria,
    criteriaPhase,
    setCriteriaPhase,
    criteriaFeedback,
    setCriteriaFeedback,
    criteriaFeedbackLoading,
    setCriteriaFeedbackLoading,
    userStakeholderMapping,
    setUserStakeholderMapping,
    stakeholderMappingRevealed,
    setStakeholderMappingRevealed,
    outcomeIntuitionText,
    setOutcomeIntuitionText,
    userProbabilities,
    setUserProbabilities,
    userPayoffs,
    setUserPayoffs,
    perspectiveText,
    setPerspectiveText,
    autoGenerateReady,
    setAutoGenerateReady,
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
    chooseLevel,
    autosave,
    startGenerate,
    autoGenerateTriggered,
    handoffRead,
    regenerate,
    mergedMatrixExercise,
    mergedScoringExercise,
    matrixReady,
    mergedUncertaintyExercise,
    uncertaintyReady,
    submitPerspective,
    weightedRowTotal,
    finishExercise,
    scoringBreakdown,
    perspectiveHighlightTerms,
    isGeoExercise,
    evaluativeFeedback,
    exerciseLevel,
    exLevel,
    partLabels,
    phase,
    partLabel,
  };
}

export type EvaluativeFlowState = ReturnType<typeof useEvaluativeFlow>;
