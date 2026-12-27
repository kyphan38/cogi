"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { parsePayoffInput } from "@/lib/exercise/clarity-helpers";
import type { EvaluativeUncertaintyOutcome } from "@/lib/types/exercise";

export function EvaluativeOutcomeInputRow({
  outcome,
  userProbability,
  userPayoff,
  onProbabilityChange,
  onPayoffChange,
}: {
  outcome: EvaluativeUncertaintyOutcome;
  userProbability: number | undefined;
  userPayoff: number | undefined;
  onProbabilityChange: (probability: number) => void;
  onPayoffChange: (payoff: number | undefined) => void;
}) {
  const payoffId = useId();
  const probabilityPct = Math.round((userProbability ?? 0) * 100);
  const [payoffText, setPayoffText] = useState(() =>
    userPayoff != null && Number.isFinite(userPayoff) ? String(userPayoff) : "",
  );
  const [prevExternalPayoff, setPrevExternalPayoff] = useState(userPayoff);

  if (userPayoff !== prevExternalPayoff) {
    setPrevExternalPayoff(userPayoff);
    if (parsePayoffInput(payoffText) !== userPayoff) {
      setPayoffText(
        userPayoff != null && Number.isFinite(userPayoff) ? String(userPayoff) : "",
      );
    }
  }

  return (
    <div className="space-y-2 border-t pt-3 first:border-t-0 first:pt-0">
      <div>
        <p className="text-body font-medium">{outcome.label}</p>
        <p className="text-muted-foreground text-meta">{outcome.explanation}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <div className="text-meta tabular-nums">Your probability ({probabilityPct}%)</div>
          <Slider
            min={0}
            max={100}
            thumbLabel={`Probability for ${outcome.label}`}
            value={[probabilityPct]}
            onValueChange={(v) => {
              const n = Array.isArray(v) ? (v[0] ?? 0) : v;
              onProbabilityChange(n / 100);
            }}
            className="mt-2 w-full"
          />
        </div>
        <div>
          <Label htmlFor={payoffId} className="text-meta font-normal">
            Your payoff ($)
          </Label>
          <Input
            id={payoffId}
            type="number"
            value={payoffText}
            onChange={(e) => {
              const raw = e.target.value;
              setPayoffText(raw);
              onPayoffChange(parsePayoffInput(raw));
            }}
            className="mt-2"
          />
        </div>
      </div>
    </div>
  );
}
