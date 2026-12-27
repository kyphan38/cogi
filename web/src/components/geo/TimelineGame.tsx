"use client";

import { useMemo, useState } from "react";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfidenceSlider } from "@/components/shared/ConfidenceSlider";
import { RankList } from "@/components/exercises/RankList";
import { ActorCards } from "@/components/geo/ActorCards";
import { TimelineAxis } from "@/components/geo/TimelineAxis";
import { cn } from "@/lib/utils";
import {
  confidenceSummary,
  judgeDecision,
  orderQuizEvents,
  type TimelineAnswer,
  type TimelineCase,
  type TimelineResult,
} from "@/lib/geo/timelines";

/** A fixed, non-chronological starting order for the order question. */
function scrambled<T>(items: T[]): T[] {
  const order = [2, 0, 3, 1, 4, 5].filter((i) => i < items.length);
  return order.map((i) => items[i]!);
}

function SourceLink({ url, label }: { url: string; label: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" title={label} aria-label={`Source: ${label}`} className="text-muted-foreground text-meta hover:text-foreground active:text-foreground">
      Source
    </a>
  );
}

/**
 * A timeline with decision points (PLAN-geopolitics.md G4): events appear one at a time;
 * at a decision point the learner chooses and says how sure they are before seeing what
 * really happened. Then: put events in order, and spot the step that calmed the crisis.
 * Choices are compared with history as "close" or "different", never right or wrong.
 */
export function TimelineGame({ timeline, onFinish }: { timeline: TimelineCase; onFinish: (r: TimelineResult) => void }) {
  const { events, decisions } = timeline;
  const [shown, setShown] = useState(0);
  const [answers, setAnswers] = useState<TimelineAnswer[]>([]);
  const [choice, setChoice] = useState<string | null>(null);
  const [confidence, setConfidence] = useState(50);
  const [lastDecisionId, setLastDecisionId] = useState<string | null>(null);
  /** The result of the last decision stays on screen until the learner continues. */
  const [showingResult, setShowingResult] = useState(false);
  const quizEvents = useMemo(() => orderQuizEvents(timeline), [timeline]);
  const [order, setOrder] = useState<string[]>(() => scrambled(quizEvents).map((e) => e.id));
  const [orderChecked, setOrderChecked] = useState(false);
  const [offRamp, setOffRamp] = useState<string | null>(null);
  const [isFinished, setIsFinished] = useState(false);

  const timelineDraft = useLocalDraftSync<{
    shown: number;
    answers: TimelineAnswer[];
    order: string[];
    orderChecked: boolean;
    offRamp: string | null;
  }>(
    `geo_timeline_${timeline.id}`,
    !isFinished,
    { shown, answers, order, orderChecked, offRamp },
    (s) => {
      if (typeof s.shown === "number" && s.shown >= 0 && s.shown <= events.length) setShown(s.shown);
      if (Array.isArray(s.answers)) setAnswers(s.answers);
      if (Array.isArray(s.order) && s.order.length === quizEvents.length) setOrder(s.order);
      if (typeof s.orderChecked === "boolean") setOrderChecked(s.orderChecked);
      if (s.offRamp !== undefined) setOffRamp(s.offRamp);
    },
  );

  const next = events[shown];
  const pending = next ? decisions.find((d) => d.beforeEventId === next.id && !answers.some((a) => a.decisionId === d.id)) : undefined;
  const lastDecision = decisions.find((d) => d.id === lastDecisionId);
  const lastAnswer = answers.find((a) => a.decisionId === lastDecisionId);
  const allShown = shown >= events.length;
  const offRampEvents = events.filter((e) => e.offRamp);
  const rightOrder = [...quizEvents].sort((a, b) => a.date.localeCompare(b.date)).map((e) => e.id);
  const orderCorrect = order.filter((id, i) => rightOrder[i] === id).length;
  const done = allShown && orderChecked;

  const lockIn = () => {
    if (!pending || !choice) return;
    setAnswers((prev) => [...prev, judgeDecision(pending, choice, confidence)]);
    setLastDecisionId(pending.id);
    setShowingResult(true);
    setShown((n) => n + 1);
    setChoice(null);
    setConfidence(50);
  };

  const finish = (picked: string | null) => {
    if (isFinished) return;
    timelineDraft.clear();
    setIsFinished(true);
    onFinish({
      caseId: timeline.id,
      answers,
      orderCorrect,
      orderTotal: quizEvents.length,
      offRampPicked: picked,
      offRampCorrect: offRampEvents.length ? offRampEvents.some((e) => e.id === picked) : null,
    });
  };

  const summary = confidenceSummary(answers);

  return (
    <div className="space-y-4" data-testid="timeline-game">
      <div className="space-y-1">
        <h2 className="text-lead font-medium text-foreground">
          {timeline.title} <span className="text-muted-foreground font-normal">({timeline.when})</span>
        </h2>
        <p className="text-body">{timeline.intro}</p>
        <p className="text-muted-foreground text-meta">
          Your choices vs what really happened.
        </p>
      </div>

      <TimelineAxis events={events} shown={shown} currentId={events[shown - 1]?.id} />

      <ol className="space-y-2 border-l-2 border-border pl-4" data-testid="timeline-events">
        {events.slice(0, shown).map((e) => (
          <li key={e.id} className="relative text-body" data-testid="timeline-event">
            <span className="absolute top-1.5 -left-[calc(1rem+6px)] size-2.5 rounded-full border-2 border-card bg-primary" aria-hidden />
            <p className="text-muted-foreground text-meta">{e.dateLabel}</p>
            <p>
              {e.text} <SourceLink url={e.source.url} label={e.source.label} />
            </p>
          </li>
        ))}
      </ol>

      {lastDecision && lastAnswer && showingResult ? (
        <div className="space-y-2 border-t border-border pt-4 text-body" data-testid="decision-result" data-verdict={lastAnswer.verdict}>
          <p className="flex items-center gap-1.5 text-lead font-medium text-foreground">
            {lastAnswer.verdict === "close" ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
            {lastAnswer.verdict === "close" ? "Close to what really happened." : "Different from what really happened."}
          </p>
          <p>
            What happened: {lastDecision.options.find((o) => o.id === lastDecision.realOptionId)?.text}.
          </p>
          {lastAnswer.verdict !== "close" ? (
            <p className="text-meta text-muted-foreground">
              Yours:{" "}
              <span className="line-through">
                {lastDecision.options.find((o) => o.id === lastAnswer.optionId)?.text ?? lastAnswer.optionId}
              </span>{" "}
              ({lastAnswer.confidence}% sure)
            </p>
          ) : null}
          <p className="border-t border-border pt-3">
            {lastDecision.consequence} <SourceLink url={lastDecision.source.url} label={lastDecision.source.label} />
          </p>
          <Button type="button" size="sm" onClick={() => setShowingResult(false)} data-testid="decision-continue">
            Continue
          </Button>
        </div>
      ) : null}

      {showingResult ? null : pending ? (
        <div className="space-y-3 rounded-lg border border-foreground bg-transparent p-3" data-testid="decision-point">
          <p className="section-label">Your decision</p>
          <p className="text-body text-muted-foreground">{pending.role}</p>
          <p className="text-lead font-medium text-foreground">{pending.question}</p>
          <div className="grid gap-2" role="radiogroup" aria-label={pending.question}>
            {pending.options.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={choice === o.id}
                onClick={() => setChoice(o.id)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-body transition-colors",
                  choice === o.id ? "border-foreground bg-primary text-primary-foreground" : "border-border hover:bg-muted",
                )}
              >
                {o.text}
              </button>
            ))}
          </div>
          <ConfidenceSlider value={confidence} onChange={setConfidence} label="How sure are you that this is what they did?" />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={!choice} onClick={lockIn} data-testid="decision-lock">
              Lock in and see what happened
            </Button>
            {!choice ? <p className="text-meta text-muted-foreground">Pick an option.</p> : null}
          </div>
        </div>
      ) : !allShown ? (
        <Button type="button" onClick={() => setShown((n) => n + 1)} data-testid="timeline-next">
          {shown === 0 ? "Start the timeline" : "Next event"}
        </Button>
      ) : null}

      {allShown && !showingResult ? (
        <div className="space-y-3 border-t border-border pt-4" data-testid="order-question">
          <p className="text-lead font-medium text-foreground">Put these events in order, earliest at the top.</p>
          <RankList
            items={quizEvents.map((e) => ({ id: e.id, text: orderChecked ? `${e.text} (${e.dateLabel})` : e.text }))}
            order={order}
            onChange={setOrder}
            readOnly={orderChecked}
          />
          {orderChecked ? (
            <div className="space-y-2" data-testid="order-result">
              <p className="text-lead font-medium text-foreground">
                {orderCorrect} of {quizEvents.length} in the right place.
              </p>
              <ol className="space-y-1 border-t border-border pt-3 text-body">
                {rightOrder.map((id, idx) => {
                  const ev = quizEvents.find((e) => e.id === id)!;
                  return (
                    <li key={id} className="text-muted-foreground">
                      <span className="font-medium text-foreground">{idx + 1}. {ev.dateLabel}</span>: {ev.text}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <Button type="button" onClick={() => setOrderChecked(true)} data-testid="order-check">
              Check the order
            </Button>
          )}
        </div>
      ) : null}

      {allShown && orderChecked && offRampEvents.length ? (
        <div className="space-y-3 border-t border-border pt-4" data-testid="offramp-question">
          <div className="space-y-1">
            <p className="text-lead font-medium text-foreground">Which step calmed the crisis?</p>
            <p className="text-meta text-muted-foreground">Look for the off-ramp: a way down from danger.</p>
          </div>
          <div className="grid gap-2" role="radiogroup" aria-label="Which step calmed the crisis?">
            {events.map((e) => {
              const isAnswer = offRamp != null && e.offRamp;
              const picked = offRamp === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  role="radio"
                  aria-checked={picked}
                  disabled={offRamp != null}
                  onClick={() => {
                    setOffRamp(e.id);
                    finish(e.id);
                  }}
                  className={cn(
                    "flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-body disabled:cursor-default",
                    offRamp != null
                      ? isAnswer
                        ? "border-foreground bg-muted font-medium"
                        : picked
                          ? "border-border text-muted-foreground"
                          : "border-border text-muted-foreground"
                      : "border-border hover:bg-muted",
                  )}
                >
                  {isAnswer ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
                  {picked && !isAnswer ? <X className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
                  <span className={cn(picked && !isAnswer && "line-through")}>
                    <span className="text-muted-foreground block text-meta font-normal">{e.dateLabel}</span>
                    {e.text}
                  </span>
                </button>
              );
            })}
          </div>
          {offRamp != null ? (
            <p className="border-t border-border pt-3 text-body font-medium text-foreground">
              {events.find((e) => e.id === offRamp)?.offRamp ? "Right." : "Not quite."}
            </p>
          ) : null}
        </div>
      ) : null}

      {allShown && orderChecked && !offRampEvents.length && !isFinished ? (
        <Button type="button" onClick={() => finish(null)} data-testid="timeline-finish">
          See my summary
        </Button>
      ) : null}

      {done && isFinished && summary ? (
        <div className="space-y-2 border-t border-border pt-4 text-body" data-testid="timeline-summary">
          <p className="font-medium text-foreground">Your summary</p>
          <p>
            Your choices were close to history {answers.filter((a) => a.verdict === "close").length} of {answers.length} times.
          </p>
          <p data-testid="timeline-calibration">
            You were {summary.avgConfidence}% sure on average, and close {summary.closeRate}% of the time.{" "}
            {Math.abs(summary.avgConfidence - summary.closeRate) <= 15
              ? "Your confidence matched your results well."
              : summary.avgConfidence > summary.closeRate
                ? "You were more sure than your results showed."
                : "You were less sure than your results showed."}
          </p>
          {timeline.actorIds.length ? (
            <details className="space-y-2">
              <summary className="cursor-pointer font-medium text-foreground">Use the cards: the players today</summary>
              <div className="mt-2">
                <ActorCards ids={timeline.actorIds} />
              </div>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
