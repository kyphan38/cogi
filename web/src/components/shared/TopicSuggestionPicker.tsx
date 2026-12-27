"use client";

import { useState } from "react";
import { useTopicSuggestions } from "@/lib/hooks/useTopicSuggestions";
import type { PracticedTopicArea } from "@/lib/types/practiced-topic";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { InlineSpinner } from "@/components/ui/inline-spinner";
import { cn } from "@/lib/utils";

export interface SeedSuggestion {
  title: string;
  blurb?: string;
  scenarioId?: string;
  badge?: string;
}

interface TopicSuggestionPickerProps {
  area: PracticedTopicArea;
  kind: "exercise";
  /** Non-AI options shown before the AI-generated ones (e.g. Math's real, verified scenarios). */
  seedSuggestions?: SeedSuggestion[];
  onPick: (suggestion: { title: string; scenarioId?: string }) => void | Promise<void>;
}

export function TopicSuggestionPicker({ area, kind, seedSuggestions, onPick }: TopicSuggestionPickerProps) {
  const [pickingTitle, setPickingTitle] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const { suggestions, loadingInitial, loadingMore, error, moreDisabled, fresh, fetchMore, retry, regenerate } =
    useTopicSuggestions({
      area,
      kind,
      extraExcludeTitles: seedSuggestions?.map((s) => s.title),
      enabled: true,
    });

  const handlePick = async (suggestion: { title: string; scenarioId?: string }) => {
    if (pickingTitle) return;
    setPickingTitle(suggestion.title);
    setPickError(null);
    try {
      await onPick(suggestion);
    } catch (e) {
      setPickError(e instanceof Error ? e.message : "Could not start this topic. Try another.");
    } finally {
      setPickingTitle(null);
    }
  };

  const disabled = pickingTitle !== null;

  return (
    <div className="space-y-3">
      {pickError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not start this topic</AlertTitle>
          <AlertDescription>{pickError}</AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load suggestions</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>
            <Button type="button" size="sm" variant="secondary" onClick={retry}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loadingInitial ? (
        <ul className="divide-y divide-border border-y border-border" aria-hidden>
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="breathe py-3 space-y-2">
              <div className="h-4 w-2/3 rounded bg-muted" />
              <div className="h-3 w-1/2 rounded bg-muted" />
            </li>
          ))}
        </ul>
      ) : (
        <div className={cn("border-b border-border", fresh && "rise-list")}>
          {(seedSuggestions ?? []).map((s) => (
            <button
              key={`seed-${s.title}`}
              type="button"
              disabled={disabled}
              onClick={() => void handlePick({ title: s.title, scenarioId: s.scenarioId })}
              className={cn(
                "group/row flex w-full min-w-0 items-center justify-between gap-4 border-t border-border py-3 text-left transition-colors hover:bg-muted/30 disabled:cursor-not-allowed disabled:opacity-50",
                pickingTitle === s.title && "bg-muted/50",
              )}
            >
              <span className="min-w-0 space-y-0.5">
                <span className="block text-body font-medium text-foreground">{s.title}</span>
                {s.blurb ? <span className="block text-meta text-muted-foreground">{s.blurb}</span> : null}
                <span className="block text-label uppercase text-muted-foreground">{s.badge ?? "Verified scenario"}</span>
              </span>
              <span className="shrink-0 text-meta text-muted-foreground after:ml-1 after:content-['›'] group-hover/row:text-foreground">
                {pickingTitle === s.title ? <InlineSpinner /> : "Use"}
              </span>
            </button>
          ))}

          {suggestions.map((s) => (
            <button
              key={s.title}
              type="button"
              disabled={disabled}
              onClick={() => void handlePick({ title: s.title })}
              className={cn(
                "group/row flex w-full min-w-0 items-center justify-between gap-4 border-t border-border py-3 text-left transition-colors hover:bg-muted/30 disabled:cursor-not-allowed disabled:opacity-50",
                pickingTitle === s.title && "bg-muted/50",
              )}
            >
              <span className="min-w-0 space-y-0.5">
                <span className="block text-body font-medium text-foreground">{s.title}</span>
                {s.blurb ? <span className="block text-meta text-muted-foreground">{s.blurb}</span> : null}
              </span>
              <span className="shrink-0 text-meta text-muted-foreground after:ml-1 after:content-['›'] group-hover/row:text-foreground">
                {pickingTitle === s.title ? (
                  <span className="inline-flex items-center gap-1">
                    <InlineSpinner /> Starting…
                  </span>
                ) : (
                  "Use"
                )}
              </span>
            </button>
          ))}
        </div>
      )}

      {!loadingInitial && !error && suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {moreDisabled ? (
            <p className="text-muted-foreground text-center text-meta italic">
              That&apos;s all for now - check back later for more suggestions.
            </p>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled={disabled || loadingMore} onClick={fetchMore}>
              {loadingMore ? (
                <>
                  <InlineSpinner /> Loading more…
                </>
              ) : (
                "More"
              )}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" disabled={disabled || loadingMore} onClick={regenerate}>
            New suggestions
          </Button>
        </div>
      ) : null}
    </div>
  );
}
