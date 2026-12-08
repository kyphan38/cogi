import type { UserHighlight } from "@/lib/types/exercise";
import { splitSentences, type TextRange } from "@/lib/text/sentences";
import { overlaps } from "./selection-range";

export type PassagePiece = {
  start: number;
  end: number;
  /** The sentence this piece is (sentence mode); null for the space between. */
  sentence: TextRange | null;
  /** The highlight covering this piece, if any. */
  highlight: UserHighlight | null;
};

export function highlightOver(highlights: UserHighlight[], r: TextRange): UserHighlight | null {
  return highlights.find((h) => overlaps(r.start, r.end, h.startOffset, h.endOffset)) ?? null;
}

/** Sentence mode: one piece per sentence and per gap between sentences. */
export function sentencePieces(passage: string, highlights: UserHighlight[]): PassagePiece[] {
  const pieces: PassagePiece[] = [];
  let at = 0;
  for (const s of splitSentences(passage)) {
    if (s.start > at) pieces.push({ start: at, end: s.start, sentence: null, highlight: null });
    pieces.push({ start: s.start, end: s.end, sentence: s, highlight: highlightOver(highlights, s) });
    at = s.end;
  }
  if (at < passage.length) pieces.push({ start: at, end: passage.length, sentence: null, highlight: null });
  return pieces;
}

/** Free mode: split at highlight edges so highlights show in place. */
export function freePieces(passage: string, highlights: UserHighlight[]): PassagePiece[] {
  const sorted = [...highlights].sort((a, b) => a.startOffset - b.startOffset);
  const pieces: PassagePiece[] = [];
  let at = 0;
  for (const h of sorted) {
    const start = Math.max(at, h.startOffset);
    const end = Math.min(passage.length, h.endOffset);
    if (end <= start) continue;
    if (start > at) pieces.push({ start: at, end: start, sentence: null, highlight: null });
    pieces.push({ start, end, sentence: null, highlight: h });
    at = end;
  }
  if (at < passage.length) pieces.push({ start: at, end: passage.length, sentence: null, highlight: null });
  return pieces;
}
