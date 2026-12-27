"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Quiet live counter shown while input is below a validator minimum. */
export function MinCounter({
  count,
  min,
  unit = "chars",
  className,
}: {
  count: number;
  min: number;
  unit?: string;
  className?: string;
}) {
  if (count >= min) return null;
  return (
    <p className={cn("text-meta text-muted-foreground tabular-nums", className)}>
      {count}/{min} {unit} min
    </p>
  );
}

/** Prominent monochrome verdict headline for checked answers. */
export function VerdictLine({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p role="status" className={cn("text-lead font-medium text-foreground", className)}>
      {children}
    </p>
  );
}

/** Quiet comparison line for the user's previous attempt. */
export function YoursLine({
  label = "Yours",
  children,
  wrong = false,
  className,
}: {
  label?: string;
  children: ReactNode;
  wrong?: boolean;
  className?: string;
}) {
  return (
    <p className={cn("text-meta text-muted-foreground", className)}>
      <span>{label}: </span>
      <span className={cn(wrong && "line-through")}>{children}</span>
    </p>
  );
}
