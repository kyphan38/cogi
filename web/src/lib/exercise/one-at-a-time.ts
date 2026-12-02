/**
 * Runs one async job at a time: a call while one is still running is dropped.
 * Used for "Generate": a second tap before the first reply would start a second AI
 * call, and if that one failed (the phone left the app) its error landed on top of
 * the exercise the first call had already shown.
 */
export function createOneAtATime(): (run: () => Promise<void>) => Promise<void> {
  let busy = false;
  return async (run) => {
    if (busy) return;
    busy = true;
    try {
      await run();
    } finally {
      busy = false;
    }
  };
}
