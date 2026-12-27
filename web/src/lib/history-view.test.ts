import { describe, expect, it } from "vitest";
import { completedThisMonth, HISTORY_TYPE_OPTIONS } from "./history-view";

describe("history-view", () => {
  it("counts exercises completed in the same local month", () => {
    const rows = [
      { completedAt: null },
      { completedAt: "2026-12-01T12:00:00.000Z" },
      { completedAt: "2026-12-27T12:00:00.000Z" },
      { completedAt: "2026-11-28T12:00:00.000Z" },
      { completedAt: "not-a-date" },
    ];
    expect(completedThisMonth([], "2026-12-27")).toBe(0);
    expect(completedThisMonth(rows, "2026-12-27")).toBe(2);
  });

  it("exposes all filter options starting with All", () => {
    expect(HISTORY_TYPE_OPTIONS[0]).toEqual({ value: "all", label: "All" });
    expect(HISTORY_TYPE_OPTIONS.length).toBe(12);
  });
});
