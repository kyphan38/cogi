import { describe, expect, it } from "vitest";
import {
  buildImpactMap,
  countReadyCriteria,
  countReadyStakeholders,
  createSettleGuard,
  isUncertaintyReady,
  optionProbabilityPct,
  parsePayoffInput,
} from "./clarity-helpers";
import { axesRight, quadrantName } from "./evaluative-score";
import { resumeStep } from "@/components/exercises/evaluative/shared";

describe("buildImpactMap", () => {
  it("returns an empty map when shock data is missing", () => {
    expect(buildImpactMap(undefined)).toEqual({});
    expect(buildImpactMap(null)).toEqual({});
    expect(buildImpactMap({})).toEqual({});
  });

  it("maps direct and indirect nodes and lets direct win on overlap", () => {
    expect(
      buildImpactMap({
        indirectlyAffected: ["a", "b"],
        directlyAffected: ["b", "c"],
      }),
    ).toEqual({
      a: "indirect",
      b: "direct",
      c: "direct",
    });
  });
});

describe("parsePayoffInput", () => {
  it("parses finite numbers and rejects blank or non-finite input", () => {
    expect(parsePayoffInput("")).toBeUndefined();
    expect(parsePayoffInput("   ")).toBeUndefined();
    expect(parsePayoffInput("0")).toBe(0);
    expect(parsePayoffInput("-25.5")).toBe(-25.5);
    expect(parsePayoffInput("abc")).toBeUndefined();
    expect(parsePayoffInput("Infinity")).toBeUndefined();
  });
});

describe("optionProbabilityPct", () => {
  it("sums finite probabilities and rounds to percent", () => {
    const outcomes = [{ id: "u1" }, { id: "u2" }, { id: "u3" }];
    expect(optionProbabilityPct(outcomes, { u1: 0.333, u2: 0.333, u3: 0.334 })).toBe(100);
    expect(optionProbabilityPct(outcomes, { u1: 0.4, u2: Number.NaN })).toBe(40);
    expect(optionProbabilityPct(outcomes, undefined)).toBe(0);
  });
});

describe("isUncertaintyReady", () => {
  const options = [
    { id: "o1", outcomes: [{ id: "u1" }, { id: "u2" }] },
  ];

  it("accepts probabilities summing to 100% with finite payoffs including 0", () => {
    expect(
      isUncertaintyReady(
        options,
        { o1: { u1: 0.4, u2: 0.6 } },
        { o1: { u1: 100, u2: 0 } },
      ),
    ).toBe(true);
  });

  it("rejects missing, deleted, or NaN payoffs", () => {
    expect(
      isUncertaintyReady(
        options,
        { o1: { u1: 0.5, u2: 0.5 } },
        { o1: { u1: 100 } },
      ),
    ).toBe(false);
    expect(
      isUncertaintyReady(
        options,
        { o1: { u1: 0.5, u2: 0.5 } },
        { o1: { u1: 100, u2: Number.NaN } },
      ),
    ).toBe(false);
  });

  it("rejects empty options lists", () => {
    expect(isUncertaintyReady([], {}, {})).toBe(false);
  });

  it("rejects probabilities that do not sum to 100%", () => {
    expect(
      isUncertaintyReady(
        options,
        { o1: { u1: 0.5, u2: 0.4 } },
        { o1: { u1: 100, u2: 0 } },
      ),
    ).toBe(false);
  });
});

describe("ready counters", () => {
  it("counts criteria only when both name and rationale are non-empty", () => {
    expect(
      countReadyCriteria([
        { name: "Cost", rationale: "Budget cap" },
        { name: "Speed", rationale: "   " },
        { name: "", rationale: "Needed" },
      ]),
    ).toBe(1);
  });

  it("counts stakeholders only when both name and wants are non-empty", () => {
    expect(
      countReadyStakeholders([
        { name: "Ops", wants: "Low downtime" },
        { name: "Legal", wants: "" },
        { name: "   ", wants: "Clear terms" },
      ]),
    ).toBe(1);
  });
});

describe("createSettleGuard", () => {
  it("allows each key to settle only once until reset", () => {
    const guard = createSettleGuard();
    expect(guard.trySettle(0)).toBe(true);
    expect(guard.trySettle(0)).toBe(false);
    expect(guard.trySettle(1)).toBe(true);
    guard.reset();
    expect(guard.trySettle(0)).toBe(true);
  });
});

describe("evaluative matrix axis and resume contracts", () => {
  const axisX = { label: "Cost", lowLabel: "Low", highLabel: "High" };
  const axisY = { label: "Impact", lowLabel: "Small", highLabel: "Big" };

  it("maps left/right to axisX and top/bottom to axisY", () => {
    expect(quadrantName("top-right", axisX, axisY)).toBe(
      "top-right (Cost: High, Impact: Big)",
    );
    expect(quadrantName("bottom-left", axisX, axisY)).toBe(
      "bottom-left (Cost: Low, Impact: Small)",
    );
    expect(axesRight("top-left", "top-right")).toEqual([false, true]);
    expect(axesRight("bottom-right", "top-right")).toEqual([true, false]);
  });

  it("resumes saved step 1 on step 1", () => {
    expect(resumeStep(1)).toBe(1);
  });
});
