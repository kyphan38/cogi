"use client";

import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { shuffledOrder } from "@/lib/exercise/guided-candidates";

export interface LearnConcept {
  term: string;
  plain: string;
  example: string;
}

export interface LearnCheck {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

/** The terms of an exercise as a compact list (also used to look them up mid-exercise). */
export function ConceptList({ concepts }: { concepts: LearnConcept[] }) {
  return (
    <ul className="space-y-3" data-testid="concept-list">
      {concepts.map((c) => (
        <li key={c.term} className="border-t border-border pt-3">
          <p className="font-medium text-foreground">{c.term}</p>
          <p className="text-body text-foreground/80">{c.plain}</p>
          <p className="text-body text-muted-foreground">Example: {c.example}</p>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Learn first" (PLAN-learning.md): read the few terms this exercise uses, answer a
 * quick check, then start. The terms hide during the check, so it asks you to recall
 * them, not copy from the list above; one tap shows them again. Answers are option indexes in the original order; the
 * options are shown in an order shuffled by `seed`.
 */
export function LearnFirst({
  concepts,
  checks,
  answers,
  onAnswer,
  onDone,
  seed,
}: {
  concepts: LearnConcept[];
  checks: LearnCheck[];
  answers: (number | undefined)[];
  onAnswer: (checkIndex: number, optionIndex: number) => void;
  onDone: () => void;
  seed: string;
}) {
  const orders = useMemo(
    () => checks.map((c, i) => shuffledOrder(c.options.length, `${seed}-check-${i}`)),
    [checks, seed],
  );
  const answeredCount = checks.filter((_, i) => answers[i] != null).length;
  const allAnswered = answeredCount === checks.length;
  const [checking, setChecking] = useState(() => answers.some((a) => a != null));
  const [peek, setPeek] = useState(false);

  return (
    <div className="space-y-5" data-testid="learn-first">
      <div>
        <p className="text-lead font-medium text-foreground">First, a few ideas you will use in this exercise.</p>
        <p className="text-muted-foreground text-body">Read them, then answer the quick check.</p>
      </div>
      {!checking ? (
        <>
          <ConceptList concepts={concepts} />
          <Button type="button" onClick={() => setChecking(true)}>
            Check yourself
          </Button>
        </>
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            className="text-muted-foreground text-meta hover:text-foreground active:text-foreground"
            onClick={() => setPeek((v) => !v)}
          >
            {peek ? "Hide the ideas" : "Show the ideas again"}
          </button>
          {peek ? <ConceptList concepts={concepts} /> : null}
        </div>
      )}
      {checking ? checks.map((check, ci) => {
        const picked = answers[ci];
        return (
          <div key={ci} className="space-y-2" data-testid="concept-check">
            <p className="text-body font-medium text-foreground">Quick check: {check.question}</p>
            <div className="grid gap-2" role="radiogroup" aria-label={check.question}>
              {orders[ci]!.map((oi) => {
                const isPicked = picked === oi;
                const isAnswer = picked != null && oi === check.answerIndex;
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    disabled={picked != null}
                    onClick={() => onAnswer(ci, oi)}
                    className={cn(
                      "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left text-body disabled:cursor-default",
                      isAnswer ? "border-foreground bg-muted" : isPicked ? "border-foreground/40" : "border-border hover:bg-muted",
                    )}
                  >
                    {isAnswer ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
                    {isPicked && !isAnswer ? <X className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
                    <span>{check.options[oi]}</span>
                  </button>
                );
              })}
            </div>
            {picked != null ? (
              <p className="text-body" data-testid="concept-check-feedback">
                <span className="font-medium">{picked === check.answerIndex ? "Right. " : "Not quite. "}</span>
                {check.explanation}
              </p>
            ) : null}
          </div>
        );
      }) : null}
      {checking ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={!allAnswered} onClick={onDone}>
            Start the exercise
          </Button>
          {!allAnswered ? (
            <p className="text-meta text-muted-foreground tabular-nums">
              {answeredCount} of {checks.length} answered
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
