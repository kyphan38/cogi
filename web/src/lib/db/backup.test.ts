import { beforeEach, describe, expect, it, vi } from "vitest";

const mockList = vi.fn();
const mockBatchSet = vi.fn();
const mockBatchDelete = vi.fn();
const mockBatchCommit = vi.fn(async () => {});

vi.mock("@/lib/auth/firebase-client", () => ({
  getFirebaseFirestore: () => ({}),
}));

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  writeBatch: () => ({
    set: (...a: unknown[]) => mockBatchSet(...a),
    delete: (...a: unknown[]) => mockBatchDelete(...a),
    commit: () => mockBatchCommit(),
  }),
}));

vi.mock("@/lib/db/firestore", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/db/firestore")>();
  return {
    ...orig,
    listCollectionRows: (...a: unknown[]) => mockList(...a),
    userDocRef: (col: string, id: string) => ({ col, id }),
  };
});

import { buildBackupPayload, importBackupJson } from "./backup";

describe("backup aiJob__ exclusion (H5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("excludes aiJob__* docs from settings during export", async () => {
    mockList.mockImplementation(async (col: string) => {
      if (col === "settings") {
        return [
          { id: "appSettings", languageLevel: "intermediate" },
          { id: "aiJob__perspective_ex1", status: "pending" },
        ];
      }
      return [];
    });

    const payload = await buildBackupPayload();
    expect(payload.settings).toEqual([{ id: "appSettings", languageLevel: "intermediate" }]);
  });

  it("skips aiJob__* docs in both replace deletes and import sets", async () => {
    mockList.mockImplementation(async (col: string) => {
      if (col === "settings") {
        return [
          { id: "appSettings" },
          { id: "aiJob__perspective_ex1" },
        ];
      }
      return [];
    });

    await importBackupJson(
      JSON.stringify({
        exportVersion: 2,
        exportedAt: "2026-01-01T00:00:00Z",
        exercises: [],
        settings: [
          { id: "appSettings", languageLevel: "advanced" },
          { id: "aiJob__brief_World", status: "done" },
        ],
        practicedTopics: [],
      }),
      "replace",
    );

    expect(mockBatchDelete).toHaveBeenCalledTimes(1);
    expect(mockBatchDelete).toHaveBeenCalledWith({ col: "settings", id: "appSettings" });
    expect(mockBatchSet).toHaveBeenCalledTimes(1);
    expect(mockBatchSet).toHaveBeenCalledWith(
      { col: "settings", id: "appSettings" },
      { id: "appSettings", languageLevel: "advanced" },
    );
  });
});
