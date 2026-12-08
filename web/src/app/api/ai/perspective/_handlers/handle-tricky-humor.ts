import { NextResponse } from "next/server";
import type { HumorExerciseRow, TrickyExerciseRow } from "@/lib/types/exercise";
import { generateValidatedJson } from "@/lib/ai/generate-validated";
import { buildTrickyGradePrompt } from "@/lib/ai/prompts/tricky-grade";
import { parseTrickyGradeJson, TRICKY_RETRY_SUFFIX, validateTrickyGrade } from "@/lib/ai/validators/tricky";
import { humorGradeResponseSchema, trickyGradeResponseSchema } from "@/lib/ai/response-schemas";
import { scoreTrickyWritten } from "@/lib/exercise/tricky-score";
import { buildHumorGradePrompt } from "@/lib/ai/prompts/humor-grade";
import { parseHumorGradeJson, HUMOR_RETRY_SUFFIX, validateHumorGrade } from "@/lib/ai/validators/humor";
import { scoreHumorWritten } from "@/lib/exercise/humor-score";
import { anyCrisisLanguage } from "@/lib/exercise/crisis-safety";
import { coachingErrorResponse, safetyConcernResponse } from "./coaching";

export async function handleTricky(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const exercise = b.exercise as TrickyExerciseRow | undefined;
  if (!exercise || exercise.type !== "tricky" || !Array.isArray(exercise.rounds) || !Array.isArray(exercise.answers)) {
    return NextResponse.json({ ok: false, error: "tricky requires the exercise row with answers" }, { status: 400 });
  }
  if (anyCrisisLanguage(exercise.answers)) return safetyConcernResponse();
  try {
    const prompt = [
      buildTrickyGradePrompt({ exercise, userContext: typeof b.userContext === "string" ? b.userContext : undefined }),
      languageAppendix,
    ]
      .filter(Boolean)
      .join("\n\n");
    const r = await generateValidatedJson({
      prompt,
      parse: parseTrickyGradeJson,
      validate: (data) => validateTrickyGrade(data, exercise.rounds.length),
      retrySuffix: TRICKY_RETRY_SUFFIX,
      responseJsonSchema: trickyGradeResponseSchema(),
      model: "thinking",
      timeoutMs: 35_000,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: "AI feedback was incomplete. Please try again." }, { status: 422 });
    return NextResponse.json({ ok: true, result: scoreTrickyWritten(r.data, exercise.rounds.length) });
  } catch (e) {
    return coachingErrorResponse(e);
  }
}

export async function handleHumor(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const exercise = b.exercise as HumorExerciseRow | undefined;
  if (!exercise || exercise.type !== "humor" || !Array.isArray(exercise.rounds) || !Array.isArray(exercise.answers)) {
    return NextResponse.json({ ok: false, error: "humor requires the exercise row with answers" }, { status: 400 });
  }
  if (anyCrisisLanguage(exercise.answers)) return safetyConcernResponse();
  try {
    const prompt = [
      buildHumorGradePrompt({ exercise, userContext: typeof b.userContext === "string" ? b.userContext : undefined }),
      languageAppendix,
    ]
      .filter(Boolean)
      .join("\n\n");
    const r = await generateValidatedJson({
      prompt,
      parse: parseHumorGradeJson,
      validate: (data) => validateHumorGrade(data, exercise.rounds.length),
      retrySuffix: HUMOR_RETRY_SUFFIX,
      responseJsonSchema: humorGradeResponseSchema(),
      model: "thinking",
      timeoutMs: 35_000,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: "AI feedback was incomplete. Please try again." }, { status: 422 });
    return NextResponse.json({ ok: true, result: scoreHumorWritten(r.data, exercise.rounds.length) });
  } catch (e) {
    return coachingErrorResponse(e);
  }
}
