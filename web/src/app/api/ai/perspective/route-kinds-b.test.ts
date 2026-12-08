import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockRequireAuth = vi.fn();
vi.mock("@/lib/auth/server-route-auth", () => ({
  requireAuthenticatedRouteUser: (...a: unknown[]) => mockRequireAuth(...a),
}));

const mockGenerateRaw = vi.fn();
vi.mock("@/lib/ai/gemini", () => ({
  generateAnalyticalExerciseRaw: (...a: unknown[]) => mockGenerateRaw(...a),
}));

import { POST } from "./route";

function authOk() {
  mockRequireAuth.mockResolvedValue({
    ok: true,
    user: { uid: "uid1", email: "a@b.com" },
    idToken: "tok",
  });
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/ai/perspective", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function coachingJson(refs: string[], metaNote?: string) {
  return JSON.stringify({
    perspectiveFormat: "coaching_v3",
    title: "Coaching Title",
    items: refs.map((ref) => ({ ref, why: "Why it matters.", clue: "Look closely.", nextTimeAsk: "What changes?" })),
    takeaways: [],
    ...(metaNote ? { metaNote } : {}),
  });
}

const TIMEOUT_ERROR = "Exercise generation timed out. Please try again.";

const strategyExercise = {
  type: "strategy",
  level: "guided",
  domain: "Business & prices",
  title: "Price War",
  scenario: "Two shops set prices.",
  players: [
    { id: "A", name: "Shop A", goal: "Profit" },
    { id: "B", name: "Shop B", goal: "Profit" },
  ],
  optionsA: [
    { id: "a1", label: "Hold" },
    { id: "a2", label: "Cut" },
  ],
  optionsB: [
    { id: "b1", label: "Hold" },
    { id: "b2", label: "Cut" },
  ],
  cells: [
    { a: "a1", b: "b1", payoffA: 6, payoffB: 6, story: "Both hold." },
    { a: "a1", b: "b2", payoffA: 1, payoffB: 8, story: "B cuts." },
    { a: "a2", b: "b1", payoffA: 8, payoffB: 1, story: "A cuts." },
    { a: "a2", b: "b2", payoffA: 3, payoffB: 3, story: "Both cut." },
  ],
  gameType: "prisoners_dilemma",
  insight: "Both cut even though holding is better.",
  concepts: [],
  answers: {
    bestReplies: { "A:b1": "a2", "A:b2": "a2", "B:a1": "b2", "B:a2": "b2" },
    prediction: ["a2|b2"],
  },
};

const trickyExercise = {
  type: "tricky",
  level: "standard",
  domain: "Your boss",
  title: "Who Should Lead",
  setting: "Your boss asks you in a one-on-one.",
  asker: "Your boss",
  rounds: [
    {
      question: "Who is better, Alex or Sam?",
      trap: "Forced choice",
      trapWhy: "Pushes you to take sides.",
      options: [
        { text: "Depends on the goal.", quality: "best", why: "Uses criteria." },
        { text: "Both are fine.", quality: "ok", why: "A bit vague." },
        { text: "Alex is weak.", quality: "poor", why: "Unfair." },
      ],
    },
  ],
  answers: ["It depends on what the project needs most. Both have strengths, so you can decide based on that."],
};

const humorExercise = {
  type: "humor",
  level: "standard",
  domain: "At work",
  title: "Muted Mic",
  setting: "You talked for ten seconds on mute.",
  rounds: [
    {
      moment: "Your teammate says: great speech, shame we missed it.",
      serious: false,
      trap: "Getting defensive",
      trapWhy: "Makes it awkward.",
      options: [
        { text: "That was the director's cut.", quality: "best", why: "Light and short." },
        { text: "Sorry, my mic was off.", quality: "ok", why: "Fine but flat." },
        { text: "You should have told me sooner.", quality: "poor", why: "Blames them." },
      ],
    },
  ],
  answers: ["I was saving the best lines for the live version."],
};

const scoringBody = {
  kind: "evaluative-scoring",
  title: "Vendor Pick",
  domain: "tech",
  confidenceBefore: 60,
  exercise: {
    type: "evaluative",
    variant: "scoring",
    scenario: "Pick a vendor.",
    criteria: [{ id: "c1", label: "Cost", description: "Total cost", suggestedWeight: 2 }],
    options: [{ id: "o1", title: "Alpha", description: "d", suggestedScores: { c1: 3 }, explanation: "e" }],
    hiddenCriteria: [],
    criterionWeights: { c1: 5 },
    scores: { o1: { c1: 5 } },
  },
};

const uncertaintyBody = {
  kind: "evaluative-uncertainty",
  title: "Launch Timing",
  domain: "tech",
  confidenceBefore: 55,
  exercise: {
    type: "evaluative",
    variant: "uncertainty",
    scenario: "Decide when to launch.",
    options: [
      {
        id: "o1",
        title: "Launch now",
        description: "Ship today",
        outcomes: [
          { id: "out1", label: "Smooth", probability: 0.6, payoff: 10 },
          { id: "out2", label: "Buggy", probability: 0.4, payoff: 2 },
        ],
        explanation: "Higher upside.",
      },
    ],
    userProbabilities: { o1: { out1: 0.6, out2: 0.4 } },
    userPayoffs: { o1: { out1: 10, out2: 2 } },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
});

describe("POST /api/ai/perspective - tricky", () => {
  it("returns 200 with graded result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(
      JSON.stringify({
        rounds: [
          {
            steps: { criteria: true, view: true, fair: true, handBack: true },
            strong: "Clear criteria.",
            missing: "",
            better: "Depends on the goal.",
          },
        ],
        overall: "Solid response.",
      }),
    );
    const res = await POST(makeRequest({ kind: "tricky", exercise: trickyExercise }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.result.mode).toBe("write");
    expect(data.result.overall).toBe("Solid response.");
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest({ kind: "tricky", exercise: trickyExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is missing", async () => {
    authOk();
    const res = await POST(makeRequest({ kind: "tricky" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - humor", () => {
  it("returns 200 with graded result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(
      JSON.stringify({
        rounds: [
          {
            steps: { kind: true, fits: true, short: true, twist: true },
            strong: "Warm and quick.",
            missing: "",
            better: "That was the silent preview.",
          },
        ],
        overall: "Nice light touch.",
      }),
    );
    const res = await POST(makeRequest({ kind: "humor", exercise: humorExercise }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.result.mode).toBe("write");
    expect(data.result.overall).toBe("Nice light touch.");
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest({ kind: "humor", exercise: humorExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is missing", async () => {
    authOk();
    const res = await POST(makeRequest({ kind: "humor" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - evaluative-scoring", () => {
  it("returns 200 with structured coaching, text and result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(coachingJson(["criterion_c1"], "Weight on cost drove the ranking."));
    const res = await POST(makeRequest(scoringBody));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.structured.perspectiveFormat).toBe("coaching_v3");
    expect(data.text).toContain("Criterion: Cost");
    expect(data.result.variant).toBe("scoring");
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest(scoringBody));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is wrong variant", async () => {
    authOk();
    const res = await POST(makeRequest({ ...scoringBody, exercise: { type: "evaluative", variant: "matrix" } }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - evaluative-uncertainty", () => {
  it("returns 200 with structured coaching, text and result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(coachingJson(["option_o1"]));
    const res = await POST(makeRequest(uncertaintyBody));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.structured.perspectiveFormat).toBe("coaching_v3");
    expect(data.text).toContain("Option: Launch now");
    expect(data.result.variant).toBe("uncertainty");
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest(uncertaintyBody));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is wrong variant", async () => {
    authOk();
    const res = await POST(makeRequest({ ...uncertaintyBody, exercise: { type: "evaluative", variant: "matrix" } }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - catch timeout variants", () => {
  it("variant R (strategy) treats 'Request time out' as 504", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request time out"));
    const res = await POST(makeRequest({ kind: "strategy", exercise: strategyExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("variant I (evaluative-scoring) treats 'Request time out' as 500", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request time out"));
    const res = await POST(makeRequest(scoringBody));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Request time out");
  });

  it("variant R (strategy) treats 'TIMEOUT' as 504", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("TIMEOUT"));
    const res = await POST(makeRequest({ kind: "strategy", exercise: strategyExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("variant I (evaluative-scoring) treats 'TIMEOUT' as 500", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("TIMEOUT"));
    const res = await POST(makeRequest(scoringBody));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("TIMEOUT");
  });

  it("both variants return 500 with message for a plain error", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("boom"));
    const resR = await POST(makeRequest({ kind: "strategy", exercise: strategyExercise }));
    expect(resR.status).toBe(500);
    expect((await resR.json()).error).toBe("boom");

    const resI = await POST(makeRequest(scoringBody));
    expect(resI.status).toBe(500);
    expect((await resI.json()).error).toBe("boom");
  });
});
