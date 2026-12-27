"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";

import { ForecastsDue } from "@/components/dashboard/ForecastsDue";
import { HomeExplore } from "@/components/dashboard/HomeExplore";
import { NewExerciseSheet } from "@/components/dashboard/NewExerciseSheet";
import { NextUp } from "@/components/dashboard/NextUp";
import { TrackRecap } from "@/components/dashboard/TrackRecap";
import { UseCheckRow } from "@/components/dashboard/UseCheckRow";
import { useAdaptiveTrack } from "@/components/dashboard/useAdaptiveTrack";
import { DISCARD_BUTTON_CLASS } from "@/components/dashboard/discard-button";
import { PageHeader } from "@/components/shared/PageHeader";
import { Section, WORD_LINK } from "@/components/shared/Section";
import { FIGURE, ROW } from "@/components/ui";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { deleteExercise, listIncompleteExercises } from "@/lib/db/exercises";
import { TYPE_LABEL } from "@/lib/exercise/exercise-mode-cards";
import { computeStreak } from "@/lib/exercise/streak";
import { dueTerms } from "@/lib/exercise/term-review";
import { collectTerms } from "@/lib/exercise/terms";
import { useExerciseLists, useTermStates } from "@/lib/hooks/useExerciseLists";
import { localDay } from "@/lib/review/schedule";
import { exerciseForGenStep, genTrackProgress, unseenRecap } from "@/lib/tracks/adaptive";
import type { Exercise } from "@/lib/types/exercise";
import { cn } from "@/lib/utils";

/** How many unfinished exercises the page lists. */
const HOME_LIST_SIZE = 5;

const NONE: Exercise[] = [];

function resumeHref(ex: Exercise): string {
  return `/exercise/${ex.type}?resumeId=${ex.id}`;
}

const noSubscribe = () => () => {};

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

/**
 * Today: anchor streak/completion figure, one main action (Next up),
 * due follow-ups, flat hairline actions, and Explore tools.
 */
export function HomeContent() {
  const confirm = useConfirm();
  const [quickNewOpen, setQuickNewOpen] = useState(false);
  const lists = useExerciseLists("HomeContent");
  const completed = lists.value?.completed ?? null;
  const incomplete = lists.value?.incomplete ?? NONE;
  // A failed read only hides the review row.
  const termStates = useTermStates().value;
  const termsDue = useMemo(
    () => (completed && termStates ? dueTerms(collectTerms([...completed, ...incomplete]), termStates, localDay(new Date())).length : 0),
    [completed, incomplete, termStates],
  );
  // The device's date, not the server's: nothing on the server, the date in the browser.
  const today = useSyncExternalStore(noSubscribe, () => DATE_FORMAT.format(new Date()), () => null);

  const discardIncomplete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    // A stray tap on a phone should not lose work.
    if (
      !(await confirm({
        title: "Discard this unfinished exercise? This cannot be undone.",
        confirmLabel: "Discard",
        destructive: true,
      }))
    ) {
      return;
    }
    const now = await lists.fresh();
    if (!now) return;
    lists.set({ ...now, incomplete: now.incomplete.filter((ex) => ex.id !== id) });
    try {
      await deleteExercise(id);
    } catch {
      lists.set({ ...now, incomplete: await listIncompleteExercises().catch(() => now.incomplete) });
    }
  };

  const stats = completed && completed.length > 0 ? { n: completed.length, streak: computeStreak(completed) } : null;

  // The track step's own unfinished exercise is already under Next up.
  const adaptive = useAdaptiveTrack(lists.fresh);
  const track = adaptive.doc?.current ?? null;
  const recap = adaptive.doc ? unseenRecap(adaptive.doc) : null;
  const stepExercise = track && completed ? exerciseForGenStep(incomplete, genTrackProgress(track, completed).next) : undefined;
  const inProgress = incomplete.filter((ex) => ex.id !== stepExercise?.id).slice(0, HOME_LIST_SIZE);

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-9 px-4 pt-8 pb-24 sm:px-6">
      <div className="space-y-2">
        <PageHeader title="Today" />
        {stats ? (
          <div className="space-y-1.5">
            <p className="flex items-baseline gap-2.5">
              <b className={FIGURE}>{stats.streak}</b>
              <span className="text-body text-muted-foreground">day streak</span>
            </p>
            <p className="text-meta text-muted-foreground">
              {today ? `${today} · ` : null}
              <span className="tabular-nums" data-testid="home-stats">
                {stats.n} completed
              </span>
            </p>
          </div>
        ) : today ? (
          <p className="text-meta text-muted-foreground">{today}</p>
        ) : null}
      </div>

      {completed && recap ? (
        <TrackRecap
          recap={recap}
          previous={adaptive.doc?.past[1]}
          completed={completed}
          onSeen={() => void adaptive.markSeen(recap.id)}
        />
      ) : null}

      {completed && track ? (
        <NextUp
          track={track}
          completed={completed}
          incomplete={incomplete}
          busy={adaptive.busy}
          onDiscard={discardIncomplete}
          onSkip={(id) => void adaptive.skip(id)}
          onCloseStale={() => void adaptive.closeStale()}
        />
      ) : null}

      {completed ? <UseCheckRow completed={completed} /> : null}

      <ForecastsDue />

      <Section
        title="Start your own"
        action={
          <Link
            href="/reasoning#all-exercises"
            className={WORD_LINK}
            data-testid="all-exercises-link"
          >
            All exercises
          </Link>
        }
      >
        <div className="border-b border-border">
          <button
            type="button"
            onClick={() => setQuickNewOpen(true)}
            className={cn(ROW, "w-full text-left")}
          >
            <div className="min-w-0">
              <p className="text-body text-foreground">New exercise</p>
              <p className="truncate text-meta text-muted-foreground">
                A decision, a claim, a news story…
              </p>
            </div>
            <span className="shrink-0 text-body text-muted-foreground transition-colors after:ml-1 after:content-['›'] group-hover/row:text-foreground">
              Start
            </span>
          </button>
          <Link href="/quick" className={ROW} data-testid="quick-link">
            <div className="min-w-0">
              <p className="text-body text-foreground">5-minute question</p>
              <p className="truncate text-meta text-muted-foreground">
                Busy day? One question, typed or spoken.
              </p>
            </div>
            <span className="shrink-0 text-body text-muted-foreground transition-colors after:ml-1 after:content-['›'] group-hover/row:text-foreground">
              Open
            </span>
          </Link>
        </div>
      </Section>

      {inProgress.length > 0 ? (
        <Section title="In progress">
          <div className="border-b border-border">
            {inProgress.map((ex) => (
              <div key={ex.id} className="group/item flex min-w-0 items-center gap-1 border-t border-border">
                <Link href={resumeHref(ex)} className="group/row flex min-w-0 flex-1 items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-body">{ex.title}</p>
                    <p className="truncate text-meta text-muted-foreground">
                      {TYPE_LABEL[ex.type] ?? ex.type}
                      {ex.domain ? ` · ${ex.domain}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-body font-medium text-foreground after:ml-1 after:content-['›']">Continue</span>
                </Link>
                <button
                  type="button"
                  aria-label="Discard exercise"
                  onClick={(e) => void discardIncomplete(e, ex.id)}
                  className={DISCARD_BUTTON_CLASS}
                >
                  Discard
                </button>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <HomeExplore completed={completed} termsDue={termsDue} />

      {quickNewOpen ? <NewExerciseSheet onClose={() => setQuickNewOpen(false)} /> : null}
    </main>
  );
}
