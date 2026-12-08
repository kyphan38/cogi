"use client";

import { useEffect, useRef } from "react";

/**
 * Open the exercise that a finished create job made (for example after a reload while
 * it was generating). Runs once per job run, only on the setup step with no exercise open.
 */
export function useOpenCreateJob<Data>(opts: {
  createJobResult: { data?: unknown } | null | undefined;
  createJobRunId: string | null;
  step: number;
  exercise: unknown;
  open: (data: Data) => void;
}): void {
  const { createJobResult, createJobRunId, step, exercise, open } = opts;
  const openedCreateRunRef = useRef<string | null>(null);
  useEffect(() => {
    const data = createJobResult?.data as Data | undefined;
    if (!data || step !== 0 || exercise) return;
    if (createJobRunId && openedCreateRunRef.current === createJobRunId) return;
    openedCreateRunRef.current = createJobRunId;
    open(data);
  }, [createJobResult, createJobRunId]); // eslint-disable-line react-hooks/exhaustive-deps
}
