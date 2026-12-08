import { z } from "zod";
import { SYSTEMS_ARCHETYPES } from "@/lib/exercise/systems-archetypes";

/** "increases" / "decreases" (when A goes up, B goes up / down) for new exercises; the
 * other four only appear in exercises saved before signed links. */
const connectionTypeSchema = z.enum([
  "increases",
  "decreases",
  "depends_on",
  "conflicts_with",
  "enables",
  "risks",
]);

const nodeIdSchema = z.enum([
  "node_1",
  "node_2",
  "node_3",
  "node_4",
  "node_5",
  "node_6",
]);

const nodeSchema = z.object({
  id: nodeIdSchema,
  label: z.string().max(20),
  description: z.string().max(50),
  x: z.number().min(10).max(90),
  y: z.number().min(10).max(90),
});

const intendedConnectionSchema = z.object({
  from: nodeIdSchema,
  to: nodeIdSchema,
  type: connectionTypeSchema,
  explanation: z.string(),
});

const shockEventSchema = z.object({
  description: z.string(),
  directlyAffected: z.array(nodeIdSchema),
  indirectlyAffected: z.array(nodeIdSchema),
  explanation: z.string(),
});

const shockEventBSchema = z.object({
  directlyAffected: z.array(nodeIdSchema),
  indirectlyAffected: z.array(nodeIdSchema),
  explanation: z.string(),
});

/** The loop pattern behind the scenario. Optional so rows saved before it still parse;
 * the semantic check asks for it in new exercises. */
const archetypeSchema = z.object({
  id: z.enum(SYSTEMS_ARCHETYPES),
  howItShows: z.string().min(1),
});

export const systemsExerciseSchema = z.object({
  title: z.string(),
  scenario: z.string(),
  nodes: z.array(nodeSchema).length(6),
  /** Pool the user picks their 6 "before I see the AI's nodes" guesses from: the 6 real
   * node labels plus plausible distractors, order shuffled so correct ones aren't grouped. */
  componentCandidates: z.array(z.string().min(1).max(20)).min(9).max(14),
  intendedConnections: z.array(intendedConnectionSchema).min(1),
  shockEvent: shockEventSchema,
  archetype: archetypeSchema.optional(),
});

export const systemsGeopoliticsExerciseSchema = systemsExerciseSchema.extend({
  perspectiveAName: z.string().min(1),
  perspectiveBName: z.string().min(1),
  intendedConnectionsB: z.array(intendedConnectionSchema).min(1),
  shockEventB: shockEventBSchema,
});

export const nodeCriticalityHintSchema = z.object({
  nodeId: nodeIdSchema,
  /** AI's ground-truth ranking, 1 = most critical (single point of failure). */
  criticalityRank: z.number().int().min(1).max(6),
  rationale: z.string(),
});

export const systemsResilienceExerciseSchema = systemsExerciseSchema.extend({
  variantKind: z.literal("resilience"),
  criticalityGroundTruth: z.array(nodeCriticalityHintSchema).length(6),
  /** Second shock, applied only after the first shock's indirect ring; cascades one hop further. */
  secondShockEvent: shockEventSchema,
});

export type SystemsExercisePayload = z.infer<typeof systemsExerciseSchema>;
export type GeopoliticsSystemsExercisePayload = z.infer<
  typeof systemsGeopoliticsExerciseSchema
>;
export type SystemsResilienceExercisePayload = z.infer<
  typeof systemsResilienceExerciseSchema
>;

/** Mirrors `EvaluativeTaskType`: `"auto"` keeps silent domain-detection, `"geopolitics"`
 * forces the dual-perspective payload, `"resilience"` is the new two-hop-cascade variant. */
export type SystemsTaskType = "auto" | "geopolitics" | "resilience";
export type SystemsConnectionType = z.infer<typeof connectionTypeSchema>;
