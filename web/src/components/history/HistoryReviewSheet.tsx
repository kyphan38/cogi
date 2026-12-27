"use client";

import type { Dispatch, SetStateAction } from "react";

import { HistoryDetailBody } from "@/components/history/HistoryDetailBody";
import { RedoPanel } from "@/components/history/RedoPanel";
import { WORD_LINK } from "@/components/shared/Section";
import { SHEET } from "@/components/ui";
import { SheetCloseButton, SheetShell } from "@/components/ui/sheet-shell";
import type { Exercise } from "@/lib/types/exercise";

/** Slide-up sheet showing one completed exercise's review without scrolling down the page. */
export function HistoryReviewSheet({
  detailEx,
  setDetailEx,
  detailError,
  onRetry,
  allCompletedRows,
  locked,
  onClose,
  onDelete,
}: {
  detailEx: Exercise | null;
  setDetailEx: Dispatch<SetStateAction<Exercise | null>>;
  detailError: boolean;
  onRetry: () => void;
  allCompletedRows: Exercise[];
  locked: boolean;
  onClose: () => void;
  onDelete: (ex: Exercise) => void;
}) {
  return (
    <SheetShell
      onClose={onClose}
      locked={locked}
      labelledBy="history-review-title"
      className={SHEET}
      header={
        <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
          <div className="min-w-0">
            <h2 id="history-review-title" className="text-lead font-semibold text-foreground">
              Review
            </h2>
            {detailEx ? <p className="section-label">{detailEx.type}</p> : null}
          </div>
          <div className="flex shrink-0 items-baseline gap-4 pt-0.5">
            {detailEx ? (
              <button
                type="button"
                className={WORD_LINK}
                aria-label={`Delete exercise: ${detailEx.title}`}
                onClick={() => onDelete(detailEx)}
              >
                Delete
              </button>
            ) : null}
            <SheetCloseButton className={WORD_LINK}>Close</SheetCloseButton>
          </div>
        </div>
      }
    >
      <div id="history-review" className="space-y-6 pt-4 text-body">
        {detailError ? (
          <p className="py-4 text-body text-muted-foreground" role="alert">
            Could not load this exercise.{" "}
            <button type="button" onClick={onRetry} className="font-medium text-foreground">
              Try again
            </button>
          </p>
        ) : !detailEx ? (
          <p className="py-4 text-body text-muted-foreground">Loading…</p>
        ) : (
          <>
            <RedoPanel key={detailEx.id} ex={detailEx} completed={allCompletedRows} />
            <HistoryDetailBody detailEx={detailEx} setDetailEx={setDetailEx} />
          </>
        )}
      </div>
    </SheetShell>
  );
}
