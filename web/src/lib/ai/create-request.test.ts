import { describe, expect, it } from "vitest";
import { parseCreateRequest, parseSetupMode } from "./create-request";
import {
  CUSTOM_DOMAIN_PLACEHOLDER,
  CUSTOM_SCENARIO_MAX_LEN,
} from "@/lib/ai/prompts/scenario-steering";

describe("parseSetupMode", () => {
  it("allows real_data only for analytical", () => {
    expect(parseSetupMode("real_data", "analytical")).toBe("real_data");
    expect(parseSetupMode("real_data", "systems")).toBe("generated");
    expect(parseSetupMode("real_data", "evaluative")).toBe("generated");
  });

  it("keeps custom_scenario and generated", () => {
    expect(parseSetupMode("custom_scenario", "analytical")).toBe("custom_scenario");
    expect(parseSetupMode("custom_scenario", "systems")).toBe("custom_scenario");
    expect(parseSetupMode("generated", "evaluative")).toBe("generated");
  });

  it("falls back to generated for unknown or missing values", () => {
    expect(parseSetupMode("unknown", "analytical")).toBe("generated");
    expect(parseSetupMode(undefined, "analytical")).toBe("generated");
    expect(parseSetupMode(123, "systems")).toBe("generated");
  });
});

describe("parseCreateRequest", () => {
  it("defaults practiceLevel to expert when level is missing", () => {
    const req = parseCreateRequest({ domain: "tech" });
    expect(req.practiceLevel).toBe("expert");
    expect(req.exerciseType).toBe("analytical");
    expect(req.mode).toBe("generated");
    expect(req.effectiveDomain).toBe("tech");
  });

  it("uses the placeholder as effectiveDomain when domain is empty and customScenario is provided", () => {
    const req = parseCreateRequest({
      mode: "custom_scenario",
      customScenario: "  A team disagreement over scope  ",
    });
    expect(req.domainTrimmed).toBe("");
    expect(req.effectiveDomain).toBe(CUSTOM_DOMAIN_PLACEHOLDER);
    expect(req.customScenarioRaw).toBe("A team disagreement over scope");
    expect(req.scenarioForPrompt).toBe("A team disagreement over scope");
  });

  it("trims customScenario and cuts it to the max length", () => {
    const over = `   ${"a".repeat(CUSTOM_SCENARIO_MAX_LEN + 50)}   `;
    const req = parseCreateRequest({
      domain: "tech",
      mode: "custom_scenario",
      customScenario: over,
    });
    expect(req.customScenarioRaw).toHaveLength(CUSTOM_SCENARIO_MAX_LEN);
    expect(req.scenarioForPrompt).toHaveLength(CUSTOM_SCENARIO_MAX_LEN);
  });
});
