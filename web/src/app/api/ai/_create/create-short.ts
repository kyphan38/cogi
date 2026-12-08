import { NextResponse } from "next/server";
import {
  generateValidatedJson,
  validatedJsonFailureResponse,
} from "@/lib/ai/generate-validated";
import {
  judgmentResponseSchema,
  reframeResponseSchema,
  trickyResponseSchema,
  humorResponseSchema,
  strategyResponseSchema,
} from "@/lib/ai/response-schemas";
import { JUDGMENT_LEVELS } from "@/lib/exercise/judgment-levels";
import { pickStrategyGameType, STRATEGY_LEVELS } from "@/lib/exercise/strategy-levels";
import { buildGeoStrategyPrompt, buildStrategyGenerationPrompt } from "@/lib/ai/prompts/strategy";
import { geoGameCaseById } from "@/lib/geo/game-cases";
import {
  STRATEGY_RETRY_SUFFIX,
  parseStrategyExerciseJson,
  validateGeoStrategySemantics,
  validateStrategySemantics,
} from "@/lib/ai/validators/strategy";
import { buildJudgmentGenerationPrompt } from "@/lib/ai/prompts/judgment";
import {
  JUDGMENT_RETRY_SUFFIX,
  parseJudgmentExerciseJson,
  validateJudgmentSemantics,
} from "@/lib/ai/validators/judgment";
import { REFRAME_LEVELS } from "@/lib/exercise/reframe-levels";
import { TRICKY_LEVELS } from "@/lib/exercise/tricky-levels";
import { HUMOR_LEVELS } from "@/lib/exercise/humor-levels";
import { buildHumorGenerationPrompt } from "@/lib/ai/prompts/humor";
import { parseHumorExerciseJson, HUMOR_RETRY_SUFFIX, validateHumorSemantics } from "@/lib/ai/validators/humor";
import { buildTrickyGenerationPrompt } from "@/lib/ai/prompts/tricky";
import { parseTrickyExerciseJson, TRICKY_RETRY_SUFFIX, validateTrickySemantics } from "@/lib/ai/validators/tricky";
import { buildReframeGenerationPrompt } from "@/lib/ai/prompts/reframe";
import {
  REFRAME_RETRY_SUFFIX,
  parseReframeExerciseJson,
  validateReframeSemantics,
} from "@/lib/ai/validators/reframe";
import { hasCrisisLanguage } from "@/lib/exercise/crisis-safety";
import type { CreateRequest } from "@/lib/ai/create-request";
import { safetyConcernResponse } from "./shared";

export async function createStrategy(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const { practiceLevel, adaptationAppendix, effectiveDomain, userContext } = req;
  // Strategic situations (PLAN-learning.md L2).
  const cfg = STRATEGY_LEVELS[practiceLevel];
  const rawGeoCaseId = (body as { geoCaseId?: unknown }).geoCaseId;
  if (typeof rawGeoCaseId === "string") {
    // Geopolitical games (PLAN-geopolitics.md G3): a made-up story shaped like a real case.
    const gameCase = geoGameCaseById(rawGeoCaseId);
    if (!gameCase) {
      return NextResponse.json({ ok: false, error: `Unknown case: ${rawGeoCaseId}` }, { status: 400 });
    }
    const r = await generateValidatedJson({
      prompt: buildGeoStrategyPrompt({ gameCase, level: cfg, adaptationAppendix }),
      parse: parseStrategyExerciseJson,
      validate: (data) => validateGeoStrategySemantics(data, gameCase),
      retrySuffix: STRATEGY_RETRY_SUFFIX,
      responseJsonSchema: strategyResponseSchema(),
    });
    if (!r.ok) return validatedJsonFailureResponse(r);
    return NextResponse.json({ ok: true, data: r.data });
  }
  const gameType = pickStrategyGameType(cfg);
  const r = await generateValidatedJson({
    prompt: buildStrategyGenerationPrompt({ area: effectiveDomain, level: cfg, userContext, adaptationAppendix, gameType }),
    parse: parseStrategyExerciseJson,
    validate: (data) => validateStrategySemantics(data, { aOptionCount: cfg.aOptionCount, gameType }),
    retrySuffix: STRATEGY_RETRY_SUFFIX,
    responseJsonSchema: strategyResponseSchema(),
    model: "fast",
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  return NextResponse.json({ ok: true, data: r.data });
}

export async function createReframe(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const { practiceLevel, scenarioForPrompt, effectiveDomain, userContext, adaptationAppendix } = req;
  // Reframe: thinking traps (PLAN-psychology.md P1).
  const cfg = REFRAME_LEVELS[practiceLevel];
  const ownSituation = cfg.ownSituation ? scenarioForPrompt : undefined;
  if (ownSituation && hasCrisisLanguage(ownSituation)) return safetyConcernResponse();
  const rawReframeContext = (body as { context?: unknown }).context;
  const r = await generateValidatedJson({
    prompt: buildReframeGenerationPrompt({
      area: effectiveDomain,
      context: rawReframeContext === "vietnam" ? "vietnam" : "general",
      level: cfg,
      userContext,
      ownSituation,
      adaptationAppendix,
    }),
    parse: parseReframeExerciseJson,
    validate: (data) =>
      validateReframeSemantics(data, {
        thoughtCount: cfg.thoughtCount,
        realistic: cfg.realistic,
        tags: cfg.tags,
        ownSituation: Boolean(ownSituation),
      }),
    retrySuffix: REFRAME_RETRY_SUFFIX,
    responseJsonSchema: reframeResponseSchema(),
    // The user's own situation includes a safety check: keep the stronger model.
    model: ownSituation ? "thinking" : "fast",
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  if (r.data.safety === "concern") return safetyConcernResponse();
  return NextResponse.json({ ok: true, data: r.data });
}

export async function createTricky(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const { practiceLevel, scenarioForPrompt, effectiveDomain, userContext, adaptationAppendix } = req;
  // Tricky questions: a loaded question, then follow-ups that push harder.
  const cfg = TRICKY_LEVELS[practiceLevel];
  const ownSituation = cfg.ownSituation ? scenarioForPrompt : undefined;
  if (ownSituation && hasCrisisLanguage(ownSituation)) return safetyConcernResponse();
  const rawTrickyContext = (body as { context?: unknown }).context;
  const r = await generateValidatedJson({
    prompt: buildTrickyGenerationPrompt({
      asker: effectiveDomain,
      context: rawTrickyContext === "vietnam" ? "vietnam" : "general",
      level: cfg,
      userContext,
      ownSituation,
      adaptationAppendix,
    }),
    parse: parseTrickyExerciseJson,
    validate: (data) => validateTrickySemantics(data, { rounds: cfg.rounds, ownSituation: Boolean(ownSituation) }),
    retrySuffix: TRICKY_RETRY_SUFFIX,
    responseJsonSchema: trickyResponseSchema(),
    model: ownSituation ? "thinking" : "fast",
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  if (r.data.safety === "concern") return safetyConcernResponse();
  return NextResponse.json({ ok: true, data: r.data });
}

export async function createHumor(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const { practiceLevel, scenarioForPrompt, effectiveDomain, userContext, adaptationAppendix } = req;
  // Light replies: short social moments, one of them serious from Standard.
  const cfg = HUMOR_LEVELS[practiceLevel];
  const ownSituation = cfg.ownSituation ? scenarioForPrompt : undefined;
  if (ownSituation && hasCrisisLanguage(ownSituation)) return safetyConcernResponse();
  const rawHumorContext = (body as { context?: unknown }).context;
  const r = await generateValidatedJson({
    prompt: buildHumorGenerationPrompt({
      place: effectiveDomain,
      context: rawHumorContext === "vietnam" ? "vietnam" : "general",
      level: cfg,
      userContext,
      ownSituation,
      adaptationAppendix,
    }),
    parse: parseHumorExerciseJson,
    validate: (data) =>
      validateHumorSemantics(data, { rounds: cfg.rounds, ownSituation: Boolean(ownSituation), seriousRound: cfg.seriousRound }),
    retrySuffix: HUMOR_RETRY_SUFFIX,
    responseJsonSchema: humorResponseSchema(),
    model: ownSituation ? "thinking" : "fast",
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  if (r.data.safety === "concern") return safetyConcernResponse();
  return NextResponse.json({ ok: true, data: r.data });
}

export async function createJudgment(
  body: Record<string, unknown>,
  req: CreateRequest,
): Promise<NextResponse> {
  const { practiceLevel, scenarioForPrompt, effectiveDomain, userContext, adaptationAppendix } = req;
  // Life situations (PLAN-learning.md L1).
  const cfg = JUDGMENT_LEVELS[practiceLevel];
  const ownSituation = cfg.ownSituation ? scenarioForPrompt : undefined;
  if (ownSituation && hasCrisisLanguage(ownSituation)) return safetyConcernResponse();
  const rawJudgmentContext = (body as { context?: unknown }).context;
  const r = await generateValidatedJson({
    prompt: buildJudgmentGenerationPrompt({
      area: effectiveDomain,
      context: rawJudgmentContext === "vietnam" ? "vietnam" : "general",
      level: cfg,
      userContext,
      ownSituation,
      adaptationAppendix,
    }),
    parse: parseJudgmentExerciseJson,
    validate: (data) =>
      validateJudgmentSemantics(data, { responseCount: cfg.responseCount, ownSituation: Boolean(ownSituation) }),
    retrySuffix: JUDGMENT_RETRY_SUFFIX,
    responseJsonSchema: judgmentResponseSchema(),
    // The user's own situation includes a safety check: use the stronger model.
    model: ownSituation ? "thinking" : "fast",
  });
  if (!r.ok) return validatedJsonFailureResponse(r);
  if (r.data.safety === "concern") return safetyConcernResponse();
  return NextResponse.json({ ok: true, data: r.data });
}
