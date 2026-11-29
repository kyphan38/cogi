// Barrel and type guards for all exercise row shapes.
// Domain shapes are split across exercise-core.ts, exercise-evaluative.ts,
// exercise-practice.ts, and exercise-side.ts so each file stays small.

export * from "@/lib/types/exercise-core";
export * from "@/lib/types/exercise-evaluative";
export * from "@/lib/types/exercise-practice";
export * from "@/lib/types/exercise-side";

import type { AnalyticalExerciseRow, SystemsExerciseRow } from "@/lib/types/exercise-core";
import type {
  EvaluativeExerciseRow,
  EvaluativeMatrixRow,
  EvaluativeScoringRow,
  EvaluativeUncertaintyRow,
} from "@/lib/types/exercise-evaluative";
import type {
  CalibrationExerciseRow,
  HumorExerciseRow,
  JudgmentExerciseRow,
  ReframeExerciseRow,
  StrategyExerciseRow,
  TrickyExerciseRow,
} from "@/lib/types/exercise-practice";
import type { GeoLabExerciseRow, QuickExerciseRow } from "@/lib/types/exercise-side";

export type Exercise =
  | GeoLabExerciseRow
  | QuickExerciseRow
  | AnalyticalExerciseRow
  | SystemsExerciseRow
  | EvaluativeExerciseRow
  | JudgmentExerciseRow
  | StrategyExerciseRow
  | ReframeExerciseRow
  | CalibrationExerciseRow
  | TrickyExerciseRow
  | HumorExerciseRow;

export function isGeoLabExercise(ex: Exercise): ex is GeoLabExerciseRow {
  return ex.type === "geo";
}

export function isQuickExercise(ex: Exercise): ex is QuickExerciseRow {
  return ex.type === "quick";
}

/** Geo Lab and 5-minute rows: finished in one go, with no level, takeaway or redo. */
export function isSideExercise(ex: Exercise): ex is GeoLabExerciseRow | QuickExerciseRow {
  return ex.type === "geo" || ex.type === "quick";
}

export function isCalibrationExercise(ex: Exercise): ex is CalibrationExerciseRow {
  return ex.type === "calibration";
}

export function isReframeExercise(ex: Exercise): ex is ReframeExerciseRow {
  return ex.type === "reframe";
}

export function isStrategyExercise(ex: Exercise): ex is StrategyExerciseRow {
  return ex.type === "strategy";
}

export function isTrickyExercise(ex: Exercise): ex is TrickyExerciseRow {
  return ex.type === "tricky";
}

export function isHumorExercise(ex: Exercise): ex is HumorExerciseRow {
  return ex.type === "humor";
}

export function isJudgmentExercise(ex: Exercise): ex is JudgmentExerciseRow {
  return ex.type === "judgment";
}

export function isAnalyticalExercise(ex: Exercise): ex is AnalyticalExerciseRow {
  return ex.type === "analytical";
}

export function isSystemsExercise(ex: Exercise): ex is SystemsExerciseRow {
  return ex.type === "systems";
}

export function isEvaluativeExercise(ex: Exercise): ex is EvaluativeExerciseRow {
  return ex.type === "evaluative";
}

export function isEvaluativeMatrix(ex: Exercise): ex is EvaluativeMatrixRow {
  return ex.type === "evaluative" && ex.variant === "matrix";
}

export function isEvaluativeScoring(ex: Exercise): ex is EvaluativeScoringRow {
  return ex.type === "evaluative" && ex.variant === "scoring";
}

export function isEvaluativeUncertainty(ex: Exercise): ex is EvaluativeUncertaintyRow {
  return ex.type === "evaluative" && ex.variant === "uncertainty";
}

/** Scoring exercise using the non-compensatory dealbreaker prompt (>=1 isDealbreaker criterion). */
export function isDealbreakerEvaluativeExercise(ex: EvaluativeExerciseRow): boolean {
  return ex.variant === "scoring" && ex.criteria.some((c) => c.isDealbreaker === true);
}
