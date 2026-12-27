// Shared class strings used across screens (matching fina/logi style and cogi type scale).

/** The one big anchor figure of a screen (40px, semibold, tabular). */
export const FIGURE = "text-figure font-semibold tabular-nums text-foreground";

/** Panel of a bottom sheet (header stays pinned; body scrolls inside SheetShell). */
export const SHEET =
  "flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[10px] border-t border-x border-border bg-card pt-3 sm:mx-auto sm:w-[560px]";

/** Narrower panel for confirmations or quick forms. */
export const SHEET_SM =
  "flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[10px] border-t border-x border-border bg-card pt-3 sm:mx-auto sm:w-[460px]";

/** Flat input field. */
export const FIELD =
  "h-10 w-full min-w-0 rounded-lg border border-border bg-transparent px-3 text-body text-foreground placeholder:text-muted-foreground focus-visible:border-input focus-visible:outline-none";

/** Flat hairline row inside a border-b list. */
export const ROW =
  "group/row flex min-w-0 items-center justify-between gap-4 border-t border-border py-3 transition-colors";

/** Choice button inside an exercise or picker. */
export const CHOICE =
  "rounded-lg border px-3 py-2.5 text-left text-body transition-colors active:scale-[0.99] disabled:cursor-default";

export function choiceClass(active: boolean): string {
  return active
    ? "border-foreground bg-muted"
    : "border-border bg-transparent hover:bg-muted/60";
}
