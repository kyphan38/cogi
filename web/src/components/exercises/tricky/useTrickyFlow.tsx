"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { practicePhase } from "@/components/shared/ExerciseShell";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { patchExerciseUserFields, putExercise } from "@/lib/db/exercises";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import { rememberExerciseInUrl } from "@/lib/nav/exercise-url";
import { getLanguageLevelForRequest, getPracticeLevel, getUserContext } from "@/lib/db/settings";
import { getGenerationContext } from "@/lib/db/generation-context";
import { isTrickyExercise, type TrickyExerciseRow } from "@/lib/types/exercise";
import type { TrickyExercisePayload } from "@/lib/ai/validators/tricky";
import { useDebouncedSave, useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { takeScenarioText } from "@/lib/topics/scenario-handoff";
import { TRICKY_ASKERS, TRICKY_LEVELS, type TrickyContext } from "@/lib/exercise/tricky-levels";
import { scoreTrickyChoices, type TrickyResult } from "@/lib/exercise/tricky-score";
import { shuffledOrder } from "@/lib/exercise/guided-candidates";
import type { PracticeLevel } from "@/lib/exercise/levels";
import { FlowStep, FEEDBACK_STEP, PART_LABELS } from "@/components/exercises/tricky/shared";

/** A written answer shorter than this is not an answer yet. */
const MIN_ANSWER_CHARS = 15;

/** State, effects and actions of the Tricky questions flow; the steps only render. */
export function useTrickyFlow({
  resumeId,
  initialDomain,
}: {
  resumeId?: string;
  initialDomain?: string;
} = {}) {
  const flow = useExerciseFlow<TrickyExerciseRow, FlowStep>({
    type: "tricky",
    resumeId,
    isRow: isTrickyExercise,
    onResume: (row) => setStep(row.result ? FEEDBACK_STEP : 1),
    // Loaded below: a handed-over situation can change the level.
    loadLevel: false,
  });
  const {
    step,
    setStep,
    level,
    setLevel,
    exercise,
    setExercise,
    error,
    setError,
    loading,
    setLoading,
    confidence,
    pendingSave,
    createJobResult,
    createJobRunId,
    clearCreateJob,
    oneAtATime,
  } = flow;
  const [asker, setAsker] = useState(initialDomain?.trim() || TRICKY_ASKERS[0]);
  const [context, setContext] = useState<TrickyContext>("vietnam");
  const [source, setSource] = useState<"generated" | "custom_scenario">("generated");
  const [ownSituation, setOwnSituation] = useState("");
  const [needsSupport, setNeedsSupport] = useState(false);

  const setupDraft = useLocalDraftSync<{
    asker: string;
    context: TrickyContext;
    source: "generated" | "custom_scenario";
    ownSituation: string;
  }>(
    step === 0 && !resumeId ? "setup_tricky" : null,
    step === 0 && !resumeId,
    { asker, context, source, ownSituation },
    (s) => {
      if (s.asker) setAsker(s.asker);
      if (s.context) setContext(s.context);
      if (s.source) setSource(s.source);
      if (s.ownSituation) setOwnSituation(s.ownSituation);
    },
  );

  const handedScenario = useRef<string | null | undefined>(undefined);
  const setupLevel = TRICKY_LEVELS[level];
  const cfg = exercise ? TRICKY_LEVELS[exercise.level] : setupLevel;

  useEffect(() => {
    // Read once: in dev, React runs this effect twice and the text is cleared on read.
    if (handedScenario.current === undefined) handedScenario.current = resumeId ? null : takeScenarioText();
    const handed = handedScenario.current;
    void getPracticeLevel("tricky").then((saved) => {
      if (!handed) {
        setLevel(saved);
        return;
      }
      setLevel(TRICKY_LEVELS[saved].ownSituation ? saved : "standard");
      setSource("custom_scenario");
      setOwnSituation(handed);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (patch: Partial<TrickyExerciseRow>) => {
    setExercise((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const autosaveRow = step === 1 ? exercise : null;
  useDebouncedSave(pendingSave, autosaveRow ? () => void patchExerciseUserFields(autosaveRow) : null, 1000, [exercise, step]);

  const openCreatedRow = async (data: TrickyExercisePayload) => {
    const row: TrickyExerciseRow = {
      id: crypto.randomUUID(),
      type: "tricky",
      domain: asker.trim() || TRICKY_ASKERS[0],
      context,
      customScenario: source === "custom_scenario" ? ownSituation.trim() : undefined,
      title: data.title,
      setting: data.setting,
      asker: data.asker,
      concepts: data.concepts,
      conceptChecks: data.conceptChecks,
      rounds: data.rounds,
      level,
      part: "learn",
      conceptAnswers: [],
      roundsDone: 0,
      picks: [],
      answers: [],
      confidenceBefore: null,
      aiPerspective: null,
      createdAt: new Date().toISOString(),
      completedAt: null,
      currentStep: 1,
    };
    await putExercise(row);
    setupDraft.clear();
    void clearCreateJob();
    rememberExerciseInUrl(row);
    setExercise(row);
    setStep(1);
  };

  const openedCreateRunRef = useRef<string | null>(null);

  useEffect(() => {
    const data = createJobResult?.data as TrickyExercisePayload | undefined;
    if (!data || step !== 0 || exercise) return;
    if (createJobRunId && openedCreateRunRef.current === createJobRunId) return;
    openedCreateRunRef.current = createJobRunId;
    void openCreatedRow(data);
  }, [createJobResult, createJobRunId]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseLevel = (next: PracticeLevel) => {
    flow.chooseLevel(next);
    if (!TRICKY_LEVELS[next].ownSituation) setSource("generated");
  };

  const generateNow = async () => {
    setError(null);
    setNeedsSupport(false);
    if (source === "custom_scenario" && ownSituation.trim().length < 40) {
      setError("Describe the moment in a few sentences (at least 40 characters).");
      return;
    }
    if (!asker.trim()) {
      setError("Pick who asks.");
      return;
    }
    setLoading(true);
    try {
      const [userContext, languageLevel] = await Promise.all([getGenerationContext(), getLanguageLevelForRequest()]);
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobKey: "create_tricky",
          exerciseType: "tricky",
          domain: asker.trim(),
          context,
          level,
          mode: source,
          customScenario: source === "custom_scenario" ? ownSituation.trim() : undefined,
          userContext: userContext || undefined,
          languageLevel,
        }),
      });
      const json = await safeAiJson<
        { ok: true; data: TrickyExercisePayload } | { ok: false; error: string; safety?: "concern" }
      >(res);
      if (!json.ok) {
        if (json.safety === "concern") setNeedsSupport(true);
        else setError(json.error);
        return;
      }
      await openCreatedRow(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generate failed");
    } finally {
      setLoading(false);
    }
  };

  /** One AI call at a time: a double tap must not start a second one. */
  const generate = () => oneAtATime(generateNow);

  const roundsDone = exercise?.roundsDone ?? 0;
  const allAnswered = exercise != null && roundsDone >= exercise.rounds.length;
  const currentAnswer = exercise?.answers?.[roundsDone] ?? "";

  const pick = (oi: number) => {
    if (!exercise) return;
    const picks = [...(exercise.picks ?? [])];
    picks[roundsDone] = oi;
    save({ picks });
  };

  const writeAnswer = (text: string) => {
    if (!exercise) return;
    const answers = [...(exercise.answers ?? [])];
    answers[roundsDone] = text;
    save({ answers });
  };

  /** Lock the current round and show the next question. */
  const nextRound = () => {
    if (!exercise) return;
    setError(null);
    if (cfg.answerMode === "write" && currentAnswer.trim().length < MIN_ANSWER_CHARS) {
      setError("Write what you would say: one or two sentences.");
      return;
    }
    save({ roundsDone: roundsDone + 1 });
  };

  const getFeedback = async () => {
    if (!exercise) return;
    setError(null);
    setNeedsSupport(false);
    setLoading(true);
    pendingSave.flush();
    try {
      const row: TrickyExerciseRow = { ...exercise, confidenceBefore: confidence };
      let result: TrickyResult;
      if (cfg.answerMode === "choose") {
        result = scoreTrickyChoices(row.rounds, row.picks ?? []);
      } else {
        const userContext = await getUserContext();
        const res = await aiFetch("/api/ai/perspective", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "tricky",
            exerciseId: row.id,
            nextStep: FEEDBACK_STEP,
            exercise: row,
            userContext: userContext || undefined,
          }),
        });
        const json = await safeAiJson<
          { ok: true; result: TrickyResult } | { ok: false; error: string; safety?: "concern" }
        >(res);
        if (!json.ok) {
          if (json.safety === "concern") setNeedsSupport(true);
          else setError(json.error);
          return;
        }
        result = json.result;
      }
      const next: TrickyExerciseRow = {
        ...row,
        result,
        aiPerspective: result.overall ?? `Score ${Math.round(result.score * 100)}%`,
        currentStep: FEEDBACK_STEP,
      };
      await putExercise(next);
      setExercise(next);
      setStep(FEEDBACK_STEP);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Feedback failed");
    } finally {
      setLoading(false);
    }
  };

  const finish = async () => {
    if (exercise) await flow.finish(exercise);
  };

  const optionOrders = useMemo(
    () => (exercise ? exercise.rounds.map((r, i) => shuffledOrder(r.options.length, `${exercise.id}-round-${i}`)) : []),
    [exercise],
  );

  const phase = practicePhase(step, FEEDBACK_STEP);
  const part = exercise?.part ?? "learn";
  const partLabel = phase === 1 ? PART_LABELS[part] : undefined;

  return {
    ...flow,
    asker,
    setAsker,
    context,
    setContext,
    source,
    setSource,
    ownSituation,
    setOwnSituation,
    needsSupport,
    setupLevel,
    cfg,
    save,
    chooseLevel,
    generate,
    roundsDone,
    allAnswered,
    currentAnswer,
    pick,
    writeAnswer,
    nextRound,
    getFeedback,
    finish,
    optionOrders,
    phase,
    part,
    partLabel,
    step,
    exercise,
    error,
    loading,
    level,
  };
}

export type TrickyFlowState = ReturnType<typeof useTrickyFlow>;
