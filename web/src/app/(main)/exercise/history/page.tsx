"use client";

import { Suspense, useMemo, useState } from "react";

import { CalibrationHistoryCard } from "@/components/exercises/CalibrationHistoryCard";
import { DeleteExerciseSheet } from "@/components/history/DeleteExerciseSheet";
import HistoryActivityHeatmap from "@/components/history/HistoryActivityHeatmap";
import { HistoryFilters } from "@/components/history/HistoryFilters";
import { HistoryReviewSheet } from "@/components/history/HistoryReviewSheet";
import { useHistoryPage } from "@/components/history/useHistoryPage";
import { MonthlyReviewSection } from "@/components/monthly/MonthlyReviewSection";
import { PageHeader } from "@/components/shared/PageHeader";
import { Section, WORD_LINK } from "@/components/shared/Section";
import { FIGURE } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { HistoryExerciseListSkeleton } from "@/components/ui/history-exercise-list-skeleton";
import { formatDate } from "@/lib/history";
import { completedThisMonth } from "@/lib/history-view";
import { localDay } from "@/lib/review/schedule";
import { isAnalyticalExercise } from "@/lib/types/exercise";
import { cn } from "@/lib/utils";

const EXERCISE_META_BADGE = "ml-2 text-label uppercase text-muted-foreground";

function HistoryPageInner() {
  const h = useHistoryPage();
  const [today] = useState(() => localDay(new Date()));
  const monthCount = useMemo(
    () => completedThisMonth(h.allCompletedRows, today),
    [h.allCompletedRows, today],
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-9 px-4 pt-8 pb-24 sm:px-6">
      <div className="space-y-2">
        <PageHeader title="Exercises" />
        {h.allCompletedRows.length > 0 ? (
          <p className="flex items-baseline gap-2.5">
            <b className={FIGURE}>{h.allCompletedRows.length}</b>
            <span className="text-body text-muted-foreground">
              completed{monthCount > 0 ? ` · ${monthCount} this month` : ""}
            </span>
          </p>
        ) : null}
      </div>

      {h.openExerciseHiddenByFilters ? (
        <Alert>
          <AlertTitle className="text-body">Linked exercise is hidden by filters</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 text-meta sm:flex-row sm:items-center sm:justify-between">
            <span>Clear filters to show it in the list below.</span>
            <Button type="button" size="sm" variant="secondary" onClick={h.clearHistoryFilters}>
              Clear filters
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {h.openExerciseMissing ? (
        <Alert variant="destructive">
          <AlertTitle className="text-body">Exercise not found</AlertTitle>
          <AlertDescription className="text-meta">
            No completed exercise with this id is in your history. It may have been removed.
          </AlertDescription>
        </Alert>
      ) : null}

      <Section
        title="Activity"
        action={
          <p className="text-meta tabular-nums text-muted-foreground">
            Streak: <span className="font-medium text-foreground">{h.streakDays}</span> day
            {h.streakDays === 1 ? "" : "s"}
          </p>
        }
      >
        <HistoryActivityHeatmap rows={h.rows} onOpenExercise={h.openFromActivity} />
      </Section>

      <MonthlyReviewSection completed={h.allCompletedRows} />

      <CalibrationHistoryCard rows={h.rows} />

      {h.showFilters ? (
        <HistoryFilters
          typeFilter={h.typeFilter}
          setTypeFilter={h.setTypeFilter}
          domainQ={h.domainQ}
          setDomainQ={h.setDomainQ}
          fromDate={h.fromDate}
          setFromDate={h.setFromDate}
          toDate={h.toDate}
          setToDate={h.setToDate}
          filtersActive={h.filtersActive}
          onClear={h.clearHistoryFilters}
        />
      ) : null}

      <Section
        title="Completed exercises"
        action={
          h.filtersActive ? null : (
            <button
              type="button"
              className={WORD_LINK}
              aria-expanded={h.showFilters}
              onClick={() => h.setFiltersOpen((o) => !o)}
            >
              {h.showFilters ? "hide filters" : "filters"}
            </button>
          )
        }
      >
        {!h.filteredListReady ? (
          <HistoryExerciseListSkeleton />
        ) : h.shown.length === 0 ? (
          <p className="text-body italic text-muted-foreground">No exercises match these filters.</p>
        ) : (
          <ul className="divide-y border-y">
            {h.shown.map((ex) => (
              <li
                key={ex.id}
                ref={h.flip(ex.id)}
                className={h.goingIds.has(ex.id) ? "row-out" : undefined}
                aria-hidden={h.goingIds.has(ex.id) || undefined}
                inert={h.goingIds.has(ex.id)}
              >
                <div
                  className={cn(
                    "group relative text-body transition-colors",
                    h.selectedId === ex.id ? "bg-muted/60" : "hover:bg-muted/30",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => h.setSelectedId(ex.id)}
                    aria-current={h.selectedId === ex.id ? "true" : undefined}
                    className="w-full py-3 pr-18 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">
                        {ex.title}
                        {isAnalyticalExercise(ex) && ex.source === "real_data" ? (
                          <span className={EXERCISE_META_BADGE}>Real data</span>
                        ) : isAnalyticalExercise(ex) && ex.isSoundReasoning === true ? (
                          <span className={EXERCISE_META_BADGE}>Sound reasoning</span>
                        ) : null}
                        {"redoOf" in ex && ex.redoOf ? <span className={EXERCISE_META_BADGE}>Redo</span> : null}
                      </span>
                      <span className="text-meta text-muted-foreground">{formatDate(ex.completedAt!)}</span>
                    </div>
                    <p className="mt-1 flex min-w-0 items-baseline gap-2 text-meta text-muted-foreground">
                      <span className="section-label shrink-0">{ex.type}</span>
                      <span className="min-w-0 truncate">{ex.domain}</span>
                    </p>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute top-2.5 right-1 z-10 rounded-md text-muted-foreground opacity-60 transition-[opacity,color] duration-150 hover:text-foreground hover:opacity-100 md:pointer-events-none md:opacity-0 md:hover:opacity-100 md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:focus-visible:pointer-events-auto md:focus-visible:opacity-100"
                    aria-label={`Delete exercise: ${ex.title}`}
                    title="Remove from history"
                    onClick={(e) => {
                      e.stopPropagation();
                      h.openDeleteDialog(ex);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {h.selectedId && !h.openExerciseMissing ? (
        <HistoryReviewSheet
          detailEx={h.detailEx}
          setDetailEx={h.setDetailEx}
          detailError={h.detailError}
          onRetry={h.retryDetail}
          allCompletedRows={h.allCompletedRows}
          locked={Boolean(h.pendingDelete)}
          onClose={h.closeReview}
          onDelete={h.openDeleteDialog}
        />
      ) : null}

      {h.pendingDelete ? (
        <DeleteExerciseSheet
          title={h.pendingDelete.title}
          phrase={h.deletePhrase}
          onPhraseChange={h.setDeletePhrase}
          submitting={h.deleteSubmitting}
          error={h.deleteErr}
          onCancel={h.closeDeleteDialog}
          onConfirm={() => void h.confirmDeleteExercise()}
        />
      ) : null}
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-3xl flex-col gap-6 p-6">
          <p className="text-body text-muted-foreground">Loading history…</p>
          <HistoryExerciseListSkeleton />
        </div>
      }
    >
      <HistoryPageInner />
    </Suspense>
  );
}
