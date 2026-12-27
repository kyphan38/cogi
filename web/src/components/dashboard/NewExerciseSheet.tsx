"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { MinCounter } from "@/components/shared/ClarityParts";
import { WORD_LINK } from "@/components/shared/Section";
import { SHEET_SM } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { SheetCloseButton, SheetShell } from "@/components/ui/sheet-shell";
import { TYPE_LABEL } from "@/lib/exercise/exercise-mode-cards";
import { SCENARIO_MODES } from "@/lib/topics/scenario-handoff";
import {
  canStartOwnText,
  clearNewExerciseDraftText,
  isScenarioMode,
  MIN_OWN_TEXT,
  patchNewExerciseDraft,
  readNewExerciseDraft,
  resolveOwnExerciseHref,
} from "@/lib/topics/start-own";
import type { ThinkingType } from "@/lib/types/exercise";
import { cn } from "@/lib/utils";

/** Quick bottom sheet on Today to start from your own prompt without leaving the screen. */
export function NewExerciseSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState(() => readNewExerciseDraft()?.text ?? "");
  const [mode, setMode] = useState<string | null>(() => {
    const saved = readNewExerciseDraft()?.mode ?? null;
    return isScenarioMode(saved) ? saved : null;
  });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const closedRef = useRef(false);

  const cancelInFlight = useCallback(() => {
    closedRef.current = true;
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => () => cancelInFlight(), [cancelInFlight]);

  const ready = canStartOwnText(text, mode);

  const submit = async () => {
    if (!ready || starting) return;
    closedRef.current = false;
    const ac = new AbortController();
    abortRef.current = ac;
    setStarting(true);
    setError(null);
    try {
      const href = await resolveOwnExerciseHref(text, mode, ac.signal);
      if (closedRef.current || ac.signal.aborted) return;
      clearNewExerciseDraftText();
      onClose();
      router.push(href);
    } catch (e) {
      if (closedRef.current || ac.signal.aborted || (e instanceof Error && e.name === "AbortError")) return;
      setStarting(false);
      setError(e instanceof Error ? e.message : "Could not pick a mode.");
    }
  };

  return (
    <SheetShell
      onClose={onClose}
      onClosing={cancelInFlight}
      labelledBy="quick-new-ex-title"
      className={SHEET_SM}
      header={
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="quick-new-ex-title" className="text-lead font-semibold text-foreground">
            New exercise
          </h2>
          <SheetCloseButton className={WORD_LINK}>Close</SheetCloseButton>
        </div>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <textarea
          autoFocus
          data-autofocus
          rows={3}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            patchNewExerciseDraft({ text: next });
          }}
          aria-label="What do you want to think about?"
          placeholder="A decision, a claim, a news story… or paste a whole article."
          className="w-full resize-none rounded-lg border border-border bg-transparent p-3 text-body leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-input focus-visible:outline-none"
        />
        {!ready ? (
          <MinCounter count={text.trim().length} min={MIN_OWN_TEXT} className="-mt-3" />
        ) : null}

        <div className="space-y-1">
          <p className="text-meta text-muted-foreground">Mode</p>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-meta" role="radiogroup" aria-label="Exercise mode">
          {[null, ...SCENARIO_MODES].map((m) => (
            <button
              key={m ?? "auto"}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => {
                setMode(m);
                patchNewExerciseDraft({ mode: m as ThinkingType | null });
              }}
              className={cn(
                "py-1 transition-colors",
                mode === m ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m ? TYPE_LABEL[m] ?? m : "Picked for you"}
            </button>
          ))}
          </div>
        </div>

        {error ? (
          <p className="text-meta font-medium text-foreground" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-3">
          <Button type="submit" size="touch" className="w-full" disabled={!ready || starting}>
            {starting ? "Finding a mode…" : "Start"}
          </Button>
          <Link
            href="/reasoning"
            onClick={cancelInFlight}
            className="text-center text-meta text-muted-foreground hover:text-foreground after:ml-1 after:content-['›']"
          >
            Browse topic ideas
          </Link>
        </div>
      </form>
    </SheetShell>
  );
}
