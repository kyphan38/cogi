import { cn } from "@/lib/utils";

export function HistoryExerciseListSkeleton({ className }: { className?: string }) {
  return (
    <ul className={cn("divide-y divide-border border-y border-border", className)} aria-hidden>
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="breathe py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="h-4 w-48 max-w-[70%] rounded bg-muted" />
            <div className="h-3 w-20 rounded bg-muted" />
          </div>
          <div className="mt-2 flex gap-2">
            <div className="h-3 w-16 rounded bg-muted" />
            <div className="h-3 w-28 rounded bg-muted" />
          </div>
        </li>
      ))}
    </ul>
  );
}
