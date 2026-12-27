import { localDay } from "@/lib/review/schedule";
import type { Exercise } from "@/lib/types/exercise";
import type { ThinkingTypeFilter } from "@/components/history/useHistoryPage";

export const HISTORY_TYPE_OPTIONS: readonly { value: ThinkingTypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "analytical", label: "Analytical" },
  { value: "systems", label: "Systems" },
  { value: "evaluative", label: "Evaluative" },
  { value: "judgment", label: "Life situations" },
  { value: "tricky", label: "Tricky questions" },
  { value: "humor", label: "Light replies" },
  { value: "strategy", label: "Strategic situations" },
  { value: "reframe", label: "Reframe" },
  { value: "calibration", label: "Calibration" },
  { value: "geo", label: "Geo Lab" },
  { value: "quick", label: "5-minute question" },
];

/** Count exercises finished in the same local calendar month as `nowDay` (YYYY-MM-DD). */
export function completedThisMonth(
  rows: readonly Pick<Exercise, "completedAt">[],
  nowDay: string,
): number {
  const ym = nowDay.slice(0, 7);
  let count = 0;
  for (const r of rows) {
    if (!r.completedAt) continue;
    const d = new Date(r.completedAt);
    if (Number.isNaN(d.getTime())) continue;
    if (localDay(d).slice(0, 7) === ym) count++;
  }
  return count;
}
