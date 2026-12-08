import { NextResponse } from "next/server";
import type { ReframeExerciseRow } from "@/lib/types/exercise";
import { reframeCoachingRefs, scoreReframe } from "@/lib/exercise/reframe-score";
import { pickTrapCards } from "@/lib/exercise/reframe-trap-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import { REFRAME_LEVELS } from "@/lib/exercise/reframe-levels";
import { anyCrisisLanguage } from "@/lib/exercise/crisis-safety";
import { buildReframePerspectivePrompt } from "@/lib/ai/prompts/reframe-perspective";
import { coachingErrorResponse, generateCoaching, safetyConcernResponse } from "./coaching";

export async function handleReframe(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const exercise = b.exercise as ReframeExerciseRow | undefined;
  if (!exercise || exercise.type !== "reframe" || !Array.isArray(exercise.thoughts) || !exercise.rewrite) {
    return NextResponse.json({ ok: false, error: "reframe requires the exercise row" }, { status: 400 });
  }
  if (anyCrisisLanguage([exercise.evidenceFor, exercise.evidenceAgainst, exercise.balancedThought])) {
    return safetyConcernResponse();
  }
  const cfg = REFRAME_LEVELS[exercise.level] ?? REFRAME_LEVELS.guided;
  const result = scoreReframe({
    thoughts: exercise.thoughts,
    answers: exercise.answers ?? {},
    rewrite: exercise.rewrite,
    rewriteChoice: exercise.rewriteChoice,
    rewriteWritten: cfg.rewrite !== "choose",
  });
  const refs = reframeCoachingRefs(result);
  const cardTraps = pickTrapCards(exercise.thoughts, exercise.rewrite, result);
  const cardCtx = { domain: exercise.domain, avoid: exercise.rewrite.options[exercise.rewrite.answerIndex] ?? "" };
  const prompt = buildReframePerspectivePrompt({
    exercise,
    result,
    requiredRefs: refs.required,
    cardTraps,
    userContext: typeof b.userContext === "string" ? b.userContext : undefined,
  });
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, takeawaysOptional: true },
      (ref) => {
        if (ref === "rewrite") return "Your balanced thought";
        const t = exercise.thoughts.find((x) => `thought_${x.id}` === ref);
        return t ? `Thought: ${t.text}` : ref;
      },
      (data) =>
        sanitizeTrapCards(data.trapCards, cardTraps, cardCtx).length < cardTraps.length
          ? `trapCards: one complete card for each of ${cardTraps.join(", ")}`
          : null,
    );
    const checked = { ...structured, takeaways: [], trapCards: sanitizeTrapCards(structured.trapCards, cardTraps, cardCtx) };
    return NextResponse.json({ ok: true, structured: checked, text, result });
  } catch (e) {
    return coachingErrorResponse(e);
  }
}
