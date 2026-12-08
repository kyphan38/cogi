import {
  systemsExerciseSchema,
  systemsGeopoliticsExerciseSchema,
  systemsResilienceExerciseSchema,
  type GeopoliticsSystemsExercisePayload,
  type SystemsExercisePayload,
  type SystemsResilienceExercisePayload,
} from "./systems-schema";

const SYSTEMS_NODE_LABEL_MAX = 20;
const SYSTEMS_NODE_DESCRIPTION_MAX = 50;

/** Clamp oversized model strings so Zod matches ai_plan node limits (labels ≤20, descriptions ≤50). */
export function sanitizeSystemsNodesInPlace(parsed: unknown): void {
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("nodes" in parsed) ||
    !Array.isArray((parsed as { nodes?: unknown }).nodes)
  ) {
    return;
  }
  const nodes = (parsed as { nodes: Record<string, unknown>[] }).nodes;
  for (const n of nodes) {
    if (!n || typeof n !== "object") continue;
    if (typeof n.label === "string" && n.label.length > SYSTEMS_NODE_LABEL_MAX) {
      n.label = n.label.slice(0, SYSTEMS_NODE_LABEL_MAX);
    }
    if (
      typeof n.description === "string" &&
      n.description.length > SYSTEMS_NODE_DESCRIPTION_MAX
    ) {
      n.description = n.description.slice(0, SYSTEMS_NODE_DESCRIPTION_MAX);
    }
  }
  // Candidates hold the real node labels plus distractors; cut them the same way so a
  // long label still matches its truncated node.
  const rec = parsed as Record<string, unknown>;
  const candidates = rec.componentCandidates;
  if (Array.isArray(candidates)) {
    rec.componentCandidates = candidates.map((c) =>
      typeof c === "string" && c.length > SYSTEMS_NODE_LABEL_MAX ? c.slice(0, SYSTEMS_NODE_LABEL_MAX) : c,
    );
  }
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  const m = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (m?.[1]) return m[1].trim();
  return trimmed;
}

function looksLikeGeopoliticsSystemsRaw(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== "object") return false;
  const o = parsed as Record<string, unknown>;
  return (
    typeof o.perspectiveAName === "string" ||
    typeof o.perspectiveBName === "string" ||
    Array.isArray(o.intendedConnectionsB)
  );
}

function looksLikeResilienceSystemsRaw(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== "object") return false;
  const o = parsed as Record<string, unknown>;
  return o.variantKind === "resilience";
}

export type ParseSystemsResult =
  | {
      success: true;
      data:
        | SystemsExercisePayload
        | GeopoliticsSystemsExercisePayload
        | SystemsResilienceExercisePayload;
    }
  | { success: false; error: string };

export function isGeopoliticsSystemsPayload(
  data:
    | SystemsExercisePayload
    | GeopoliticsSystemsExercisePayload
    | SystemsResilienceExercisePayload,
): data is GeopoliticsSystemsExercisePayload {
  return (
    "perspectiveAName" in data &&
    typeof (data as GeopoliticsSystemsExercisePayload).perspectiveAName === "string" &&
    (data as GeopoliticsSystemsExercisePayload).perspectiveAName.trim().length > 0
  );
}

export function isResilienceSystemsPayload(
  data:
    | SystemsExercisePayload
    | GeopoliticsSystemsExercisePayload
    | SystemsResilienceExercisePayload,
): data is SystemsResilienceExercisePayload {
  return (
    "variantKind" in data &&
    (data as SystemsResilienceExercisePayload).variantKind === "resilience"
  );
}

export function parseSystemsExerciseJson(text: string): ParseSystemsResult {
  const stripped = stripJsonFences(text);
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return { success: false, error: "Invalid JSON from model" };
  }
  sanitizeSystemsNodesInPlace(parsed);

  if (looksLikeResilienceSystemsRaw(parsed)) {
    const resilience = systemsResilienceExerciseSchema.safeParse(parsed);
    if (resilience.success) {
      return { success: true, data: resilience.data };
    }
    return {
      success: false,
      error: resilience.error.issues.map((i) => i.message).join("; "),
    };
  }

  if (looksLikeGeopoliticsSystemsRaw(parsed)) {
    const geo = systemsGeopoliticsExerciseSchema.safeParse(parsed);
    if (geo.success) {
      return { success: true, data: geo.data };
    }
    return {
      success: false,
      error: geo.error.issues.map((i) => i.message).join("; "),
    };
  }

  const result = systemsExerciseSchema.safeParse(parsed);
  if (!result.success) {
    return {
      success: false,
      error: result.error.issues.map((i) => i.message).join("; "),
    };
  }
  return { success: true, data: result.data };
}
