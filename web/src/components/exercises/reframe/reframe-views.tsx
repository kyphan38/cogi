"use client";

import type { Dispatch, SetStateAction } from "react";
import { Check, X } from "lucide-react";
import { ConceptList } from "@/components/exercises/LearnFirst";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReframeExerciseRow } from "@/lib/types/exercise";
import type { ReframeAnswer, ReframeThought } from "@/lib/ai/validators/reframe";
import { answerName, FEELING_WORDS } from "@/lib/exercise/reframe-levels";
import {
  type answerOptions,
  TrapPicker,
  TrapGuide,
  FeelingSlider,
} from "@/components/exercises/reframe/shared";

export type ReframeViewsInput = {
  exercise: ReframeExerciseRow | null;
  showTerms: boolean;
  setShowTerms: Dispatch<SetStateAction<boolean>>;
  save: (patch: Partial<ReframeExerciseRow>) => void;
  thoughtIndex: number;
  setThoughtIndex: Dispatch<SetStateAction<number>>;
  answers: Partial<Record<string, ReframeAnswer>>;
  options: ReturnType<typeof answerOptions>;
  setAnswer: (id: string, a: ReframeAnswer) => void;
  selectedThought: string | null;
  setSelectedThought: Dispatch<SetStateAction<string | null>>;
};

export function buildReframeViews(s: ReframeViewsInput) {
  const {
    exercise,
    showTerms,
    setShowTerms,
    save,
    thoughtIndex,
    setThoughtIndex,
    answers,
    options,
    setAnswer,
    selectedThought,
    setSelectedThought,
  } = s;

  const scenarioBlock = exercise ? (
    <div className="space-y-2">
      <div className="whitespace-pre-wrap border-l-2 border-border pl-4 text-body leading-[1.75] text-foreground">
        {exercise.scenario}
      </div>
      <button
        type="button"
        className="text-muted-foreground text-meta hover:text-foreground active:text-foreground"
        onClick={() => setShowTerms((v) => !v)}
      >
        {showTerms ? "Hide the ideas" : "Show the ideas from Learn first"}
      </button>
      {showTerms ? <ConceptList concepts={exercise.concepts} /> : null}
    </div>
  ) : null;

  const feelingBlock = exercise ? (
    <div className="space-y-3" data-testid="feeling-step">
      <p className="text-body font-medium text-foreground">
        First, name the main feeling. Be specific.
      </p>
      <div
        className="flex flex-wrap gap-2"
        role="radiogroup"
        aria-label="Main feeling"
      >
        {FEELING_WORDS.map((w) => (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={exercise.feeling === w}
            onClick={() => save({ feeling: w })}
            className={cn(
              "rounded-md border px-3 py-1.5 text-body",
              exercise.feeling === w
                ? "border-foreground bg-primary text-primary-foreground"
                : "border-border hover:bg-muted",
            )}
          >
            {w}
          </button>
        ))}
      </div>
      <FeelingSlider
        id="intensity-before"
        label="How strong is it?"
        value={exercise.intensityBefore ?? 50}
        onChange={(v) => save({ intensityBefore: v })}
      />
    </div>
  ) : null;

  /** Guided: one thought per screen; the first pick is kept and the answer shown. */
  const oneByOne = (ex: ReframeExerciseRow) => {
    const i = Math.min(thoughtIndex, ex.thoughts.length - 1);
    const t = ex.thoughts[i]!;
    const picked = answers[t.id];
    const right =
      picked != null &&
      (picked === t.trap ||
        (picked !== "realistic" && t.alsoAccepted.includes(picked)));
    return (
      <div className="space-y-3" data-testid="thought-question">
        <p className="text-muted-foreground text-meta">
          Thought {i + 1} of {ex.thoughts.length}
        </p>
        <blockquote className="border-l-2 border-foreground pl-3 text-body italic text-foreground">
          {t.text}
        </blockquote>
        <TrapPicker
          options={options}
          picked={picked}
          answer={t.trap}
          alsoAccepted={t.alsoAccepted}
          onPick={(a) => setAnswer(t.id, a)}
          disabled={picked != null}
          label={`Which trap is in: ${t.text}`}
          showQuestions
        />
        {picked != null ? (
          <>
            <p
              className="flex items-start gap-2 border-t border-border pt-3 text-body"
              data-testid="thought-feedback"
            >
              {right ? (
                <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <X className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <span>
                <span className="font-medium">
                  {right
                    ? "Right. "
                    : `Not quite: it is ${answerName(t.trap)}. `}
                </span>
                {t.why}
              </span>
            </p>
            <Button
              type="button"
              disabled={!ex.feeling}
              onClick={() => {
                if (i < ex.thoughts.length - 1) setThoughtIndex(i + 1);
                else save({ part: "reframe", spotLocked: true });
              }}
            >
              {i < ex.thoughts.length - 1
                ? "Next thought"
                : "Reframe a thought"}
            </Button>
          </>
        ) : null}
      </div>
    );
  };

  const listLayout = (ex: ReframeExerciseRow) => (
    <div className="space-y-5">
      <TrapGuide options={options} />
      {ex.thoughts.map((t, i) => (
        <div key={t.id} className="space-y-2" data-testid="thought-question">
          <p className="text-muted-foreground text-meta">Thought {i + 1}</p>
          <blockquote className="border-l-2 border-foreground pl-3 text-body italic text-foreground">
            {t.text}
          </blockquote>
          <TrapPicker
            options={options}
            picked={answers[t.id]}
            onPick={(a) => setAnswer(t.id, a)}
            disabled={ex.spotLocked === true}
            label={`Which trap is in: ${t.text}`}
            showQuestions={false}
          />
        </div>
      ))}
    </div>
  );

  const monologue = (ex: ReframeExerciseRow) => {
    const sel: ReframeThought | undefined = ex.thoughts.find(
      (t) => t.id === selectedThought,
    );
    return (
      <div className="space-y-4">
        <TrapGuide options={options} />
        <p className="text-muted-foreground text-meta">
          Tap a thought to mark it. Leave fair thoughts as they are.
        </p>
        <p
          className="border-l-2 border-border pl-4 text-body leading-[1.75] text-foreground"
          data-testid="monologue"
        >
          {ex.thoughts.map((t) => {
            const a = answers[t.id];
            const marked = a != null && a !== "realistic";
            return (
              <span key={t.id}>
                <button
                  type="button"
                  aria-pressed={selectedThought === t.id}
                  onClick={() => setSelectedThought(t.id)}
                  className={cn(
                    "rounded px-0.5 text-left",
                    selectedThought === t.id
                      ? "bg-border"
                      : marked
                        ? "bg-muted"
                        : "bg-foreground/5 hover:bg-foreground/10",
                  )}
                >
                  {t.text}
                </button>
                {marked ? (
                  <span className="text-muted-foreground ml-1 text-meta">
                    [{answerName(a)}]
                  </span>
                ) : null}{" "}
              </span>
            );
          })}
        </p>
        {sel ? (
          <div className="space-y-2" data-testid="thought-question">
            <p className="text-body font-medium text-foreground">
              &ldquo;{sel.text}&rdquo;
            </p>
            <TrapPicker
              options={options}
              picked={answers[sel.id]}
              onPick={(a) => setAnswer(sel.id, a)}
              disabled={ex.spotLocked === true}
              label={`Which trap is in: ${sel.text}`}
              showQuestions={false}
            />
          </div>
        ) : null}
      </div>
    );
  };

  return {
    scenarioBlock,
    feelingBlock,
    oneByOne,
    listLayout,
    monologue,
  };
}
