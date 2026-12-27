"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Coaching, CoachingFooter, Row, Section, Stat, type Status } from "@/components/shared/AnswerKeyParts";
import type { JudgmentExerciseRow } from "@/lib/types/exercise";
import type { AnalyticalCoachingStructured, CoachingStructured } from "@/lib/types/perspective";
import { pairsLikeExpert, type JudgmentResult } from "@/lib/exercise/judgment-score";
import { LENS_INFO } from "@/lib/exercise/judgment-levels";
import { JUDGMENT_LENS_GUIDE } from "@/lib/exercise/judgment-lens-guide";
import { pickLensCards } from "@/lib/exercise/judgment-lens-cards";
import { TakeWithYouCards } from "@/components/shared/TakeWithYouCards";

const CARD_LABELS = { self: "When it's you", elsewhere: "Same lens, other place", balanced: "With the lens" };

/**
 * Life-situation results: the user's order next to the expert's, each lens, and the
 * user's own response, with the AI's coaching. The expert view is a reference, so rows
 * say "same / close / far", never "wrong".
 */
export function JudgmentAnswerKey({
  exercise,
  result,
  coaching,
}: {
  exercise: Pick<
    JudgmentExerciseRow,
    "responses" | "lensQuestions" | "lensAnswers" | "lensText" | "ownResponse" | "confidenceBefore"
  >;
  result: JudgmentResult;
  coaching: AnalyticalCoachingStructured | CoachingStructured | null;
}) {
  const items = useMemo(() => new Map((coaching?.items ?? []).map((it) => [it.ref, it])), [coaching]);
  const byExpert = [...exercise.responses].sort((a, b) => a.expertRank - b.expertRank);
  const n = exercise.responses.length;
  const lensesChecked = result.lenses.filter((l) => l.correct !== null);
  // From the two ranks, so rows saved with the older closeness score show the same thing.
  const pairs = pairsLikeExpert(result.responses);

  return (
    <Card data-testid="judgment-answer-key">
      <CardHeader>
        <CardTitle className="text-lead">Compared with an expert</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6 text-body leading-relaxed">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Same best response" value={result.topMatch ? "Yes" : "No"} />
          <Stat label="Pairs like the expert" value={`${pairs.agree}/${pairs.total}`} />
          <Stat
            label="Lenses matched"
            value={
              lensesChecked.length > 0
                ? `${lensesChecked.filter((l) => l.correct).length}/${lensesChecked.length}`
                : "Written"
            }
          />
        </div>
        <p className="text-muted-foreground">
          No single right answer. The expert order is a reference.
        </p>

        <Section title="Ways to respond" hint="In the expert's order, best first.">
          {byExpert.map((resp) => {
            const row = result.responses.find((x) => x.id === resp.id)!;
            const gap = Math.abs(row.userRank - row.expertRank);
            // Never "wrong": the expert order is a reference, not the answer.
            const status: Status = gap === 0 ? "right" : "partly";
            return (
              <Row
                key={resp.id}
                status={status}
                heading={resp.text}
                aside={`You #${row.userRank} · expert #${row.expertRank} of ${n}`}
              >
                <Coaching item={items.get(`response_${resp.id}`)} fallback={resp.why} />
              </Row>
            );
          })}
        </Section>

        <Section title="Three lenses">
          {exercise.lensQuestions.map((q) => {
            const l = result.lenses.find((x) => x.lens === q.lens)!;
            const status: Status = l.correct === null ? "neutral" : l.correct ? "right" : "partly";
            const yours =
              l.correct === null
                ? exercise.lensText?.[q.lens]?.trim()
                : q.options[exercise.lensAnswers?.[q.lens] ?? -1];
            return (
              <Row key={q.lens} status={status} heading={LENS_INFO[q.lens].name}>
                <p className="text-meta text-muted-foreground">{q.question}</p>
                {yours && !l.correct ? <p className="text-meta text-muted-foreground">You: {yours}</p> : null}
                <p>
                  <span className="text-foreground font-medium">Most useful reading: </span>
                  {q.options[q.answerIndex]}
                </p>
                <Coaching item={items.get(`lens_${q.lens}`)} fallback={q.explanation} />
              </Row>
            );
          })}
        </Section>

        {exercise.ownResponse?.trim() ? (
          <Section title="Your own response">
            <Row status="neutral" heading="What you would do" quote={exercise.ownResponse.trim()}>
              <Coaching item={items.get("own")} fallback="" />
            </Row>
          </Section>
        ) : null}

        <CoachingFooter coaching={coaching} metaTitle="Your reason" />
        <TakeWithYouCards
          entries={pickLensCards(exercise.responses, result).map((l) => ({ key: l, name: LENS_INFO[l].name, guide: JUDGMENT_LENS_GUIDE[l] }))}
          cards={coaching?.trapCards}
          labels={CARD_LABELS}
        />
      </CardContent>
    </Card>
  );
}
