import { NextResponse } from "next/server";
import type { JudgmentExerciseRow } from "@/lib/types/exercise";
import { pickLensCards } from "@/lib/exercise/judgment-lens-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import { anyCrisisLanguage } from "@/lib/exercise/crisis-safety";
import { judgmentCoachingRefs, scoreJudgment } from "@/lib/exercise/judgment-score";
import { JUDGMENT_LEVELS, LENS_INFO } from "@/lib/exercise/judgment-levels";
import { buildJudgmentPerspectivePrompt } from "@/lib/ai/prompts/judgment-perspective";
import { coachingErrorResponse, generateCoaching, safetyConcernResponse } from "./coaching";

export async function handleJudgment(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const exercise = b.exercise as JudgmentExerciseRow | undefined;
  if (!exercise || exercise.type !== "judgment" || !Array.isArray(exercise.responses)) {
    return NextResponse.json({ ok: false, error: "judgment requires the exercise row" }, { status: 400 });
  }
  if (anyCrisisLanguage([exercise.ownResponse, exercise.userWhy, ...Object.values(exercise.lensText ?? {})])) {
    return safetyConcernResponse();
  }
  const cfg = JUDGMENT_LEVELS[exercise.level] ?? JUDGMENT_LEVELS.guided;
  const result = scoreJudgment({
    responses: exercise.responses,
    userOrder: exercise.userOrder ?? [],
    lensQuestions: exercise.lensQuestions,
    lensAnswers: exercise.lensAnswers ?? {},
    lensFreeText: cfg.lensMode === "free",
  });
  const refs = judgmentCoachingRefs(result, { hasOwnResponse: Boolean(exercise.ownResponse?.trim()) });
  const cardLenses = pickLensCards(exercise.responses, result);
  const cardCtx = { domain: exercise.domain, avoid: exercise.responses.find((r) => r.expertRank === 1)?.text ?? "" };
  const prompt = buildJudgmentPerspectivePrompt({
    exercise,
    result,
    requiredRefs: refs.required,
    cardLenses,
    userContext: typeof b.userContext === "string" ? b.userContext : undefined,
  });
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, requireMetaNote: true, takeawaysOptional: true },
      (ref) => {
        if (ref === "own") return "Your own response";
        if (ref.startsWith("lens_")) {
          const lens = ref.slice(5) as keyof typeof LENS_INFO;
          return LENS_INFO[lens]?.name ?? ref;
        }
        const resp = exercise.responses.find((x) => `response_${x.id}` === ref);
        return resp ? `Response: ${resp.text}` : ref;
      },
      (data) =>
        sanitizeTrapCards(data.trapCards, cardLenses, cardCtx).length < cardLenses.length
          ? `trapCards: one complete card for each of ${cardLenses.join(", ")}`
          : null,
    );
    const checked = { ...structured, takeaways: [], trapCards: sanitizeTrapCards(structured.trapCards, cardLenses, cardCtx) };
    return NextResponse.json({ ok: true, structured: checked, text, result });
  } catch (e) {
    return coachingErrorResponse(e);
  }
}
