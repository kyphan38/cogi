import { NextResponse } from "next/server";
import { requireAuthenticatedRouteUser } from "@/lib/auth/server-route-auth";
import { hashJobInput, runTrackedJsonResponse } from "@/lib/ai/ai-jobs-server";
import { parseCreateRequest } from "@/lib/ai/create-request";
import {
  createHumor,
  createJudgment,
  createReframe,
  createStrategy,
  createTricky,
} from "./_create/create-short";
import { createEvaluative } from "./_create/create-evaluative";
import { createAnalyticalOrSystems } from "./_create/create-analytical-systems";

export const maxDuration = 60;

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
    return NextResponse.json(
      { ok: false, error: "Request body must be JSON" },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { ok: false, error: "Body must be an object" },
      { status: 400 },
    );
  }

  const b = body as Record<string, unknown>;
  const rawType = typeof b.exerciseType === "string" ? b.exerciseType : "analytical";
  const jobKey = typeof b.jobKey === "string" && b.jobKey.trim() ? b.jobKey.trim() : null;

  return runTrackedJsonResponse({
    uid: auth.user.uid,
    jobKey,
    kind: `create_${rawType}`,
    ttlMs: 90_000,
    inputHash: hashJobInput(b),
    allowCachedDone: false,
    run: () => handleCreateExercise(b),
  });
}

async function handleCreateExercise(body: Record<string, unknown>): Promise<NextResponse> {
  const req = parseCreateRequest(body);
  const { domainTrimmed, customScenarioRaw, rawType, exerciseType, mode } = req;

  if (!domainTrimmed && !customScenarioRaw) {
    return NextResponse.json(
      {
        ok: false,
        error: "Provide domain and/or customScenario (non-empty).",
      },
      { status: 400 },
    );
  }

  if (mode === "custom_scenario" && !customScenarioRaw) {
    return NextResponse.json(
      {
        ok: false,
        error: 'customScenario is required when mode is "custom_scenario".',
      },
      { status: 400 },
    );
  }

  try {
    if (rawType === "strategy") return await createStrategy(body, req);
    if (rawType === "reframe") return await createReframe(body, req);
    if (rawType === "tricky") return await createTricky(body, req);
    if (rawType === "humor") return await createHumor(body, req);
    if (rawType === "judgment") return await createJudgment(body, req);
    if (exerciseType === "evaluative") return await createEvaluative(body, req);
    return await createAnalyticalOrSystems(body, req);
  } catch (e) {
    const isTimeout =
      e instanceof Error &&
      (e.name === "AbortError" || e.message.includes("timed out") || e.message.includes("timeout"));
    if (isTimeout) {
      return NextResponse.json(
        { ok: false, error: "Exercise generation timed out. Please try again." },
        { status: 504 },
      );
    }
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
