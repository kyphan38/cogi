import { NextResponse } from "next/server";
import {
  buildAnalyticalGenerationPrompt,
  buildAnalyticalFromUserTextPrompt,
  buildAnalyticalSoundReasoningPrompt,
  buildGeopoliticsAnalyticalPrompt,
  buildGeopoliticsFromUserTextPrompt,
} from "@/lib/ai/prompts/analytical";
import { isGeopoliticsAnalyticalDomain } from "@/lib/exercise/geopolitics-domains";
import {
  buildGeopoliticsSystemsPrompt,
  buildSystemsGenerationPrompt,
  buildSystemsResilienceGenerationPrompt,
} from "@/lib/ai/prompts/systems";
import {
  generateValidatedJson,
  validatedJsonFailureResponse,
} from "@/lib/ai/generate-validated";
import {
  analyticalResponseSchema,
  systemsResponseSchema,
} from "@/lib/ai/response-schemas";
import {
  ANALYTICAL_RETRY_SUFFIX,
  GEOPOLITICS_ANALYTICAL_RETRY_SUFFIX,
  parseAnalyticalExerciseJson,
  validateAnalyticalSemantics,
  validateGeopoliticsAnalyticalSemantics,
} from "@/lib/ai/validators/common";
import { repairAnalyticalSegments } from "@/lib/text/segment-match";
import {
  GEOPOLITICS_SYSTEMS_RETRY_SUFFIX,
  isGeopoliticsSystemsPayload,
  isResilienceSystemsPayload,
  parseSystemsExerciseJson,
  validateGeopoliticsSystemsSemantics,
  validateResilienceSystemsSemantics,
  validateSystemsExerciseSemantics,
  SYSTEMS_RESILIENCE_RETRY_SUFFIX,
  SYSTEMS_RETRY_SUFFIX,
  type SystemsTaskType,
} from "@/lib/ai/validators/systems";
import { sanitizeRealDataText } from "@/lib/text/sanitizeRealData";
import type { CreateRequest } from "@/lib/ai/create-request";

/**
 * Parse an analytical reply and snap its quoted segments onto the passage text.
 * `passage` replaces the model's copy (pasted text is shown as the user wrote it).
 */
function parseAndRepairAnalytical(raw: string, passage?: string) {
  const parsed = parseAnalyticalExerciseJson(raw);
  if (!parsed.success) return parsed;
  const data = passage === undefined ? parsed.data : { ...parsed.data, passage };
  return { success: true as const, data: repairAnalyticalSegments(data) };
}

export async function createAnalyticalOrSystems(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const {
    exerciseType,
    effectiveDomain,
    mode,
    analyticalLevel,
    scenarioForPrompt,
    userContext,
    adaptationAppendix,
    geoAnalyticalLevel,
  } = req;

  const rawSystemsTaskType = (body as { systemsTaskType?: unknown }).systemsTaskType;
  const systemsTaskType: SystemsTaskType =
    rawSystemsTaskType === "geopolitics" || rawSystemsTaskType === "resilience"
      ? rawSystemsTaskType
      : "auto";
  // Geopolitics domain auto-detect only applies on the "auto" path - resilience never checks it
  // (parity with evaluativeTaskType handling above).
  const isGeoSystems =
    exerciseType === "systems" &&
    (systemsTaskType === "geopolitics" ||
      (systemsTaskType === "auto" && isGeopoliticsAnalyticalDomain(effectiveDomain)));

  const useGeopoliticsAnalytical =
    exerciseType === "analytical" &&
    (mode === "generated" || mode === "custom_scenario") &&
    isGeopoliticsAnalyticalDomain(effectiveDomain);
  const useSoundReasoning =
    exerciseType === "analytical" &&
    analyticalLevel.allowSoundReasoning &&
    mode === "generated" &&
    !scenarioForPrompt &&
    !useGeopoliticsAnalytical &&
    Math.random() < 0.2;
  const basePrompt =
    exerciseType === "systems"
      ? systemsTaskType === "resilience"
        ? buildSystemsResilienceGenerationPrompt({
            domain: effectiveDomain,
            userContext,
            adaptationAppendix,
            customScenario: scenarioForPrompt,
          })
        : isGeoSystems
          ? buildGeopoliticsSystemsPrompt({
              domain: effectiveDomain,
              userContext,
              adaptationAppendix,
              customScenario: scenarioForPrompt,
            })
          : buildSystemsGenerationPrompt({
              domain: effectiveDomain,
              userContext,
              adaptationAppendix,
              customScenario: scenarioForPrompt,
            })
      : (() => {
          if (useGeopoliticsAnalytical) {
            return buildGeopoliticsAnalyticalPrompt({
              domain: effectiveDomain,
              userContext,
              adaptationAppendix,
              customScenario: scenarioForPrompt,
              level: geoAnalyticalLevel,
            });
          }
          const base = useSoundReasoning
            ? buildAnalyticalSoundReasoningPrompt({
                domain: effectiveDomain,
                userContext,
                adaptationAppendix,
                customScenario: scenarioForPrompt,
              })
            : buildAnalyticalGenerationPrompt({
                domain: effectiveDomain,
                userContext,
                adaptationAppendix,
                customScenario: scenarioForPrompt,
                passageWords: analyticalLevel.passageWords,
                withMainClaimQuiz: analyticalLevel.walkthrough,
              });
          return base;
        })();

  if (exerciseType === "systems") {
    const r = await generateValidatedJson({
      prompt: basePrompt,
      parse: parseSystemsExerciseJson,
      validate: (data) => [
        ...validateSystemsExerciseSemantics(data),
        ...(isResilienceSystemsPayload(data)
          ? validateResilienceSystemsSemantics(data)
          : isGeopoliticsSystemsPayload(data)
            ? validateGeopoliticsSystemsSemantics(data)
            : []),
      ],
      retrySuffix:
        systemsTaskType === "resilience"
          ? SYSTEMS_RESILIENCE_RETRY_SUFFIX
          : isGeoSystems
            ? GEOPOLITICS_SYSTEMS_RETRY_SUFFIX
            : SYSTEMS_RETRY_SUFFIX,
      responseJsonSchema: systemsResponseSchema(systemsTaskType, isGeoSystems),
    });
    if (!r.ok) return validatedJsonFailureResponse(r);
    return NextResponse.json({ ok: true, data: r.data });
  }

  // Analytical (generated, custom_scenario, or real_data based on mode).
  if (mode === "real_data") {
    const rawUserText = (body as { userText?: unknown }).userText;
    if (typeof rawUserText !== "string" || !rawUserText.trim()) {
      return NextResponse.json(
        { ok: false, error: "userText is required and must be a non-empty string" },
        { status: 400 },
      );
    }
    const { text: sanitized, wordCount } = sanitizeRealDataText(rawUserText);
    if (!sanitized) {
      return NextResponse.json(
        { ok: false, error: "Provided text is empty after sanitization" },
        { status: 400 },
      );
    }
    if (wordCount > 2000) {
      return NextResponse.json(
        {
          ok: false,
          error: `Text is too long after sanitization (${wordCount} words). Please keep it under 2000 words.`,
        },
        { status: 400 },
      );
    }
    const isGeoReal = isGeopoliticsAnalyticalDomain(effectiveDomain);
    const fromTextPrompt = isGeoReal
      ? buildGeopoliticsFromUserTextPrompt({
          domain: effectiveDomain,
          userContext,
          userText: sanitized,
          adaptationAppendix,
        })
      : buildAnalyticalFromUserTextPrompt({
          domain: effectiveDomain,
          userContext,
          userText: sanitized,
          adaptationAppendix,
          withMainClaimQuiz: analyticalLevel.walkthrough,
        });
    const rReal = await generateValidatedJson({
      prompt: fromTextPrompt,
      parse: (raw) => parseAndRepairAnalytical(raw, sanitized),
      validate: (data) =>
        isGeoReal
          ? validateGeopoliticsAnalyticalSemantics(data, { userText: true })
          : validateAnalyticalSemantics(data, { expectMainClaimQuiz: analyticalLevel.walkthrough, userText: true }),
      retrySuffix: isGeoReal ? GEOPOLITICS_ANALYTICAL_RETRY_SUFFIX : ANALYTICAL_RETRY_SUFFIX,
      responseJsonSchema: analyticalResponseSchema(isGeoReal, {
        withMainClaimQuiz: !isGeoReal && analyticalLevel.walkthrough,
      }),
    });
    if (!rReal.ok) {
      return validatedJsonFailureResponse(
        rReal,
        "AI could not analyze the pasted text. Please try again.",
      );
    }
    // Pasted text may be sound: the flag follows the answer key, not the model's echo.
    const realData = isGeoReal ? rReal.data : { ...rReal.data, isSoundReasoning: rReal.data.embeddedIssues.length === 0 };
    return NextResponse.json({ ok: true, data: realData });
  }

  const r = await generateValidatedJson({
    prompt: basePrompt,
    parse: (raw) => parseAndRepairAnalytical(raw),
    validate: (data) =>
      useGeopoliticsAnalytical
        ? validateGeopoliticsAnalyticalSemantics(data, { level: geoAnalyticalLevel })
        : validateAnalyticalSemantics(data, {
            expectSound: useSoundReasoning,
            expectMainClaimQuiz: analyticalLevel.walkthrough,
          }),
    retrySuffix: useGeopoliticsAnalytical
      ? GEOPOLITICS_ANALYTICAL_RETRY_SUFFIX
      : ANALYTICAL_RETRY_SUFFIX,
    responseJsonSchema: analyticalResponseSchema(useGeopoliticsAnalytical, {
      withMainClaimQuiz: !useGeopoliticsAnalytical && analyticalLevel.walkthrough,
      withGeoExtras: useGeopoliticsAnalytical,
    }),
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  // The client reads this flag; set it from what was asked, not what the model echoed.
  const data = useGeopoliticsAnalytical
    ? r.data
    : { ...r.data, isSoundReasoning: useSoundReasoning };
  return NextResponse.json({ ok: true, data });
}
