import { aiFetch, safeAiJson } from "@/lib/api/ai-fetch";
import { readSessionState, writeSessionState } from "@/lib/session-state";
import { handoffFor, saveScenarioHandoff, SCENARIO_MODES, type ScenarioMode } from "@/lib/topics/scenario-handoff";
import type { TopicIdea } from "@/lib/topics/topic-ideas";
import type { ThinkingType } from "@/lib/types/exercise";

/** Own text shorter than this is too thin to build an exercise on. */
export const MIN_OWN_TEXT = 10;

/** Shared sessionStorage key so Today's sheet and /reasoning keep one draft. */
export const NEW_EXERCISE_STATE_KEY = "cogi:new-exercise";

/** What /reasoning and Today's New exercise sheet store for this tab. */
export interface NewExerciseDraftState {
  text: string;
  mode: ThinkingType | null;
  groupId: string;
  domain: string;
  ideas: TopicIdea[] | null;
}

type Recommendation = { mode: string; reason: string };

export const isScenarioMode = (m: string | null): m is ScenarioMode =>
  m != null && (SCENARIO_MODES as readonly string[]).includes(m);

export function canStartOwnText(text: string, mode: string | null): boolean {
  return text.trim().length >= MIN_OWN_TEXT && (mode == null || isScenarioMode(mode));
}

export function readNewExerciseDraft(): NewExerciseDraftState | null {
  return readSessionState<NewExerciseDraftState>(NEW_EXERCISE_STATE_KEY);
}

/** Update text and/or mode while keeping any /reasoning filters and topic ideas. */
export function patchNewExerciseDraft(patch: Partial<Pick<NewExerciseDraftState, "text" | "mode">>): void {
  const prev = readNewExerciseDraft();
  writeSessionState(NEW_EXERCISE_STATE_KEY, {
    text: prev?.text ?? "",
    mode: prev?.mode ?? null,
    groupId: prev?.groupId ?? "",
    domain: prev?.domain ?? "",
    ideas: prev?.ideas ?? null,
    ...patch,
  } satisfies NewExerciseDraftState);
}

/** Clear only the draft text after a successful start, keeping saved filters/ideas. */
export function clearNewExerciseDraftText(): void {
  const prev = readNewExerciseDraft();
  if (!prev) return;
  writeSessionState(NEW_EXERCISE_STATE_KEY, { ...prev, text: "" } satisfies NewExerciseDraftState);
}

export function launchOwnScenario(mode: ScenarioMode, text: string): string {
  const h = handoffFor(mode, text);
  saveScenarioHandoff(h);
  return `/exercise/${mode}?source=${h.source}`;
}

export async function resolveOwnExerciseHref(
  text: string,
  mode: string | null,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (isScenarioMode(mode)) return launchOwnScenario(mode, text);
  const res = await aiFetch("/api/ai/recommend-mode", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: text.trim().slice(0, 1200) }),
    signal,
  });
  const json = await safeAiJson<{ ok: boolean; recommendations?: Recommendation[]; error?: string }>(res);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const best = json.recommendations?.map((r) => r.mode).find(isScenarioMode);
  if (!json.ok || !best) throw new Error(json.error || "Could not pick a mode.");
  return launchOwnScenario(best, text);
}
