import type { SelectHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * A native select styled as a quiet word with a chevron (ported from fina WordSelect).
 */
export function WordSelect({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span
      className={cn(
        "relative inline-flex max-w-full min-w-0 items-center",
        className,
      )}
    >
      <select
        {...props}
        className="h-9 max-w-full min-w-0 appearance-none truncate bg-transparent pr-4 text-body text-muted-foreground [field-sizing:content] hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 text-label text-muted-foreground"
      >
        ▾
      </span>
    </span>
  );
}
