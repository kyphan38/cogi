"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { takeScenarioHandoff, type ScenarioHandoff } from "@/lib/topics/scenario-handoff";

/**
 * Setup actions shared by the flows with a setup step: generate one at a time, read a
 * scenario handed over from the New exercise page, auto-generate, and regenerate.
 */
export function useSetupActions<Args extends unknown[]>(opts: {
  /** Must also work with no arguments: auto-generate and regenerate call it that way. */
  generateNow: ((...args: Args) => Promise<void>) & (() => Promise<void>);
  oneAtATime: (run: () => Promise<void>) => Promise<void>;
  resumeId?: string;
  initialDomain?: string;
  autoGenerate?: boolean;
  /** Put a handed-over scenario into the setup state. Called once, with null when there is none. */
  applyHandoff: (data: ScenarioHandoff | null) => void;
  /** True when the user has work that a regenerate would throw away. */
  hasWork: () => boolean;
  setError: (error: string | null) => void;
}) {
  const { generateNow, oneAtATime, resumeId, initialDomain, autoGenerate } = opts;
  const confirm = useConfirm();

  const startGenerate = useCallback(
    (...args: Args) => oneAtATime(() => generateNow(...args)),
    [generateNow, oneAtATime],
  );

  const autoGenerateTriggered = useRef(false);
  const [autoGenerateReady, setAutoGenerateReady] = useState(false);
  /** A scenario handed over from the New exercise page; read once (dev runs effects twice). */
  const handoffRead = useRef(false);
  useEffect(() => {
    if (autoGenerateReady || resumeId) return;
    if (!handoffRead.current) {
      handoffRead.current = true;
      opts.applyHandoff(takeScenarioHandoff());
    }
    setAutoGenerateReady(true);
    // applyHandoff only calls state setters.
  }, [autoGenerateReady, resumeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (
      autoGenerateTriggered.current ||
      !autoGenerate ||
      !autoGenerateReady ||
      resumeId
    )
      return;
    const d = initialDomain?.trim();
    if (!d) return;
    autoGenerateTriggered.current = true;
    // The generateNow type above makes this no-argument call safe.
    void (startGenerate as () => Promise<void>)();
  }, [autoGenerate, autoGenerateReady, initialDomain, resumeId, startGenerate]);

  const regenerate = () => {
    void (async () => {
      if (opts.hasWork()) {
        const ok = await confirm({
          title: "Discard current work and regenerate?",
          confirmLabel: "Regenerate",
          destructive: true,
        });
        if (!ok) return;
      }
      opts.setError(null);
      void (startGenerate as () => Promise<void>)();
    })();
  };

  return {
    startGenerate,
    autoGenerateTriggered,
    autoGenerateReady,
    setAutoGenerateReady,
    handoffRead,
    regenerate,
  };
}
