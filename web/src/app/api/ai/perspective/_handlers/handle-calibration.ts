import { NextResponse } from "next/server";
import type { CalibrationExerciseRow } from "@/lib/types/exercise";
import { calibrationCoachingRefs, scoreCalibration } from "@/lib/exercise/calibration-score";
import { CALIBRATION_LEVELS } from "@/lib/exercise/calibration-levels";
import { buildCalibrationPerspectivePrompt } from "@/lib/ai/prompts/calibration-perspective";
import { pickCalibrationCards } from "@/lib/exercise/calibration-idea-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import { coachingErrorResponse, generateCoaching } from "./coaching";

export async function handleCalibration(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const exercise = b.exercise as CalibrationExerciseRow | undefined;
  if (!exercise || exercise.type !== "calibration" || !Array.isArray(exercise.items)) {
    return NextResponse.json({ ok: false, error: "calibration requires the exercise row" }, { status: 400 });
  }
  const cfg = CALIBRATION_LEVELS[exercise.level] ?? CALIBRATION_LEVELS.guided;
  const result = scoreCalibration({
    items: exercise.items,
    answers: exercise.answers ?? {},
    intervalTarget: cfg.intervalTarget,
  });
  const refs = calibrationCoachingRefs(result);
  const cardIdeas = pickCalibrationCards(result);
  const cardCtx = { domain: exercise.domain, avoid: "" };
  const prompt = buildCalibrationPerspectivePrompt({
    exercise,
    result,
    requiredRefs: refs.required,
    cardIdeas,
    userContext: typeof b.userContext === "string" ? b.userContext : undefined,
  });
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, takeawaysOptional: true },
      (ref) => {
        if (ref === "pattern") return "The overall picture";
        const item = exercise.items.find((x) => `item_${x.id}` === ref);
        if (!item) return ref;
        return item.kind === "baserate" ? `Base rate: ${item.question}` : item.question;
      },
      (data) =>
        sanitizeTrapCards(data.trapCards, cardIdeas, cardCtx).length < cardIdeas.length
          ? `trapCards: one complete card for each of ${cardIdeas.join(", ")}`
          : null,
    );
    const checked = { ...structured, takeaways: [], trapCards: sanitizeTrapCards(structured.trapCards, cardIdeas, cardCtx) };
    return NextResponse.json({ ok: true, structured: checked, text, result });
  } catch (e) {
    return coachingErrorResponse(e);
  }
}
