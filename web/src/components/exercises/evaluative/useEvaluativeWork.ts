"use client";

import { useEffect, useMemo, type Dispatch, type SetStateAction } from "react";
import { scoreEvaluative } from "@/lib/exercise/evaluative-score";
import type { EvaluativeCriteriaFeedback, EvaluativeExerciseRow, EvaluativeMatrixRow, EvaluativeQuadrant, EvaluativeScoringRow, EvaluativeUncertaintyRow } from "@/lib/types/exercise";
import { EVALUATIVE_UNCERTAINTY_PROBABILITY_EPSILON } from "@/lib/analytics/calibration-evaluative";
import type { useAiJob } from "@/lib/db/ai-jobs";
import { patchExercise, putExercise } from "@/lib/db/exercises";
import { getUserContext } from "@/lib/db/settings";
import type { useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { parsePerspectiveFetchJson } from "@/lib/ai/perspective-response";
import type { EvaluativeScoringCriterionBreakdown } from "@/lib/types/perspective";
import type { FlowStep } from "@/components/exercises/evaluative/shared";

type Flow = ReturnType<typeof useExerciseFlow<EvaluativeExerciseRow, FlowStep>>;

export type EvaluativeWorkInput = Pick<
  Flow,
  | "exercise" | "setExercise" | "setStep" | "setError" | "setLoading"
  | "confidence" | "perspectiveStructured" | "setPerspectiveStructured"
  | "finishing" | "pendingSave" | "advance" | "finish"
> & {
  placements: Partial<Record<string, EvaluativeQuadrant>>;
  criterionWeights: Record<string, number>;
  scores: Record<string, Record<string, number>>;
  userProposedCriteria: { name: string; rationale: string }[];
  criteriaPhase: "input" | "compare";
  criteriaFeedback: EvaluativeCriteriaFeedback | null;
  setCriteriaFeedback: Dispatch<SetStateAction<EvaluativeCriteriaFeedback | null>>;
  criteriaFeedbackLoading: boolean;
  setCriteriaFeedbackLoading: Dispatch<SetStateAction<boolean>>;
  criteriaJob: ReturnType<typeof useAiJob<{ text?: string; saved?: { savedAt?: string } }>>;
  userStakeholderMapping: { name: string; wants: string }[];
  stakeholderMappingRevealed: boolean;
  outcomeIntuitionText: string;
  userProbabilities: Record<string, Record<string, number>>;
  userPayoffs: Record<string, Record<string, number>>;
  perspectiveText: string | null;
  setPerspectiveText: Dispatch<SetStateAction<string | null>>;
};

export function useEvaluativeWork(s: EvaluativeWorkInput) {
  const {
    exercise, setExercise, setStep, setError, setLoading, confidence,
    perspectiveStructured, setPerspectiveStructured, finishing, pendingSave,
    advance, finish, placements, criterionWeights, scores, userProposedCriteria,
    criteriaPhase, criteriaFeedback, setCriteriaFeedback, criteriaFeedbackLoading,
    setCriteriaFeedbackLoading, criteriaJob, userStakeholderMapping,
    stakeholderMappingRevealed, outcomeIntuitionText, userProbabilities,
    userPayoffs, perspectiveText, setPerspectiveText,
  } = s;

  const mergedMatrixExercise = (): EvaluativeMatrixRow | null => {
    if (!exercise || exercise.variant !== "matrix") return null;
    return { ...exercise, placements };
  };

  const mergedScoringExercise = (): EvaluativeScoringRow | null => {
    if (!exercise || exercise.variant !== "scoring") return null;
    const cleaned = userStakeholderMapping
      .map((e) => ({ name: e.name.trim(), wants: e.wants.trim() }))
      .filter((e) => e.name && e.wants);
    return {
      ...exercise,
      criterionWeights,
      scores,
      userStakeholderMapping:
        cleaned.length > 0 ? cleaned : exercise.userStakeholderMapping,
      stakeholderMappingRevealed,
    };
  };

  const matrixReady = () => {
    const ex = mergedMatrixExercise();
    if (!ex) return false;
    return ex.options.every((o) => placements[o.id] != null);
  };

  const mergedUncertaintyExercise = (): EvaluativeUncertaintyRow | null => {
    if (!exercise || exercise.variant !== "uncertainty") return null;
    return {
      ...exercise,
      userProbabilities,
      userPayoffs,
      outcomeIntuitionText,
    };
  };

  const uncertaintyReady = () => {
    const ex = mergedUncertaintyExercise();
    if (!ex) return false;
    return ex.options.every((o) => {
      const probs = o.outcomes.map((out) => userProbabilities[o.id]?.[out.id]);
      const payoffs = o.outcomes.map((out) => userPayoffs[o.id]?.[out.id]);
      if (
        probs.some((p) => typeof p !== "number") ||
        payoffs.some((p) => typeof p !== "number")
      ) {
        return false;
      }
      const sum = probs.reduce<number>((a, b) => a + (b ?? 0), 0);
      return Math.abs(sum - 1) <= EVALUATIVE_UNCERTAINTY_PROBABILITY_EPSILON;
    });
  };

  useEffect(() => {
    if (
      !exercise ||
      exercise.variant === "uncertainty" ||
      criteriaPhase !== "compare" ||
      criteriaFeedback ||
      criteriaFeedbackLoading
    )
      return;
    const cleaned = userProposedCriteria
      .map((c) => ({ name: c.name.trim(), rationale: c.rationale.trim() }))
      .filter((c) => c.name && c.rationale);
    if (cleaned.length < 2) return;
    let cancelled = false;
    setCriteriaFeedbackLoading(true);
    void (async () => {
      try {
        const requestId = crypto.randomUUID();
        const body =
          exercise.variant === "matrix"
            ? {
                requestId,
                exerciseId: exercise.id,
                variant: "matrix" as const,
                title: exercise.title,
                domain: exercise.domain,
                scenario: exercise.scenario,
                userProposedCriteria: cleaned,
                axisX: exercise.axisX,
                axisY: exercise.axisY,
              }
            : {
                requestId,
                exerciseId: exercise.id,
                variant: "scoring" as const,
                title: exercise.title,
                domain: exercise.domain,
                scenario: exercise.scenario,
                userProposedCriteria: cleaned,
                criteria: exercise.criteria,
              };
        const res = await aiFetch("/api/ai/evaluative-criteria-feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await safeAiJson<
          { ok: true; text: string } | { ok: false; error: string }
        >(res);
        if (cancelled) return;
        if (json.ok) {
          const fb: EvaluativeCriteriaFeedback = {
            text: json.text,
            generatedAt: new Date().toISOString(),
          };
          setCriteriaFeedback(fb);
          const updated = { ...exercise, criteriaFeedback: fb };
          setExercise(updated);
          void patchExercise(exercise.id, { criteriaFeedback: fb });
          void criteriaJob.clearJob();
        }
      } catch {
        // Non-blocking: criteria feedback failures don't block the flow.
      } finally {
        if (!cancelled) setCriteriaFeedbackLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // criteriaFeedbackLoading is intentionally excluded: it's set synchronously above, and
    // including it here would re-trigger this effect mid-flight, tearing down (cancelling)
    // the very request it just started before it can resolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise, criteriaPhase, criteriaFeedback]);

  const submitPerspective = async () => {
    const ex = exercise;
    if (!ex) return;
    if (perspectiveText != null) {
      advance(4);
      return;
    }
    if (ex.variant === "matrix" && !matrixReady()) {
      setError("Place every option in a quadrant.");
      return;
    }
    if (ex.variant === "uncertainty" && !uncertaintyReady()) {
      setError(
        "For each option, your outcome probabilities must sum to 100% and every outcome needs a payoff.",
      );
      return;
    }
    setError(null);
    setLoading(true);
    pendingSave.flush();
    try {
      const userContext = await getUserContext();
      const kind =
        ex.variant === "matrix"
          ? "evaluative-matrix"
          : ex.variant === "uncertainty"
            ? "evaluative-uncertainty"
            : "evaluative-scoring";
      const body =
        ex.variant === "matrix"
          ? {
              kind,
              exerciseId: ex.id,
              nextStep: 4,
              title: ex.title,
              domain: ex.domain,
              confidenceBefore: confidence,
              exercise: mergedMatrixExercise(),
              userContext: userContext || undefined,
            }
          : ex.variant === "uncertainty"
            ? {
                kind,
                exerciseId: ex.id,
                nextStep: 4,
                title: ex.title,
                domain: ex.domain,
                confidenceBefore: confidence,
                exercise: mergedUncertaintyExercise(),
                userContext: userContext || undefined,
              }
            : {
                kind,
                exerciseId: ex.id,
                nextStep: 4,
                title: ex.title,
                domain: ex.domain,
                confidenceBefore: confidence,
                exercise: mergedScoringExercise(),
                userContext: userContext || undefined,
              };
      const res = await aiFetch("/api/ai/perspective", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const raw = await safeAiJson<unknown>(res);
      const parsed = parsePerspectiveFetchJson(raw, kind);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setPerspectiveText(parsed.text);
      setPerspectiveStructured(parsed.structured);
      const partial: EvaluativeExerciseRow =
        ex.variant === "matrix"
          ? {
              ...ex,
              placements,
              confidenceBefore: confidence,
              aiPerspective: parsed.text,
              aiPerspectiveStructured: parsed.structured,
              currentStep: 4,
            }
          : ex.variant === "uncertainty"
            ? {
                ...ex,
                userProbabilities,
                userPayoffs,
                outcomeIntuitionText,
                confidenceBefore: confidence,
                aiPerspective: parsed.text,
                aiPerspectiveStructured: parsed.structured,
                currentStep: 4,
              }
            : {
                ...ex,
                criterionWeights,
                scores,
                userStakeholderMapping:
                  ex.variant === "scoring"
                    ? (mergedScoringExercise()?.userStakeholderMapping ??
                      ex.userStakeholderMapping)
                    : undefined,
                stakeholderMappingRevealed,
                confidenceBefore: confidence,
                aiPerspective: parsed.text,
                aiPerspectiveStructured: parsed.structured,
                currentStep: 4,
              };
      const scored = {
        ...partial,
        result: scoreEvaluative(partial),
      } as EvaluativeExerciseRow;
      await putExercise(scored);
      setExercise(scored);
      setStep(4);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Perspective failed");
    } finally {
      setLoading(false);
    }
  };

  const weightedRowTotal = (optionId: string) => {
    const ex = exercise;
    if (!ex || ex.variant !== "scoring") return 0;
    let num = 0;
    let den = 0;
    for (const c of ex.criteria) {
      const w = criterionWeights[c.id] ?? 1;
      const s = scores[optionId]?.[c.id] ?? 3;
      num += w * s;
      den += w;
    }
    if (den === 0) return 0;
    return num / den;
  };

  /** Finish the 3-step loop: save the exercise with the optional takeaway (P2.2). */
  const finishExercise = async () => {
    if (!exercise || !perspectiveText || finishing) return;
    setError(null);
    const struct =
      perspectiveStructured ?? exercise.aiPerspectiveStructured ?? null;
    const finalEx: EvaluativeExerciseRow =
      exercise.variant === "matrix"
        ? {
            ...exercise,
            placements,
            confidenceBefore: confidence,
            aiPerspective: perspectiveText,
            aiPerspectiveStructured: struct,
          }
        : exercise.variant === "uncertainty"
          ? {
              ...exercise,
              userProbabilities,
              userPayoffs,
              outcomeIntuitionText,
              confidenceBefore: confidence,
              aiPerspective: perspectiveText,
              aiPerspectiveStructured: struct,
            }
          : {
              ...exercise,
              criterionWeights,
              scores,
              userStakeholderMapping:
                mergedScoringExercise()?.userStakeholderMapping ??
                exercise.userStakeholderMapping,
              stakeholderMappingRevealed,
              confidenceBefore: confidence,
              aiPerspective: perspectiveText,
              aiPerspectiveStructured: struct,
            };
    await finish(finalEx);
  };

  const scoringBreakdown = useMemo<
    EvaluativeScoringCriterionBreakdown[] | undefined
  >(() => {
    if (!exercise || exercise.variant !== "scoring") return undefined;
    return exercise.criteria.map((c) => ({
      criterionId: c.id,
      criterionLabel: c.label,
      userWeight: criterionWeights[c.id] ?? c.suggestedWeight,
      aiSuggestedWeight: c.suggestedWeight,
      optionScores: exercise.options.map((o) => ({
        optionId: o.id,
        optionTitle: o.title,
        userScore: scores[o.id]?.[c.id] ?? 3,
        aiSuggestedScore: o.suggestedScores[c.id],
      })),
    }));
  }, [exercise, criterionWeights, scores]);

  const perspectiveHighlightTerms = useMemo<string[] | undefined>(() => {
    if (!exercise) return undefined;
    const optionTitles = exercise.options.map((o) => o.title);
    const labels =
      exercise.variant === "scoring"
        ? exercise.criteria.map((c) => c.label)
        : exercise.variant === "matrix"
          ? [exercise.axisX.label, exercise.axisY.label]
          : [];
    return [...optionTitles, ...labels].filter(Boolean);
  }, [exercise]);

  return {
    mergedMatrixExercise, mergedScoringExercise, matrixReady,
    mergedUncertaintyExercise, uncertaintyReady, submitPerspective,
    weightedRowTotal, finishExercise, scoringBreakdown, perspectiveHighlightTerms,
  };
}
