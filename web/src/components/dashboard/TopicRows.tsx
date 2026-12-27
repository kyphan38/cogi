import Link from "next/link";

import { TYPE_LABEL } from "@/lib/exercise/exercise-mode-cards";
import { savedTopicKey } from "@/lib/topics/saved-topics";
import type { TopicIdea } from "@/lib/topics/topic-ideas";
import { cn } from "@/lib/utils";

const topicHref = (idea: TopicIdea) =>
  `/exercise/${idea.mode}?domain=${encodeURIComponent(
    idea.mode === "calibration" || idea.mode === "tricky" || idea.mode === "humor" ? idea.domain : idea.title,
  )}`;

/** Plain hairline rows: title, mode and domain; "Use" and Save wait for the pointer. */
export function TopicRows({
  ideas,
  showMode,
  savedKeys,
  onToggleSave,
  testId = "topic-list",
}: {
  ideas: TopicIdea[];
  showMode: boolean;
  savedKeys?: Set<string>;
  onToggleSave: (idea: TopicIdea) => void;
  testId?: string;
}) {
  return (
    <ol className="border-b border-border" data-testid={testId}>
      {ideas.map((idea) => {
        const isSaved = savedKeys?.has(savedTopicKey(idea)) ?? false;
        return (
          <li key={`${idea.mode}-${idea.title}`} className="group/item flex min-w-0 items-center gap-2 border-t border-border">
            <Link
              href={topicHref(idea)}
              className="group/row flex min-w-0 flex-1 items-center justify-between gap-4 py-3"
              data-testid="topic-row"
            >
              <span className="min-w-0">
                <span className="block text-body">{idea.title}</span>
                <span className="block text-meta text-muted-foreground">
                  {showMode ? `${TYPE_LABEL[idea.mode] ?? idea.mode} · ` : ""}
                  {idea.domain}
                </span>
              </span>
              {/* Phones: the whole row is the tap target, so the word gives way to the title. */}
              <span className="hidden shrink-0 text-body font-medium text-foreground opacity-0 transition-opacity after:ml-1 after:content-['›'] group-hover/row:opacity-100 group-focus-visible/row:opacity-100 sm:inline">
                Use
              </span>
            </Link>
            {savedKeys ? (
              <button
                type="button"
                onClick={() => onToggleSave(idea)}
                aria-label={isSaved ? `Remove "${idea.title}" from saved topics` : `Save "${idea.title}"`}
                aria-pressed={isSaved}
                title={isSaved ? "Saved" : "Save for later"}
                className={cn(
                  "shrink-0 rounded p-1.5 text-meta text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100",
                  isSaved ? "text-foreground opacity-100" : "opacity-0 group-hover/item:opacity-100 [@media(hover:none)]:opacity-60",
                )}
                data-testid="topic-save"
              >
                {isSaved ? "Saved" : "Save"}
              </button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
