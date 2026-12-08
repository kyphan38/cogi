import { isGeopoliticsSystemsPayload } from "./systems-parse";
import type {
  GeopoliticsSystemsExercisePayload,
  SystemsExercisePayload,
  SystemsResilienceExercisePayload,
} from "./systems-schema";

const NODE_IDS = [
  "node_1",
  "node_2",
  "node_3",
  "node_4",
  "node_5",
  "node_6",
] as const;

type ConnectionLike = {
  from: (typeof NODE_IDS)[number];
  to: (typeof NODE_IDS)[number];
};

function validateConnectionSet(
  connections: ConnectionLike[],
  ids: Set<string>,
  label: string,
): string[] {
  const errors: string[] = [];
  const seenPairs = new Set<string>();
  for (const c of connections) {
    if (!ids.has(c.from)) {
      errors.push(`${label} references unknown from: ${c.from}`);
    }
    if (!ids.has(c.to)) {
      errors.push(`${label} references unknown to: ${c.to}`);
    }
    const key = `${c.from}->${c.to}`;
    if (seenPairs.has(key)) {
      errors.push(`Duplicate ${label} connection ${key}`);
    }
    seenPairs.add(key);
  }
  return errors;
}

function hasDirectedCycle(connections: ConnectionLike[]): boolean {
  const adj = new Map<string, string[]>();
  for (const c of connections) {
    const list = adj.get(c.from) ?? [];
    list.push(c.to);
    adj.set(c.from, list);
    if (!adj.has(c.to)) adj.set(c.to, []);
  }
  const visited = new Set<string>();
  const stack = new Set<string>();

  const dfs = (node: string): boolean => {
    visited.add(node);
    stack.add(node);
    for (const next of adj.get(node) ?? []) {
      if (!visited.has(next)) {
        if (dfs(next)) return true;
      } else if (stack.has(next)) {
        return true;
      }
    }
    stack.delete(node);
    return false;
  };

  for (const node of adj.keys()) {
    if (!visited.has(node) && dfs(node)) return true;
  }
  return false;
}

function validateShockRefs(
  directlyAffected: string[],
  indirectlyAffected: string[],
  ids: Set<string>,
  label: string,
): string[] {
  const errors: string[] = [];
  for (const id of directlyAffected) {
    if (!ids.has(id)) {
      errors.push(`${label}.directlyAffected references unknown node: ${id}`);
    }
  }
  for (const id of indirectlyAffected) {
    if (!ids.has(id)) {
      errors.push(`${label}.indirectlyAffected references unknown node: ${id}`);
    }
  }
  return errors;
}

/**
 * The shock must be traceable: no node is both direct and indirect, and every indirect
 * node is linked to another affected node. The user picks the node an indirect effect
 * comes through; without such a link no answer could be right.
 */
export function shockPathErrors(
  shock: { directlyAffected: string[]; indirectlyAffected: string[] },
  connections: { from: string; to: string }[],
  label: string,
  /** Nodes already affected before this shock (a second, cascading shock). */
  alsoAffected: string[] = [],
): string[] {
  const errors: string[] = [];
  const direct = new Set(shock.directlyAffected);
  for (const id of shock.indirectlyAffected) {
    if (direct.has(id)) errors.push(`${label}: ${id} cannot be both directly and indirectly affected`);
  }
  const affected = new Set([...shock.directlyAffected, ...shock.indirectlyAffected, ...alsoAffected]);
  for (const id of shock.indirectlyAffected) {
    const linked = connections.some(
      (c) => (c.from === id && c.to !== id && affected.has(c.to)) || (c.to === id && c.from !== id && affected.has(c.from)),
    );
    if (!linked) {
      errors.push(`${label}: indirectly affected ${id} has no connection to another affected node; add the link the effect travels through`);
    }
  }
  return errors;
}

export const SIGNED_LINK_TYPES = ["increases", "decreases"] as const;

/** New exercises use signed links only; the legacy types stay valid for saved rows. */
export function signedTypeErrors(connections: { type: string }[], label: string): string[] {
  const bad = connections.filter((c) => !(SIGNED_LINK_TYPES as readonly string[]).includes(c.type));
  return bad.length ? [`${label}: every type must be "increases" or "decreases"`] : [];
}

/** Phase 3.4 semantic checks after Zod (ids, duplicates, min distance, shock refs). */
export function validateSystemsExerciseSemantics(
  data: SystemsExercisePayload | GeopoliticsSystemsExercisePayload,
): string[] {
  const errors: string[] = [];
  const ids = new Set(data.nodes.map((n) => n.id));

  if (ids.size !== 6) {
    errors.push("Expected 6 unique node ids");
  }
  for (const expected of NODE_IDS) {
    if (!ids.has(expected)) {
      errors.push(`Missing required node id ${expected}`);
    }
  }

  for (let i = 0; i < data.nodes.length; i++) {
    for (let j = i + 1; j < data.nodes.length; j++) {
      const a = data.nodes[i]!;
      const b = data.nodes[j]!;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 15) {
        errors.push(
          `Nodes ${a.id} and ${b.id} are too close (${d.toFixed(1)}% < 15% minimum)`,
        );
      }
    }
  }

  errors.push(
    ...validateConnectionSet(data.intendedConnections, ids, "intendedConnections"),
    ...signedTypeErrors(data.intendedConnections, "intendedConnections"),
  );
  if (!data.archetype) errors.push("archetype is required: { id, howItShows }");
  errors.push(
    ...validateShockRefs(
      data.shockEvent.directlyAffected,
      data.shockEvent.indirectlyAffected,
      ids,
      "shockEvent",
    ),
  );
  errors.push(...shockPathErrors(data.shockEvent, data.intendedConnections, "shockEvent"));

  const normalizedCandidates = data.componentCandidates.map((c) => c.trim().toLowerCase());
  if (new Set(normalizedCandidates).size !== normalizedCandidates.length) {
    errors.push("componentCandidates must not contain duplicates");
  }
  const candidateSet = new Set(normalizedCandidates);
  const nodeLabels = new Set(data.nodes.map((n) => n.label.trim().toLowerCase()));
  for (const label of nodeLabels) {
    if (!candidateSet.has(label)) {
      errors.push(`componentCandidates is missing a real node label ("${label}")`);
    }
  }

  return errors;
}

export function validateGeopoliticsSystemsSemantics(
  data: GeopoliticsSystemsExercisePayload,
): string[] {
  if (!isGeopoliticsSystemsPayload(data)) return [];

  const errors: string[] = [];
  const ids = new Set(data.nodes.map((n) => n.id));

  if (!data.perspectiveBName?.trim() || !data.perspectiveAName?.trim()) {
    errors.push("perspectiveAName and perspectiveBName are required");
  }
  if (
    data.perspectiveAName.trim().toLowerCase() ===
    data.perspectiveBName.trim().toLowerCase()
  ) {
    errors.push("perspectiveAName and perspectiveBName must differ");
  }
  if (!data.intendedConnectionsB?.length) {
    errors.push("intendedConnectionsB is required");
  }
  if (!data.shockEventB) {
    errors.push("shockEventB is required");
  }

  errors.push(
    ...validateConnectionSet(
      data.intendedConnectionsB,
      ids,
      "intendedConnectionsB",
    ),
    ...signedTypeErrors(data.intendedConnectionsB ?? [], "intendedConnectionsB"),
  );
  if (data.shockEventB) {
    errors.push(
      ...validateShockRefs(
        data.shockEventB.directlyAffected,
        data.shockEventB.indirectlyAffected,
        ids,
        "shockEventB",
      ),
    );
    errors.push(...shockPathErrors(data.shockEventB, data.intendedConnectionsB ?? [], "shockEventB"));
  }

  if (!hasDirectedCycle(data.intendedConnections)) {
    errors.push("intendedConnections must include at least one feedback loop");
  }
  if (!hasDirectedCycle(data.intendedConnectionsB)) {
    errors.push("intendedConnectionsB must include at least one feedback loop");
  }

  return errors;
}

/** Resilience-specific checks: unique 1-6 criticality ranks covering every node, valid
 * secondShockEvent refs, and proof of genuine cascade (second shock's directly/indirectly
 * affected sets must overlap the first shock's indirectlyAffected set). */
export function validateResilienceSystemsSemantics(
  data: SystemsResilienceExercisePayload,
): string[] {
  const errors: string[] = [];
  const ids = new Set(data.nodes.map((n) => n.id));

  const hintedIds = data.criticalityGroundTruth.map((h) => h.nodeId);
  if (new Set(hintedIds).size !== hintedIds.length) {
    errors.push("criticalityGroundTruth nodeIds must be unique");
  }
  for (const expected of NODE_IDS) {
    if (!hintedIds.includes(expected)) {
      errors.push(`criticalityGroundTruth missing entry for node ${expected}`);
    }
  }
  const ranks = data.criticalityGroundTruth.map((h) => h.criticalityRank);
  if (new Set(ranks).size !== ranks.length) {
    errors.push("criticalityGroundTruth criticalityRank values must be unique");
  }
  for (const hint of data.criticalityGroundTruth) {
    if (!ids.has(hint.nodeId)) {
      errors.push(`criticalityGroundTruth references unknown node: ${hint.nodeId}`);
    }
  }

  errors.push(
    ...validateShockRefs(
      data.secondShockEvent.directlyAffected,
      data.secondShockEvent.indirectlyAffected,
      ids,
      "secondShockEvent",
    ),
  );
  errors.push(
    ...shockPathErrors(data.secondShockEvent, data.intendedConnections, "secondShockEvent", [
      ...data.shockEvent.directlyAffected,
      ...data.shockEvent.indirectlyAffected,
    ]),
  );

  const firstIndirect = new Set(data.shockEvent.indirectlyAffected);
  const secondTouched = new Set([
    ...data.secondShockEvent.directlyAffected,
    ...data.secondShockEvent.indirectlyAffected,
  ]);
  const overlaps = [...secondTouched].some((id) => firstIndirect.has(id));
  if (!overlaps) {
    errors.push(
      "secondShockEvent must cascade from the first shock's indirectlyAffected nodes (no overlap found)",
    );
  }

  return errors;
}
