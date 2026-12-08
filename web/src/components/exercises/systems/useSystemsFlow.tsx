"use client";

import { useEffect, useState } from "react";
import {
  practicePhase,
  GEOPOLITICS_SYSTEMS_STEP_LABELS,
  SYSTEMS_EXERCISE_STEP_LABELS,
  SYSTEMS_RESILIENCE_STEP_LABELS,
} from "@/components/shared/ExerciseShell";
import { SYSTEMS_LEVELS } from "@/lib/exercise/systems-levels";
import { type PracticeLevel } from "@/lib/exercise/levels";
import type {
  SystemsExerciseRow,
  SystemsLookAhead,
  SystemsNodeImpact,
  SystemsTaskType,
  SystemsUserEdge,
} from "@/lib/types/exercise";
import {
  useDebouncedSave,
  useExerciseFlow,
} from "@/components/exercises/flow/useExerciseFlow";
import { listRecentDomains, patchExercise } from "@/lib/db/exercises";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import { isSystemsExercise } from "@/lib/types/exercise";
import {
  EMPTY_LOOK_AHEAD,
  FlowStep,
  isGeopoliticsSystemsExercise,
  isResilienceSystemsExercise,
  systemsVariantSteps,
  systemsResumeStep,
} from "@/components/exercises/systems/shared";
import { useSystemsSetup } from "@/components/exercises/systems/useSystemsSetup";
import { useSystemsWork } from "@/components/exercises/systems/useSystemsWork";

/** State, effects and actions of the Systems flow; the steps only render. */
export function useSystemsFlow({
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
  const [entryMode, setEntryMode] = useState<"suggested" | "manual">(
    initialDomain ? "manual" : "suggested",
  );
  const [customScenarioText, setCustomScenarioText] = useState("");
  const [domainSuggestions, setDomainSuggestions] = useState<string[]>([]);

  const [systemsTaskType, setSystemsTaskType] =
    useState<SystemsTaskType>("auto");
  const flow = useExerciseFlow<SystemsExerciseRow, FlowStep>({
    type: "systems",
    resumeId,
    isRow: isSystemsExercise,
    onResume: (row) => {
      setUserEdges(row.userEdges ?? []);
      setNodeImpact(row.nodeImpact ?? {});
      setImpactVia(row.impactVia ?? {});
      setUserCriticalityRanking(row.userCriticalityRanking ?? {});
      setSecondNodeImpact(row.secondNodeImpact ?? {});
      if (row.userProposedComponents && row.userProposedComponents.length > 0) {
        setUserProposedComponents(row.userProposedComponents);
        setDecomposePhase("compare");
      }
      if (row.aiPerspective) setPerspectiveText(row.aiPerspective);
      setUserPerspectiveBNotes(row.userPerspectiveBNotes ?? "");
      setLookAhead(row.lookAhead ?? EMPTY_LOOK_AHEAD);
      setLifeExample(row.lifeExample ?? "");
      setStep(systemsResumeStep(row));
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

  const [userEdges, setUserEdges] = useState<SystemsUserEdge[]>([]);
  const [nodeImpact, setNodeImpact] = useState<
    Record<string, SystemsNodeImpact>
  >({});
  /** Indirect node -> the node the shock comes through (PLAN-learning.md L4). */
  const [impactVia, setImpactVia] = useState<Record<string, string>>({});
  const [userCriticalityRanking, setUserCriticalityRanking] = useState<
    Record<string, number>
  >({});
  const [secondNodeImpact, setSecondNodeImpact] = useState<
    Record<string, SystemsNodeImpact>
  >({});
  const [userProposedComponents, setUserProposedComponents] = useState<
    string[]
  >([]);
  const [decomposePhase, setDecomposePhase] = useState<"input" | "compare">(
    "input",
  );

  const [perspectiveText, setPerspectiveText] = useState<string | null>(null);

  const [lookAhead, setLookAhead] =
    useState<SystemsLookAhead>(EMPTY_LOOK_AHEAD);
  const [lifeExample, setLifeExample] = useState("");
  const [userPerspectiveBNotes, setUserPerspectiveBNotes] = useState("");

  useEffect(() => {
    void listRecentDomains(20).then(setDomainSuggestions);
  }, []);

  const chooseLevel = (next: PracticeLevel) => {
    flow.chooseLevel(next);
    // Task types the new level does not offer fall back to auto.
    if (!SYSTEMS_LEVELS[next].taskTypes.includes(systemsTaskType))
      setSystemsTaskType("auto");
  };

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
    systemsTaskType: SystemsTaskType;
  }>(
    step === 0 && !resumeId && !initialDomain && !initialSource ? "setup_systems" : null,
    step === 0 && !resumeId && !initialDomain && !initialSource,
    { domain, setupMode, entryMode, customScenarioText, systemsTaskType },
    (s) => {
      if (s.domain) setDomain(s.domain);
      if (s.setupMode) setSetupMode(s.setupMode);
      if (s.entryMode) setEntryMode(s.entryMode);
      if (s.customScenarioText) setCustomScenarioText(s.customScenarioText);
      if (s.systemsTaskType) setSystemsTaskType(s.systemsTaskType);
    },
  );

  const autosave =
    !exercise || step === 0 || step === systemsVariantSteps(exercise).doneStep
      ? null
      : () => {
          void patchExercise(exercise.id, {
            userEdges,
            nodeImpact,
            impactVia,
            secondNodeImpact,
            userCriticalityRanking,
            ...(userProposedComponents.length > 0 ? { userProposedComponents } : {}),
            lookAhead,
            userPerspectiveBNotes,
            lifeExample,
            currentStep: step,
          });
        };
  useDebouncedSave(pendingSave, autosave, 2000, [
    userEdges,
    nodeImpact,
    impactVia,
    secondNodeImpact,
    userCriticalityRanking,
    userProposedComponents,
    lookAhead,
    userPerspectiveBNotes,
    lifeExample,
    step,
  ]);

  const {
    startGenerate,
    autoGenerateTriggered,
    autoGenerateReady,
    setAutoGenerateReady,
    handoffRead,
    regenerate,
  } = useSystemsSetup({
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
    setEntryMode,
    customScenarioText,
    setCustomScenarioText,
    systemsTaskType,
    userEdges,
    setUserEdges,
    setNodeImpact,
    setImpactVia,
    setUserCriticalityRanking,
    setSecondNodeImpact,
    setUserProposedComponents,
    setDecomposePhase,
    setPerspectiveText,
    setLookAhead,
    setLifeExample,
    setUserPerspectiveBNotes,
    setupDraft,
  });

  const {
    linkTypes,
    nodeLabel,
    setEdgeType,
    fetchSystemsPerspective,
    finishShockStep,
    finishCascadeStep,
    submitSwapAndPerspective,
    finishExercise,
  } = useSystemsWork({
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
    userEdges,
    setUserEdges,
    nodeImpact,
    impactVia,
    userCriticalityRanking,
    secondNodeImpact,
    perspectiveText,
    setPerspectiveText,
    lookAhead,
    lifeExample,
    userPerspectiveBNotes,
  });

  const isGeoExercise = exercise
    ? isGeopoliticsSystemsExercise(exercise)
    : false;
  const isResilienceExercise = exercise
    ? isResilienceSystemsExercise(exercise)
    : false;
  const {
    criticalityStep,
    confidenceStep,
    shockStep,
    cascadeStep,
    perspectiveStep,
    doneStep,
  } = systemsVariantSteps(exercise);
  const variantLabels: readonly string[] = isResilienceExercise
    ? SYSTEMS_RESILIENCE_STEP_LABELS
    : isGeoExercise
      ? GEOPOLITICS_SYSTEMS_STEP_LABELS
      : SYSTEMS_EXERCISE_STEP_LABELS;
  // Work parts are the steps between setup and AI feedback, minus the old confidence step.
  // Guided geopolitics skips the perspective swap (step 5).
  const skipSwap = isGeoExercise && exercise?.level === "guided";
  const workParts = variantLabels
    .slice(1, perspectiveStep)
    .filter((_, i) => i + 1 !== confidenceStep && !(skipSwap && i + 1 === 5));
  const phase = practicePhase(step, perspectiveStep);
  const partIndex = workParts.indexOf(variantLabels[step]);
  const partLabel =
    phase === 1 && partIndex >= 0
      ? `Part ${partIndex + 1} of ${workParts.length} · ${workParts[partIndex]}`
      : undefined;
  const systemsFeedback =
    perspectiveStructured ?? exercise?.aiPerspectiveStructured ?? null;
  // Older rows have no level: they had the component list and no other hints (Standard).
  // Geopolitics rows made before levels ran at Expert.
  const exerciseLevel: PracticeLevel = exercise
    ? (exercise.level ?? (isGeoExercise ? "expert" : "standard"))
    : level;
  const exLevel = SYSTEMS_LEVELS[exerciseLevel];

  return {
    domain,
    setDomain,
    setupMode,
    setSetupMode,
    entryMode,
    setEntryMode,
    customScenarioText,
    setCustomScenarioText,
    domainSuggestions,
    setDomainSuggestions,
    systemsTaskType,
    setSystemsTaskType,
    userEdges,
    setUserEdges,
    nodeImpact,
    setNodeImpact,
    impactVia,
    setImpactVia,
    userCriticalityRanking,
    setUserCriticalityRanking,
    secondNodeImpact,
    setSecondNodeImpact,
    userProposedComponents,
    setUserProposedComponents,
    decomposePhase,
    setDecomposePhase,
    perspectiveText,
    setPerspectiveText,
    lookAhead,
    setLookAhead,
    lifeExample,
    setLifeExample,
    userPerspectiveBNotes,
    setUserPerspectiveBNotes,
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
    criticalityStep,
    confidenceStep,
    shockStep,
    cascadeStep,
    perspectiveStep,
    doneStep,
    flow,
    chooseLevel,
    autosave,
    startGenerate,
    autoGenerateTriggered,
    handoffRead,
    regenerate,
    linkTypes,
    nodeLabel,
    setEdgeType,
    fetchSystemsPerspective,
    finishShockStep,
    finishCascadeStep,
    submitSwapAndPerspective,
    finishExercise,
    isGeoExercise,
    isResilienceExercise,
    variantLabels,
    skipSwap,
    workParts,
    phase,
    partIndex,
    partLabel,
    systemsFeedback,
    exerciseLevel,
    exLevel,
  };
}

export type SystemsFlowState = ReturnType<typeof useSystemsFlow>;
