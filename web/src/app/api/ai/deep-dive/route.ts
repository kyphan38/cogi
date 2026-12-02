import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedRouteUser } from "@/lib/auth/server-route-auth";
import { buildLanguageLevelAppendix, resolveLanguageLevel } from "@/lib/adaptive/language-level";
import { hashJobInput, runTrackedJsonResponse } from "@/lib/ai/ai-jobs-server";
import { stripUndefinedDeep } from "@/lib/db/strip-undefined-deep";
import { getUserDocPath } from "@/lib/firebaseAdminFirestore";
import { generateValidatedJson, validatedJsonFailureResponse } from "@/lib/ai/generate-validated";
import { analyticalDeepDiveResponseSchema } from "@/lib/ai/response-schemas";
import {
  buildAnalyticalDeepDivePrompt,
  resolveDeepDiveRef,
} from "@/lib/ai/prompts/analytical-deep-dive";
import {
  DEEP_DIVE_RETRY_SUFFIX,
  parseAnalyticalDeepDiveJson,
  validateAnalyticalDeepDive,
} from "@/lib/ai/validators/deep-dive";
import { TAG_LABELS } from "@/lib/exercise/tag-labels";
import type { EmbeddedIssue, ValidPoint } from "@/lib/types/exercise";

export const maxDuration = 60;

const bodySchema = z.object({
  exerciseId: z.string().trim().regex(/^[a-zA-Z0-9_-]{1,128}$/).optional(),
  ref: z.string().regex(/^(issue|decoy)_[1-9]\d*$/),
  title: z.string().trim().min(1),
  domain: z.string().trim().min(1),
  passage: z.string().trim().min(1),
  embeddedIssues: z.array(
    z.object({
      type: z.string().refine((t) => t in TAG_LABELS, "unknown tag"),
      textSegment: z.string().min(1),
      explanation: z.string(),
    }).passthrough(),
  ),
  validPoints: z.array(z.object({ textSegment: z.string().min(1), explanation: z.string() })),
  why: z.string().optional(),
  subtypeName: z.string().optional(),
});

/** POST JSON: "Go deeper" on one Analytical answer-key item. The caller saves the result. */
export async function POST(req: Request) {
  const auth = await requireAuthenticatedRouteUser(req);
  if (!auth.ok) return auth.response;

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json({ ok: false, error: "Server is missing GEMINI_API_KEY" }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") },
      { status: 400 },
    );
  }
  const b = parsed.data;
  const target = resolveDeepDiveRef(
    b.ref,
    b.embeddedIssues as unknown as EmbeddedIssue[],
    b.validPoints as ValidPoint[],
  );
  if (!target) {
    return NextResponse.json({ ok: false, error: `No answer-key item for ${b.ref}` }, { status: 400 });
  }

  const prompt = [
    buildAnalyticalDeepDivePrompt({
      title: b.title,
      domain: b.domain,
      passage: b.passage,
      target,
      why: b.why,
      subtypeName: b.subtypeName,
    }),
    buildLanguageLevelAppendix(resolveLanguageLevel(body as Record<string, unknown>)),
  ]
    .filter(Boolean)
    .join("\n\n");

  const run = async () => {
    try {
      const result = await generateValidatedJson({
        prompt,
        parse: parseAnalyticalDeepDiveJson,
        validate: validateAnalyticalDeepDive,
        retrySuffix: DEEP_DIVE_RETRY_SUFFIX,
        responseJsonSchema: analyticalDeepDiveResponseSchema(),
        model: "thinking",
        timeoutMs: 25_000,
      });
      if (!result.ok) return validatedJsonFailureResponse(result, "AI could not explain this one. Please try again.");
      return NextResponse.json({ ok: true, deepDive: result.data });
    } catch (e) {
      const timeout =
        e instanceof Error && (e.name === "AbortError" || /time(d)? ?out/i.test(e.message));
      const message = e instanceof Error ? e.message : "Unknown error";
      return NextResponse.json(
        { ok: false, error: timeout ? "This took too long. Please try again." : message },
        { status: timeout ? 504 : 500 },
      );
    }
  };

  const exId = b.exerciseId;
  return runTrackedJsonResponse({
    uid: auth.user.uid,
    jobKey: exId ? `deepDive_${exId}_${b.ref}` : null,
    kind: "deep-dive",
    ttlMs: 90_000,
    inputHash: hashJobInput({ exId, ref: b.ref }),
    targetId: exId,
    run,
    onSuccess: exId
      ? async (tx, db, json) => {
          const exRef = db.doc(getUserDocPath(auth.user.uid, "exercises", exId));
          const snap = await tx.get(exRef);
          if (!snap.exists || !json.deepDive) return;
          tx.set(exRef, stripUndefinedDeep({ deepDives: { [b.ref]: json.deepDive } }) as Record<string, unknown>, { merge: true });
        }
      : undefined,
  });
}
