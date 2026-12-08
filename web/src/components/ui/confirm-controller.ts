export interface ConfirmOptions {
  title: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export interface ConfirmChoiceOptions extends ConfirmOptions {
  secondaryLabel: string;
}

export type ConfirmResult = "confirm" | "secondary" | "cancel";

export interface PendingConfirm extends ConfirmOptions {
  id: number;
  secondaryLabel?: string;
}

interface QueueEntry {
  request: PendingConfirm;
  resolve: (result: ConfirmResult) => void;
}

/**
 * Pure promise queue for ConfirmProvider so confirm() and confirmChoice()
 * can be awaited from event handlers and hooks without racing.
 */
export function createConfirmController() {
  let nextId = 1;
  const queue: QueueEntry[] = [];
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const askChoice = (options: ConfirmChoiceOptions): Promise<ConfirmResult> =>
    new Promise<ConfirmResult>((resolve) => {
      queue.push({
        request: { ...options, id: nextId++ },
        resolve,
      });
      if (queue.length === 1) emit();
    });

  const ask = (options: ConfirmOptions): Promise<boolean> =>
    new Promise<ConfirmResult>((resolve) => {
      queue.push({
        request: { ...options, id: nextId++ },
        resolve,
      });
      if (queue.length === 1) emit();
    }).then((result) => result === "confirm");

  const resolveCurrent = (result: ConfirmResult) => {
    const head = queue.shift();
    if (!head) return;
    head.resolve(result);
    emit();
  };

  const cancelAll = () => {
    if (queue.length === 0) return;
    const pending = queue.splice(0, queue.length);
    for (const entry of pending) entry.resolve("cancel");
    emit();
  };

  const current = (): PendingConfirm | null => queue[0]?.request ?? null;

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return { ask, askChoice, resolveCurrent, cancelAll, current, subscribe };
}
