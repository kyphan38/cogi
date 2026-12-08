export {
  nodeCriticalityHintSchema,
  systemsExerciseSchema,
  systemsGeopoliticsExerciseSchema,
  systemsResilienceExerciseSchema,
} from "./systems-schema";
export type {
  GeopoliticsSystemsExercisePayload,
  SystemsConnectionType,
  SystemsExercisePayload,
  SystemsResilienceExercisePayload,
  SystemsTaskType,
} from "./systems-schema";

export {
  isGeopoliticsSystemsPayload,
  isResilienceSystemsPayload,
  parseSystemsExerciseJson,
  sanitizeSystemsNodesInPlace,
} from "./systems-parse";
export type { ParseSystemsResult } from "./systems-parse";

export {
  SIGNED_LINK_TYPES,
  shockPathErrors,
  signedTypeErrors,
  validateGeopoliticsSystemsSemantics,
  validateResilienceSystemsSemantics,
  validateSystemsExerciseSemantics,
} from "./systems-semantics";

export const SYSTEMS_RETRY_SUFFIX = `
IMPORTANT: Your previous JSON failed validation. Fix ALL issues:
- node ids must be exactly node_1 … node_6
- intendedConnections from/to must use only those ids
- no duplicate (from,to) pairs
- any two nodes must be at least 15 apart in (x,y) percent space (Euclidean distance)
- shockEvent.directlyAffected and indirectlyAffected must only reference existing node ids
- componentCandidates must have 9-14 unique entries and include all 6 node labels verbatim, plus plausible distractor labels for the same scenario, shuffled so the real ones aren't grouped together
Return ONLY corrected valid JSON with the same shape as before.`;

export const GEOPOLITICS_SYSTEMS_RETRY_SUFFIX = `
IMPORTANT: Your previous geopolitics systems JSON failed validation. Fix ALL issues:
- include perspectiveAName, perspectiveBName, intendedConnectionsB, shockEventB
- perspectives must name different actors
- both connection sets need valid node ids, no duplicate (from,to) pairs, and at least one feedback loop each
- shockEventB only varies directlyAffected, indirectlyAffected, explanation (shared shock description is in shockEvent)
- componentCandidates must have 9-14 unique entries and include all 6 node labels verbatim, plus plausible distractor labels for the same scenario, shuffled so the real ones aren't grouped together
Return ONLY corrected valid JSON with the same shape as before.`;

export const SYSTEMS_RESILIENCE_RETRY_SUFFIX = `
IMPORTANT: Your previous resilience systems JSON failed validation. Fix ALL issues:
- variantKind must be exactly "resilience"
- criticalityGroundTruth must have exactly 6 entries, one per node_1…node_6, each nodeId unique
- criticalityGroundTruth criticalityRank values must be the unique integers 1-6 (1 = most critical)
- secondShockEvent.directlyAffected and indirectlyAffected must only reference existing node ids
- secondShockEvent must genuinely cascade: at least one of its directlyAffected/indirectlyAffected nodes must also appear in the first shockEvent's indirectlyAffected set
- do not reveal criticality ranking or which nodes are single points of failure inside scenario or node description text
- componentCandidates must have 9-14 unique entries and include all 6 node labels verbatim, plus plausible distractor labels for the same scenario, shuffled so the real ones aren't grouped together
Return ONLY corrected valid JSON with the same shape as before.`;
