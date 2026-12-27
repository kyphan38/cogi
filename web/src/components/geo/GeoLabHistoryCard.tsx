"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";
import { ALT_ROUTES, chokepointById } from "@/lib/geo/chokepoints";
import { countryName } from "@/lib/geo/countries";
import { placeName } from "@/lib/geo/places";
import { timelineById } from "@/lib/geo/timelines";
import type { GeoLabExerciseRow } from "@/lib/types/exercise";

const names = (ids: string[]) => (ids.length ? ids.map((id) => countryName(id) ?? id).join(", ") : "none");

/** History review of one Geo Lab row: quiz answers, or a "Close the strait" guess. */
export function GeoLabHistoryCard({ row }: { row: GeoLabExerciseRow }) {
  if (row.variant === "map_quiz") {
    const answers = row.quiz ?? [];
    return (
      <div className="space-y-2" data-testid="history-geo-quiz">
        <p className="font-medium">
          Map quiz: {answers.filter((a) => a.correct).length} of {answers.length}
        </p>
        <ul className="space-y-1">
          {answers.map((a) => (
            <li key={a.placeId} className="flex items-center gap-2">
              {a.correct ? <Check className="size-3.5 shrink-0" aria-label="Right" /> : <X className="size-3.5 shrink-0" aria-label="Missed" />}
              <span className="min-w-0 flex-1">{placeName(a.placeId)}</span>
              <span className="text-muted-foreground tabular-nums">{a.distanceKm == null ? "skipped" : `${a.distanceKm.toLocaleString("en-US")} km`}</span>
            </li>
          ))}
        </ul>
        <Link href="/geo" className="text-meta after:ml-1 after:content-['›']">
          Open the Geo Lab
        </Link>
      </div>
    );
  }
  if (row.variant === "timeline") {
    const t = row.timeline;
    const tl = t ? timelineById(t.caseId) : undefined;
    if (!t || !tl) return null;
    return (
      <div className="space-y-2" data-testid="history-geo-timeline">
        <p className="font-medium">{tl.title}</p>
        <ul className="divide-y divide-border">
          {t.answers.map((a) => {
            const d = tl.decisions.find((x) => x.id === a.decisionId);
            const chosenText = d?.options.find((o) => o.id === a.optionId)?.text ?? a.optionId;
            const realText = d?.options.find((o) => o.id === d.realOptionId)?.text;
            return (
              <li key={a.decisionId} className="space-y-1 py-2 first:pt-0">
                <p className="text-body font-medium text-foreground">
                  {a.verdict === "close" ? "Close to history." : "Different from history."}
                </p>
                {d?.question ? <p className="text-body">{d.question}</p> : null}
                {a.verdict !== "close" && realText ? (
                  <p className="text-body text-foreground">
                    <span className="font-medium">What happened: </span>
                    {realText}
                  </p>
                ) : null}
                <p className="text-meta text-muted-foreground">
                  Yours: <span className={a.verdict !== "close" ? "line-through" : undefined}>{chosenText}</span> ({a.confidence}% sure)
                </p>
              </li>
            );
          })}
        </ul>
        <p>
          Order: {t.orderCorrect} of {t.orderTotal} in the right place.
          {t.offRampCorrect != null ? ` Off-ramp: ${t.offRampCorrect ? "found" : "missed"}.` : ""}
        </p>
      </div>
    );
  }
  const s = row.strait;
  if (!s) return null;
  const cp = chokepointById(s.chokepointId);
  const totalDependents = s.result.found.length + s.result.missed.length;
  return (
    <div className="space-y-2" data-testid="history-geo-strait">
      <p className="font-medium">{cp?.name ?? s.chokepointId} closed</p>
      <p className="text-body font-medium text-foreground">
        Found {s.result.found.length} of {totalDependents}.
      </p>
      <p>Found: {names(s.result.found)}</p>
      <p>Missed: {names(s.result.missed)}</p>
      {s.result.extra.length ? <p className="text-meta text-muted-foreground">Not on the list: {names(s.result.extra)}</p> : null}
      {s.result.routeCorrect ? (
        <p>
          Your way around: {s.route ? ALT_ROUTES[s.route].label : "none"} (right)
        </p>
      ) : (
        <div className="space-y-0.5">
          {cp?.game ? (
            <p className="text-body text-foreground">
              <span className="font-medium">Right route: </span>
              {ALT_ROUTES[cp.game.route].label}
            </p>
          ) : null}
          <p className="text-meta text-muted-foreground">
            Your way around:{" "}
            <span className="line-through">
              {s.route ? ALT_ROUTES[s.route].label : "none"}
            </span>
          </p>
        </div>
      )}
      {s.explanation ? (
        <div className="space-y-1 border-t border-border pt-3">
          <h3 className="font-medium">Coach&apos;s note</h3>
          <p>{s.explanation.summary}</p>
          <ul className="list-disc space-y-1 pl-5">
            {s.explanation.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
