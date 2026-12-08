import { describe, expect, it } from "vitest";
import type { UserHighlight } from "@/lib/types/exercise";
import { freePieces, highlightOver, sentencePieces } from "./passage-pieces";

function makeHighlight(
  id: string,
  passage: string,
  startOffset: number,
  endOffset: number,
): UserHighlight {
  return {
    id,
    startOffset,
    endOffset,
    text: passage.slice(startOffset, endOffset),
    tag: "valid_point",
  };
}

describe("highlightOver", () => {
  it("returns null when no highlight overlaps the range", () => {
    const passage = "First sentence. Second sentence.";
    const h = makeHighlight("h1", passage, 0, 5);
    expect(highlightOver([h], { start: 5, end: 15 })).toBeNull();
    expect(highlightOver([], { start: 0, end: 10 })).toBeNull();
  });

  it("returns the matching highlight when a range overlaps", () => {
    const passage = "First sentence. Second sentence.";
    const h = makeHighlight("h1", passage, 0, 15);
    expect(highlightOver([h], { start: 10, end: 20 })).toBe(h);
  });
});

describe("sentencePieces", () => {
  it("covers the whole passage with no gaps and marks a highlighted sentence", () => {
    const passage = "First sentence. Second sentence. Third sentence.";
    const secondStart = passage.indexOf("Second sentence.");
    const secondEnd = secondStart + "Second sentence.".length;
    const h = makeHighlight("h1", passage, secondStart, secondEnd);

    const pieces = sentencePieces(passage, [h]);
    const joined = pieces.map((p) => passage.slice(p.start, p.end)).join("");
    expect(joined).toBe(passage);

    for (let i = 1; i < pieces.length; i++) {
      expect(pieces[i].start).toBe(pieces[i - 1].end);
    }

    const highlighted = pieces.filter((p) => p.highlight !== null);
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0].highlight).toBe(h);
    expect(passage.slice(highlighted[0].start, highlighted[0].end)).toBe("Second sentence.");
  });
});

describe("freePieces", () => {
  it("returns one plain piece when there are no highlights", () => {
    const passage = "Plain text without highlights.";
    const pieces = freePieces(passage, []);
    expect(pieces).toEqual([
      { start: 0, end: passage.length, sentence: null, highlight: null },
    ]);
  });

  it("splits at highlight edges in order", () => {
    const passage = "Alpha beta gamma delta.";
    const h1 = makeHighlight("h1", passage, 6, 10);
    const h2 = makeHighlight("h2", passage, 17, 22);
    const pieces = freePieces(passage, [h2, h1]);

    expect(pieces.map((p) => [passage.slice(p.start, p.end), p.highlight?.id ?? null])).toEqual([
      ["Alpha ", null],
      ["beta", "h1"],
      [" gamma ", null],
      ["delta", "h2"],
      [".", null],
    ]);
  });

  it("skips an empty or fully overlapped highlight", () => {
    const passage = "Alpha beta gamma.";
    const h1 = makeHighlight("h1", passage, 0, 10);
    const overlapped = makeHighlight("h2", passage, 2, 8);
    const empty = makeHighlight("h3", passage, 12, 12);

    const pieces = freePieces(passage, [h1, overlapped, empty]);
    expect(pieces.map((p) => [passage.slice(p.start, p.end), p.highlight?.id ?? null])).toEqual([
      ["Alpha beta", "h1"],
      [" gamma.", null],
    ]);
  });
});
