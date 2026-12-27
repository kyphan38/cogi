"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useKept } from "@/shared/data/useKept";

/**
 * Loads `load()` on every visit and shows the last visit's result until it is in.
 *
 * - `value`: for showing; may be the kept copy.
 * - `fresh()`: waits for this visit's result (null when the load failed). Every write
 *   starts from it, so a kept copy never replaces what another device saved.
 *
 * `load` must be a stable function.
 */
export function useKeptLoad<T>(key: string, load: () => Promise<T>) {
  const [value, setValue] = useKept<T | null>(key, null);
  const [error, setError] = useState<unknown>(null);
  const latest = useRef<T | null>(null);
  const loading = useRef<Promise<void> | null>(null);

  const set = useCallback(
    (next: T) => {
      latest.current = next;
      setValue(next);
      setError(null);
    },
    [setValue],
  );

  useEffect(() => {
    const run: Promise<void> = load().then(
      (next) => {
        // React runs effects twice in dev: only the newest load counts.
        if (loading.current !== run) return;
        set(next);
      },
      (e: unknown) => {
        if (loading.current === run) setError(e ?? new Error("Load failed"));
      },
    );
    loading.current = run;
  }, [load, set]);

  const fresh = useCallback(async () => {
    let run: Promise<void> | null;
    do {
      run = loading.current;
      await run;
    } while (run !== loading.current);
    return latest.current;
  }, []);

  return { value, error, set, fresh };
}
