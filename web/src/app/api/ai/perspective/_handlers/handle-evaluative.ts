import { NextResponse } from "next/server";
import {
  buildEvaluativeMatrixPerspectivePrompt,
  buildEvaluativeScoringPerspectivePrompt,
  buildEvaluativeUncertaintyPerspectivePrompt,
} from "@/lib/ai/prompts/evaluative-perspective";
import {
  evaluativeCoachingRefs,
  scoreEvaluative,
  type EvaluativeResult,
  type MatrixResult,
  type ScoringResult,
  type UncertaintyResult,
} from "@/lib/exercise/evaluative-score";
import type {
  EvaluativeExerciseRow,
  EvaluativeMatrixRow,
  EvaluativeScoringRow,
  EvaluativeUncertaintyRow,
} from "@/lib/types/exercise";
import { pickEvaluativeCards } from "@/lib/exercise/evaluative-idea-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import type { CoachingStructured } from "@/lib/types/perspective";
import { generateCoaching, generationErrorResponse } from "./coaching";

/** "Take with you" cards for an evaluative exercise: what to ask for, when to retry, and the checked result. */
function evaluativeCards(exercise: EvaluativeExerciseRow, result: EvaluativeResult, domain: string) {
  const ideas = pickEvaluativeCards(exercise, result);
  const ctx = { domain, avoid: "" };
  return {
    ideas,
    retryIf: (data: CoachingStructured) =>
      sanitizeTrapCards(data.trapCards, ideas, ctx).length < ideas.length ? `trapCards: one complete card for each of ${ideas.join(", ")}` : null,
    finish: (data: CoachingStructured): CoachingStructured => ({ ...data, takeaways: [], trapCards: sanitizeTrapCards(data.trapCards, ideas, ctx) }),
  };
}

/** A readable heading for an evaluative coaching ref (`option_<id>` / `criterion_<id>`). */
function evaluativeRefHeading(ex: EvaluativeExerciseRow, ref: string): string {
  if (ref.startsWith("option_")) {
    const o = ex.options.find((x) => x.id === ref.slice("option_".length));
    return o ? `Option: ${o.title}` : ref;
  }
  if (ref.startsWith("criterion_") && ex.variant === "scoring") {
    const c = ex.criteria.find((x) => x.id === ref.slice("criterion_".length));
    return c ? `Criterion: ${c.label}` : ref;
  }
  return ref;
}

export async function handleEvaluativeMatrix(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const title = typeof b.title === "string" ? b.title : "";
  const domain = typeof b.domain === "string" ? b.domain : "";
  const confidenceBefore =
    typeof b.confidenceBefore === "number" ? b.confidenceBefore : NaN;
  const exercise = b.exercise as EvaluativeMatrixRow | undefined;
  if (
    !title.trim() ||
    !domain.trim() ||
    !Number.isFinite(confidenceBefore) ||
    !exercise ||
    exercise.type !== "evaluative" ||
    exercise.variant !== "matrix"
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "evaluative-matrix requires title, domain, confidenceBefore, exercise matrix row",
      },
      { status: 400 },
    );
  }
  const userContext =
    typeof b.userContext === "string" && b.userContext.trim()
      ? b.userContext.trim()
      : undefined;
  const result = scoreEvaluative(exercise) as MatrixResult;
  const refs = evaluativeCoachingRefs(result);
  const cards = evaluativeCards(exercise, result, domain);
  const prompt = buildEvaluativeMatrixPerspectivePrompt({
    cardIdeas: cards.ideas,
    title,
    domain,
    scenario: exercise.scenario,
    exercise,
    result,
    requiredRefs: refs.required,
    confidenceBefore,
    userContext,
  });
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, requireMetaNote: false, takeawaysOptional: true },
      (ref) => evaluativeRefHeading(exercise, ref),
      cards.retryIf,
    );
    return NextResponse.json({ ok: true, structured: cards.finish(structured), text, result });
  } catch (e) {
    return generationErrorResponse(e);
  }
}

export async function handleEvaluativeScoring(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const title = typeof b.title === "string" ? b.title : "";
  const domain = typeof b.domain === "string" ? b.domain : "";
  const confidenceBefore =
    typeof b.confidenceBefore === "number" ? b.confidenceBefore : NaN;
  const exercise = b.exercise as EvaluativeScoringRow | undefined;
  if (
    !title.trim() ||
    !domain.trim() ||
    !Number.isFinite(confidenceBefore) ||
    !exercise ||
    exercise.type !== "evaluative" ||
    exercise.variant !== "scoring"
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "evaluative-scoring requires title, domain, confidenceBefore, exercise scoring row",
      },
      { status: 400 },
    );
  }
  const userContext =
    typeof b.userContext === "string" && b.userContext.trim()
      ? b.userContext.trim()
      : undefined;
  const result = scoreEvaluative(exercise) as ScoringResult;
  const refs = evaluativeCoachingRefs(result);
  const cards = evaluativeCards(exercise, result, domain);
  const prompt = buildEvaluativeScoringPerspectivePrompt({
    cardIdeas: cards.ideas,
    title,
    domain,
    exercise,
    result,
    requiredRefs: refs.required,
    confidenceBefore,
    userContext,
  });
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, requireMetaNote: true, takeawaysOptional: true },
      (ref) => evaluativeRefHeading(exercise, ref),
      cards.retryIf,
    );
    return NextResponse.json({ ok: true, structured: cards.finish(structured), text, result });
  } catch (e) {
    return generationErrorResponse(e);
  }
}

export async function handleEvaluativeUncertainty(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const title = typeof b.title === "string" ? b.title : "";
  const domain = typeof b.domain === "string" ? b.domain : "";
  const confidenceBefore =
    typeof b.confidenceBefore === "number" ? b.confidenceBefore : NaN;
  const exercise = b.exercise as EvaluativeUncertaintyRow | undefined;
  if (
    !title.trim() ||
    !domain.trim() ||
    !Number.isFinite(confidenceBefore) ||
    !exercise ||
    exercise.type !== "evaluative" ||
    exercise.variant !== "uncertainty"
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "evaluative-uncertainty requires title, domain, confidenceBefore, exercise uncertainty row",
      },
      { status: 400 },
    );
  }
  const userContext =
    typeof b.userContext === "string" && b.userContext.trim()
      ? b.userContext.trim()
      : undefined;
  const result = scoreEvaluative(exercise) as UncertaintyResult;
  const refs = evaluativeCoachingRefs(result);
  const cards = evaluativeCards(exercise, result, domain);
  const prompt = buildEvaluativeUncertaintyPerspectivePrompt({
    cardIdeas: cards.ideas,
    title,
    domain,
    exercise,
    result,
    requiredRefs: refs.required,
    confidenceBefore,
    userContext,
  });
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, requireMetaNote: false, takeawaysOptional: true },
      (ref) => evaluativeRefHeading(exercise, ref),
      cards.retryIf,
    );
    return NextResponse.json({ ok: true, structured: cards.finish(structured), text, result });
  } catch (e) {
    return generationErrorResponse(e);
  }
}
