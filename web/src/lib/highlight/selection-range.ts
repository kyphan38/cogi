import type { CSSProperties } from "react";
import type { TextRange } from "@/lib/text/sentences";

export function selectionOffsetsWithin(el: HTMLElement): TextRange | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!el.contains(range.commonAncestorContainer)) return null;
  const pre = range.cloneRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  pre.setEnd(range.endContainer, range.endOffset);
  const end = pre.toString().length;
  if (end <= start) return null;
  return { start, end };
}

export function rangesEqual(a: TextRange, b: TextRange): boolean {
  return a.start === b.start && a.end === b.end;
}

export function overlaps(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.max(a0, b0) < Math.min(a1, b1);
}

/** The DOM point at a text offset, walking every text node (marks split the text). */
function pointAt(el: HTMLElement, offset: number): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let node = walker.nextNode();
  while (node) {
    const len = node.textContent?.length ?? 0;
    if (offset <= seen + len) return { node, offset: offset - seen };
    seen += len;
    node = walker.nextNode();
  }
  return null;
}

function rangeRectFromOffsets(
  el: HTMLElement,
  offsets: TextRange,
): DOMRect | null {
  const start = pointAt(el, offsets.start);
  const end = pointAt(el, offsets.end);
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range.getBoundingClientRect();
}

export function getAnchorRect(
  el: HTMLElement,
  offsets: TextRange,
): DOMRect | null {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    const live = sel.getRangeAt(0);
    if (el.contains(live.commonAncestorContainer)) {
      const rect = live.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) return rect;
    }
  }
  return rangeRectFromOffsets(el, offsets);
}

export function computeFloatingPosition(
  anchor: DOMRect,
  panelHeightEstimate = 280,
): CSSProperties {
  const margin = 8;
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const width = Math.min(360, viewportW - margin * 2);
  let left = anchor.left + anchor.width / 2 - width / 2;
  left = Math.max(margin, Math.min(left, viewportW - width - margin));

  const spaceBelow = viewportH - anchor.bottom - margin;
  const spaceAbove = anchor.top - margin;
  const placeBelow =
    spaceBelow >= Math.min(panelHeightEstimate, 160) || spaceBelow >= spaceAbove;

  const maxHeight = Math.min(
    420,
    Math.max(120, (placeBelow ? spaceBelow : spaceAbove) - margin),
  );

  if (placeBelow) {
    return {
      position: "fixed",
      top: anchor.bottom + margin,
      left,
      width,
      maxHeight,
    };
  }

  return {
    position: "fixed",
    top: Math.max(margin, anchor.top - margin - maxHeight),
    left,
    width,
    maxHeight,
  };
}
