import { factRuleFor } from "@/lib/exercise/real-world-topics";
import {
  buildLanguageLevelAppendix,
  DEFAULT_LANGUAGE_LEVEL,
  isLanguageLevel,
  type LanguageLevel,
} from "@/lib/adaptive/language-level";
import { isPracticeLevel, type PracticeLevel } from "@/lib/exercise/levels";
import { ANALYTICAL_LEVELS, GEO_ANALYTICAL_LEVELS } from "@/lib/exercise/analytical-levels";
import { EVALUATIVE_LEVELS } from "@/lib/exercise/evaluative-levels";
import {
  CUSTOM_DOMAIN_PLACEHOLDER,
  CUSTOM_SCENARIO_MAX_LEN,
} from "@/lib/ai/prompts/scenario-steering";

export function parseSetupMode(
  raw: unknown,
  exerciseType: "analytical" | "systems" | "evaluative",
): "generated" | "real_data" | "custom_scenario" {
  const m =
    raw === "real_data" || raw === "generated" || raw === "custom_scenario" ? raw : "generated";
  if (exerciseType !== "analytical" && m === "real_data") return "generated";
  return m;
}

export type CreateRequest = {
  domainTrimmed: string;
  customScenarioRaw: string | undefined;
  userContext: string | undefined;
  rawType: unknown;
  exerciseType: "analytical" | "systems" | "evaluative";
  mode: "generated" | "real_data" | "custom_scenario";
  effectiveDomain: string;
  scenarioForPrompt: string | undefined;
  languageLevel: LanguageLevel;
  languageAppendix: string | undefined;
  adaptationAppendix: string | undefined;
  practiceLevel: PracticeLevel;
  analyticalLevel: (typeof ANALYTICAL_LEVELS)[PracticeLevel];
  geoAnalyticalLevel: (typeof GEO_ANALYTICAL_LEVELS)[PracticeLevel];
  evaluativeLevel: (typeof EVALUATIVE_LEVELS)[PracticeLevel];
};

export function parseCreateRequest(body: Record<string, unknown>): CreateRequest {
  const rawDomain = (body as { domain?: unknown }).domain;
  const domainTrimmed = typeof rawDomain === "string" ? rawDomain.trim() : "";

  const rawScenario = (body as { customScenario?: unknown }).customScenario;
  const customScenarioRaw =
    typeof rawScenario === "string" && rawScenario.trim()
      ? rawScenario.trim().slice(0, CUSTOM_SCENARIO_MAX_LEN)
      : undefined;

  const rawContext = (body as { userContext?: unknown }).userContext;
  const userContext =
    typeof rawContext === "string" && rawContext.trim()
      ? rawContext.trim()
      : undefined;

  const rawType = (body as { exerciseType?: unknown }).exerciseType;
  const exerciseType =
    rawType === "systems" ? "systems" : rawType === "evaluative" ? "evaluative" : "analytical";

  const rawMode = (body as { mode?: unknown }).mode;
  const mode = parseSetupMode(rawMode, exerciseType);

  const effectiveDomain = domainTrimmed || CUSTOM_DOMAIN_PLACEHOLDER;
  const scenarioForPrompt = mode === "custom_scenario" ? customScenarioRaw : undefined;

  // Language-complexity bar (Settings). Always tolerant of missing/malformed values:
  // falls back to the default level.
  const rawLanguageLevel = (body as { languageLevel?: unknown }).languageLevel;
  const languageLevel = isLanguageLevel(rawLanguageLevel) ? rawLanguageLevel : DEFAULT_LANGUAGE_LEVEL;
  const languageAppendix = buildLanguageLevelAppendix(languageLevel);

  // Passed to every prompt builder as its `adaptationAppendix`, with a fact-safety
  // rule: strict for real institutions and events, general for everything else.
  const appendixParts = [languageAppendix?.trim(), factRuleFor(effectiveDomain)].filter(Boolean);
  const adaptationAppendix = appendixParts.length > 0 ? appendixParts.join("\n\n") : undefined;

  // Practice level. Requests without one keep the original (expert) behavior.
  const rawLevel = (body as { level?: unknown }).level;
  const practiceLevel = isPracticeLevel(rawLevel) ? rawLevel : "expert";
  const analyticalLevel = ANALYTICAL_LEVELS[practiceLevel];
  const geoAnalyticalLevel = GEO_ANALYTICAL_LEVELS[practiceLevel];
  const evaluativeLevel = EVALUATIVE_LEVELS[practiceLevel];

  return {
    domainTrimmed,
    customScenarioRaw,
    userContext,
    rawType,
    exerciseType,
    mode,
    effectiveDomain,
    scenarioForPrompt,
    languageLevel,
    languageAppendix,
    adaptationAppendix,
    practiceLevel,
    analyticalLevel,
    geoAnalyticalLevel,
    evaluativeLevel,
  };
}
