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
  AnalyticalExerciseRow,
  UserHighlight,
} from "@/lib/types/exercise";
import type { AnalyticalExercise } from "@/lib/ai/validators/common";
import { getLanguageLevelForRequest } from "@/lib/db/settings";
import { getGenerationContext, trackStepFromUrl } from "@/lib/db/generation-context";
import { putExercise } from "@/lib/db/exercises";
import { rememberExerciseInUrl } from "@/lib/nav/exercise-url";
import type { useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { takeScenarioHandoff } from "@/lib/topics/scenario-handoff";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { sanitizeRealDataText } from "@/lib/text/sanitizeRealData";
import { sanitizeUserPasteOrClipboard } from "@/lib/text/sanitizeRealDataBrowser";
import { resolveDomainAndScenario } from "@/lib/ai/prompts/scenario-steering";
import { isGeopoliticsAnalyticalDomain } from "@/lib/exercise/geopolitics-domains";
import { type PracticeLevel } from "@/lib/exercise/levels";
import { type FlowStep } from "@/components/exercises/analytical/shared";

type Flow = ReturnType<typeof useExerciseFlow<AnalyticalExerciseRow, FlowStep>>;

export type AnalyticalSetupInput = Pick<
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
  highlights: UserHighlight[];
  setHighlights: Dispatch<SetStateAction<UserHighlight[]>>;
  setPerspectiveText: Dispatch<SetStateAction<string | null>>;
  setUserPerspectiveGuess: Dispatch<SetStateAction<string>>;
  setMissingActorGuess1: Dispatch<SetStateAction<string>>;
  setMissingActorGuess2: Dispatch<SetStateAction<string>>;
  mode: "generated" | "real_data" | "custom_scenario";
  setMode: Dispatch<
    SetStateAction<"generated" | "real_data" | "custom_scenario">
  >;
  setEntryMode: Dispatch<SetStateAction<"suggested" | "manual">>;
  customScenarioText: string;
  setCustomScenarioText: Dispatch<SetStateAction<string>>;
  realText: string;
  setRealText: Dispatch<SetStateAction<string>>;
  setRealWordCount: Dispatch<SetStateAction<number>>;
  setPasteNotice: Dispatch<SetStateAction<string | null>>;
  setupDraft: { clear: () => void };
};

export function useAnalyticalSetup(s: AnalyticalSetupInput) {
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
  } = s;

  const openCreatedRow = useCallback(
    async (
      data: AnalyticalExercise,
      opts: {
        effectiveDomain: string;
        effectiveMode: "generated" | "real_data" | "custom_scenario";
        customScenarioBody?: string;
        sanitizedUserText?: string;
        isGeopolitics: boolean;
        exerciseLevel: PracticeLevel;
      },
    ) => {
      const id = crypto.randomUUID();
      const row: AnalyticalExerciseRow = {
        id,
        type: "analytical",
        domain: opts.effectiveDomain,
        customScenario: opts.customScenarioBody,
        source: opts.effectiveMode === "real_data" ? "real_data" : "ai",
        title: data.title,
        passage: data.passage,
        originalUserText:
          opts.effectiveMode === "real_data" ? (opts.sanitizedUserText ?? null) : null,
        isSoundReasoning: data.isSoundReasoning === true,
        isGeopolitics: opts.isGeopolitics,
        hiddenPerspective: data.hiddenPerspective,
        missingActors: data.missingActors,
        concepts: data.concepts,
        conceptChecks: data.conceptChecks,
        conceptAnswers: [],
        learnDone: !data.concepts?.length,
        perspectiveOptions: data.perspectiveOptions,
        perspectiveChoice: null,
        actorCandidates: data.actorCandidates,
        actorChoices: [],
        lensQuestions: data.lensQuestions,
        lensAnswers: {},
        lensText: {},
        embeddedIssues: data.embeddedIssues,
        validPoints: data.validPoints,
        userHighlights: [],
        level: opts.exerciseLevel,
        mainClaimQuiz: data.mainClaimQuiz,
        mainClaimAnswer: null,
        guidedIndex: 0,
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
      setHighlights([]);
      setPerspectiveText(null);
      setPerspectiveStructured(null);
      setTakeaway("");
      setUsePlan("");
      setUserPerspectiveGuess("");
      setMissingActorGuess1("");
      setMissingActorGuess2("");
      setStep(1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const openedCreateRunRef = useRef<string | null>(null);

  useEffect(() => {
    const data = createJobResult?.data as AnalyticalExercise | undefined;
    if (!data || step !== 0 || exercise) return;
    if (createJobRunId && openedCreateRunRef.current === createJobRunId) return;
    openedCreateRunRef.current = createJobRunId;
    const effectiveDomain = domain.trim() || "General";
    void openCreatedRow(data, {
      effectiveDomain,
      effectiveMode: mode,
      customScenarioBody: mode === "custom_scenario" ? customScenarioText.trim() || undefined : undefined,
      sanitizedUserText: mode === "real_data" ? sanitizeRealDataText(realText).text : undefined,
      isGeopolitics: isGeopoliticsAnalyticalDomain(effectiveDomain),
      exerciseLevel: level,
    });
  }, [createJobResult, createJobRunId]); // eslint-disable-line react-hooks/exhaustive-deps

  const generateNow = useCallback(
    async (
      domainOverride?: string,
      modeOverride?: "generated" | "real_data" | "custom_scenario",
    ) => {
      setError(null);
      setPasteNotice(null);
      const domainInput = domainOverride ?? domain;
      const effectiveMode = modeOverride ?? mode;

      let effectiveDomain: string;
      let customScenarioBody: string | undefined;

      if (effectiveMode === "custom_scenario") {
        const r = resolveDomainAndScenario({
          mode: "custom_scenario",
          domain: domainInput,
          customScenario: customScenarioText,
        });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        effectiveDomain = r.effectiveDomain;
        customScenarioBody = r.customScenarioOut;
      } else {
        const d = domainInput.trim();
        if (!d) {
          setError("Enter a domain.");
          return;
        }
        effectiveDomain = d;
      }

      let sanitizedUserText: string | undefined;
      if (effectiveMode === "real_data") {
        const trimmed = realText.trim();
        if (!trimmed) {
          setError("Paste your text before generating an exercise.");
          return;
        }
        const client = sanitizeUserPasteOrClipboard(realText);
        if (client.htmlRejected) {
          setError(
            "That paste looked like unsafe HTML (script, iframe, or embed). Paste plain text only.",
          );
          return;
        }
        if (client.wordCount > 2000) {
          setError(
            "Your text is too long. Please paste only the most relevant section. (Max 2,000 words after sanitization.)",
          );
          return;
        }
        sanitizedUserText = client.text;
        setRealText(client.text);
        setRealWordCount(client.wordCount);
      }
      setLoading(true);
      try {
        const userContext = await getGenerationContext();
        const userTextForReal =
          effectiveMode === "real_data" ? sanitizedUserText : undefined;
        const languageLevel = await getLanguageLevelForRequest();
        // Geopolitics passages have their own level settings (PLAN-geopolitics.md G1.1).
        const isGeopolitics = isGeopoliticsAnalyticalDomain(effectiveDomain);
        const exerciseLevel: PracticeLevel = level;
        const res = await aiFetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobKey: "create_analytical",
            domain: effectiveDomain,
            userContext: userContext || undefined,
            exerciseType: "analytical",
            mode: effectiveMode,
            userText:
              effectiveMode === "real_data" ? userTextForReal : undefined,
            customScenario: customScenarioBody,
            languageLevel,
            level: exerciseLevel,
          }),
        });
        const json = await safeAiJson<
          { ok: true; data: AnalyticalExercise } | { ok: false; error: string }
        >(res);
        if (!json.ok) {
          setError(json.error);
          return;
        }
        await openCreatedRow(json.data, {
          effectiveDomain,
          effectiveMode,
          customScenarioBody,
          sanitizedUserText,
          isGeopolitics,
          exerciseLevel,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Generate failed");
      } finally {
        setLoading(false);
      }
      // The setters come from useExerciseFlow and never change.
    },
    [
      domain,
      mode,
      realText,
      customScenarioText,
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
        setMode("custom_scenario");
        setCustomScenarioText(data.customScenarioText);
      } else if (data?.source === "real_data" && data.realDataText) {
        setMode("real_data");
        setRealText(data.realDataText);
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
    if (highlights.length > 0) {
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
