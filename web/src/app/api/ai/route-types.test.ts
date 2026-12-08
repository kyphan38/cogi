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
  return new Request("http://localhost/api/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const CONCEPTS = [
  { term: "Term 1", plain: "Plain 1", example: "Example 1" },
  { term: "Term 2", plain: "Plain 2", example: "Example 2" },
  { term: "Term 3", plain: "Plain 3", example: "Example 3" },
];

const CHECKS = [
  {
    question: "Which fits best?",
    options: ["First choice", "Second choice", "Third choice"],
    answerIndex: 0,
    explanation: "First choice is right.",
  },
];

function validStrategyJson() {
  return JSON.stringify({
    title: "Market Entry",
    scenario: "Two firms pick their launch strategy.",
    concepts: CONCEPTS,
    conceptChecks: CHECKS,
    players: [
      { id: "A", name: "Firm A", goal: "Grow share" },
      { id: "B", name: "Firm B", goal: "Keep margin" },
    ],
    optionsA: [
      { id: "a1", label: "Premium" },
      { id: "a2", label: "Midrange" },
      { id: "a3", label: "Discount" },
    ],
    optionsB: [
      { id: "b1", label: "Match" },
      { id: "b2", label: "Hold" },
    ],
    cells: [
      { a: "a1", b: "b1", payoffA: 8, payoffB: 8, story: "Both stay high." },
      { a: "a1", b: "b2", payoffA: 4, payoffB: 3, story: "A goes high, B holds." },
      { a: "a2", b: "b1", payoffA: 5, payoffB: 5, story: "A goes mid, B matches." },
      { a: "a2", b: "b2", payoffA: 6, payoffB: 7, story: "A goes mid, B holds." },
      { a: "a3", b: "b1", payoffA: 2, payoffB: 4, story: "A discounts, B matches." },
      { a: "a3", b: "b2", payoffA: 1, payoffB: 2, story: "A discounts, B holds." },
    ],
    gameType: "other",
    insight: "Each side's best move depends on the other's response.",
  });
}

function validReframeJson() {
  return JSON.stringify({
    safety: "ok",
    title: "Late Reply",
    scenario: "Your colleague did not reply to your message.",
    concepts: CONCEPTS.slice(0, 2),
    conceptChecks: CHECKS,
    thoughts: [
      { id: "t1", text: "They hate my proposal.", trap: "mind_reading", alsoAccepted: [], why: "Guessing their mind." },
      { id: "t2", text: "This will ruin my whole career.", trap: "catastrophizing", alsoAccepted: [], why: "Jumping to the worst case." },
      { id: "t3", text: "If it is not perfect, it is a total failure.", trap: "all_or_nothing", alsoAccepted: [], why: "Only two extremes." },
      { id: "t4", text: "They had three meetings booked this morning.", trap: "realistic", alsoAccepted: [], why: "Grounded in facts." },
    ],
    rewrite: {
      thoughtId: "t1",
      question: "Pick the balanced thought",
      options: [
        "Silence alone does not tell me what they think of the draft.",
        "They definitely dislike my work.",
        "I should never send drafts again.",
      ],
      answerIndex: 0,
      explanation: "Separates facts from guesses.",
      balancedExample: "Silence alone does not tell me what they think yet.",
    },
  });
}

function validTrickyJson() {
  const round = (question: string) => ({
    question,
    trap: "False choice",
    trapWhy: "Forces you into two bad options.",
    options: [
      { text: "Let us look at what the project needs first.", quality: "best", why: "Names criteria." },
      { text: "Both people are good.", quality: "ok", why: "Polite but vague." },
      { text: "Alex is not ready.", quality: "poor", why: "Unfair." },
    ],
  });
  return JSON.stringify({
    safety: "ok",
    title: "Choosing a Lead",
    setting: "Your manager asks you during a check-in.",
    asker: "Your boss",
    concepts: CONCEPTS.slice(0, 2),
    conceptChecks: CHECKS,
    rounds: [round("Who is stronger, Alex or Sam?"), round("Just give me one name.")],
  });
}

function validHumorJson() {
  const round = (moment: string) => ({
    moment,
    serious: false,
    trap: "Being defensive",
    trapWhy: "Raises tension.",
    options: [
      { text: "That was my silent rehearsal.", quality: "best", why: "Short and self-deprecating." },
      { text: "Sorry, my mic was muted.", quality: "ok", why: "Polite but plain." },
      { text: "Why did nobody tell me earlier?", quality: "poor", why: "Blames others." },
    ],
  });
  return JSON.stringify({
    safety: "ok",
    title: "Team Call Moments",
    setting: "You are on a friendly team call.",
    concepts: CONCEPTS.slice(0, 2),
    conceptChecks: CHECKS,
    rounds: [round("You spoke on mute."), round("Your cat walked on the keyboard."), round("Your coffee spilled on notes.")],
  });
}

function validJudgmentJson() {
  return JSON.stringify({
    safety: "ok",
    title: "Missed Deadline",
    scenario: "A teammate missed a shared deadline.",
    concepts: CONCEPTS.slice(0, 2),
    conceptChecks: CHECKS,
    lensQuestions: [
      {
        lens: "think",
        question: "What is the real problem?",
        options: ["The delivery schedule needs a clear update.", "Everyone is lazy.", "Nothing happened."],
        answerIndex: 0,
        explanation: "Focuses on the actual risk.",
      },
      {
        lens: "people",
        question: "What might the other person feel?",
        options: ["They may be overloaded and embarrassed.", "They want to sabotage you.", "They do not care at all."],
        answerIndex: 0,
        explanation: "Considers their perspective.",
      },
      {
        lens: "steady",
        question: "What can you control right now?",
        options: ["Keeping a calm tone in the next check-in.", "Changing what happened yesterday.", "Doing their whole job forever."],
        answerIndex: 0,
        explanation: "Focuses on your own response.",
      },
    ],
    responses: [
      { id: "r1", text: "Message them privately to ask what blocked them and agree on a new handoff time.", expertRank: 1, why: "Calm and direct.", lens: "people" },
      { id: "r2", text: "Move the timeline back yourself without telling anyone.", expertRank: 2, why: "Avoids conflict but hides risk.", lens: "think" },
      { id: "r3", text: "Call them out in the group channel.", expertRank: 3, why: "Creates defensiveness.", lens: "steady" },
    ],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
});

describe("POST /api/ai - short exercise types", () => {
  it("returns 200 and ok true for strategy", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validStrategyJson());
    const res = await POST(makeRequest({ domain: "Business & prices", exerciseType: "strategy" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.title).toBe("Market Entry");
  });

  it("returns 200 and ok true for reframe", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validReframeJson());
    const res = await POST(makeRequest({ domain: "Work", exerciseType: "reframe", level: "guided" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.title).toBe("Late Reply");
  });

  it("returns 200 and ok true for tricky", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validTrickyJson());
    const res = await POST(makeRequest({ domain: "Your boss", exerciseType: "tricky", level: "guided" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.title).toBe("Choosing a Lead");
  });

  it("returns 200 and ok true for humor", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validHumorJson());
    const res = await POST(makeRequest({ domain: "At work", exerciseType: "humor", level: "guided" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.title).toBe("Team Call Moments");
  });

  it("returns 200 and ok true for judgment", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validJudgmentJson());
    const res = await POST(makeRequest({ domain: "Work", exerciseType: "judgment", level: "guided" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.title).toBe("Missed Deadline");
  });
});

describe("POST /api/ai - validation precedence", () => {
  it("checks missing domain and customScenario before custom_scenario mode check", async () => {
    authOk();
    const res = await POST(makeRequest({ exerciseType: "analytical", mode: "custom_scenario" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      ok: false,
      error: "Provide domain and/or customScenario (non-empty).",
    });
  });
});
