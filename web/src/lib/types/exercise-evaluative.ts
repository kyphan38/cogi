import type { EvaluativeQuadrant } from "@/lib/ai/validators/evaluative";
import type { EvaluativeResult } from "@/lib/exercise/evaluative-score";
import type { PracticeLevel } from "@/lib/exercise/levels";
import type { UseCheck } from "@/lib/types/exercise-core";
import type { AIPerspectiveStructured } from "@/lib/types/perspective";

export type { EvaluativeQuadrant };

export interface EvaluativeAxisSpec {
  label: string;
  lowLabel: string;
  highLabel: string;
}

/** AI critique of the user's self-proposed criteria (Propose criteria step). */
export interface EvaluativeCriteriaFeedback {
  text: string;
  generatedAt: string;
}

export interface EvaluativeMatrixOption {
  id: string;
  title: string;
  description: string;
  intendedQuadrant: EvaluativeQuadrant;
  explanation: string;
}

/** Matrix variant (2 criteria as axes). */
export interface EvaluativeMatrixRow {
  id: string;
  type: "evaluative";
  variant: "matrix";
  domain: string;
  customScenario?: string;
  title: string;
  scenario: string;
  userProposedCriteria?: { name: string; rationale: string }[] | null;
  criteriaCandidates?: string[];
  criteriaFeedback?: EvaluativeCriteriaFeedback | null;
  axisX: EvaluativeAxisSpec;
  axisY: EvaluativeAxisSpec;
  options: EvaluativeMatrixOption[];
  placements: Partial<Record<string, EvaluativeQuadrant>>;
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
  result?: EvaluativeResult | null;
  level?: PracticeLevel;
}

export interface EvaluativeCriterion {
  id: string;
  label: string;
  description: string;
  isDealbreaker?: boolean;
  suggestedWeight: number;
}

export interface EvaluativeScoringOption {
  id: string;
  title: string;
  description: string;
  suggestedScores: Record<string, number>;
  explanation: string;
}

export interface EvaluativeHiddenCriterion {
  label: string;
  description: string;
}

export interface EvaluativeStakeholderMappingEntry {
  name: string;
  wants: string;
}

/** Weighted scoring table (3+ criteria). */
export interface EvaluativeScoringRow {
  id: string;
  type: "evaluative";
  variant: "scoring";
  domain: string;
  customScenario?: string;
  title: string;
  scenario: string;
  isGeopolitics?: boolean;
  stakeholderNote?: string;
  userStakeholderMapping?: EvaluativeStakeholderMappingEntry[] | null;
  stakeholderMappingRevealed?: boolean;
  stakeholderCandidates?: string[];
  userProposedCriteria?: { name: string; rationale: string }[] | null;
  criteriaCandidates?: string[];
  criteriaFeedback?: EvaluativeCriteriaFeedback | null;
  criteria: EvaluativeCriterion[];
  options: EvaluativeScoringOption[];
  hiddenCriteria: EvaluativeHiddenCriterion[];
  criterionWeights: Record<string, number>;
  scores: Record<string, Record<string, number>>;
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
  result?: EvaluativeResult | null;
  level?: PracticeLevel;
}

export interface EvaluativeUncertaintyOutcome {
  id: string;
  label: string;
  probability: number;
  payoff: number;
  explanation: string;
}

export interface EvaluativeUncertaintyOption {
  id: string;
  title: string;
  description: string;
  outcomes: EvaluativeUncertaintyOutcome[];
}

/** Decision under uncertainty: options with probability/payoff-weighted outcomes. */
export interface EvaluativeUncertaintyRow {
  id: string;
  type: "evaluative";
  variant: "uncertainty";
  domain: string;
  customScenario?: string;
  title: string;
  scenario: string;
  options: EvaluativeUncertaintyOption[];
  userProbabilities: Record<string, Record<string, number>>;
  userPayoffs: Record<string, Record<string, number>>;
  outcomeIntuitionText?: string;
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
  result?: EvaluativeResult | null;
  level?: PracticeLevel;
}

export type EvaluativeExerciseRow =
  | EvaluativeMatrixRow
  | EvaluativeScoringRow
  | EvaluativeUncertaintyRow;
