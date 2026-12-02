import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearLocalDraft, draftKey, readLocalDraft, writeLocalDraft } from "./draft-storage";

function createMockLS() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
    get length() {
      return store.size;
    },
    key: (i: number) => [...store.keys()][i] ?? null,
  };
}

describe("draft-storage", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMockLS());
  });

  it("writes and reads a valid UID-scoped draft", () => {
    const key = draftKey("cogi", "u1", "quick");
    writeLocalDraft(key, { answer: "hello" }, 1_000);
    expect(readLocalDraft<{ answer: string }>(key, { now: 2_000 })).toEqual({
      v: 1,
      savedAt: 1_000,
      data: { answer: "hello" },
    });
  });

  it("drops expired drafts beyond TTL", () => {
    const key = draftKey("cogi", "u1", "quick");
    writeLocalDraft(key, { answer: "old" }, 1_000);
    expect(readLocalDraft(key, { ttlMs: 5_000, now: 7_000 })).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("ignores drafts older than server doc updatedAt (H2)", () => {
    const key = draftKey("cogi", "u1", "ex1");
    writeLocalDraft(key, { takeaway: "stale" }, 5_000);
    expect(readLocalDraft(key, { minSavedAt: 6_000, now: 7_000 })).toBeNull();
    expect(readLocalDraft(key, { minSavedAt: 4_000, now: 7_000 })?.data).toEqual({ takeaway: "stale" });
    clearLocalDraft(key);
    expect(readLocalDraft(key, { now: 7_000 })).toBeNull();
  });
});
