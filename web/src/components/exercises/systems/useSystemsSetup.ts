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
  SystemsExerciseRow,
  SystemsLookAhead,
  SystemsNodeImpact,
  SystemsTaskType,
  SystemsUserEdge,
} from "@/lib/types/exercise";
import {
  isGeopoliticsSystemsPayload,
  isResilienceSystemsPayload,
  type GeopoliticsSystemsExercisePayload,
  type SystemsExercisePayload,
  type SystemsResilienceExercisePayload,
} from "@/lib/ai/validators/systems";
import { isGeopoliticsAnalyticalDomain } from "@/lib/exercise/geopolitics-domains";
import { getLanguageLevelForRequest } from "@/lib/db/settings";
import { getGenerationContext, trackStepFromUrl } from "@/lib/db/generation-context";
import type { useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { takeScenarioHandoff } from "@/lib/topics/scenario-handoff";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { putExercise } from "@/lib/db/exercises";
import { rememberExerciseInUrl } from "@/lib/nav/exercise-url";
import { resolveDomainAndScenario } from "@/lib/ai/prompts/scenario-steering";
import {
  EMPTY_LOOK_AHEAD,
  type FlowStep,
  emptyImpact,
} from "@/components/exercises/systems/shared";

type Flow = ReturnType<typeof useExerciseFlow<SystemsExerciseRow, FlowStep>>;

export type SystemsSetupInput = Pick<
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
  setEntryMode: Dispatch<SetStateAction<"suggested" | "manual">>;
  customScenarioText: string;
  setCustomScenarioText: Dispatch<SetStateAction<string>>;
  systemsTaskType: SystemsTaskType;
  userEdges: SystemsUserEdge[];
  setUserEdges: Dispatch<SetStateAction<SystemsUserEdge[]>>;
  setNodeImpact: Dispatch<SetStateAction<Record<string, SystemsNodeImpact>>>;
  setImpactVia: Dispatch<SetStateAction<Record<string, string>>>;
  setUserCriticalityRanking: Dispatch<SetStateAction<Record<string, number>>>;
  setSecondNodeImpact: Dispatch<
    SetStateAction<Record<string, SystemsNodeImpact>>
  >;
  setUserProposedComponents: Dispatch<SetStateAction<string[]>>;
  setDecomposePhase: Dispatch<SetStateAction<"input" | "compare">>;
  setPerspectiveText: Dispatch<SetStateAction<string | null>>;
  setLookAhead: Dispatch<SetStateAction<SystemsLookAhead>>;
  setLifeExample: Dispatch<SetStateAction<string>>;
  setUserPerspectiveBNotes: Dispatch<SetStateAction<string>>;
  setupDraft: { clear: () => void };
};

export function useSystemsSetup(s: SystemsSetupInput) {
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
  } = s;

  const openCreatedRow = useCallback(
    async (
      data:
        | SystemsExercisePayload
        | GeopoliticsSystemsExercisePayload
        | SystemsResilienceExercisePayload,
      d: string,
      customScenarioOut?: string,
    ) => {
      const resilienceData = isResilienceSystemsPayload(data) ? data : null;
      const isGeo =
        !resilienceData &&
        (isGeopoliticsSystemsPayload(data) ||
          isGeopoliticsAnalyticalDomain(d));
      const geoData = isGeopoliticsSystemsPayload(data)
        ? (data as GeopoliticsSystemsExercisePayload)
        : null;
      const id = crypto.randomUUID();
      const ids = data.nodes.map((n) => n.id);
      const row: SystemsExerciseRow = {
        id,
        type: "systems",
        domain: d,
        customScenario: customScenarioOut,
        title: data.title,
        scenario: data.scenario,
        nodes: data.nodes,
        intendedConnections: data.intendedConnections,
        shockEvent: data.shockEvent,
        archetype: data.archetype,
        componentCandidates: data.componentCandidates,
        isGeopolitics: isGeo,
        perspectiveAName: geoData?.perspectiveAName,
        perspectiveBName: geoData?.perspectiveBName,
        intendedConnectionsB: geoData?.intendedConnectionsB,
        shockEventB: geoData?.shockEventB,
        variantKind: resilienceData ? "resilience" : undefined,
        criticalityGroundTruth: resilienceData?.criticalityGroundTruth,
        secondShockEvent: resilienceData?.secondShockEvent,
        userProposedComponents: null,
        userEdges: [],
        nodeImpact: emptyImpact(ids),
        secondNodeImpact: resilienceData ? emptyImpact(ids) : undefined,
        userCriticalityRanking: resilienceData ? {} : undefined,
        level,
        confidenceBefore: null,
        aiPerspective: null,
        trackStepId: trackStepFromUrl(),
        createdAt: new Date().toISOString(),
        completedAt: null,
        currentStep: 1,
      };
      await putExercise(row);
      setupDraft.clear();
      void clearCreateJob();
      rememberExerciseInUrl(row);
      setExercise(row);
      setUserEdges([]);
      setNodeImpact(emptyImpact(ids));
      setImpactVia({});
      setUserCriticalityRanking({});
      setSecondNodeImpact(resilienceData ? emptyImpact(ids) : {});
      setUserProposedComponents([]);
      setDecomposePhase("input");
      setPerspectiveText(null);
      setPerspectiveStructured(null);
      setTakeaway("");
      setUsePlan("");
      setLookAhead(EMPTY_LOOK_AHEAD);
      setLifeExample("");
      setUserPerspectiveBNotes("");
      setStep(1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level],
  );

  const openedCreateRunRef = useRef<string | null>(null);

  useEffect(() => {
    const data = createJobResult?.data as
      | SystemsExercisePayload
      | GeopoliticsSystemsExercisePayload
      | SystemsResilienceExercisePayload
      | undefined;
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
            jobKey: "create_systems",
            domain: d,
            userContext: userContext || undefined,
            exerciseType: "systems",
            mode: effectiveSetupMode,
            customScenario: customScenarioOut,
            languageLevel,
            systemsTaskType,
          }),
        });
        const json = await safeAiJson<
          | {
              ok: true;
              data:
                | SystemsExercisePayload
                | GeopoliticsSystemsExercisePayload
                | SystemsResilienceExercisePayload;
            }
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
      systemsTaskType,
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
    if (userEdges.length > 0) {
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
