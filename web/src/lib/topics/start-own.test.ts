import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canStartOwnText,
  clearNewExerciseDraftText,
  isScenarioMode,
  NEW_EXERCISE_STATE_KEY,
  patchNewExerciseDraft,
  readNewExerciseDraft,
  resolveOwnExerciseHref,
} from "./start-own";

describe("start-own", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("recognises scenario modes only", () => {
    expect(isScenarioMode("systems")).toBe(true);
    expect(isScenarioMode("evaluative")).toBe(true);
    expect(isScenarioMode("calibration")).toBe(false);
    expect(isScenarioMode(null)).toBe(false);
  });

  it("checks minimum text length and mode compatibility", () => {
    expect(canStartOwnText("short", null)).toBe(false);
    expect(canStartOwnText("  1234567890  ", null)).toBe(true);
    expect(canStartOwnText("This is a real decision to think through.", "systems")).toBe(true);
    expect(canStartOwnText("This is a real decision to think through.", "calibration")).toBe(false);
  });

  it("keeps other draft fields when patching or clearing text", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
    store.set(
      NEW_EXERCISE_STATE_KEY,
      JSON.stringify({ text: "initial", mode: "systems", groupId: "biz", domain: "Pricing", ideas: null }),
    );
    patchNewExerciseDraft({ text: "updated prompt" });
    expect(readNewExerciseDraft()).toEqual({
      text: "updated prompt",
      mode: "systems",
      groupId: "biz",
      domain: "Pricing",
      ideas: null,
    });
    clearNewExerciseDraftText();
    expect(readNewExerciseDraft()).toEqual({
      text: "",
      mode: "systems",
      groupId: "biz",
      domain: "Pricing",
      ideas: null,
    });
  });

  it("aborts immediately when signal is already aborted", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(resolveOwnExerciseHref("A valid prompt text", "systems", ac.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
