import { NextResponse } from "next/server";
import { buildSystemsShockPerspectivePrompt } from "@/lib/ai/prompts/systems-shock-perspective";
import { scoreSystems, systemsCoachingRefs, withFairExtras } from "@/lib/exercise/systems-score";
import { SYSTEMS_ARCHETYPES, type SystemsArchetypeId } from "@/lib/exercise/systems-archetypes";
import { pickSystemsCards, systemsCriticality } from "@/lib/exercise/systems-idea-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import type {
  SystemsIntendedConnection,
  SystemsLookAhead,
  SystemsNodeCriticalityHint,
  SystemsNodeSpec,
  SystemsShockEvent,
  SystemsUserEdge,
  SystemsNodeImpact,
} from "@/lib/types/exercise";
import { generateCoaching, generationErrorResponse } from "./coaching";

/** The Systems look ahead from the request body, or undefined when it has no forecast. */
function parseLookAhead(raw: unknown): SystemsLookAhead | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const forecast = typeof o.forecast === "string" ? o.forecast.trim() : "";
  const fix = typeof o.fix === "string" ? o.fix.trim() : "";
  if (!forecast && !fix) return undefined;
  const loop = Array.isArray(o.loop) && o.loop.every((x) => typeof x === "string") ? (o.loop as string[]) : null;
  return { loop, forecast, fix };
}

function parseArchetype(raw: unknown): { id: SystemsArchetypeId; howItShows: string } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  if (!(SYSTEMS_ARCHETYPES as readonly unknown[]).includes(o.id) || typeof o.howItShows !== "string") return undefined;
  return { id: o.id as SystemsArchetypeId, howItShows: o.howItShows };
}

export async function handleSystems(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const title = typeof b.title === "string" ? b.title : "";
  const scenario = typeof b.scenario === "string" ? b.scenario : "";
  const domain = typeof b.domain === "string" ? b.domain : "";
  const confidenceBefore =
    typeof b.confidenceBefore === "number" ? b.confidenceBefore : NaN;
  const nodes = Array.isArray(b.nodes) ? (b.nodes as SystemsNodeSpec[]) : [];
  const intendedConnections = Array.isArray(b.intendedConnections)
    ? (b.intendedConnections as SystemsIntendedConnection[])
    : [];
  const shockEvent =
    b.shockEvent && typeof b.shockEvent === "object"
      ? (b.shockEvent as SystemsShockEvent)
      : null;
  const userEdges = Array.isArray(b.userEdges) ? (b.userEdges as SystemsUserEdge[]) : [];
  const nodeImpact =
    b.nodeImpact && typeof b.nodeImpact === "object"
      ? (b.nodeImpact as Record<string, SystemsNodeImpact>)
      : {};
  const userProposedComponentsRaw = b.userProposedComponents;
  const userProposedComponents = Array.isArray(userProposedComponentsRaw)
    ? (userProposedComponentsRaw as unknown[])
        .filter((x): x is string => typeof x === "string")
        .map((s) => s.trim())
        .filter(Boolean)
    : null;
  if (
    !title.trim() ||
    !scenario.trim() ||
    !domain.trim() ||
    !Number.isFinite(confidenceBefore) ||
    nodes.length < 1 ||
    !shockEvent
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Systems perspective requires title, scenario, domain, confidenceBefore, nodes[], intendedConnections[], shockEvent, userEdges[], nodeImpact",
      },
      { status: 400 },
    );
  }
  const userContext =
    typeof b.userContext === "string" && b.userContext.trim()
      ? b.userContext.trim()
      : undefined;
  const perspectiveAName =
    typeof b.perspectiveAName === "string" ? b.perspectiveAName : undefined;
  const perspectiveBName =
    typeof b.perspectiveBName === "string" ? b.perspectiveBName : undefined;
  const intendedConnectionsB = Array.isArray(b.intendedConnectionsB)
    ? (b.intendedConnectionsB as SystemsIntendedConnection[])
    : undefined;
  const shockEventB =
    b.shockEventB && typeof b.shockEventB === "object"
      ? (b.shockEventB as {
          directlyAffected: string[];
          indirectlyAffected: string[];
          explanation: string;
        })
      : undefined;
  const userPerspectiveBNotes =
    typeof b.userPerspectiveBNotes === "string"
      ? b.userPerspectiveBNotes
      : undefined;
  const variantKind = b.variantKind === "resilience" ? "resilience" : undefined;
  const criticalityGroundTruth = Array.isArray(b.criticalityGroundTruth)
    ? (b.criticalityGroundTruth as SystemsNodeCriticalityHint[])
    : undefined;
  const userCriticalityRanking =
    b.userCriticalityRanking && typeof b.userCriticalityRanking === "object"
      ? (b.userCriticalityRanking as Record<string, number>)
      : undefined;
  const secondShockEvent =
    b.secondShockEvent && typeof b.secondShockEvent === "object"
      ? (b.secondShockEvent as SystemsShockEvent)
      : undefined;
  const impactVia =
    b.impactVia && typeof b.impactVia === "object" ? (b.impactVia as Record<string, string>) : undefined;
  const result = scoreSystems({ nodes, intendedConnections, shockEvent, userEdges, nodeImpact, impactVia });
  const lookAhead = parseLookAhead(b.lookAhead);
  const archetype = parseArchetype(b.archetype);
  const baseRefs = systemsCoachingRefs(result);
  const refs = lookAhead
    ? { required: [...baseRefs.required, "look_ahead"], allowed: [...baseRefs.allowed, "look_ahead"] }
    : baseRefs;
  const cardIdeas = pickSystemsCards({
    intendedConnections,
    result,
    criticality: variantKind ? systemsCriticality(criticalityGroundTruth, userCriticalityRanking) : null,
  });
  const cardCtx = { domain, avoid: "" };
  const prompt = buildSystemsShockPerspectivePrompt({
    title,
    domain,
    scenario,
    nodes,
    intendedConnections,
    shockEvent,
    userEdges,
    nodeImpact,
    result,
    requiredRefs: refs.required,
    userProposedComponents,
    confidenceBefore,
    userContext,
    perspectiveAName,
    perspectiveBName,
    intendedConnectionsB,
    shockEventB,
    userPerspectiveBNotes,
    variantKind,
    criticalityGroundTruth,
    userCriticalityRanking,
    secondShockEvent,
    cardIdeas,
    lookAhead,
    archetype,
  });
  const needsMeta =
    Boolean(perspectiveAName && perspectiveBName && intendedConnectionsB && shockEventB) ||
    Boolean(variantKind && criticalityGroundTruth && userCriticalityRanking && secondShockEvent);
  const nodeLabel = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  try {
    const { structured, text } = await generateCoaching(
      prompt,
      languageAppendix,
      { ...refs, requireMetaNote: needsMeta, takeawaysOptional: true },
      (ref) => {
        if (ref.startsWith("node_")) return `Node: ${nodeLabel(ref.slice(5))}`;
        if (ref.startsWith("via_")) return `How the shock reaches ${nodeLabel(ref.slice(4))}`;
        if (ref === "look_ahead") return "Looking ahead";
        const [kind, n] = ref.split("_");
        const i = Number(n) - 1;
        if (kind === "conn") {
          const c = intendedConnections[i];
          return c ? `Connection: ${nodeLabel(c.from)} -> ${nodeLabel(c.to)}` : ref;
        }
        const e = userEdges.find((x) => x.id === result.extraEdgeIds[i]);
        return e ? `Your connection: ${nodeLabel(e.source)} -> ${nodeLabel(e.target)}` : ref;
      },
      (data) =>
        sanitizeTrapCards(data.trapCards, cardIdeas, cardCtx).length < cardIdeas.length
          ? `trapCards: one complete card for each of ${cardIdeas.join(", ")}`
          : null,
    );
    const checked = { ...structured, takeaways: [], trapCards: sanitizeTrapCards(structured.trapCards, cardIdeas, cardCtx) };
    return NextResponse.json({ ok: true, structured: checked, text, result: withFairExtras(result, checked.items) });
  } catch (e) {
    return generationErrorResponse(e);
  }
}
