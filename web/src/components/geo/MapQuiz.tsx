"use client";

import { useMemo, useRef, useState } from "react";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GeoMap, LineKey, type MapLine, type MapMarker } from "@/components/geo/GeoMap";
import { PLACE_KIND_LABELS, placeMidpoint, placeQuestion, relatedPlaces, type Place } from "@/lib/geo/places";
import { bboxContains, REGIONS } from "@/lib/geo/regions";
import { REVIEW_INTERVALS, scoreTap, type GeoQuizAnswer } from "@/lib/geo/quiz";
import type { LonLat } from "@/lib/geo/types";
import { isOnLand } from "@/lib/geo/world";

const fmtKm = (km: number) => `${km.toLocaleString("en-US")} km`;

const fmtChecked = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function feedback(place: Place, a: GeoQuizAnswer): string {
  if (a.byClue) return `${place.name}. ${feedbackBody(place, a)}`;
  return feedbackBody(place, a);
}

function feedbackBody(place: Place, a: GeoQuizAnswer): string {
  if (a.tap == null) return "Here it is on the map.";
  if (a.onLand) return `That point is on land, ${fmtKm(a.distanceKm!)} from the right place. A sea answer must be at sea.`;
  if (a.correct) return `Right. Your tap was ${fmtKm(a.distanceKm!)} away.`;
  return `Not quite. Your tap was ${fmtKm(a.distanceKm!)} away. You needed to be within ${fmtKm(place.toleranceKm)}.`;
}

/** The place as marks on the map: a point, or a line with its name at the middle. */
function placeMarks(place: Place): { markers: MapMarker[]; lines: MapLine[] } {
  const label = place.alsoCalled ? `${place.name} (also called ${place.alsoCalled})` : place.name;
  if (place.target.length === 1) {
    return { markers: [{ id: "answer", coords: place.target[0]!, label: place.name, detail: label === place.name ? undefined : label, showLabel: true }], lines: [] };
  }
  const mid = place.target[Math.floor(place.target.length / 2)]!;
  return {
    markers: [{ id: "answer", coords: mid, label: place.name, showLabel: true }],
    lines: [{ id: "answer-line", coords: place.target }],
  };
}

/**
 * The daily map quiz (PLAN-geopolitics.md G2): tap where each place is, see how far
 * off you were, then a short results table. Scored in code by distance.
 */
export function MapQuiz({
  places,
  clueIds,
  fromExercises,
  onFinish,
}: {
  places: Place[];
  /** Places asked by their "why" note instead of their name. */
  clueIds?: Set<string>;
  /** Places named in the user's recent exercises. */
  fromExercises?: Set<string>;
  /** Called once with every answer, in order; the caller saves the row. */
  onFinish: (answers: GeoQuizAnswer[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<GeoQuizAnswer[]>([]);
  /** Where the user tapped, before they press Check. Tapping again moves it. */
  const [pending, setPending] = useState<LonLat | null>(null);
  const finished = useRef(false);
  const quizKey = places.length > 0 ? `geo_quiz_${places.map((p) => p.id).join("_").slice(0, 60)}` : null;
  const quizDraft = useLocalDraftSync<{ index: number; answers: GeoQuizAnswer[] }>(
    quizKey,
    !finished.current && places.length > 0,
    { index, answers },
    (s) => {
      if (Array.isArray(s.answers) && s.answers.length <= places.length) {
        setAnswers(s.answers);
        if (typeof s.index === "number" && s.index >= 0 && s.index < places.length) {
          setIndex(s.index);
        }
      }
    },
  );
  const place = places[index];
  const answer = answers[index];
  const byClue = !!place && !!clueIds?.has(place.id);

  const answerWith = (tap: LonLat | null) => {
    if (!place || answer) return;
    const onLand = tap != null && place.kind === "sea" && isOnLand(tap);
    setAnswers((prev) => [...prev, scoreTap(place, tap, onLand, byClue)]);
    setPending(null);
  };

  const next = () => {
    setPending(null);
    if (index + 1 < places.length) {
      setIndex(index + 1);
      return;
    }
    if (!finished.current) {
      finished.current = true;
      quizDraft.clear();
      onFinish(answers);
    }
  };

  const marks = useMemo(() => {
    if (!place) return { markers: [], lines: [] };
    if (!answer) {
      return { markers: pending ? [{ id: "pending", coords: pending, label: "Your tap", shape: "tap" as const }] : [], lines: [] };
    }
    const m = placeMarks(place);
    // Related places in this view, faint, so places are learned in groups.
    const bbox = REGIONS[place.region].bbox;
    for (const r of relatedPlaces(place)) {
      const at = placeMidpoint(r);
      if (bboxContains(bbox, at)) m.markers.unshift({ id: `related-${r.id}`, coords: at, label: r.name, detail: r.why, shape: "faint", showLabel: true });
    }
    if (answer.tap) {
      m.markers.push({ id: "tap", coords: answer.tap, label: "Your tap", shape: "tap" });
      if (place.target.length === 1) m.lines.push({ id: "gap", coords: [answer.tap, place.target[0]!], faint: true });
    }
    return m;
  }, [place, answer, pending]);

  if (!place) return null;
  const region = REGIONS[place.region];

  return (
    <div className="space-y-3" data-testid="map-quiz">
      <div className="space-y-1">
        <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-meta">
          <span className="tabular-nums" data-testid="quiz-progress">
            Question {index + 1} of {places.length}
          </span>
          <span aria-hidden>·</span>
          <span>{PLACE_KIND_LABELS[place.kind]}</span>
          <span aria-hidden>·</span>
          <span>{region.label}</span>
          {fromExercises?.has(place.id) ? (
            <>
              <span aria-hidden>·</span>
              <span data-testid="quiz-from-exercises">In your exercises</span>
            </>
          ) : null}
        </p>
        <p className="text-lead font-medium text-foreground" data-testid="quiz-question">
          {placeQuestion(place, byClue ? "clue" : "name")}
        </p>
        {place.alsoCalled && !byClue ? <p className="text-muted-foreground text-body">Also called {place.alsoCalled}.</p> : null}
      </div>

      <GeoMap
        key={place.id}
        title={`Map of ${region.label}`}
        bbox={region.bbox}
        onTap={answer ? undefined : setPending}
        markers={marks.markers}
        lines={marks.lines}
        testId="quiz-map"
      >
        {answer ? (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <svg width="12" height="12" aria-hidden>
                <circle cx="6" cy="6" r="4" fill="var(--z-900)" stroke="var(--z-white)" strokeWidth="1.5" />
              </svg>
              {place.name}
            </span>
            {place.target.length > 1 ? <LineKey label="Where it runs" /> : null}
            {marks.markers.some((mk) => mk.shape === "faint") ? (
              <span className="inline-flex items-center gap-1.5">
                <svg width="12" height="12" aria-hidden>
                  <circle cx="6" cy="6" r="3.5" fill="var(--z-500)" stroke="var(--z-white)" strokeWidth="1.5" />
                </svg>
                Linked places
              </span>
            ) : null}
            {answer.tap ? (
              <span className="inline-flex items-center gap-1.5">
                <svg width="12" height="12" aria-hidden>
                  <path d="M2,2L10,10M10,2L2,10" stroke="var(--z-900)" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Your tap
              </span>
            ) : null}
          </span>
        ) : (
          <>
            {pending ? "Tap again to move your mark." : "Tap where you think it is."} You are right within{" "}
            {fmtKm(place.toleranceKm)}.
          </>
        )}
      </GeoMap>

      {answer ? (
        <div className="space-y-3">
          <p
            className="flex items-start gap-2 text-lead font-medium text-foreground"
            data-testid="quiz-feedback"
            data-correct={answer.correct ? "true" : "false"}
          >
            {answer.correct ? <Check className="mt-1 size-4 shrink-0" aria-hidden /> : <X className="mt-1 size-4 shrink-0" aria-hidden />}
            <span>{feedback(place, answer)}</span>
          </p>
          <div className="space-y-1 border-t border-border pt-3" data-testid="quiz-why">
            {byClue ? null : <p className="text-body text-foreground">{place.why}</p>}
            {relatedPlaces(place).length ? (
              <p className="text-body text-muted-foreground" data-testid="quiz-related">
                Linked: {relatedPlaces(place).map((r) => r.name).join(", ")}
              </p>
            ) : null}
            <p className="text-muted-foreground text-meta">
              Source:{" "}
              {place.whySources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 ? "; " : null}
                  <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-foreground/80 hover:text-foreground">
                    {s.label}
                  </a>
                </span>
              ))}
              {" "}· checked {fmtChecked(place.checkedOn)}
            </p>
          </div>
          <Button type="button" onClick={next} data-testid="quiz-next">
            {index + 1 < places.length ? "Next" : "See results"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!pending} onClick={() => answerWith(pending)} data-testid="quiz-check">
            Check
          </Button>
          <Button type="button" variant="outline" onClick={() => answerWith(null)} data-testid="quiz-skip">
            I don&apos;t know
          </Button>
        </div>
      )}
    </div>
  );
}

/** Results after a quiz: score, a table of every answer, and when misses come back. */
export function MapQuizResults({ places, answers }: { places: Place[]; answers: GeoQuizAnswer[] }) {
  const right = answers.filter((a) => a.correct).length;
  return (
    <div className="space-y-3" data-testid="quiz-results">
      <p className="text-page font-semibold text-foreground">
        {right} of {answers.length}
      </p>
      <table className="w-full text-left text-body">
        <thead className="text-muted-foreground text-meta">
          <tr>
            <th className="py-1 font-medium">Place</th>
            <th className="py-1 font-medium">Result</th>
            <th className="py-1 text-right font-medium">Distance</th>
          </tr>
        </thead>
        <tbody>
          {answers.map((a) => {
            const p = places.find((x) => x.id === a.placeId);
            return (
              <tr key={a.placeId} className="border-t border-border/60">
                <td className="py-1.5 pr-2">{p?.name ?? a.placeId}</td>
                <td className="py-1.5 pr-2">
                  <span className="inline-flex items-center gap-1">
                    {a.correct ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
                    {a.correct ? "Right" : a.tap ? "Missed" : "Skipped"}
                  </span>
                </td>
                <td className="py-1.5 text-right tabular-nums">{a.distanceKm == null ? "-" : fmtKm(a.distanceKm)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {right < answers.length ? (
        <p className="text-muted-foreground text-body">
          Misses come back after {REVIEW_INTERVALS[0]}, {REVIEW_INTERVALS[1]} and {REVIEW_INTERVALS[2]} days.
        </p>
      ) : null}
    </div>
  );
}
