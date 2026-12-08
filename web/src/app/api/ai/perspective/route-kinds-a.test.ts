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

const calibrationExercise = {
  type: "calibration",
  level: "guided",
  domain: "General",
  title: "Quick Calibration",
  items: [
    {
      id: "q1",
      kind: "binary",
      question: "Is Paris in France?",
      options: ["Yes", "No"],
      answerIndex: 0,
      source: "Fact",
    },
  ],
  answers: { q1: { choice: 0, confidence: 80 } },
};

const reframeExercise = {
  type: "reframe",
  level: "guided",
  domain: "Work",
  title: "Missed Reply",
  scenario: "Your manager did not reply to your message.",
  concepts: [],
  thoughts: [
    { id: "t1", text: "They are angry with me.", trap: "mind_reading", alsoAccepted: [], why: "Guessing without asking." },
    { id: "t2", text: "They might be busy today.", trap: "realistic", alsoAccepted: [], why: "Based on facts." },
  ],
  answers: { t1: "mind_reading", t2: "realistic" },
  rewrite: {
    thoughtId: "t1",
    question: "Pick the balanced thought",
    options: ["They may be busy.", "I am fired.", "I should quit."],
    answerIndex: 0,
    explanation: "Fits the facts.",
    balancedExample: "They may be busy right now.",
  },
  rewriteChoice: 0,
};

const judgmentExercise = {
  type: "judgment",
  level: "guided",
  domain: "Work",
  title: "Late Handover",
  scenario: "A teammate sent work late.",
  concepts: [],
  lensQuestions: [
    { lens: "think", question: "What is the real problem?", options: ["Timeline risk", "Bad intent", "Nothing"], answerIndex: 0, explanation: "e" },
    { lens: "people", question: "What do they need?", options: ["Clear check-in", "Blame", "Silence"], answerIndex: 0, explanation: "e" },
    { lens: "steady", question: "What can you control?", options: ["Your next step", "Their schedule", "The past"], answerIndex: 0, explanation: "e" },
  ],
  lensAnswers: { think: 0, people: 0, steady: 0 },
  responses: [
    { id: "r1", text: "Ask what blocked them and agree on a new time.", expertRank: 1, why: "Constructive.", lens: "people" },
    { id: "r2", text: "Ignore it and hope.", expertRank: 2, why: "Passive.", lens: "think" },
  ],
  userOrder: ["r1", "r2"],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
});

describe("POST /api/ai/perspective - strategy", () => {
  it("returns 200 with structured coaching, text and result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(coachingJson(["prediction"], "Both players have a dominant move."));
    const res = await POST(makeRequest({ kind: "strategy", exercise: strategyExercise }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.structured.perspectiveFormat).toBe("coaching_v3");
    expect(data.text).toContain("Where they end up");
    expect(data.result.predictionCorrect).toBe(true);
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest({ kind: "strategy", exercise: strategyExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is missing", async () => {
    authOk();
    const res = await POST(makeRequest({ kind: "strategy" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - calibration", () => {
  it("returns 200 with structured coaching, text and result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(coachingJson(["pattern"]));
    const res = await POST(makeRequest({ kind: "calibration", exercise: calibrationExercise }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.structured.perspectiveFormat).toBe("coaching_v3");
    expect(data.text).toContain("The overall picture");
    expect(data.result.binary.right).toBe(1);
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest({ kind: "calibration", exercise: calibrationExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is missing", async () => {
    authOk();
    const res = await POST(makeRequest({ kind: "calibration" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - reframe", () => {
  it("returns 200 with structured coaching, text and result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(coachingJson(["rewrite"]));
    const res = await POST(makeRequest({ kind: "reframe", exercise: reframeExercise }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.structured.perspectiveFormat).toBe("coaching_v3");
    expect(data.text).toContain("Your balanced thought");
    expect(data.result.found).toBe(1);
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest({ kind: "reframe", exercise: reframeExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is missing", async () => {
    authOk();
    const res = await POST(makeRequest({ kind: "reframe" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/perspective - judgment", () => {
  it("returns 200 with structured coaching, text and result on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(coachingJson(["response_r1", "response_r2"], "Good balance of people and clarity."));
    const res = await POST(makeRequest({ kind: "judgment", exercise: judgmentExercise }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.structured.perspectiveFormat).toBe("coaching_v3");
    expect(data.text).toContain("Response:");
    expect(data.result.topMatch).toBe(true);
  });

  it("returns 504 on timeout", async () => {
    authOk();
    mockGenerateRaw.mockRejectedValue(new Error("Request timed out"));
    const res = await POST(makeRequest({ kind: "judgment", exercise: judgmentExercise }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe(TIMEOUT_ERROR);
  });

  it("returns 400 when exercise row is missing", async () => {
    authOk();
    const res = await POST(makeRequest({ kind: "judgment" }));
    expect(res.status).toBe(400);
  });
});
