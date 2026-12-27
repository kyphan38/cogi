import { describe, expect, it } from "vitest";
import { dragOffset, leavingItems, reducedMotion, rowChanges, sheetShouldClose } from "./motion";

const a = { id: "a" };
const b = { id: "b" };
const c = { id: "c" };

describe("reducedMotion", () => {
  it("is true in Node, where matchMedia does not exist", () => {
    expect(reducedMotion()).toBe(true);
  });
});

describe("leavingItems", () => {
  it("a removed item is leaving", () => {
    expect(leavingItems([a, b, c], [a, c])).toEqual([b]);
  });
  it("the same list leaves nothing", () => {
    expect(leavingItems([a, b], [a, b])).toEqual([]);
  });
  it("a new item is not leaving", () => {
    expect(leavingItems([a], [a, b])).toEqual([]);
  });
  it("works with number ids", () => {
    expect(leavingItems([{ id: 1 }, { id: 2 }], [{ id: 2 }])).toEqual([{ id: 1 }]);
  });
});

describe("rowChanges", () => {
  it("one added row", () => {
    expect(rowChanges(["a", "b"], ["c", "a", "b"])).toEqual({ added: ["c"], removed: [] });
  });
  it("one removed row", () => {
    expect(rowChanges(["a", "b", "c"], ["a", "c"])).toEqual({ added: [], removed: ["b"] });
  });
  it("nothing changed", () => {
    expect(rowChanges(["a", "b"], ["b", "a"])).toEqual({ added: [], removed: [] });
  });
  it("a swapped list is not an edit", () => {
    expect(rowChanges(["a", "b", "c"], ["x", "y", "z"])).toBeNull();
  });
  it("the limit can be raised", () => {
    expect(rowChanges([], ["a", "b", "c", "d"], 5)).toEqual({
      added: ["a", "b", "c", "d"],
      removed: [],
    });
  });
});

describe("sheetShouldClose", () => {
  it("closes past a quarter of the height", () => {
    expect(sheetShouldClose(101, 400, 0)).toBe(true);
    expect(sheetShouldClose(99, 400, 0)).toBe(false);
  });
  it("closes on a fast downward flick", () => {
    expect(sheetShouldClose(30, 400, 0.6)).toBe(true);
    expect(sheetShouldClose(30, 400, 0.4)).toBe(false);
  });
});

describe("dragOffset", () => {
  it("follows downward drags 1:1 and dampens upward drags", () => {
    expect(dragOffset(40)).toBe(40);
    expect(dragOffset(0)).toBe(0);
    expect(dragOffset(-50)).toBe(-10);
  });
});
