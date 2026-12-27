"use client";

import { useEffect, useRef } from "react";
import type { TagType } from "@/lib/types/exercise";
import {
  GEOPOLITICS_SEMANTIC_ACCENTS,
  isGeopoliticsSemanticTag,
  TAG_CHECK_QUESTIONS,
  TAG_LABELS,
  tagMarkerClass,
} from "@/lib/exercise/tag-labels";
import { cn } from "@/lib/utils";

export interface SemanticTagPickerProps {
  options: TagType[];
  onSelect: (tag: TagType) => void;
  /** The tag the highlight already has, when changing it. */
  selected?: TagType;
  /** Move focus to the first option when the picker opens. */
  autoFocusFirst?: boolean;
  /** Show each plain tag's check question (default on). */
  showQuestions?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Tag options as buttons, each with the question behind it ("a yes means this tag
 * fits"), so choosing a tag is answering a question rather than guessing a label.
 */
export function SemanticTagPicker({
  options,
  onSelect,
  selected,
  autoFocusFirst,
  showQuestions = true,
  disabled,
  className,
}: SemanticTagPickerProps) {
  const firstRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (autoFocusFirst) firstRef.current?.focus();
  }, [autoFocusFirst]);

  const geoPicker = options.some(isGeopoliticsSemanticTag);

  return (
    <div
      role="toolbar"
      aria-label="Apply tag to selection"
      className={cn(
        "grid grid-cols-1 gap-2 sm:grid-cols-2",
        className,
      )}
    >
      {options.map((tag, i) => {
        // A geopolitics picker gives every row a marker (colour for problems, neutral
        // for Valid Point / Unclear) so the labels line up.
        const geo = geoPicker;
        const marker = geo ? tagMarkerClass(tag) : null;
        const label = isGeopoliticsSemanticTag(tag)
          ? GEOPOLITICS_SEMANTIC_ACCENTS[tag].label
          : TAG_LABELS[tag].label;
        const question = TAG_CHECK_QUESTIONS[tag];
        const isSelected = selected === tag;

        // Geopolitics keeps its compact dot + label row (expert level); plain tags
        // show the question behind them for beginners.
        return (
          <button
            key={tag}
            ref={i === 0 ? firstRef : undefined}
            type="button"
            disabled={disabled}
            aria-pressed={selected ? isSelected : undefined}
            onClick={() => onSelect(tag)}
            className={cn(
              "flex gap-2.5 rounded-lg border px-3 py-2.5 text-left text-body text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50",
              geo ? "items-center" : "flex-col items-start gap-0.5",
              isSelected ? "border-foreground bg-muted" : "border-border bg-transparent",
            )}
          >
            {marker ? (
              <span data-testid="semantic-tag-dot" className={cn("size-2 shrink-0 rounded-full", marker)} aria-hidden />
            ) : null}
            <span className={geo ? undefined : "font-medium"}>{label}</span>
            {!geo && showQuestions && question ? (
              <span className="text-meta font-normal text-muted-foreground">{question}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
