import type { ChokepointId, RouteId } from "@/lib/geo/chokepoints";
import type { GeoQuizAnswer } from "@/lib/geo/quiz";
import type { StraitResult } from "@/lib/geo/strait";
import type { TimelineResult } from "@/lib/geo/timelines";

/** The AI's short note after "Close the strait"; it may only use the fixed facts. */
export interface GeoStraitExplanation {
  summary: string;
  points: string[];
}

/**
 * Geo Lab (PLAN-geopolitics.md G2): a daily map quiz or one "Close the strait" round.
 * Built in code from fixed, sourced data; saved only when finished.
 */
export interface GeoLabExerciseRow {
  id: string;
  type: "geo";
  variant: "map_quiz" | "strait" | "timeline";
  domain: string;
  title: string;
  quiz?: GeoQuizAnswer[];
  strait?: {
    chokepointId: ChokepointId;
    picked: string[];
    route: RouteId | null;
    result: StraitResult;
    explanation?: GeoStraitExplanation | null;
  };
  timeline?: TimelineResult;
  confidenceBefore: null;
  aiPerspective: null;
  aiPerspectiveStructured?: null;
  currentStep?: number;
  createdAt: string;
  completedAt: string | null;
}

/**
 * The 5-minute question: one short situation, one open question, a typed or spoken
 * answer, one short feedback. Saved only when finished.
 */
export interface QuickExerciseRow {
  id: string;
  type: "quick";
  domain: string;
  title: string;
  scenario: string;
  question: string;
  skill: string;
  answer: string;
  spoken?: boolean;
  feedback: { strong: string; missing: string; nextTime: string };
  delivery?: { clear: string; tip: string } | null;
  confidenceBefore: null;
  aiPerspective: null;
  aiPerspectiveStructured?: null;
  currentStep?: number;
  createdAt: string;
  completedAt: string | null;
}

export interface ConfidenceRecord {
  id: string;
  exerciseId: string;
  confidenceBefore: number;
  actualAccuracy: number;
  gap: number;
  createdAt: string;
}
