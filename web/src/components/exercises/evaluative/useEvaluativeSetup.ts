"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type {
  EvaluativeCriteriaFeedback,
  EvaluativeExerciseRow,
  EvaluativeQuadrant,
} from "@/lib/types/exercise";
import type {
  EvaluativeExercisePayload,
  EvaluativeTaskType,
} from "@/lib/ai/validators/evaluative";
import { getLanguageLevelForRequest } from "@/lib/db/settings";
import { getGenerationContext, trackStepFromUrl } from "@/lib/db/generation-context";
import { putExercise } from "@/lib/db/exercises";
import { rememberExerciseInUrl } from "@/lib/nav/exercise-url";
import type { useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { takeScenarioHandoff } from "@/lib/topics/scenario-handoff";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { resolveDomainAndScenario } from "@/lib/ai/prompts/scenario-steering";
import {
  type FlowStep,
  isGeopoliticsEvaluativeExercise,
  payloadToRow,
} from "@/components/exercises/evaluative/shared";

type Flow = ReturnType<typeof useExerciseFlow<EvaluativeExerciseRow, FlowStep>>;

export type EvaluativeSetupInput = Pick<
  Flow,
  | "step"
  | "setStep"
  | "level"
  | "exercise"
  | "setExercise"
  | "setError"
  | "setLoading"
  | "setPerspectiveStructured"
  | "setTakeaway"
  | "usePlan"
  | "setUsePlan"
  | "createJobResult"
  | "createJobRunId"
  | "clearCreateJob"
  | "oneAtATime"
> & {
  resumeId?: string;
  initialDomain?: string;
  autoGenerate?: boolean;
  domain: string;
  setupMode: "generated" | "custom_scenario";
  setSetupMode: Dispatch<SetStateAction<"generated" | "custom_scenario">>;
  evaluativeTaskType: EvaluativeTaskType;
  setEntryMode: Dispatch<SetStateAction<"suggested" | "manual">>;
  customScenarioText: string;
  setCustomScenarioText: Dispatch<SetStateAction<string>>;
  placements: Partial<Record<string, EvaluativeQuadrant>>;
  setPlacements: Dispatch<
    SetStateAction<Partial<Record<string, EvaluativeQuadrant>>>
  >;
  setCriterionWeights: Dispatch<SetStateAction<Record<string, number>>>;
  setScores: Dispatch<SetStateAction<Record<string, Record<string, number>>>>;
  setUserProposedCriteria: Dispatch<
    SetStateAction<{ name: string; rationale: string }[]>
  >;
  setCriteriaPhase: Dispatch<SetStateAction<"input" | "compare">>;
  setCriteriaFeedback: Dispatch<
    SetStateAction<EvaluativeCriteriaFeedback | null>
  >;
  setCriteriaFeedbackLoading: Dispatch<SetStateAction<boolean>>;
  setUserStakeholderMapping: Dispatch<
    SetStateAction<{ name: string; wants: string }[]>
  >;
  setStakeholderMappingRevealed: Dispatch<SetStateAction<boolean>>;
  setOutcomeIntuitionText: Dispatch<SetStateAction<string>>;
  setUserProbabilities: Dispatch<
    SetStateAction<Record<string, Record<string, number>>>
  >;
  setUserPayoffs: Dispatch<
    SetStateAction<Record<string, Record<string, number>>>
  >;
  setPerspectiveText: Dispatch<SetStateAction<string | null>>;
  setupDraft: { clear: () => void };
};

export function useEvaluativeSetup(s: EvaluativeSetupInput) {
  const {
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
  } = s;

  const openedCreateRunRef = useRef<string | null>(null);

  const openCreatedRow = useCallback(
    async (data: EvaluativeExercisePayload, d: string, customScenarioOut?: string) => {
      const id = crypto.randomUUID();
      const base = payloadToRow(id, d, data, customScenarioOut);
      const row: EvaluativeExerciseRow = {
        ...base,
        level,
        trackStepId: trackStepFromUrl(),
        currentStep: 1,
      };
      await putExercise(row);
      setupDraft.clear();
      void clearCreateJob();
      rememberExerciseInUrl(row);
      setExercise(row);
      if (row.variant === "matrix") {
        setPlacements({});
      } else if (row.variant === "uncertainty") {
        setUserProbabilities({});
        setUserPayoffs({});
        setOutcomeIntuitionText("");
      } else {
        const geo = isGeopoliticsEvaluativeExercise(row);
        const w: Record<string, number> = {};
        const s: Record<string, Record<string, number>> = {};
        for (const c of row.criteria) w[c.id] = geo ? 3 : c.suggestedWeight;
        for (const o of row.options) {
          if (geo) {
            s[o.id] = Object.fromEntries(row.criteria.map((c) => [c.id, 3]));
          } else {
            s[o.id] = { ...o.suggestedScores };
          }
        }
        setCriterionWeights(w);
        setScores(s);
      }
      setPerspectiveText(null);
      setPerspectiveStructured(null);
      setTakeaway("");
      setUsePlan("");
      setUserProposedCriteria(
        Array.from({ length: 4 }, () => ({ name: "", rationale: "" })),
      );
      setCriteriaPhase("input");
      setCriteriaFeedback(null);
      setCriteriaFeedbackLoading(false);
      setUserStakeholderMapping(
        Array.from({ length: 4 }, () => ({ name: "", wants: "" })),
      );
      setStakeholderMappingRevealed(false);
      setStep(1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level],
  );

  useEffect(() => {
    const data = createJobResult?.data as EvaluativeExercisePayload | undefined;
    if (!data || step !== 0 || exercise) return;
    if (createJobRunId && openedCreateRunRef.current === createJobRunId) return;
    openedCreateRunRef.current = createJobRunId;
    const resolved = resolveDomainAndScenario({
      mode: setupMode,
      domain,
      customScenario: customScenarioText,
    });
    const d = resolved.ok ? resolved.effectiveDomain : domain.trim() || "General";
    void openCreatedRow(data, d, resolved.ok ? resolved.customScenarioOut : undefined);
  }, [createJobResult, createJobRunId]); // eslint-disable-line react-hooks/exhaustive-deps

  const generateNow = useCallback(
    async (
      domainOverride?: string,
      modeOverride?: "generated" | "custom_scenario",
    ) => {
      setError(null);
      const effectiveSetupMode = modeOverride ?? setupMode;
      const resolved = resolveDomainAndScenario({
        mode: effectiveSetupMode,
        domain: domainOverride ?? domain,
        customScenario: customScenarioText,
      });
      if (!resolved.ok) {
        setError(resolved.error);
        return;
      }
      const { effectiveDomain: d, customScenarioOut } = resolved;
      setLoading(true);
      try {
        const userContext = await getGenerationContext();
        const languageLevel = await getLanguageLevelForRequest();
        const res = await aiFetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobKey: "create_evaluative",
            domain: d,
            userContext: userContext || undefined,
            exerciseType: "evaluative",
            mode: effectiveSetupMode,
            customScenario: customScenarioOut,
            languageLevel,
            evaluativeTaskType,
            level,
          }),
        });
        const json = await safeAiJson<
          | { ok: true; data: EvaluativeExercisePayload }
          | { ok: false; error: string }
        >(res);
        if (!json.ok) {
          setError(json.error);
          return;
        }
        await openCreatedRow(json.data, d, customScenarioOut);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Generate failed");
      } finally {
        setLoading(false);
      }
      // The setters come from useExerciseFlow and never change.
    },
    [
      domain,
      setupMode,
      customScenarioText,
      evaluativeTaskType,
      level,
      setError,
      setExercise,
      setLoading,
      setPerspectiveStructured,
      setStep,
      setTakeaway,
      usePlan,
      setUsePlan,
    ],
  );

  const startGenerate = useCallback(
    (...args: Parameters<typeof generateNow>) => oneAtATime(() => generateNow(...args)),
    [generateNow, oneAtATime],
  );

  const autoGenerateTriggered = useRef(false);
  const [autoGenerateReady, setAutoGenerateReady] = useState(false);
  /** A scenario handed over from the New exercise page; read once (dev runs effects twice). */
  const handoffRead = useRef(false);
  useEffect(() => {
    if (autoGenerateReady || resumeId) return;
    if (!handoffRead.current) {
      handoffRead.current = true;
      const data = takeScenarioHandoff();
      // Show the box that holds the handed-over text.
      if (data) setEntryMode("manual");
      if (data?.source === "custom_scenario" && data.customScenarioText) {
        setSetupMode("custom_scenario");
        setCustomScenarioText(data.customScenarioText);
      }
    }
    setAutoGenerateReady(true);
  }, [autoGenerateReady, resumeId]);

  useEffect(() => {
    if (
      autoGenerateTriggered.current ||
      !autoGenerate ||
      !autoGenerateReady ||
      resumeId
    )
      return;
    const d = initialDomain?.trim();
    if (!d) return;
    autoGenerateTriggered.current = true;
    void startGenerate();
  }, [autoGenerate, autoGenerateReady, initialDomain, resumeId, startGenerate]);

  const regenerate = () => {
    if (Object.keys(placements).length > 0) {
      const ok = window.confirm("Discard current work and regenerate?");
      if (!ok) return;
    }
    setError(null);
    void startGenerate();
  };

  return {
    startGenerate,
    autoGenerateTriggered,
    autoGenerateReady,
    setAutoGenerateReady,
    handoffRead,
    regenerate,
  };
}
