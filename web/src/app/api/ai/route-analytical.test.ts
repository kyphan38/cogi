import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

const ANALYTICAL_PASSAGE =
  "Sales rose after the ad, so the ad caused it. Everyone agrees with the plan. The survey had ten people. Our team is the best choice. Costs fell last year. The market is growing.";

function validAnalyticalJson(passage = ANALYTICAL_PASSAGE) {
  return JSON.stringify({
    title: "Test Exercise",
    passage,
    embeddedIssues: [
      { description: "d", type: "logical_fallacy", severity: "obvious", textSegment: "so the ad caused it", explanation: "e" },
      { description: "d", type: "hidden_assumption", severity: "moderate", textSegment: "Everyone agrees with the plan", explanation: "e" },
      { description: "d", type: "weak_evidence", severity: "moderate", textSegment: "The survey had ten people", explanation: "e" },
      { description: "d", type: "bias", severity: "subtle", textSegment: "Our team is the best choice", explanation: "e" },
    ],
    validPoints: [
      { textSegment: "Costs fell last year", explanation: "why" },
      { textSegment: "The market is growing", explanation: "why" },
    ],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
});

describe("POST /api/ai - analytical generated", () => {
  // 0.2 or above skips the sound-reasoning variant.
  let random: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    random = vi.spyOn(Math, "random").mockReturnValue(0.5);
  });
  afterEach(() => {
    random.mockRestore();
  });

  it("returns parsed exercise on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validAnalyticalJson());
    const res = await POST(makeRequest({ domain: "tech" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.title).toBe("Test Exercise");
    expect(data.data.isSoundReasoning).toBe(false);
  });

  it("rejects a passage with too few issues after the retry", async () => {
    authOk();
    const thin = JSON.parse(validAnalyticalJson());
    thin.embeddedIssues = thin.embeddedIssues.slice(0, 1);
    mockGenerateRaw.mockResolvedValue(JSON.stringify(thin));
    const res = await POST(makeRequest({ domain: "tech" }));
    expect(res.status).toBe(422);
    expect(mockGenerateRaw).toHaveBeenCalledTimes(2);
  });

  it("guided level: asks for a short passage and a main-claim quiz, never sound reasoning", async () => {
    authOk();
    random.mockReturnValue(0.1);
    const guided = JSON.parse(validAnalyticalJson());
    guided.mainClaimQuiz = { options: ["Main claim", "A detail", "Not said"], answerIndex: 0, explanation: "e" };
    mockGenerateRaw.mockResolvedValue(JSON.stringify(guided));
    const res = await POST(makeRequest({ domain: "tech", level: "guided" }));
    expect(res.status).toBe(200);
    const data = (await res.json()).data;
    expect(data.isSoundReasoning).toBe(false);
    expect(data.mainClaimQuiz.answerIndex).toBe(0);
    const prompt = mockGenerateRaw.mock.calls[0]![0] as string;
    expect(prompt).toContain("(150-200 words)");
    expect(prompt).toContain('"mainClaimQuiz"');
  });

  it("guided level: rejects a reply without the quiz after the retry", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validAnalyticalJson());
    const res = await POST(makeRequest({ domain: "tech", level: "guided" }));
    expect(res.status).toBe(422);
    expect(mockGenerateRaw).toHaveBeenCalledTimes(2);
  });

  it("standard level: no quiz, medium length", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validAnalyticalJson());
    const res = await POST(makeRequest({ domain: "tech", level: "standard" }));
    expect(res.status).toBe(200);
    const prompt = mockGenerateRaw.mock.calls[0]![0] as string;
    expect(prompt).toContain("(220-280 words)");
    expect(prompt).not.toContain('"mainClaimQuiz"');
  });

  it("marks the sound-reasoning variant from the request, not the model", async () => {
    authOk();
    random.mockReturnValue(0.1);
    const sound = JSON.parse(validAnalyticalJson());
    sound.embeddedIssues = [];
    mockGenerateRaw.mockResolvedValue(JSON.stringify(sound));
    const res = await POST(makeRequest({ domain: "tech" }));
    expect(res.status).toBe(200);
    expect((await res.json()).data.isSoundReasoning).toBe(true);
  });

  it("defaults exerciseType to analytical", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validAnalyticalJson());
    const res = await POST(makeRequest({ domain: "tech", exerciseType: "bogus" }));
    expect(res.status).toBe(200);
  });
});

describe("POST /api/ai - analytical real_data", () => {
  it("returns 400 when userText is missing for real_data mode", async () => {
    authOk();
    const res = await POST(
      makeRequest({ domain: "tech", mode: "real_data", exerciseType: "analytical" }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/userText/);
  });

  it("returns 400 when userText exceeds 2000 words", async () => {
    authOk();
    const longText = Array(2001).fill("word").join(" ");
    const res = await POST(
      makeRequest({ domain: "tech", mode: "real_data", exerciseType: "analytical", userText: longText }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/too long/);
  });

  it("returns parsed exercise with original passage on success", async () => {
    authOk();
    mockGenerateRaw.mockResolvedValue(validAnalyticalJson());
    const res = await POST(
      makeRequest({
        domain: "tech",
        mode: "real_data",
        exerciseType: "analytical",
        userText: ANALYTICAL_PASSAGE,
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.passage).toBe(ANALYTICAL_PASSAGE);
  });

  it("marks a pasted text with no real issues as sound reasoning", async () => {
    authOk();
    const json = JSON.parse(validAnalyticalJson());
    mockGenerateRaw.mockResolvedValue(JSON.stringify({ ...json, embeddedIssues: [], isSoundReasoning: false }));
    const res = await POST(
      makeRequest({ domain: "tech", mode: "real_data", exerciseType: "analytical", userText: ANALYTICAL_PASSAGE }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data.embeddedIssues).toEqual([]);
    expect(data.data.isSoundReasoning).toBe(true);
  });

  it("checks segments against the pasted text, not the model's copy of it", async () => {
    authOk();
    // The model paraphrased one sentence, so that segment is not in the user's text.
    mockGenerateRaw.mockResolvedValue(
      validAnalyticalJson(ANALYTICAL_PASSAGE.replace("Everyone agrees", "Everybody agrees")).replace(
        "Everyone agrees",
        "Everybody agrees",
      ),
    );
    const res = await POST(
      makeRequest({
        domain: "tech",
        mode: "real_data",
        exerciseType: "analytical",
        userText: ANALYTICAL_PASSAGE,
      }),
    );
    expect(res.status).toBe(422);
  });
});
