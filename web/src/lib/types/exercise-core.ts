import type { AnalyticalExercise } from "@/lib/ai/validators/common";
import type {
  SystemsConnectionType,
  SystemsExercisePayload,
  SystemsResilienceExercisePayload,
  SystemsTaskType,
} from "@/lib/ai/validators/systems";
import type { GeoLens } from "@/lib/exercise/analytical-levels";
import type { GeoGuessResult } from "@/lib/exercise/geo-guess";
import type { PracticeLevel } from "@/lib/exercise/levels";
import type { SystemsResult } from "@/lib/exercise/systems-score";
import type { AIPerspectiveStructured, AnalyticalDeepDive } from "@/lib/types/perspective";

/** The exercise types the app offers. Old rows of removed types may still exist in Firestore. */
export type ThinkingType =
  | "analytical"
  | "systems"
  | "evaluative"
  | "judgment"
  | "strategy"
  | "reframe"
  | "calibration"
  | "tricky"
  | "humor";

export type { SystemsConnectionType, SystemsTaskType };

export type SystemsNodeSpec = SystemsExercisePayload["nodes"][number];
export type SystemsIntendedConnection = SystemsExercisePayload["intendedConnections"][number];
export type SystemsShockEvent = SystemsExercisePayload["shockEvent"];
export type SystemsNodeCriticalityHint =
  SystemsResilienceExercisePayload["criticalityGroundTruth"][number];

export type ValidPoint = AnalyticalExercise["validPoints"][number];

/** User-facing tags (includes UI-only tags not returned as embedded issue types). */
export type TagType =
  | "logical_fallacy"
  | "hidden_assumption"
  | "weak_evidence"
  | "bias"
  | "framing_bias"
  | "missing_actor"
  | "assumed_causation"
  | "analogy_misuse"
  | "valid_point"
  | "unclear";

export type IssueSeverity = "obvious" | "moderate" | "subtle";

/** The user's answer to "Did you use it?", asked a week after the exercise. */
export interface UseCheck {
  result: "yes" | "partly" | "no";
  /** One line: what happened. */
  note: string;
  at: string;
}

export interface EmbeddedIssue {
  description: string;
  type: Exclude<TagType, "valid_point" | "unclear">;
  severity: IssueSeverity;
  textSegment: string;
  explanation: string;
}

export interface UserHighlight {
  id: string;
  startOffset: number;
  endOffset: number;
  text: string;
  tag: TagType;
}

/** How one embedded issue was handled, scored in code (`lib/exercise/analytical-score.ts`). */
export interface AnalyticalIssueOutcome {
  index: number;
  type: EmbeddedIssue["type"];
  severity: IssueSeverity;
  highlightId: string | null;
  userTag: TagType | null;
  found: boolean;
  tagCorrect: boolean;
}

/** How one decoy (valid point) was handled. */
export interface AnalyticalDecoyOutcome {
  index: number;
  highlightId: string | null;
  userTag: TagType | null;
  trapped: boolean;
}

export interface AnalyticalResult {
  issues: AnalyticalIssueOutcome[];
  decoys: AnalyticalDecoyOutcome[];
  extraHighlightIds: string[];
  found: number;
  total: number;
  tagsCorrect: number;
  trapsHit: number;
  decoyTotal: number;
  extraFlags?: number;
}

export interface MainClaimQuiz {
  options: string[];
  answerIndex: number;
  explanation: string;
}

/** Persisted analytical exercise (extends generated payload + user state). */
export interface AnalyticalExerciseRow {
  id: string;
  type: "analytical";
  domain: string;
  customScenario?: string;
  title: string;
  source?: "ai" | "real_data";
  originalUserText?: string | null;
  passage: string;
  isSoundReasoning?: boolean;
  isGeopolitics?: boolean;
  hiddenPerspective?: string;
  missingActors?: string[];
  userPerspectiveGuess?: string;
  userMissingActorsGuess?: string[];
  metaGuessScore?: number;
  concepts?: NonNullable<AnalyticalExercise["concepts"]>;
  conceptChecks?: NonNullable<AnalyticalExercise["conceptChecks"]>;
  conceptAnswers?: number[];
  learnDone?: boolean;
  perspectiveOptions?: string[];
  perspectiveChoice?: number | null;
  actorCandidates?: string[];
  actorChoices?: string[];
  lensQuestions?: NonNullable<AnalyticalExercise["lensQuestions"]>;
  lensAnswers?: Partial<Record<GeoLens, number>>;
  lensText?: Partial<Record<GeoLens, string>>;
  geoGuess?: GeoGuessResult | null;
  embeddedIssues: EmbeddedIssue[];
  validPoints: ValidPoint[];
  userHighlights: UserHighlight[];
  result?: AnalyticalResult | null;
  level?: PracticeLevel;
  mainClaimQuiz?: MainClaimQuiz;
  mainClaimAnswer?: number | null;
  guidedIndex?: number;
  confidenceBefore: number | null;
  aiPerspective: string | null;
  aiPerspectiveStructured?: AIPerspectiveStructured | null;
  deepDives?: Record<string, AnalyticalDeepDive>;
  createdAt: string;
  completedAt: string | null;
  currentStep?: number;
  takeaway?: string | null;
  usePlan?: string | null;
  useCheck?: UseCheck | null;
  redoOf?: string;
  trackStepId?: string;
}

export interface SystemsUserEdge {
  id: string;
  source: string;
  target: string;
  type: SystemsConnectionType;
}

export type SystemsNodeImpact = "none" | "direct" | "indirect";

export interface SystemsLookAhead {
  loop: string[] | null;
  forecast: string;
  fix: string;
}

/** Persisted systems-thinking exercise (React Flow graph + shock). */
export interface SystemsExerciseRow {
  id: string;
  type: "systems";
  domain: string;
  customScenario?: string;
  title: string;
  scenario: string;
  nodes: SystemsNodeSpec[];
  intendedConnections: SystemsIntendedConnection[];
  shockEvent: SystemsShockEvent;
  componentCandidates?: string[];
  isGeopolitics?: boolean;
  perspectiveAName?: string;
  perspectiveBName?: string;
  intendedConnectionsB?: SystemsIntendedConnection[];
  shockEventB?: {
    directlyAffected: string[];
    indirectlyAffected: string[];
    explanation: string;
  };
  userPerspectiveBNotes?: string;
  predictedDirectB?: string[];
  revealedB?: boolean;
  variantKind?: "resilience";
  criticalityGroundTruth?: SystemsNodeCriticalityHint[];
  userCriticalityRanking?: Record<string, number>;
  secondShockEvent?: SystemsShockEvent;
  secondNodeImpact?: Record<string, SystemsNodeImpact>;
  userProposedComponents?: string[] | null;
  result?: SystemsResult | null;
  level?: PracticeLevel;
  userEdges: SystemsUserEdge[];
  nodeImpact: Record<string, SystemsNodeImpact>;
  impactVia?: Record<string, string>;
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
  archetype?: SystemsExercisePayload["archetype"];
  lookAhead?: SystemsLookAhead | null;
  lifeExample?: string | null;
}
