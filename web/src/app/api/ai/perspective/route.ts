import { NextResponse } from "next/server";
import { requireAuthenticatedRouteUser } from "@/lib/auth/server-route-auth";
import { buildLanguageLevelAppendix, resolveLanguageLevel } from "@/lib/adaptive/language-level";
import { hashJobInput, runTrackedJsonResponse } from "@/lib/ai/ai-jobs-server";
import {
  extractPerspectiveExerciseId,
  persistPerspectiveOnExercise,
} from "@/lib/ai/perspective-persist";
import { handleStrategy } from "./_handlers/handle-strategy";
import { handleCalibration } from "./_handlers/handle-calibration";
import { handleReframe } from "./_handlers/handle-reframe";
import { handleHumor, handleTricky } from "./_handlers/handle-tricky-humor";
import { handleJudgment } from "./_handlers/handle-judgment";
import {
  handleEvaluativeMatrix,
  handleEvaluativeScoring,
  handleEvaluativeUncertainty,
} from "./_handlers/handle-evaluative";
import { handleSystems } from "./_handlers/handle-systems";
import { handleAnalytical } from "./_handlers/handle-analytical";

// Coaching can retry after a timeout, and once more on a bad reply: up to 4 calls of 35 s.
export const maxDuration = 180;

/** POST JSON: perspective narrative after user work + confidence (Phase 1.4 / Phase 2.2 / Phase 3). */
export async function POST(req: Request) {
  const auth = await requireAuthenticatedRouteUser(req);
  if (!auth.ok) return auth.response;

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Server is missing GEMINI_API_KEY" },
      { status: 500 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ ok: false, error: "Body must be object" }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const languageAppendix = buildLanguageLevelAppendix(resolveLanguageLevel(b));
  const exerciseId = extractPerspectiveExerciseId(b);

  return runTrackedJsonResponse({
    uid: auth.user.uid,
    jobKey: exerciseId ? `perspective_${exerciseId}` : null,
    kind: "perspective",
    ttlMs: 210_000,
    inputHash: hashJobInput(b),
    targetId: exerciseId,
    run: () => handlePerspective(b, languageAppendix),
    onSuccess: exerciseId
      ? (tx, db, json) => persistPerspectiveOnExercise(tx, db, auth.user.uid, exerciseId, b, json)
      : undefined,
  });
}

async function handlePerspective(
  b: Record<string, unknown>,
  languageAppendix: string | undefined,
): Promise<NextResponse> {
  if (b.kind === "strategy") return handleStrategy(b, languageAppendix);
  if (b.kind === "calibration") return handleCalibration(b, languageAppendix);
  if (b.kind === "reframe") return handleReframe(b, languageAppendix);
  if (b.kind === "tricky") return handleTricky(b, languageAppendix);
  if (b.kind === "humor") return handleHumor(b, languageAppendix);
  if (b.kind === "judgment") return handleJudgment(b, languageAppendix);

  const kind =
    b.kind === "systems"
      ? "systems"
      : b.kind === "evaluative-matrix"
        ? "evaluative-matrix"
        : b.kind === "evaluative-scoring"
          ? "evaluative-scoring"
          : b.kind === "evaluative-uncertainty"
            ? "evaluative-uncertainty"
            : "analytical";

  if (kind === "evaluative-matrix") return handleEvaluativeMatrix(b, languageAppendix);
  if (kind === "evaluative-scoring") return handleEvaluativeScoring(b, languageAppendix);
  if (kind === "evaluative-uncertainty") return handleEvaluativeUncertainty(b, languageAppendix);
  if (kind === "systems") return handleSystems(b, languageAppendix);

  return handleAnalytical(b, languageAppendix);
}
