"use client";

import type { Dispatch, SetStateAction } from "react";
import type {
  AnalyticalExerciseRow,
  UserHighlight,
} from "@/lib/types/exercise";
import { putExercise } from "@/lib/db/exercises";
import { getUserContext } from "@/lib/db/settings";
import type { useExerciseFlow } from "@/components/exercises/flow/useExerciseFlow";
import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { parsePerspectiveFetchJson } from "@/lib/ai/perspective-response";
import { computeMetaGuessScore } from "@/lib/analytics/geopolitics-meta-guess";
import { scoreAnalytical } from "@/lib/exercise/analytical-score";
import type { GEO_ANALYTICAL_LEVELS } from "@/lib/exercise/analytical-levels";
import {
  geoGuessMissing,
  geoLensLines,
} from "@/components/exercises/GeoGuessStep";
import { scoreGeoGuess } from "@/lib/exercise/geo-guess";
import type { PracticeLevel } from "@/lib/exercise/levels";
import type { FlowStep } from "@/components/exercises/analytical/shared";

type Flow = ReturnType<typeof useExerciseFlow<AnalyticalExerciseRow, FlowStep>>;

export type AnalyticalWorkInput = Pick<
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
  highlights: UserHighlight[];
  perspectiveText: string | null;
  setPerspectiveText: Dispatch<SetStateAction<string | null>>;
  userPerspectiveGuess: string;
  missingActorGuess1: string;
  missingActorGuess2: string;
  geoCfg: (typeof GEO_ANALYTICAL_LEVELS)[PracticeLevel] | null;
};

export function useAnalyticalWork(s: AnalyticalWorkInput) {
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
    highlights,
    perspectiveText,
    setPerspectiveText,
    userPerspectiveGuess,
    missingActorGuess1,
    missingActorGuess2,
    geoCfg,
  } = s;

  /** `base` lets a caller pass a row it just updated, before state catches up. */
  const submitHighlightsAndConfidence = async (
    base?: AnalyticalExerciseRow,
  ) => {
    const ex = base ?? exercise;
    if (!ex) return;
    if (perspectiveText != null) {
      advance(4);
      return;
    }
    // Zero highlights is a real answer for a passage the user finds sound; the
    // highlight step confirms it before getting here.
    setError(null);
    setLoading(true);
    pendingSave.flush();
    try {
      const userContext = await getUserContext();
      const res = await aiFetch("/api/ai/perspective", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseId: ex.id,
          nextStep: 4,
          title: ex.title,
          passage: ex.passage,
          embeddedIssues: ex.embeddedIssues,
          validPoints: ex.validPoints,
          userHighlights: highlights,
          confidenceBefore: confidence,
          domain: ex.domain,
          userContext: userContext || undefined,
          hiddenPerspective: ex.hiddenPerspective,
          missingActors: ex.missingActors,
          userPerspectiveGuess: ex.userPerspectiveGuess,
          userMissingActorsGuess: ex.userMissingActorsGuess,
          metaGuessScore: ex.metaGuessScore,
          geoGuess: ex.geoGuess ?? undefined,
          lensLines:
            geoCfg && ex.lensQuestions?.length
              ? geoLensLines(ex, geoCfg)
              : undefined,
        }),
      });
      const json = await safeAiJson<unknown>(res);
      const parsed = parsePerspectiveFetchJson(json, "analytical");
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setPerspectiveText(parsed.text);
      setPerspectiveStructured(parsed.structured);
      const partial: AnalyticalExerciseRow = {
        ...ex,
        userHighlights: highlights,
        result: scoreAnalytical({
          passage: ex.passage,
          embeddedIssues: ex.embeddedIssues,
          validPoints: ex.validPoints,
          highlights,
        }),
        confidenceBefore: confidence,
        aiPerspective: parsed.text,
        aiPerspectiveStructured: parsed.structured,
        currentStep: 4,
      };
      await putExercise(partial);
      setExercise(partial);
      setStep(4);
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
    const finalEx: AnalyticalExerciseRow = {
      ...exercise,
      userHighlights: highlights,
      confidenceBefore: confidence,
      aiPerspective: perspectiveText,
      aiPerspectiveStructured:
        perspectiveStructured ?? exercise.aiPerspectiveStructured ?? null,
    };
    await finish(finalEx);
  };

  const submitMetaGuess = async () => {
    if (!exercise?.isGeopolitics) return;
    if (geoCfg && exercise.perspectiveOptions?.length) {
      const missing = geoGuessMissing(exercise, geoCfg);
      if (missing) {
        setError(missing);
        return;
      }
      setError(null);
      const guess = scoreGeoGuess({
        hiddenPerspective: exercise.hiddenPerspective ?? "",
        perspectiveOptions: exercise.perspectiveOptions,
        perspectiveChoice: exercise.perspectiveChoice,
        missingActors: exercise.missingActors ?? [],
        actorChoices: exercise.actorChoices ?? [],
        lensQuestions: exercise.lensQuestions ?? [],
        lensAnswers: exercise.lensAnswers ?? {},
        lensFree: geoCfg.lenses === "free",
      });
      const picked =
        exercise.perspectiveChoice != null
          ? exercise.perspectiveOptions[exercise.perspectiveChoice]
          : "";
      const partial: AnalyticalExerciseRow = {
        ...exercise,
        userPerspectiveGuess: exercise.userPerspectiveGuess?.trim() || picked,
        userMissingActorsGuess: exercise.actorChoices ?? [],
        metaGuessScore: guess.score,
        geoGuess: guess,
      };
      setExercise(partial);
      await submitHighlightsAndConfidence(partial);
      return;
    }
    const perspective = userPerspectiveGuess.trim();
    const actors = [missingActorGuess1, missingActorGuess2]
      .map((a) => a.trim())
      .filter(Boolean);
    if (!perspective) {
      setError("Describe whose perspective you think this passage reflects.");
      return;
    }
    if (actors.length < 1) {
      setError("Name at least one missing actor or perspective.");
      return;
    }
    setError(null);
    const score = computeMetaGuessScore(
      exercise.hiddenPerspective ?? "",
      exercise.missingActors ?? [],
      perspective,
      actors,
    );
    const partial: AnalyticalExerciseRow = {
      ...exercise,
      userPerspectiveGuess: perspective,
      userMissingActorsGuess: actors,
      metaGuessScore: score,
    };
    setExercise(partial);
    await submitHighlightsAndConfidence(partial);
  };

  return {
    submitHighlightsAndConfidence,
    finishExercise,
    submitMetaGuess,
  };
}
