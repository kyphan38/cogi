import type { ThinkingType } from "@/lib/types/exercise";
import { BASICS_ENTRIES } from "./entries/basics";
import { EXERCISE_ENTRIES } from "./entries/exercises";
import { TOOL_ENTRIES } from "./entries/tools";

/**
 * The Handbook (/handbook): what each feature trains, what you get from it, and how to
 * practise. Plain English (about IELTS 6). One entry per feature, kept short.
 *
 * KEEP THIS IN SYNC: when you add or change a user-facing feature, update its entry
 * here in the same change (see web/AGENTS.md). `content.test.ts` fails when an
 * exercise type has no entry.
 */

export interface HandbookLevels {
  guided: string;
  standard: string;
  expert: string;
}

export interface HandbookEntry {
  /** Anchor on /handbook. */
  id: string;
  title: string;
  /** Where to find it in the app. */
  href: string;
  group: "exercise" | "tool" | "basics";
  /** Set for exercise entries: which exercise type this explains. */
  exerciseType?: ThinkingType;
  /** One line: what this trains. */
  trains: string;
  /** What you get from it, in real life. */
  benefits: string[];
  /** How to practise it. */
  howToPractice: string[];
  levels?: HandbookLevels;
  /** Tips and common mistakes. */
  tips: string[];
}

/** "Start here": the first week for a beginner. */
export const HANDBOOK_START: { title: string; steps: string[]; rhythm: string } = {
  title: "Start here",
  steps: [
    "Pick one exercise type and stay at Guided for your first few exercises. Life situations or Analytical are good first choices.",
    "Do the step under \"Next up\" on the Today page: one step a day is enough.",
    "Read the feedback slowly. The most useful part is \"Next time, ask\": copy that question into your head, not the answer.",
    "Write one line in \"What will you take away?\" at the end. It makes the lesson stick.",
    "Then write where you will use it this week. A week later, Today asks if you did.",
    "When the app suggests a higher level, try it. If it feels too hard, go back - that is normal.",
    "The top bar has four groups: Practice (do exercises), Labs (maps, simulators, briefs), Memory (past exercises, terms, forecasts) and Guide (this Handbook, Settings). The row under it shows the pages of the group you are in.",
    "Some steps show a short hint. It shows in full 3 times, then in a few words, then it goes away. Settings > Hints can show them again.",
    "After Finish, \"Where this went\" shows when the exercise comes back: your plan on Today in 7 days, a redo after 30 days.",
  ],
  rhythm: "A good rhythm: 3-4 short exercises a week (10-15 minutes each), mixing two or three types.",
};

export const HANDBOOK_ENTRIES: HandbookEntry[] = [...BASICS_ENTRIES, ...EXERCISE_ENTRIES, ...TOOL_ENTRIES];

export const HANDBOOK_GROUPS: { id: HandbookEntry["group"]; title: string }[] = [
  { id: "basics", title: "Basics" },
  { id: "exercise", title: "Exercises" },
  { id: "tool", title: "Tools" },
];
