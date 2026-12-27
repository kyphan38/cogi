"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { PageHeader } from "@/components/shared/PageHeader";
import { FIGURE, FIELD } from "@/components/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { dueTerms, termStatus } from "@/lib/exercise/term-review";
import { collectTerms, type LearnedTerm } from "@/lib/exercise/terms";
import { ankiFileName, termsToAnkiText } from "@/lib/exercise/terms-export";
import { useExerciseLists, useTermStates } from "@/lib/hooks/useExerciseLists";
import { localDay, type ReviewStatus } from "@/lib/review/schedule";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<ReviewStatus, string> = { due: "Due", learning: "Learning", known: "Known" };

/** Save every term as a cards file for the /anki-import skill (PLAN-retention.md R3). */
function downloadForAnki(terms: LearnedTerm[], day: string) {
  const url = URL.createObjectURL(new Blob([termsToAnkiText(terms)], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = ankiFileName(day);
  a.click();
  URL.revokeObjectURL(url);
}

/** "Terms": every idea met in "Learn first", rendered as flat hairline rows. */
export default function TermsPage() {
  const { value: lists, error: listsError } = useExerciseLists("TermsPage");
  const { value: states, error: statesError } = useTermStates();
  const [query, setQuery] = useState("");
  const [today] = useState(() => localDay(new Date()));
  const failed = Boolean(listsError || statesError);
  const terms = useMemo<LearnedTerm[] | null>(
    () => (lists && states ? collectTerms([...lists.completed, ...lists.incomplete]) : failed ? [] : null),
    [lists, states, failed],
  );

  const q = query.trim().toLowerCase();
  const shown = (terms ?? []).filter(
    (t) => !q || t.term.toLowerCase().includes(q) || t.plain.toLowerCase().includes(q),
  );

  const due = terms && states ? dueTerms(terms, states, today).length : 0;

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-9 px-4 pt-8 pb-24 sm:px-6">
      <div className="space-y-2">
        <PageHeader
          title="Terms"
          sub={<>From &ldquo;Learn first&rdquo;. Review before your next exercise.</>}
        />
        {terms && terms.length > 0 ? (
          <p className="flex items-baseline gap-2.5">
            <b className={FIGURE}>{terms.length}</b>
            <span className="text-body text-muted-foreground">
              {terms.length === 1 ? "term" : "terms"}
              {due > 0 ? ` · ${due} due` : ""}
            </span>
          </p>
        ) : null}
      </div>

      {terms && terms.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          {due > 0 ? (
            <Link href="/terms/review" className={cn(buttonVariants())} data-testid="terms-review-link">
              Review {Math.min(due, 5)} {due === 1 ? "term" : "terms"}
            </Link>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            onClick={() => downloadForAnki(terms, today)}
            data-testid="terms-anki-export"
          >
            Export for Anki
          </Button>
        </div>
      ) : null}

      {terms && terms.length > 0 ? (
        <input
          type="search"
          aria-label="Search terms"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={FIELD}
        />
      ) : null}

      {terms === null ? (
        <p className="text-body text-muted-foreground">Loading…</p>
      ) : terms.length === 0 ? (
        <p className="text-body italic text-muted-foreground">
          No terms yet. Do a Life situations exercise to collect your first ones.
        </p>
      ) : shown.length === 0 ? (
        <p className="text-body italic text-muted-foreground">
          No terms match &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <ul className="divide-y divide-border border-y border-border" data-testid="terms-list">
          {shown.map((t) => (
            <li key={t.term} className="space-y-1 py-3.5 text-body">
              <p className="flex items-baseline justify-between gap-3">
                <span className="font-medium text-foreground">{t.term}</span>
                <span className="shrink-0 text-meta text-muted-foreground" data-testid="term-status">
                  {STATUS_LABEL[termStatus(t, states ?? {}, today)]}
                </span>
              </p>
              <p>{t.plain}</p>
              <p className="text-muted-foreground">Example: {t.example}</p>
              <p className="text-meta text-muted-foreground">
                Seen in:{" "}
                {t.seenIn.slice(0, 3).map((s, i) => (
                  <span key={s.id}>
                    {i > 0 ? ", " : ""}
                    <Link
                      className="font-medium text-foreground"
                      href={`/exercise/history?openExercise=${encodeURIComponent(s.id)}`}
                    >
                      {s.title}
                    </Link>
                  </span>
                ))}
                {t.seenIn.length > 3 ? ` and ${t.seenIn.length - 3} more` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
