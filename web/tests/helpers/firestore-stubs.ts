import { type Page, type Route } from "@playwright/test";
import { makeMockAnalyticalAiPayload } from "./layout-fixtures-data";
import {
  makeMockEvaluativeAiPayload,
  makeMockEvaluativeDealbreakerAiPayload,
  makeMockEvaluativeUncertaintyAiPayload,
  makeMockGeoAnalyticalPayload,
  makeMockGeoSystemsPayload,
  makeMockStandaloneSystemsPayload,
  makeMockSystemsResiliencePayload,
} from "./mock-payloads-work";
import {
  makeMockGeoStrategyPayload,
  makeMockHumorPayload,
  makeMockJudgmentPayload,
  makeMockReframePayload,
  makeMockStrategyPayload,
  makeMockTrickyPayload,
} from "./mock-payloads-short";

/**
 * Stub AI and backend API endpoints so pages render without a live server.
 */
export async function stubFirestoreReads(page: Page): Promise<void> {
  await page.route("**/api/ai", async (route: Route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse((await route.request().postData()) ?? "{}") as Record<string, unknown>;
    } catch {
      // use defaults
    }
    const domain = typeof body.domain === "string" ? body.domain : "Testing";
    const exerciseType = body.exerciseType as string | undefined;
    const evaluativeTaskType = body.evaluativeTaskType as string | undefined;

    let data: unknown;
    switch (exerciseType) {
      case "evaluative":
        data =
          evaluativeTaskType === "dealbreaker"
            ? makeMockEvaluativeDealbreakerAiPayload()
            : evaluativeTaskType === "uncertainty"
              ? makeMockEvaluativeUncertaintyAiPayload()
              : makeMockEvaluativeAiPayload();
        break;
      case "systems": {
        const systemsTaskType = body.systemsTaskType as string | undefined;
        data =
          systemsTaskType === "resilience"
            ? makeMockSystemsResiliencePayload()
            : /strategic competition/i.test(domain)
              ? makeMockGeoSystemsPayload()
              : makeMockStandaloneSystemsPayload();
        break;
      }
      case "strategy":
        data =
          typeof body.geoCaseId === "string"
            ? makeMockGeoStrategyPayload()
            : makeMockStrategyPayload(body.level === "expert");
        break;
      case "judgment":
        data = makeMockJudgmentPayload(body.level === "guided" ? 3 : 4);
        break;
      case "tricky":
        data = makeMockTrickyPayload(body.level === "expert" ? 3 : 2);
        break;
      case "humor":
        data = makeMockHumorPayload(body.level === "expert" ? 4 : 3, body.level !== "guided");
        break;
      case "reframe":
        if (typeof body.customScenario === "string" && /hopeless|give up on everything/i.test(body.customScenario)) {
          // The server's support reply (the model flagged the situation).
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: false, safety: "concern", error: "This needs more than an exercise" }),
          });
          return;
        }
        data = makeMockReframePayload(body.level === "guided" ? "guided" : body.level === "expert" ? "expert" : "standard");
        break;
      default:
        data = /strategic competition/i.test(domain)
          ? makeMockGeoAnalyticalPayload(body.level === "guided" ? "guided" : "full")
          : makeMockAnalyticalAiPayload(domain);
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data }),
    });
  });

  await page.route("**/api/ai/recommend-mode", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        recommendations: [
          { mode: "reframe", reason: "Mock reason: practise spotting traps in this topic." },
          { mode: "judgment", reason: "Mock reason: handle the people side." },
          { mode: "evaluative", reason: "Mock reason: weigh the options." },
          { mode: "analytical", reason: "Mock reason: not shown, ranked fourth." },
        ],
      }),
    });
  });

  await page.route("**/api/ai/deep-dive", async (route: Route) => {
    let ref = "";
    try {
      ref = (JSON.parse(route.request().postData() ?? "{}") as { ref?: string }).ref ?? "";
    } catch {
      // keep empty
    }
    const isDecoy = ref.startsWith("decoy_");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        deepDive: {
          core: isDecoy ? "Mock core: it sounds bold at first." : "Mock core: it hides the middle options.",
          examples: ["Mock case one.", "Mock case two."],
          fairer: "Mock fairer sentence.",
        },
      }),
    });
  });

  await page.route("**/api/ai/topic-ideas", async (route: Route) => {
    let body: { mode?: string; domain?: string; exclude?: string[] } = {};
    try {
      body = JSON.parse(route.request().postData() ?? "{}");
    } catch {
      // defaults
    }
    const modes = ["judgment", "evaluative", "strategy", "systems", "analytical", "reframe"];
    // Different titles each call: the exclude list grows with the list on screen.
    const round = (body.exclude ?? []).filter((t) => t.startsWith("Mock topic")).length > 0 ? 2 : 1;
    const ideas = Array.from({ length: 10 }, (_, i) => {
      const mode = body.mode && body.mode !== "all" ? body.mode : modes[i % modes.length]!;
      return { title: `Mock topic ${round}.${i + 1} about a real situation`, mode, groupId: "life-personal", domain: body.domain ?? "Family" };
    });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, ideas }) });
  });

  await page.route("**/api/ai/geo-strait", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        explanation: {
          summary: "Mock note: you found most of the main users.",
          points: ["Mock point one about who depends on it.", "Mock point two about the way around."],
        },
      }),
    });
  });

  await page.route("**/api/ai/perspective", async (route: Route) => {
    let kind: unknown;
    try {
      kind = (JSON.parse(route.request().postData() ?? "{}") as { kind?: unknown }).kind;
    } catch {
      // treat as analytical
    }
    if (kind === undefined || kind === "analytical") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          text: "Mock coaching.",
          structured: {
            perspectiveFormat: "analytical_v3",
            title: "Structural reasoning passage",
            items: [
              {
                ref: "issue_1",
                why: "Mock why: the passage offers only two options.",
                clue: "Mock clue: \"binary choice\".",
                nextTimeAsk: "Are other options left out?",
                subtypeName: "False dilemma",
              },
            ],
            takeaways: [],
            // One card per issue type; the answer key shows the ones code picks.
            trapCards: ["logical_fallacy", "hidden_assumption", "weak_evidence", "bias", "framing_bias", "missing_actor", "assumed_causation", "analogy_misuse"].map((trap) => ({
              trap,
              othersSay: `Mock card (${trap}): we must pick plan A or fail.`,
              youCouldSay: "Mock reply: are there other options we have not looked at?",
              elsewhere: { area: "Money", thought: "Mock: either I save it all or I am bad with money.", balanced: "Mock: I can save some and still spend a little." },
            })),
          },
        }),
      });
      return;
    }
    if (kind === "strategy") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          text: "Mock strategy coaching.",
          structured: {
            perspectiveFormat: "coaching_v3",
            title: "Food truck price war",
            items: [{ ref: "prediction", why: "Mock why: cutting is each side's best reply.", clue: "steal the crowd", nextTimeAsk: "What is my best reply to each choice?" }],
            takeaways: [],
            trapCards: ["best_reply", "equilibrium", "dominant_choice", "better_for_both", "two_equilibria"].map((trap) => ({
              trap,
              othersSay: `Mock card (${trap}): if they cut prices, we have to cut too.`,
              youCouldSay: "Mock reply: maybe. What would they do if we kept our price?",
              elsewhere: { area: "Neighbours", thought: "Mock: I'll build a higher fence because they did.", balanced: "Mock: we could agree on one height." },
            })),
            metaNote: "Mock note on your reason.",
          },
        }),
      });
      return;
    }
    if (kind === "calibration") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          text: "Mock calibration coaching.",
          structured: {
            perspectiveFormat: "coaching_v3",
            title: "How sure are you?",
            items: [{ ref: "pattern", why: "Mock why: in this set you were a little overconfident.", clue: "90% sure", nextTimeAsk: "Would I bet on this?" }],
            takeaways: [],
            trapCards: ["overconfidence", "wide_ranges", "underconfidence", "base_rates", "keep_score"].map((trap) => ({
              trap,
              othersSay: `Mock card (${trap}): this will take two weeks, I'm certain.`,
              youCouldSay: "Mock reply: could be. What happened the last time it took longer?",
              elsewhere: { area: "Travel", thought: "Mock: the drive is one hour, no need to leave early.", balanced: "Mock: it is usually one hour, up to two with traffic." },
            })),
          },
        }),
      });
      return;
    }
    if (kind === "reframe") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          text: "Mock reframe coaching.",
          structured: {
            perspectiveFormat: "coaching_v3",
            title: "A comment in the meeting",
            items: [{ ref: "thought_t2", why: "Mock why: one comment does not end a job.", clue: "I will lose my job", nextTimeAsk: "What is the most likely result?" }],
            takeaways: [],
            trapCards: [
              {
                trap: "catastrophizing",
                othersSay: "Mock: if I fail this test, my whole future is gone.",
                youCouldSay: "Mock: that sounds scary. What is most likely to happen?",
                elsewhere: { area: "Health", thought: "Mock: this headache must be something terrible.", balanced: "Mock: most headaches pass; I can see a doctor if it stays." },
              },
              {
                trap: "mind_reading",
                othersSay: "Mock: my sister is quiet, she must be angry with me.",
                youCouldSay: "Mock: that is hard. What did she actually say?",
                elsewhere: { area: "Friends", thought: "Mock: they did not invite me, they don't like me.", balanced: "Mock: I was not invited this time; I can ask why." },
              },
            ],
          },
        }),
      });
      return;
    }
    if (kind === "humor") {
      const sent = JSON.parse(route.request().postData() ?? "{}") as { exercise?: { rounds?: unknown[] } };
      const rounds = sent.exercise?.rounds?.length ?? 3;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          result: {
            mode: "write",
            score: 0.75,
            overall: "Mock overall: kind and short; add a small twist more often.",
            rounds: Array.from({ length: rounds }, (_, i) => ({
              picked: null,
              quality: null,
              steps: { kind: true, fits: true, short: true, twist: i === 0 },
              strong: "Mock strong: you laughed at yourself, not at them.",
              missing: i === 0 ? "" : "Mock missing: make it a bit bigger.",
              better: "Mock better: Ten minutes of setup, two minutes of slides. Classic me.",
            })),
          },
        }),
      });
      return;
    }
    if (kind === "tricky") {
      const sent = JSON.parse(route.request().postData() ?? "{}") as { exercise?: { rounds?: unknown[] } };
      const rounds = sent.exercise?.rounds?.length ?? 2;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          result: {
            mode: "write",
            score: 0.75,
            overall: "Mock overall: you stay fair; hand the decision back more often.",
            rounds: Array.from({ length: rounds }, (_, i) => ({
              picked: null,
              quality: null,
              steps: { criteria: true, view: true, fair: true, handBack: i === 0 },
              strong: "Mock strong: you asked what the task needs.",
              missing: i === 0 ? "" : "Mock missing: leave the final call with your manager.",
              better: "Mock better: If speed matters most, I lean to A. Your call in the end.",
            })),
          },
        }),
      });
      return;
    }
    if (kind === "judgment") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          text: "Mock judgment coaching.",
          structured: {
            perspectiveFormat: "coaching_v3",
            title: "Mock situation",
            items: [{ ref: "response_r2", why: "Mock why: a private talk saves face.", clue: "in front of everyone", nextTimeAsk: "Where should this talk happen?" }],
            takeaways: [],
            metaNote: "Mock note on your reason.",
            trapCards: ["think", "people", "steady"].map((trap) => ({
              trap,
              othersSay: `Mock card (${trap}): my brother yelled at me, so I will never call him again.`,
              youCouldSay: "Mock reply: that hurt. What do you think was going on for him?",
              elsewhere: { area: "Family", thought: "Mock: I argue back at once.", balanced: "Mock: I ask how they feel first." },
            })),
          },
        }),
      });
      return;
    }
    if (kind === "systems" || (typeof kind === "string" && kind.startsWith("evaluative"))) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          text: "Mock systems coaching.",
          structured: {
            perspectiveFormat: "coaching_v3",
            title: "Mock exercise",
            items: [],
            // Systems and Evaluative end with idea cards instead of takeaways.
            takeaways: [],
            ...(kind === "systems" || (typeof kind === "string" && kind.startsWith("evaluative"))
              ? {
                  trapCards: [
                    "ripple_effects", "hidden_dependencies", "trade_offs", "risks", "feedback_loops", "single_points_of_failure",
                    "two_criteria", "weighing", "hidden_criteria", "dealbreakers", "expected_value", "stakeholders",
                  ].map((trap) => ({
                    trap,
                    othersSay: `Mock card (${trap}): if we cut the budget, only this team is hit.`,
                    youCouldSay: "Mock reply: makes sense. Who depends on that team's work?",
                    elsewhere: { area: "Family", thought: "Mock: we skip the car service, it saves money.", balanced: "Mock: a later repair may cost more." },
                  })),
                }
              : {}),
            ...(kind === "evaluative-scoring" ? { metaNote: "Mock note on your criteria." } : {}),
          },
        }),
      });
      return;
    }
    const structured = {
      perspectiveFormat: "clarity_v2",
      title: "Mock exercise",
      suitableFor: "Suitable for integration testers validating perspective UI",
      highlightCritiques: [
        {
          id: "hc_1",
          userTextSnippet: "sample user text",
          critique: "You wrote that 'sample user text'. However, the mock flags a structural gap.",
          remediationAlternative: "A stronger alternative would stress-test assumptions explicitly.",
        },
      ],
      openQuestions: ["What would you validate next?"],
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        text: "### Suitable for integration testers\n\nMock perspective.",
        structured,
      }),
    });
  });

}

/** @deprecated Use stubFirestoreReads - POST /api/ai is stubbed there. */
export async function stubAnalyticalAi(page: Page): Promise<void> {
  await stubFirestoreReads(page);
}
