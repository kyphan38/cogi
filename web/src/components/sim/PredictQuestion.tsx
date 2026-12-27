"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Guess first, then see: the user picks an answer before the simulator shows the
 * numbers (`onReveal` moves the sliders to the question's case).
 */
export function PredictQuestion({
  question,
  options,
  answerIndex,
  explanation,
  onReveal,
}: {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  onReveal: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="space-y-2 border-t border-border pt-3" data-testid="predict-question">
      <p className="text-lead font-medium text-foreground">Guess first: {question}</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={question}>
        {options.map((o, i) => {
          const isPicked = picked === i;
          const isAnswer = picked != null && i === answerIndex;
          const wrongPick = picked != null && isPicked && !isAnswer;
          return (
            <Button
              key={o}
              type="button"
              size="sm"
              role="radio"
              aria-checked={isPicked}
              variant={isAnswer ? "default" : "outline"}
              disabled={picked != null}
              className={cn(
                "gap-1.5",
                isAnswer && "disabled:opacity-100",
                wrongPick && "text-muted-foreground line-through",
                picked != null && !isAnswer && !wrongPick && "opacity-50",
              )}
              onClick={() => {
                setPicked(i);
                onReveal();
              }}
            >
              {isAnswer ? <Check className="size-3.5" aria-hidden /> : null}
              {wrongPick ? <X className="size-3.5" aria-hidden /> : null}
              {o}
            </Button>
          );
        })}
      </div>
      {picked != null ? (
        <div className="space-y-2 border-t border-border pt-2 text-body" data-testid="predict-feedback">
          <p className="font-medium text-foreground">
            {picked === answerIndex ? "Right." : "Not quite."}
          </p>
          <p className="text-muted-foreground">
            {explanation} The sliders now show this case.
          </p>
        </div>
      ) : null}
    </div>
  );
}
