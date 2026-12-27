"use client";

import type { Dispatch, SetStateAction } from "react";
import { linkTypesFor } from "@/lib/exercise/systems-labels";
import { scoreSystems, withFairExtras } from "@/lib/exercise/systems-score";
import { isCoachingStructured } from "@/lib/types/perspective";
import type {
  SystemsExerciseRow,
  SystemsLookAhead,
  SystemsNodeImpact,
  SystemsUserEdge,
} from "@/lib/types/exercise";
import type { SystemsConnectionType } from "@/lib/ai/validators/systems";
import { getUserContext } from "@/lib/db/settings";
import type { useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { parsePerspectiveFetchJson } from "@/lib/ai/perspective-response";
import { putExercise } from "@/lib/db/exercises";
import {
  type FlowStep,
  isGeopoliticsSystemsExercise,
  isResilienceSystemsExercise,
  systemsVariantSteps,
} from "@/components/exercises/systems/shared";

type Flow = ReturnType<typeof useExerciseFlow<SystemsExerciseRow, FlowStep>>;

export const MIN_PERSPECTIVE_B_CHARS = 40;

export type SystemsWorkInput = Pick<
  Flow,
  | "exercise"
  | "setExercise"
  | "setStep"
  | "setError"
  | "setLoading"
  | "confidence"
  | "perspectiveStructured"
  | "setPerspectiveStructured"
  | "finishing"
  | "pendingSave"
  | "advance"
  | "finish"
> & {
  userEdges: SystemsUserEdge[];
  setUserEdges: Dispatch<SetStateAction<SystemsUserEdge[]>>;
  nodeImpact: Record<string, SystemsNodeImpact>;
  impactVia: Record<string, string>;
  userCriticalityRanking: Record<string, number>;
  secondNodeImpact: Record<string, SystemsNodeImpact>;
  perspectiveText: string | null;
  setPerspectiveText: Dispatch<SetStateAction<string | null>>;
  lookAhead: SystemsLookAhead;
  lifeExample: string;
  userPerspectiveBNotes: string;
};

export function useSystemsWork(s: SystemsWorkInput) {
  const {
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
  } = s;

  const linkTypes = linkTypesFor(exercise?.intendedConnections ?? []);
  const nodeLabel = (id: string) =>
    exercise?.nodes.find((n) => n.id === id)?.label ?? id;

  const setEdgeType = (edgeId: string, type: SystemsConnectionType) => {
    setUserEdges((prev) =>
      prev.map((e) => (e.id === edgeId ? { ...e, type } : e)),
    );
  };

  const fetchSystemsPerspective = async (notes?: string): Promise<boolean> => {
    if (!exercise) return false;
    pendingSave.flush();
    const userContext = await getUserContext();
    const { isResilience, perspectiveStep } = systemsVariantSteps(exercise);
    const res = await aiFetch("/api/ai/perspective", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "systems",
        exerciseId: exercise.id,
        nextStep: perspectiveStep,
        title: exercise.title,
        domain: exercise.domain,
        scenario: exercise.scenario,
        nodes: exercise.nodes,
        intendedConnections: exercise.intendedConnections,
        shockEvent: exercise.shockEvent,
        userEdges,
        nodeImpact,
        impactVia,
        userProposedComponents: exercise.userProposedComponents ?? null,
        confidenceBefore: confidence,
        userContext: userContext || undefined,
        perspectiveAName: exercise.perspectiveAName,
        perspectiveBName: exercise.perspectiveBName,
        intendedConnectionsB: exercise.intendedConnectionsB,
        shockEventB: exercise.shockEventB,
        userPerspectiveBNotes: notes ?? exercise.userPerspectiveBNotes,
        variantKind: isResilience ? exercise.variantKind : undefined,
        criticalityGroundTruth: isResilience
          ? exercise.criticalityGroundTruth
          : undefined,
        userCriticalityRanking: isResilience
          ? userCriticalityRanking
          : undefined,
        secondShockEvent: isResilience ? exercise.secondShockEvent : undefined,
        lookAhead,
        archetype: exercise.archetype,
      }),
    });
    const json = await safeAiJson<unknown>(res);
    const parsed = parsePerspectiveFetchJson(json, "systems");
    if (!parsed.ok) {
      setError(parsed.error);
      return false;
    }
    setPerspectiveText(parsed.text);
    setPerspectiveStructured(parsed.structured);
    const partial: SystemsExerciseRow = {
      ...exercise,
      userEdges,
      nodeImpact,
      impactVia,
      confidenceBefore: confidence,
      userPerspectiveBNotes: notes ?? exercise.userPerspectiveBNotes,
      lookAhead,
      result: withFairExtras(
        scoreSystems({
          nodes: exercise.nodes,
          intendedConnections: exercise.intendedConnections,
          shockEvent: exercise.shockEvent,
          userEdges,
          nodeImpact,
          impactVia,
        }),
        isCoachingStructured(parsed.structured) ? parsed.structured.items : [],
      ),
      aiPerspective: parsed.text,
      aiPerspectiveStructured: parsed.structured,
      currentStep: perspectiveStep,
      ...(isResilience ? { secondNodeImpact, userCriticalityRanking } : {}),
    };
    await putExercise(partial);
    setExercise(partial);
    setStep(perspectiveStep);
    return true;
  };

  const finishShockStep = async () => {
    if (!exercise) return;
    setError(null);
    if (!lookAhead.forecast.trim() || !lookAhead.fix.trim()) {
      setError("Look ahead: write what happens in 5 years and a better fix.");
      return;
    }
    const partial: SystemsExerciseRow = {
      ...exercise,
      userEdges,
      nodeImpact,
      impactVia,
      lookAhead,
      confidenceBefore: confidence,
    };
    if (isResilienceSystemsExercise(exercise)) {
      const { cascadeStep } = systemsVariantSteps(exercise);
      await putExercise({ ...partial, currentStep: cascadeStep });
      setExercise({ ...partial, currentStep: cascadeStep });
      advance(cascadeStep, { ...partial, currentStep: cascadeStep });
      return;
    }
    // Guided geopolitics stays with one perspective: straight to feedback.
    if (isGeopoliticsSystemsExercise(exercise) && exercise.level !== "guided") {
      await putExercise({ ...partial, currentStep: 5 });
      setExercise({ ...partial, currentStep: 5 });
      advance(5, { ...partial, currentStep: 5 });
      return;
    }
    setLoading(true);
    try {
      const ok = await fetchSystemsPerspective();
      if (!ok) return;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Perspective failed");
    } finally {
      setLoading(false);
    }
  };

  const finishCascadeStep = async () => {
    if (!exercise) return;
    setError(null);
    setLoading(true);
    try {
      const ok = await fetchSystemsPerspective();
      if (!ok) return;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Perspective failed");
    } finally {
      setLoading(false);
    }
  };

  const submitSwapAndPerspective = async () => {
    if (!exercise) return;
    if (!exercise.revealedB) {
      setError(
        `Predict ${exercise.perspectiveBName ?? "the other actor"}'s view first, then show it.`,
      );
      return;
    }
    const typed = userPerspectiveBNotes.trim();
    if (typed.length < MIN_PERSPECTIVE_B_CHARS) {
      setError(
        `Describe how the second perspective differs (at least ${MIN_PERSPECTIVE_B_CHARS} characters).`,
      );
      return;
    }
    if (perspectiveText != null) {
      advance(6);
      return;
    }
    // The prediction goes to the coach with the notes, so it can comment on it.
    const predicted = exercise.predictedDirectB ?? [];
    const label = (id: string) =>
      exercise.nodes.find((n) => n.id === id)?.label ?? id;
    const actual = exercise.shockEventB?.directlyAffected ?? [];
    const notes = predicted.length
      ? `${typed}\n\n(Before seeing ${exercise.perspectiveBName ?? "B"}'s map, I predicted the shock hits directly: ${predicted.map(label).join(", ")}. Their map says: ${actual.map(label).join(", ")}.)`
      : typed;
    setError(null);
    setLoading(true);
    try {
      const partial: SystemsExerciseRow = {
        ...exercise,
        userEdges,
        nodeImpact,
        impactVia,
        userPerspectiveBNotes: typed,
      };
      setExercise(partial);
      await fetchSystemsPerspective(notes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Perspective failed");
    } finally {
      setLoading(false);
    }
  };

  /** Finish the 3-step loop: save the exercise with the optional takeaway (P2.2). */
  const finishExercise = async () => {
    if (!exercise || !perspectiveText || finishing) return;
    setError(null);
    const isResilience = isResilienceSystemsExercise(exercise);
    const finalEx: SystemsExerciseRow = {
      ...exercise,
      userEdges,
      nodeImpact,
      impactVia,
      userProposedComponents: exercise.userProposedComponents ?? null,
      confidenceBefore: confidence,
      lookAhead,
      lifeExample: lifeExample.trim() || null,
      aiPerspective: perspectiveText,
      aiPerspectiveStructured:
        perspectiveStructured ?? exercise.aiPerspectiveStructured ?? null,
      ...(isResilience ? { secondNodeImpact, userCriticalityRanking } : {}),
    };
    await finish(finalEx, systemsVariantSteps(exercise).doneStep);
  };

  return {
    linkTypes,
    nodeLabel,
    setEdgeType,
    fetchSystemsPerspective,
    finishShockStep,
    finishCascadeStep,
    submitSwapAndPerspective,
    finishExercise,
  };
}
