"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import type { TagType, UserHighlight } from "@/lib/types/exercise";
import {
  isGeopoliticsSemanticTag,
  ANALYTICAL_TAG_OPTIONS,
  TAG_LABELS,
} from "@/lib/exercise/tag-labels";
import type { TextRange } from "@/lib/text/sentences";
import { HighlightTagBadge } from "@/components/exercises/HighlightTagBadge";
import { SemanticTagPicker } from "@/components/exercises/SemanticTagPicker";
import { Button } from "@/components/ui/button";
import {
  computeFloatingPosition,
  getAnchorRect,
  overlaps,
  rangesEqual,
  selectionOffsetsWithin,
} from "@/lib/highlight/selection-range";
import {
  freePieces,
  sentencePieces,
  type PassagePiece,
} from "@/lib/highlight/passage-pieces";
import { cn } from "@/lib/utils";

/** What the open picker acts on: a new range, or an existing highlight to change. */
type Pending = { range: TextRange; editingId: string | null };

export interface HighlightTagProps {
  passage: string;
  highlights: UserHighlight[];
  onChange: (next: UserHighlight[]) => void;
  onSelectionOverlap: () => void;
  tagOptions?: TagType[];
  /**
   * "sentence": tap a sentence to tag it (one step, no exact selection needed).
   * "free": select any text, then tap the selection to tag it.
   */
  selectionMode?: "sentence" | "free";
  /** Show the check question under each tag in the picker (hidden at Expert). */
  showQuestions?: boolean;
}

export function HighlightTag({
  passage,
  highlights,
  onChange,
  onSelectionOverlap,
  tagOptions = ANALYTICAL_TAG_OPTIONS,
  selectionMode = "free",
  showQuestions = true,
}: HighlightTagProps) {
  const ref = useRef<HTMLDivElement>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const selectionChangeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastStageAtRef = useRef(0);
  const [staged, setStaged] = useState<TextRange | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties | null>(null);
  const [hintStyle, setHintStyle] = useState<CSSProperties | null>(null);
  const sentenceMode = selectionMode === "sentence";

  const pieces = useMemo(
    () => (sentenceMode ? sentencePieces(passage, highlights) : freePieces(passage, highlights)),
    [sentenceMode, passage, highlights],
  );
  const editing = pending?.editingId
    ? highlights.find((h) => h.id === pending.editingId) ?? null
    : null;

  const updateAnchorPositions = useCallback(
    (offsets: TextRange, forPicker: boolean) => {
      const el = ref.current;
      if (!el) return;
      const anchor = anchorElRef.current?.isConnected
        ? anchorElRef.current.getBoundingClientRect()
        : getAnchorRect(el, offsets);
      if (!anchor) return;
      if (forPicker) {
        setPopoverStyle(computeFloatingPosition(anchor));
        setHintStyle(null);
      } else {
        const hintPos = computeFloatingPosition(anchor, 40);
        setHintStyle({
          ...hintPos,
          maxHeight: undefined,
          top: hintPos.top,
        });
        setPopoverStyle(null);
      }
    },
    [],
  );

  const clearAll = useCallback(() => {
    setStaged(null);
    setPending(null);
    setPopoverStyle(null);
    setHintStyle(null);
    anchorElRef.current = null;
    window.getSelection()?.removeAllRanges();
  }, []);

  const stageRange = useCallback((range: TextRange) => {
    anchorElRef.current = null;
    setStaged(range);
    setPending(null);
    setPopoverStyle(null);
    lastStageAtRef.current = Date.now();
    updateAnchorPositions(range, false);
  }, [updateAnchorPositions]);

  /** Open the picker for a range, or for an existing highlight when `editingId` is set. */
  const openPicker = useCallback(
    (range: TextRange, editingId: string | null = null, anchorEl: HTMLElement | null = null) => {
      if (!editingId) {
        for (const h of highlights) {
          if (overlaps(range.start, range.end, h.startOffset, h.endOffset)) {
            setPending(null);
            setPopoverStyle(null);
            onSelectionOverlap();
            return;
          }
        }
      }
      anchorElRef.current = anchorEl;
      setPending({ range, editingId });
      setStaged(editingId ? null : range);
      updateAnchorPositions(range, true);
    },
    [highlights, onSelectionOverlap, updateAnchorPositions],
  );

  const readSelectionDeferred = useCallback(
    (onRead: (range: TextRange | null) => void) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = ref.current;
          if (!el) {
            onRead(null);
            return;
          }
          onRead(selectionOffsetsWithin(el));
        });
      });
    },
    [],
  );

  useEffect(() => {
    if (sentenceMode) return;
    const el = ref.current;
    if (!el) return;

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const anchor = sel.anchorNode;
      if (!anchor || !el.contains(anchor)) {
        if (sel.isCollapsed) {
          setStaged(null);
          setPending(null);
          setHintStyle(null);
          setPopoverStyle(null);
        }
        return;
      }

      if (sel.isCollapsed) return;

      if (selectionChangeTimerRef.current) {
        clearTimeout(selectionChangeTimerRef.current);
      }
      selectionChangeTimerRef.current = setTimeout(() => {
        readSelectionDeferred((range) => {
          if (range) stageRange(range);
        });
      }, 120);
    };

    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      if (selectionChangeTimerRef.current) {
        clearTimeout(selectionChangeTimerRef.current);
      }
    };
  }, [sentenceMode, readSelectionDeferred, stageRange]);

  const onPointerUp = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (sentenceMode) return;
    const sel = window.getSelection();
    const markEl = (e.target as HTMLElement).closest<HTMLElement>("[data-highlight-id]");
    // A plain tap on an existing highlight opens it for a tag change.
    if (markEl && (!sel || sel.isCollapsed)) {
      const h = highlights.find((x) => x.id === markEl.dataset.highlightId);
      if (h) {
        openPicker({ start: h.startOffset, end: h.endOffset }, h.id, markEl);
        return;
      }
    }
    readSelectionDeferred((range) => {
      if (!range) {
        if (!pending) clearAll();
        return;
      }

      if (Date.now() - lastStageAtRef.current < 350) {
        return;
      }

      if (staged && rangesEqual(staged, range)) {
        openPicker(range);
        return;
      }

      stageRange(range);
    });
  }, [sentenceMode, highlights, readSelectionDeferred, staged, pending, openPicker, stageRange, clearAll]);

  const onSentence = (piece: PassagePiece, el: HTMLElement) => {
    if (!piece.sentence) return;
    if (piece.highlight) openPicker(piece.sentence, piece.highlight.id, el);
    else openPicker(piece.sentence, null, el);
  };

  useLayoutEffect(() => {
    const offsets = pending?.range ?? staged;
    if (!offsets) return;

    const reposition = () => updateAnchorPositions(offsets, Boolean(pending));

    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [pending, staged, updateAnchorPositions]);

  const applyTag = (tag: TagType) => {
    if (!pending) return;
    if (pending.editingId) {
      onChange(highlights.map((h) => (h.id === pending.editingId ? { ...h, tag } : h)));
      clearAll();
      return;
    }
    const { start, end } = pending.range;
    onChange([
      ...highlights,
      {
        id: crypto.randomUUID(),
        startOffset: start,
        endOffset: end,
        text: passage.slice(start, end),
        tag,
      },
    ]);
    clearAll();
  };

  const remove = (id: string) => {
    onChange(highlights.filter((h) => h.id !== id));
  };

  const pickerPanel = pending && popoverStyle ? (
    <div
      data-testid="tag-picker-region"
      role="dialog"
      aria-label={editing ? "Change the tag" : "Pick a tag for selection"}
      className="fixed z-[200] flex flex-col overflow-hidden rounded-lg border border-border bg-card"
      style={popoverStyle}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="shrink-0 border-b border-border/60 px-3 py-2">
        <span className="text-body text-muted-foreground" data-testid="pick-tag-prompt">
          {editing ? "Change the tag:" : "Pick a tag:"}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-x-none overscroll-contain p-3">
        <SemanticTagPicker
          options={tagOptions}
          onSelect={applyTag}
          selected={editing?.tag}
          showQuestions={showQuestions}
          autoFocusFirst
          className="max-h-none"
        />
      </div>
      <div className="flex shrink-0 gap-2 border-t border-border/60 p-2">
        {editing ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="flex-1"
            onClick={() => {
              remove(editing.id);
              clearAll();
            }}
          >
            Remove
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="flex-1"
          onClick={() => clearAll()}
        >
          Cancel
        </Button>
      </div>
    </div>
  ) : null;

  const hintChip =
    staged && !pending && hintStyle ? (
      <button
        type="button"
        data-testid="tag-selection-hint"
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => openPicker(staged)}
        className="fixed z-[199] rounded-md border border-border bg-primary px-3 py-1.5 text-meta font-medium text-primary-foreground"
        style={hintStyle}
      >
        Tag selection
      </button>
    ) : null;

  const sentenceKeyDown = (piece: PassagePiece) => (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSentence(piece, e.currentTarget);
    }
  };

  return (
    <div className="space-y-4">
      {sentenceMode ? (
        <p className="text-muted-foreground text-body" data-testid="sentence-mode-hint">
          Tap a sentence to tag it. Tap a tagged sentence to change or remove its tag.
        </p>
      ) : (
        <p className="text-muted-foreground text-meta" data-testid="free-mode-hint">
          Select text, then tap it to tag.
        </p>
      )}
      <div
        ref={ref}
        data-testid="text-passage"
        className={cn(
          "touch-manipulation whitespace-pre-wrap border-l-2 border-border pl-4 text-body leading-[1.75] text-foreground",
          sentenceMode ? "select-none" : "select-text cursor-text [-webkit-user-select:text]",
        )}
        onPointerUp={onPointerUp}
        onKeyDown={(e) => {
          if (e.key === "Escape") clearAll();
        }}
        tabIndex={sentenceMode ? undefined : 0}
      >
        {pieces.map((p) => {
          const text = passage.slice(p.start, p.end);
          if (sentenceMode && p.sentence) {
            const open = pending != null && rangesEqual(pending.range, p.sentence);
            return (
              <span
                key={p.start}
                role="button"
                tabIndex={0}
                aria-pressed={p.highlight != null}
                aria-label={
                  p.highlight ? `${text} (tagged ${TAG_LABELS[p.highlight.tag].label})` : undefined
                }
                data-testid="passage-sentence"
                data-tagged={p.highlight ? "true" : undefined}
                className={cn(
                  "cursor-pointer rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-foreground",
                  p.highlight
                    ? "bg-foreground/10"
                    : "hover:bg-foreground/5",
                  open && "bg-foreground/15",
                )}
                onClick={(e) => onSentence(p, e.currentTarget)}
                onKeyDown={sentenceKeyDown(p)}
              >
                {text}
              </span>
            );
          }
          if (p.highlight) {
            return (
              <mark
                key={p.start}
                data-highlight-id={p.highlight.id}
                className="cursor-pointer rounded-sm bg-foreground/10 text-inherit"
              >
                {text}
              </mark>
            );
          }
          // Plain text node, so an untouched passage stays a single text node.
          return <Fragment key={p.start}>{text}</Fragment>;
        })}
      </div>

      {typeof document !== "undefined" && pickerPanel
        ? createPortal(pickerPanel, document.body)
        : null}
      {typeof document !== "undefined" && hintChip
        ? createPortal(hintChip, document.body)
        : null}

      {highlights.length > 0 ? (
        <ul className="space-y-2 text-body">
          {highlights.map((h) => (
            <li
              key={h.id}
              data-testid="highlight-chip"
              className="flex flex-wrap items-start justify-between gap-2 border-t border-border pt-3"
            >
              <div>
                <HighlightTagBadge tag={h.tag} geoContext={tagOptions.some(isGeopoliticsSemanticTag)} />
                <q className="text-faint">{h.text}</q>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => remove(h.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
