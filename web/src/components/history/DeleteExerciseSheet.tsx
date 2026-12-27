"use client";

import { SHEET_SM } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetShell, useSheetClose } from "@/components/ui/sheet-shell";

function CancelButton({ disabled }: { disabled: boolean }) {
  const close = useSheetClose();
  return (
    <Button type="button" variant="secondary" disabled={disabled} onClick={close}>
      Cancel
    </Button>
  );
}

/** Bottom sheet requiring typed "Delete" before permanently removing a completed exercise. */
export function DeleteExerciseSheet({
  title,
  phrase,
  onPhraseChange,
  submitting,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  phrase: string;
  onPhraseChange: (v: string) => void;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <SheetShell
      z={30}
      locked={submitting}
      onClose={onCancel}
      labelledBy="delete-ex-title"
      className={SHEET_SM}
    >
      <h2 id="delete-ex-title" className="font-heading text-lead font-medium">
        Delete exercise?
      </h2>
      <p className="mt-2 text-body leading-relaxed text-muted-foreground">
        Deletes <span className="font-medium text-foreground">&quot;{title}&quot;</span> and all its data.
        Can&apos;t be undone.
      </p>
      <div className="mt-4 grid gap-2">
        <Label htmlFor="delete-ex-confirm">
          Type <span className="font-mono font-semibold text-foreground">Delete</span> to confirm
        </Label>
        <Input
          id="delete-ex-confirm"
          autoComplete="off"
          autoFocus
          value={phrase}
          onChange={(e) => onPhraseChange(e.target.value)}
          placeholder="Delete"
          aria-invalid={phrase.length > 0 && phrase !== "Delete"}
        />
      </div>
      {error ? (
        <p className="mt-2 text-body text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <CancelButton disabled={submitting} />
        <Button
          type="button"
          variant="destructive"
          disabled={phrase !== "Delete" || submitting}
          onClick={onConfirm}
        >
          {submitting ? "Deleting…" : "Delete permanently"}
        </Button>
      </div>
    </SheetShell>
  );
}
