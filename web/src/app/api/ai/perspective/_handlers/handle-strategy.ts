import { NextResponse } from "next/server";
import type { StrategyExerciseRow } from "@/lib/types/exercise";
import { pickStrategyCards } from "@/lib/exercise/strategy-idea-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import { scoreStrategy, strategyCoachingRefs } from "@/lib/exercise/strategy-score";
import { buildStrategyPerspectivePrompt } from "@/lib/ai/prompts/strategy-perspective";
import { coachingErrorResponse, generateCoaching } from "./coaching";

export async function handleStrategy(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const exercise = b.exercise as StrategyExerciseRow | undefined;
  if (!exercise || exercise.type !== "strategy" || !Array.isArray(exercise.cells) || !exercise.answers) {
    return NextResponse.json({ ok: false, error: "strategy requires the exercise row with answers" }, { status: 400 });
  }
  const result = scoreStrategy({
    aOptions: exercise.optionsA.map((o) => o.id),
    bOptions: exercise.optionsB.map((o) => o.id),
    cells: exercise.cells,
    answers: exercise.answers,
  });
  const refs = strategyCoachingRefs(result);
  const cardIdeas = pickStrategyCards(result);
  const cardCtx = { domain: exercise.domain, avoid: "" };
  const prompt = buildStrategyPerspectivePrompt({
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
      { ...refs, requireMetaNote: true, takeawaysOptional: true },
      (ref) => {
        if (ref === "prediction") return "Where they end up";
        if (ref === "better") return "Better for both";
        if (ref.startsWith("rank_")) return `How ${exercise.players.find((p) => p.id === ref.slice(5))?.name ?? ref} ranks the outcomes`;
        if (ref.startsWith("dominant_")) return `Dominant choice of ${exercise.players.find((p) => p.id === ref.slice(9))?.name ?? ref}`;
        return "Best reply";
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
