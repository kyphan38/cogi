"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/ui/modal-shell";
import {
  createConfirmController,
  type ConfirmChoiceOptions,
  type ConfirmOptions,
  type ConfirmResult,
} from "@/components/ui/confirm-controller";

export type { ConfirmChoiceOptions, ConfirmOptions, ConfirmResult };

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  confirmChoice: (options: ConfirmChoiceOptions) => Promise<ConfirmResult>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export interface ConfirmDialogProps extends ConfirmOptions {
  secondaryLabel?: string;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  confirmLabel,
  secondaryLabel,
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onSecondary,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  return (
    <ModalShell
      role="alertdialog"
      onClose={onCancel}
      labelledBy={titleId}
      panelClassName="max-w-sm rounded-xl p-5"
    >
      <h3 id={titleId} className="mb-5 text-body font-medium leading-snug text-foreground">
        {title}
      </h3>
      <div className="flex flex-wrap justify-end gap-2">
        <Button ref={cancelRef} type="button" variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        {secondaryLabel && onSecondary ? (
          <Button type="button" variant="outline" onClick={onSecondary}>
            {secondaryLabel}
          </Button>
        ) : null}
        <Button
          type="button"
          variant={destructive ? "destructive" : "default"}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </ModalShell>
  );
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(createConfirmController);
  const active = useSyncExternalStore(controller.subscribe, controller.current, () => null);
  const [value] = useState<ConfirmContextValue>(() => ({
    confirm: controller.ask,
    confirmChoice: controller.askChoice,
  }));

  useEffect(() => () => controller.cancelAll(), [controller]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {active ? (
        <ConfirmDialog
          key={active.id}
          title={active.title}
          confirmLabel={active.confirmLabel}
          secondaryLabel={active.secondaryLabel}
          cancelLabel={active.cancelLabel}
          destructive={active.destructive}
          onConfirm={() => controller.resolveCurrent("confirm")}
          onSecondary={
            active.secondaryLabel ? () => controller.resolveCurrent("secondary") : undefined
          }
          onCancel={() => controller.resolveCurrent("cancel")}
        />
      ) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): (options: ConfirmOptions) => Promise<boolean> {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within ConfirmProvider");
  }
  return ctx.confirm;
}

export function useConfirmChoice(): (options: ConfirmChoiceOptions) => Promise<ConfirmResult> {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirmChoice must be used within ConfirmProvider");
  }
  return ctx.confirmChoice;
}
