"use client";

import { useConfirm } from "@/components/ui/confirm-dialog";

/** Regenerate the exercise, asking first when the user has work to lose. */
export function useRegenerate(
  hasWork: boolean,
  setError: (error: string | null) => void,
  startGenerate: () => Promise<unknown>,
): () => void {
  const confirm = useConfirm();
  return () => {
    void (async () => {
      if (hasWork) {
        const ok = await confirm({
          title: "Discard current work and regenerate?",
          confirmLabel: "Regenerate",
          destructive: true,
        });
        if (!ok) return;
      }
      setError(null);
      void startGenerate();
    })();
  };
}
