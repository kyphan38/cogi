import { NextResponse } from "next/server";
import { isGeopoliticsAnalyticalDomain } from "@/lib/exercise/geopolitics-domains";
import {
  buildEvaluativeGenerationPrompt,
  buildEvaluativeDealbreakerPrompt,
  buildEvaluativeUncertaintyPrompt,
  buildGeopoliticsEvaluativePrompt,
} from "@/lib/ai/prompts/evaluative";
import {
  generateValidatedJson,
  validatedJsonFailureResponse,
} from "@/lib/ai/generate-validated";
import { evaluativeResponseSchema } from "@/lib/ai/response-schemas";
import {
  parseEvaluativeExerciseJson,
  validateEvaluativeSemantics,
  validateEvaluativeDealbreakerSemantics,
  validateGeopoliticsEvaluativeSemantics,
  EVALUATIVE_RETRY_SUFFIX,
  EVALUATIVE_DEALBREAKER_RETRY_SUFFIX,
  EVALUATIVE_UNCERTAINTY_RETRY_SUFFIX,
  GEOPOLITICS_EVALUATIVE_RETRY_SUFFIX,
  isGeopoliticsEvaluativePayload,
  type EvaluativeTaskType,
} from "@/lib/ai/validators/evaluative";
import type { CreateRequest } from "@/lib/ai/create-request";

export async function createEvaluative(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const { effectiveDomain, evaluativeLevel, userContext, adaptationAppendix, scenarioForPrompt } = req;
  const rawEvaluativeTaskType = (body as { evaluativeTaskType?: unknown })
    .evaluativeTaskType;
  const evaluativeTaskType: EvaluativeTaskType =
    rawEvaluativeTaskType === "dealbreaker" || rawEvaluativeTaskType === "uncertainty"
      ? rawEvaluativeTaskType
      : "auto";

  // Geopolitics domain auto-detect only applies on the "auto" path - dealbreaker/uncertainty
  // never check isGeoEval (see plan §Phase 3.1 scope decision).
  const isGeoEval =
    evaluativeTaskType === "auto" && isGeopoliticsAnalyticalDomain(effectiveDomain);
  // Guided: always a 2x2 matrix. Geopolitics at Guided is a matrix of two stakeholder
  // interests (PLAN-geopolitics.md G1.1); at other levels it keeps its scoring table.
  const geoMatrix = isGeoEval && evaluativeLevel.matrixOnly;
  const matrixOnly = evaluativeLevel.matrixOnly && evaluativeTaskType === "auto";
  const useGeoScoring = isGeoEval && !geoMatrix;

  const basePrompt =
    evaluativeTaskType === "dealbreaker"
      ? buildEvaluativeDealbreakerPrompt({
          domain: effectiveDomain,
          userContext,
          adaptationAppendix,
          customScenario: scenarioForPrompt,
        })
      : evaluativeTaskType === "uncertainty"
        ? buildEvaluativeUncertaintyPrompt({
            domain: effectiveDomain,
            userContext,
            adaptationAppendix,
            customScenario: scenarioForPrompt,
          })
        : useGeoScoring
          ? buildGeopoliticsEvaluativePrompt({
              domain: effectiveDomain,
              userContext,
              adaptationAppendix,
              customScenario: scenarioForPrompt,
            })
          : buildEvaluativeGenerationPrompt({
              domain: effectiveDomain,
              userContext,
              adaptationAppendix,
              customScenario: scenarioForPrompt,
              matrixOnly,
              stakeholderAxes: geoMatrix,
            });

  const computeSem = (data: Parameters<typeof validateEvaluativeSemantics>[0]) => {
    if (evaluativeTaskType === "dealbreaker") {
      return validateEvaluativeDealbreakerSemantics(data);
    }
    const baseSem = [
      ...validateEvaluativeSemantics(data),
      ...(matrixOnly && data.variant !== "matrix" ? ['variant must be "matrix"'] : []),
    ];
    const geoSem = isGeopoliticsEvaluativePayload(data)
      ? validateGeopoliticsEvaluativeSemantics(data)
      : useGeoScoring
        ? ["Expected geopolitics scoring payload with stakeholderNote"]
        : [];
    return [...baseSem, ...geoSem];
  };

  const r = await generateValidatedJson({
    prompt: basePrompt,
    parse: parseEvaluativeExerciseJson,
    validate: computeSem,
    retrySuffix:
      evaluativeTaskType === "dealbreaker"
        ? EVALUATIVE_DEALBREAKER_RETRY_SUFFIX
        : evaluativeTaskType === "uncertainty"
          ? EVALUATIVE_UNCERTAINTY_RETRY_SUFFIX
          : useGeoScoring
            ? GEOPOLITICS_EVALUATIVE_RETRY_SUFFIX
            : EVALUATIVE_RETRY_SUFFIX,
    responseJsonSchema: evaluativeResponseSchema(evaluativeTaskType, useGeoScoring, { matrixOnly }),
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  return NextResponse.json({ ok: true, data: r.data });
}
