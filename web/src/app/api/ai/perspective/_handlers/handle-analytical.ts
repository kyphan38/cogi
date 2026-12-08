import { NextResponse } from "next/server";
import { buildAnalyticalPerspectivePrompt } from "@/lib/ai/prompts/analytical-perspective";
import {
  ANALYTICAL_COACHING_RETRY_SUFFIX,
  parseAnalyticalCoachingJson,
} from "@/lib/ai/validators/perspective-structured";
import { analyticalCoachingToMarkdown } from "@/lib/perspective/format-structured";
import { analyticalCoachingRefs, scoreAnalytical } from "@/lib/exercise/analytical-score";
import { pickIssueCards } from "@/lib/exercise/analytical-issue-cards";
import { sanitizeTrapCards } from "@/lib/exercise/take-with-you";
import { ANALYTICAL_TAG_OPTIONS, GEOPOLITICS_TAG_OPTIONS } from "@/lib/exercise/tag-labels";
import type { EmbeddedIssue, UserHighlight } from "@/lib/types/exercise";
import type { GeoGuessResult } from "@/lib/exercise/geo-guess";
import { coachingRaw, generationErrorResponse } from "./coaching";

export async function handleAnalytical(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  const passage = typeof b.passage === "string" ? b.passage : "";
  const title = typeof b.title === "string" ? b.title : "";
  const domain = typeof b.domain === "string" ? b.domain : "";
  const confidenceBefore =
    typeof b.confidenceBefore === "number" ? b.confidenceBefore : NaN;
  if (!passage.trim() || !title.trim() || !domain.trim() || !Number.isFinite(confidenceBefore)) {
    return NextResponse.json(
      { ok: false, error: "passage, title, domain, confidenceBefore required" },
      { status: 400 },
    );
  }
  const userContext =
    typeof b.userContext === "string" && b.userContext.trim()
      ? b.userContext.trim()
      : undefined;
  const embeddedIssues = Array.isArray(b.embeddedIssues)
    ? (b.embeddedIssues as EmbeddedIssue[])
    : [];
  const validPoints = Array.isArray(b.validPoints)
    ? (b.validPoints as { textSegment: string; explanation: string }[])
    : [];
  const userHighlights = Array.isArray(b.userHighlights)
    ? (b.userHighlights as UserHighlight[])
    : [];

  const hiddenPerspective =
    typeof b.hiddenPerspective === "string" ? b.hiddenPerspective : undefined;
  const missingActors = Array.isArray(b.missingActors)
    ? (b.missingActors as string[])
    : undefined;
  const userPerspectiveGuess =
    typeof b.userPerspectiveGuess === "string" ? b.userPerspectiveGuess : undefined;
  const userMissingActorsGuess = Array.isArray(b.userMissingActorsGuess)
    ? (b.userMissingActorsGuess as string[])
    : undefined;
  const metaGuessScore =
    typeof b.metaGuessScore === "number" ? b.metaGuessScore : undefined;
  const geoGuess =
    typeof b.geoGuess === "object" && b.geoGuess !== null ? (b.geoGuess as GeoGuessResult) : undefined;
  const lensLines = Array.isArray(b.lensLines)
    ? (b.lensLines as unknown[]).filter((l): l is string => typeof l === "string").slice(0, 4)
    : undefined;

  const result = scoreAnalytical({ passage, embeddedIssues, validPoints, highlights: userHighlights });
  const refs = analyticalCoachingRefs(result, userHighlights);
  const isGeo = Boolean(hiddenPerspective?.trim());
  const cardKeys = pickIssueCards(embeddedIssues, result);
  const cardCtx = { domain, avoid: "" };
  const prompt = buildAnalyticalPerspectivePrompt({
    title,
    passage,
    embeddedIssues,
    validPoints,
    userHighlights,
    result,
    requiredRefs: refs.required,
    confidenceBefore,
    domain,
    userContext,
    tagOptions: isGeo ? GEOPOLITICS_TAG_OPTIONS : ANALYTICAL_TAG_OPTIONS,
    hiddenPerspective,
    missingActors,
    userPerspectiveGuess,
    userMissingActorsGuess,
    metaGuessScore,
    geoGuess,
    lensLines,
    cardKeys,
  });
  const fullPrompt = [prompt, languageAppendix].filter(Boolean).join("\n\n");
  const parse = (raw: string) =>
    parseAnalyticalCoachingJson(raw, {
      requiredRefs: refs.required,
      allowedRefs: refs.allowed,
      requireMetaNote: isGeo,
      takeawaysOptional: true,
    });

  try {
    let parsed = parse(await coachingRaw(fullPrompt));
    // One retry when the cards are incomplete; the second reply is kept either way.
    if (parsed.success && sanitizeTrapCards(parsed.data.trapCards, cardKeys, cardCtx).length < cardKeys.length) {
      const second = parse(
        await coachingRaw(
          `${fullPrompt}\n${ANALYTICAL_COACHING_RETRY_SUFFIX}\nReason: trapCards: one complete card for each of ${cardKeys.join(", ")}`,
        ),
      );
      if (second.success) parsed = second;
    } else if (!parsed.success) {
      parsed = parse(
        await coachingRaw(
          `${fullPrompt}\n${ANALYTICAL_COACHING_RETRY_SUFFIX}\nReason: ${parsed.error}`,
        ),
      );
    }
    if (!parsed.success) throw new Error(parsed.error);
    const byId = new Map(userHighlights.map((h) => [h.id, h]));
    const text = analyticalCoachingToMarkdown(parsed.data, (ref) => {
      const [kind, n] = ref.split("_");
      const i = Number(n) - 1;
      if (kind === "issue") return `Issue: "${embeddedIssues[i]?.textSegment ?? ref}"`;
      if (kind === "decoy") return `Sound statement: "${validPoints[i]?.textSegment ?? ref}"`;
      const h = byId.get(result.extraHighlightIds[i] ?? "");
      return `Your highlight: "${h?.text ?? ref}"`;
    });
    const structured = { ...parsed.data, takeaways: [], trapCards: sanitizeTrapCards(parsed.data.trapCards, cardKeys, cardCtx) };
    return NextResponse.json({ ok: true, structured, text, result });
  } catch (e) {
    return generationErrorResponse(e);
  }
}
