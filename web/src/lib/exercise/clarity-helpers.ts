import { EVALUATIVE_UNCERTAINTY_PROBABILITY_EPSILON } from "@/lib/analytics/calibration-evaluative";

export type NodeImpact = "none" | "direct" | "indirect";

/** Builds a node impact lookup from a shock event; returns `{}` when missing. */
export function buildImpactMap(
  shock?: {
    directlyAffected?: readonly string[];
    indirectlyAffected?: readonly string[];
  } | null,
): Record<string, NodeImpact> {
  if (!shock) return {};
  const map: Record<string, NodeImpact> = {};
  for (const id of shock.indirectlyAffected ?? []) {
    map[id] = "indirect";
  }
  // Direct wins if a node appears in both lists.
  for (const id of shock.directlyAffected ?? []) {
    map[id] = "direct";
  }
  return map;
}

/** Parses a payoff input string into a finite number, or `undefined` when blank/invalid. */
export function parsePayoffInput(raw: string): number | undefined {
  if (raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** Sums finite numeric probabilities for one option and returns a rounded percentage. */
export function optionProbabilityPct(
  outcomes: readonly { id: string }[],
  probs: Record<string, number> | undefined,
): number {
  let sum = 0;
  for (const out of outcomes) {
    const p = probs?.[out.id];
    if (typeof p === "number" && Number.isFinite(p)) sum += p;
  }
  return Math.round(sum * 100);
}

/** Returns true iff every option has finite probabilities summing to 100% and finite payoffs. */
export function isUncertaintyReady(
  options: readonly { id: string; outcomes: readonly { id: string }[] }[],
  probs: Record<string, Record<string, number>>,
  payoffs: Record<string, Record<string, number>>,
): boolean {
  if (options.length === 0) return false;
  return options.every((o) => {
    let sum = 0;
    for (const out of o.outcomes) {
      const p = probs[o.id]?.[out.id];
      const payoff = payoffs[o.id]?.[out.id];
      if (typeof p !== "number" || !Number.isFinite(p)) return false;
      if (typeof payoff !== "number" || !Number.isFinite(payoff)) return false;
      sum += p;
    }
    return Math.abs(sum - 1) <= EVALUATIVE_UNCERTAINTY_PROBABILITY_EPSILON;
  });
}

/** Counts criteria rows with both a non-empty name and rationale. */
export function countReadyCriteria(
  rows: readonly { name: string; rationale: string }[],
): number {
  return rows.filter((r) => r.name.trim().length > 0 && r.rationale.trim().length > 0).length;
}

/** Counts stakeholder rows with both a non-empty name and wants. */
export function countReadyStakeholders(
  rows: readonly { name: string; wants: string }[],
): number {
  return rows.filter((r) => r.name.trim().length > 0 && r.wants.trim().length > 0).length;
}

/** Single-write guard keyed by card index or id, preventing double SRS writes. */
export function createSettleGuard() {
  const settled = new Set<string>();
  return {
    trySettle(key: number | string): boolean {
      const k = String(key);
      if (settled.has(k)) return false;
      settled.add(k);
      return true;
    },
    reset(): void {
      settled.clear();
    },
  };
}
