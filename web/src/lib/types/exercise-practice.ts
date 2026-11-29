import type { HumorRound } from "@/lib/ai/validators/humor";
import type {
  JudgmentChoiceQuestion,
  JudgmentConcept,
  JudgmentLens,
  JudgmentLensQuestion,
  JudgmentResponse,
} from "@/lib/ai/validators/judgment";
import type { ReframeAnswer, ReframeExercisePayload } from "@/lib/ai/validators/reframe";
import type { StrategyExercisePayload } from "@/lib/ai/validators/strategy";
import type { TrickyRound } from "@/lib/ai/validators/tricky";
import type { CALIBRATION_CHECKS, CALIBRATION_CONCEPTS } from "@/lib/exercise/calibration-levels";
import type { CalibrationItem, CalibrationTopic } from "@/lib/exercise/calibration-math";
import type { CalibrationAnswer, CalibrationResult } from "@/lib/exercise/calibration-score";
import type { HumorContext } from "@/lib/exercise/humor-levels";
import type { HumorResult } from "@/lib/exercise/humor-score";
import type { JudgmentContext } from "@/lib/exercise/judgment-levels";
import type { JudgmentResult } from "@/lib/exercise/judgment-score";
import type { PracticeLevel } from "@/lib/exercise/levels";
import type { ReframeResult } from "@/lib/exercise/reframe-score";
import type { StrategyAnswers, StrategyResult } from "@/lib/exercise/strategy-score";
import type { TrickyContext } from "@/lib/exercise/tricky-levels";
import type { TrickyResult } from "@/lib/exercise/tricky-score";
import type { UseCheck } from "@/lib/types/exercise-core";
import type { AIPerspectiveStructured } from "@/lib/types/perspective";

/** Life situation read through three lenses (PLAN-learning.md L1). */
export interface JudgmentExerciseRow {
  id: string;
  type: "judgment";
  domain: string;
  context: JudgmentContext;
  customScenario?: string;
  title: string;
  scenario: string;
  concepts: JudgmentConcept[];
  conceptChecks: JudgmentChoiceQuestion[];
  lensQuestions: JudgmentLensQuestion[];
  responses: JudgmentResponse[];
  level: PracticeLevel;
  part?: "learn" | "lenses" | "respond";
  conceptAnswers?: number[];
  lensAnswers?: Partial<Record<JudgmentLens, number>>;
  lensText?: Partial<Record<JudgmentLens, string>>;
  userOrder?: string[];
  userWhy?: string;
  ownResponse?: string;
  result?: JudgmentResult | null;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}

/** Tricky question: a loaded question, then follow-ups that push harder. */
export interface TrickyExerciseRow {
  id: string;
  type: "tricky";
  domain: string;
  context: TrickyContext;
  customScenario?: string;
  title: string;
  setting: string;
  asker: string;
  concepts: JudgmentConcept[];
  conceptChecks: JudgmentChoiceQuestion[];
  rounds: TrickyRound[];
  level: PracticeLevel;
  part?: "learn" | "rounds";
  conceptAnswers?: number[];
  roundsDone?: number;
  picks?: (number | null)[];
  answers?: string[];
  result?: TrickyResult | null;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}

/** Light replies: short social moments answered with light, kind humor. */
export interface HumorExerciseRow {
  id: string;
  type: "humor";
  domain: string;
  context: HumorContext;
  customScenario?: string;
  title: string;
  setting: string;
  concepts: JudgmentConcept[];
  conceptChecks: JudgmentChoiceQuestion[];
  rounds: HumorRound[];
  level: PracticeLevel;
  part?: "learn" | "rounds";
  conceptAnswers?: number[];
  roundsDone?: number;
  picks?: (number | null)[];
  answers?: string[];
  result?: HumorResult | null;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}

/** Strategic situation: a 2-player game in a real story (PLAN-learning.md L2). */
export interface StrategyExerciseRow {
  id: string;
  type: "strategy";
  domain: string;
  title: string;
  scenario: string;
  concepts: StrategyExercisePayload["concepts"];
  conceptChecks: StrategyExercisePayload["conceptChecks"];
  players: StrategyExercisePayload["players"];
  optionsA: StrategyExercisePayload["optionsA"];
  optionsB: StrategyExercisePayload["optionsB"];
  cells: StrategyExercisePayload["cells"];
  gameType: string;
  insight: string;
  geoCaseId?: string;
  level: PracticeLevel;
  part?: "learn" | "analyze" | "predict";
  conceptAnswers?: number[];
  answers?: StrategyAnswers;
  userWhy?: string;
  result?: StrategyResult | null;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}

/** Reframe: spot thinking traps, then rewrite a thought (PLAN-psychology.md P1). */
export interface ReframeExerciseRow {
  id: string;
  type: "reframe";
  domain: string;
  context: JudgmentContext;
  customScenario?: string;
  title: string;
  scenario: string;
  concepts: ReframeExercisePayload["concepts"];
  conceptChecks: ReframeExercisePayload["conceptChecks"];
  thoughts: ReframeExercisePayload["thoughts"];
  rewrite: ReframeExercisePayload["rewrite"];
  level: PracticeLevel;
  part?: "learn" | "spot" | "reframe";
  spotLocked?: boolean;
  conceptAnswers?: number[];
  feeling?: string;
  intensityBefore?: number;
  intensityAfter?: number;
  answers?: Partial<Record<string, ReframeAnswer>>;
  rewriteChoice?: number | null;
  evidenceFor?: string;
  evidenceAgainst?: string;
  balancedThought?: string;
  result?: ReframeResult | null;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}

/** Calibration: how sure vs how right (PLAN-psychology.md P2). Built in code, not by the AI. */
export interface CalibrationExerciseRow {
  id: string;
  type: "calibration";
  domain: CalibrationTopic;
  title: string;
  items: CalibrationItem[];
  concepts: (typeof CALIBRATION_CONCEPTS)[number][];
  conceptChecks: (typeof CALIBRATION_CHECKS)[number][];
  level: PracticeLevel;
  part?: "learn" | "answer";
  conceptAnswers?: number[];
  answers?: Partial<Record<string, CalibrationAnswer>>;
  result?: CalibrationResult | null;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}
