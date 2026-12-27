import { Section, WORD_LINK } from "@/components/shared/Section";
import { FIELD } from "@/components/ui";
import { WordSelect } from "@/components/ui/word-select";
import type { ThinkingTypeFilter } from "@/components/history/useHistoryPage";
import { HISTORY_TYPE_OPTIONS } from "@/lib/history-view";

/** Flat filter controls for History (matching fina History filters). */
export function HistoryFilters({
  typeFilter,
  setTypeFilter,
  domainQ,
  setDomainQ,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  filtersActive,
  onClear,
}: {
  typeFilter: ThinkingTypeFilter;
  setTypeFilter: (v: ThinkingTypeFilter) => void;
  domainQ: string;
  setDomainQ: (v: string) => void;
  fromDate: string;
  setFromDate: (v: string) => void;
  toDate: string;
  setToDate: (v: string) => void;
  filtersActive: boolean;
  onClear: () => void;
}) {
  return (
    <Section
      title="Filters"
      data-testid="history-filters"
      action={
        filtersActive ? (
          <button type="button" className={WORD_LINK} onClick={onClear}>
            clear
          </button>
        ) : null
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-meta text-muted-foreground">
          <span>Type</span>
          <WordSelect
            aria-label="Type"
            value={typeFilter}
            onChange={(e) => setTypeFilter((e.target.value as ThinkingTypeFilter) || "all")}
          >
            {HISTORY_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </WordSelect>
        </label>
        <label className="flex flex-col gap-1 text-meta text-muted-foreground">
          <span>Domain contains</span>
          <input
            type="text"
            placeholder="e.g. DevOps"
            value={domainQ}
            onChange={(e) => setDomainQ(e.target.value)}
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-1 text-meta text-muted-foreground">
          <span>Completed on or after</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-1 text-meta text-muted-foreground">
          <span>Completed on or before</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className={FIELD}
          />
        </label>
      </div>
    </Section>
  );
}
