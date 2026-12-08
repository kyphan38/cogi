import { NextResponse } from "next/server";
import { generateAnalyticalExerciseRaw } from "@/lib/ai/gemini";
import { retryOnTimeout } from "@/lib/ai/retry-on-timeout";
import {
  COACHING_RETRY_SUFFIX,
  parseCoachingJson,
} from "@/lib/ai/validators/perspective-structured";
import { analyticalCoachingToMarkdown } from "@/lib/perspective/format-structured";
import { SUPPORT_MESSAGE } from "@/lib/exercise/crisis-safety";
import type { CoachingStructured } from "@/lib/types/perspective";

/** Coaching call: a longer timeout than the default, and one retry when it still runs out. */
export function coachingRaw(prompt: string): Promise<string> {
  return retryOnTimeout(() => generateAnalyticalExerciseRaw(prompt, "thinking", 35_000));
}

/**
 * Coaching feedback (Systems, Evaluative): generate, check every required ref is
 * covered, retry once with the reason. `heading` turns a ref into a readable line.
 */
export async function generateCoaching(
  prompt: string,
  languageAppendix: string | undefined,
  refs: { required: string[]; allowed: string[]; requireMetaNote?: boolean; takeawaysOptional?: boolean },
  heading: (ref: string) => string,
  /** A reason to retry once when the reply parses but is incomplete; the second reply is kept. */
  retryIf?: (data: CoachingStructured) => string | null,
): Promise<{ structured: CoachingStructured; text: string }> {
  const fullPrompt = [prompt, languageAppendix].filter(Boolean).join("\n\n");
  const parse = (raw: string) =>
    parseCoachingJson(raw, {
      requiredRefs: refs.required,
      allowedRefs: refs.allowed,
      requireMetaNote: refs.requireMetaNote,
      takeawaysOptional: refs.takeawaysOptional,
    });
  let parsed = parse(await coachingRaw(fullPrompt));
  const incomplete = parsed.success ? retryIf?.(parsed.data) : null;
  if (incomplete) {
    const second = parse(
      await coachingRaw(`${fullPrompt}\n${COACHING_RETRY_SUFFIX}\nReason: ${incomplete}`),
    );
    if (second.success) parsed = second;
  } else if (!parsed.success) {
    parsed = parse(
      await coachingRaw(
        `${fullPrompt}\n${COACHING_RETRY_SUFFIX}\nReason: ${parsed.error}`,
      ),
    );
  }
  if (!parsed.success) throw new Error(parsed.error);
  return { structured: parsed.data, text: analyticalCoachingToMarkdown(parsed.data, heading) };
}

/** What the user wrote needs real support: no coaching, the app shows a support message. */
export function safetyConcernResponse() {
  return NextResponse.json({ ok: false, safety: "concern", error: SUPPORT_MESSAGE.title });
}

export function coachingErrorResponse(e: unknown): NextResponse {
  const message = e instanceof Error ? e.message : "Unknown error";
  const timeout = e instanceof Error && (e.name === "AbortError" || /time(d)? ?out/i.test(e.message));
  return NextResponse.json(
    { ok: false, error: timeout ? "Exercise generation timed out. Please try again." : message },
    { status: timeout ? 504 : 500 },
  );
}

export function generationErrorResponse(e: unknown): NextResponse {
  const isTimeout =
    e instanceof Error &&
    (e.name === "AbortError" || e.message.includes("timed out") || e.message.includes("timeout"));
  if (isTimeout) {
    return NextResponse.json(
      { ok: false, error: "Exercise generation timed out. Please try again." },
      { status: 504 },
    );
  }
  const message = e instanceof Error ? e.message : "Unknown error";
  return NextResponse.json({ ok: false, error: message }, { status: 500 });
}
