"use client";

import { useCallback, useState } from "react";

import { getForecasts, setForecasts } from "@/lib/db/forecasts";
import type { Forecast, ForecastInput } from "@/lib/forecasts/logic";
import { useKeptLoad } from "@/lib/hooks/useKeptLoad";

/** The forecast journal: every change is made on the freshly loaded list and saved as the whole list. */
export function useForecasts() {
  const { value: forecasts, error: loadError, set, fresh } = useKeptLoad<Forecast[]>("forecasts", getForecasts);
  const [saveError, setSaveError] = useState<string | null>(null);

  const change = useCallback(
    async (edit: (rows: Forecast[]) => Forecast[]) => {
      const previous = await fresh();
      if (!previous) return;
      const next = edit(previous);
      set(next);
      setSaveError(null);
      try {
        await setForecasts(next);
      } catch {
        set(previous);
        setSaveError("Not saved. Try again.");
      }
    },
    [fresh, set],
  );

  const add = (input: ForecastInput) => {
    const row: Forecast = {
      id: crypto.randomUUID(),
      question: input.question.trim(),
      probability: input.probability,
      dueDay: input.dueDay,
      createdAt: new Date().toISOString(),
      outcome: null,
      resolvedAt: null,
    };
    void change((rows) => [...rows, row]);
  };

  const resolve = (id: string, outcome: "yes" | "no") => {
    const resolvedAt = new Date().toISOString();
    void change((rows) => rows.map((f) => (f.id === id ? { ...f, outcome, resolvedAt } : f)));
  };

  const remove = (id: string) => void change((rows) => rows.filter((f) => f.id !== id));

  const error = saveError ?? (loadError ? "Could not load your forecasts." : null);
  return { forecasts, error, add, resolve, remove };
}
