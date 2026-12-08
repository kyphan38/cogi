import type { TagType } from "@/lib/types/exercise";
import {
  GEOPOLITICS_SEMANTIC_ACCENTS,
  NEUTRAL_TAG_MARKERS,
  isGeopoliticsSemanticTag,
  TAG_LABELS,
} from "@/lib/exercise/tag-labels";
import { cn } from "@/lib/utils";

export function HighlightTagBadge({ tag, geoContext = false }: { tag: TagType; geoContext?: boolean }) {
  if (isGeopoliticsSemanticTag(tag)) {
    const accent = GEOPOLITICS_SEMANTIC_ACCENTS[tag];
    return (
      <span
        className={cn(
          "mr-2 inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-meta font-medium",
          accent.chipClass,
        )}
      >
        <span
          className={cn("size-2 shrink-0 rounded-full", accent.dotClass)}
          aria-hidden
        />
        {accent.label}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "mr-2 inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-meta font-medium",
        TAG_LABELS[tag].colorClass,
      )}
    >
      {geoContext && (tag === "valid_point" || tag === "unclear") ? (
        <span className={cn("size-2 shrink-0 rounded-full", NEUTRAL_TAG_MARKERS[tag])} aria-hidden />
      ) : null}
      {TAG_LABELS[tag].label}
    </span>
  );
}
