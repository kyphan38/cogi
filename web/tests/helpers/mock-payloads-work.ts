export function makeMockEvaluativeAiPayload() {
  return {
    variant: "matrix",
    title: "Technology Stack Decision",
    scenario:
      "Your team needs to choose a frontend framework for a new customer-facing " +
      "application. The existing backend is in Python/FastAPI. Key constraints include " +
      "team expertise, hiring pipeline, and a 6-month deadline for the MVP.",
    axisX: { label: "Team Ramp-up Time", lowLabel: "Quick", highLabel: "Slow" },
    axisY: { label: "Long-term Scalability", lowLabel: "Limited", highLabel: "Highly Scalable" },
    options: [
      { id: "o1", title: "React + Next.js", description: "Industry standard with SSR.", intendedQuadrant: "top-left", explanation: "Fast ramp-up, proven at scale." },
      { id: "o2", title: "Svelte + SvelteKit", description: "Modern with smaller ecosystem.", intendedQuadrant: "top-right", explanation: "Scalable but fewer devs know it." },
      { id: "o3", title: "Vue + Nuxt", description: "Gentle learning curve.", intendedQuadrant: "bottom-left", explanation: "Quick start, moderate scale." },
      { id: "o4", title: "HTMX + Jinja", description: "Server-rendered with Python.", intendedQuadrant: "bottom-right", explanation: "Slow for complex UIs." },
    ],
  };
}

export function makeMockEvaluativeDealbreakerAiPayload() {
  return {
    variant: "scoring",
    title: "Vendor Contract Renewal",
    scenario:
      "Your company must choose a cloud vendor for the next 3-year contract. " +
      "Security compliance is non-negotiable for regulators, but cost and support " +
      "quality also matter to the finance and ops teams.",
    criteria: [
      {
        id: "c1",
        label: "Data Security Compliance",
        description: "Must meet SOC 2 and regional data residency requirements.",
        isDealbreaker: true,
        suggestedWeight: 5,
      },
      {
        id: "c2",
        label: "Total Cost of Ownership",
        description: "License, migration, and support cost over 3 years.",
        suggestedWeight: 3,
      },
      {
        id: "c3",
        label: "Support Quality",
        description: "Vendor SLA and historical performance.",
        suggestedWeight: 3,
      },
    ],
    options: [
      {
        id: "o1",
        title: "Amazon Cloud",
        description: "Broad service catalog, strong compliance history.",
        suggestedScores: { c1: 5, c2: 2, c3: 4 },
        explanation: "Passes compliance, but pricier and locked-in.",
      },
      {
        id: "o2",
        title: "Budget Cloud Co",
        description: "Cheap, but SOC 2 certification is still pending.",
        suggestedScores: { c1: 3, c2: 5, c3: 2 },
        explanation: "Borderline compliance, but attractive on cost.",
      },
      {
        id: "o3",
        title: "Regional Provider",
        description: "Mid-tier pricing with dedicated regional support.",
        suggestedScores: { c1: 4, c2: 3, c3: 5 },
        explanation: "Strong reliability, moderate cost, compliant.",
      },
    ],
    hiddenCriteria: [
      {
        label: "Vendor Lock-in Risk",
        description: "Migration cost and data portability if you switch again.",
      },
    ],
  };
}

export function makeMockEvaluativeUncertaintyAiPayload() {
  return {
    variant: "uncertainty",
    title: "Market Expansion Bet",
    scenario:
      "Your startup is deciding whether to enter a new international market this " +
      "quarter or wait six months to gather more data. Both paths carry real financial " +
      "risk and opportunity cost.",
    options: [
      {
        id: "o1",
        title: "Enter Market Now",
        description: "Launch immediately with the current product.",
        outcomes: [
          {
            id: "out1",
            label: "Strong adoption",
            probability: 0.4,
            payoff: 500000,
            explanation: "Early-mover advantage captures a large user base.",
          },
          {
            id: "out2",
            label: "Weak adoption",
            probability: 0.6,
            payoff: -100000,
            explanation: "Localization gaps drive users to established competitors.",
          },
        ],
      },
      {
        id: "o2",
        title: "Wait 6 Months",
        description: "Delay launch to run further localization research.",
        outcomes: [
          {
            id: "out3",
            label: "Improved product-market fit",
            probability: 0.7,
            payoff: 200000,
            explanation: "Extra research reduces launch risk considerably.",
          },
          {
            id: "out4",
            label: "Competitor claims the market",
            probability: 0.3,
            payoff: -50000,
            explanation: "A rival launches first and locks in early customers.",
          },
        ],
      },
    ],
  };
}

export function makeMockStandaloneSystemsPayload() {
  return {
    title: "Cloud Infrastructure Dependencies",
    scenario:
      "A SaaS company's infrastructure spans multiple cloud providers. " +
      "Recent latency spikes have revealed hidden dependencies between services " +
      "that the team didn't fully map during the initial architecture review.",
    nodes: [
      { id: "node_1", label: "API Gateway", description: "Routes all client requests", x: 50, y: 15 },
      { id: "node_2", label: "Auth Service", description: "Handles authentication", x: 20, y: 35 },
      { id: "node_3", label: "Data Store", description: "Primary database cluster", x: 80, y: 35 },
      { id: "node_4", label: "Cache Layer", description: "Redis for hot data", x: 20, y: 65 },
      { id: "node_5", label: "Message Queue", description: "Async job processing", x: 80, y: 65 },
      { id: "node_6", label: "CDN", description: "Edge content delivery", x: 50, y: 85 },
    ],
    intendedConnections: [
      { from: "node_1", to: "node_2", type: "increases", explanation: "Auth required for API calls." },
      { from: "node_1", to: "node_3", type: "increases", explanation: "Reads from primary store." },
      { from: "node_4", to: "node_3", type: "increases", explanation: "Cache reduces DB load." },
      { from: "node_5", to: "node_3", type: "increases", explanation: "Jobs write to DB." },
    ],
    archetype: { id: "fixes_that_fail", howItShows: "A quick fix brings the problem back." },
    shockEvent: {
      description: "The primary database cluster experiences a cascading failover during peak traffic",
      directlyAffected: ["node_3", "node_5"],
      indirectlyAffected: ["node_1", "node_4"],
      explanation: "DB failure breaks writes and cache invalidation cascades upstream.",
    },
  };
}

export function makeMockSystemsResiliencePayload() {
  return {
    title: "Regional Power Grid Resilience",
    scenario:
      "A regional utility operator relies on an aging grid where a handful of " +
      "components quietly hold everything together. Planners want to know whether " +
      "the team can spot the single points of failure before a storm proves it the hard way.",
    variantKind: "resilience",
    nodes: [
      { id: "node_1", label: "Substation", description: "Steps down transmission voltage", x: 50, y: 15 },
      { id: "node_2", label: "Control Room", description: "Coordinates grid operations", x: 20, y: 35 },
      { id: "node_3", label: "Transformer Bank", description: "Regulates local distribution", x: 80, y: 35 },
      { id: "node_4", label: "Backup Generator", description: "Emergency power reserve", x: 20, y: 65 },
      { id: "node_5", label: "Grid Sensors", description: "Monitors load and faults", x: 80, y: 65 },
      { id: "node_6", label: "Load Balancer", description: "Shifts demand across feeders", x: 50, y: 85 },
    ],
    intendedConnections: [
      { from: "node_1", to: "node_3", type: "increases", explanation: "Substation feeds the transformer bank." },
      { from: "node_2", to: "node_1", type: "increases", explanation: "Control room commands the substation." },
      { from: "node_5", to: "node_2", type: "increases", explanation: "Sensors inform control room decisions." },
      { from: "node_2", to: "node_5", type: "increases", explanation: "Control room relies on sensor feeds." },
      { from: "node_4", to: "node_3", type: "decreases", explanation: "Generator strain can overload the bank." },
      { from: "node_6", to: "node_3", type: "increases", explanation: "Load balancing needs the transformer bank." },
    ],
    criticalityGroundTruth: [
      { nodeId: "node_1", criticalityRank: 1, rationale: "Every downstream node depends on this substation." },
      { nodeId: "node_2", criticalityRank: 3, rationale: "Central coordinator, but has sensor redundancy." },
      { nodeId: "node_3", criticalityRank: 2, rationale: "Distribution hub feeding most local nodes." },
      { nodeId: "node_4", criticalityRank: 5, rationale: "Backup only, limited blast radius." },
      { nodeId: "node_5", criticalityRank: 4, rationale: "Important feedback loop, but not structural." },
      { nodeId: "node_6", criticalityRank: 6, rationale: "Leaf node with the least downstream impact." },
    ],
    archetype: { id: "fixes_that_fail", howItShows: "A quick fix brings the problem back." },
    shockEvent: {
      description: "A lightning strike takes the substation offline during peak demand",
      directlyAffected: ["node_1"],
      indirectlyAffected: ["node_2", "node_3"],
      explanation: "Losing the substation starves the transformer bank and blinds the control room.",
    },
    secondShockEvent: {
      description: "With the transformer bank already degraded, a second cold front spikes demand",
      directlyAffected: ["node_3"],
      indirectlyAffected: ["node_6"],
      explanation: "The already-strained transformer bank cascades into load-balancing failures.",
    },
  };
}

/** A small life situation; `n` ways to respond (3 at Guided, 4 otherwise). r2 is the best. */
export function makeMockGeoAnalyticalPayload(kind: "guided" | "full") {
  const s1 = "Only a neutral regional forum can keep the peace in these waters.";
  const s2 = "The plan was agreed by the region's capitals without asking fishing communities.";
  const s3 = "Because patrols increased in 2023, regional trade slowed that year.";
  const s4 = "This rivalry is identical to the Cold War between two closed blocs.";
  const t1 = "Both large powers send many ships through these sea lanes.";
  const t2 = "Several smaller states trade heavily with both large powers.";
  const issues = [
    { description: "d", type: "framing_bias", severity: "obvious", textSegment: s1, explanation: "Treats one view as the only reasonable one." },
    { description: "d", type: "missing_actor", severity: "moderate", textSegment: s2, explanation: "Fishers are affected but not heard." },
    ...(kind === "full"
      ? [
          { description: "d", type: "assumed_causation", severity: "moderate", textSegment: s3, explanation: "Sequence is not cause." },
          { description: "d", type: "analogy_misuse", severity: "subtle", textSegment: s4, explanation: "Today's economies are tied together." },
        ]
      : []),
  ];
  const passage = kind === "full" ? `${s1} ${s2}\n\n${s3} ${s4} ${t1} ${t2}` : `${s1} ${s2}\n\n${t1}`;
  return {
    title: "Rivals at sea",
    passage,
    embeddedIssues: issues,
    validPoints: kind === "full" ? [{ textSegment: t1, explanation: "Well documented." }, { textSegment: t2, explanation: "Trade data show it." }] : [{ textSegment: t1, explanation: "Well documented." }],
    hiddenPerspective: "ASEAN neutral broker framing",
    missingActors: ["Fishing communities"],
    concepts: [
      { term: "Hedging", plain: "Keeping ties with both rivals.", example: "Buying from two suppliers." },
      { term: "Chokepoint", plain: "A narrow route many ships must use.", example: "The Strait of Malacca." },
      { term: "Framing", plain: "Making one view look normal.", example: "Calling a tax 'relief'." },
    ],
    conceptChecks: [{ question: "What is hedging?", options: ["Keeping ties with both rivals", "Picking one side", "Leaving the region"], answerIndex: 0, explanation: "Small states often hedge." }],
    perspectiveOptions: ["US-aligned think tank", "ASEAN neutral broker framing", "Chinese state-media framing", "Russian security narrative"],
    actorCandidates: ["Fishing communities", "Regional capitals", "Large powers", "Shipping firms"],
    lensQuestions: [
      { lens: "realist", question: "What does a realist see?", options: ["A contest for control of sea lanes", "A chance for shared rules", "A clash of memories"], answerIndex: 0, explanation: "Power and security first." },
      { lens: "liberal", question: "What does a liberal see?", options: ["A contest for control", "Room for a rules-based forum", "Who earns from shipping"], answerIndex: 1, explanation: "Institutions can hold it together." },
      { lens: "constructivist", question: "What does a constructivist see?", options: ["Profits", "Ship counts", "How each side's story of the past shapes trust"], answerIndex: 2, explanation: "Identity and narrative." },
      { lens: "political_economy", question: "What does political economy see?", options: ["Who gains from trade routes and who pays", "National pride", "Treaty texts"], answerIndex: 0, explanation: "Follow the money." },
    ],
  };
}

/** A two-perspective geopolitics system: from B's view the shock hits node_2 and node_4 directly. */
export function makeMockGeoSystemsPayload() {
  const base = makeMockStandaloneSystemsPayload() as Record<string, unknown> & {
    nodes: { id: string }[];
    intendedConnections: unknown[];
    shockEvent: Record<string, unknown>;
  };
  return {
    ...base,
    perspectiveAName: "Country A",
    perspectiveBName: "Country B",
    intendedConnectionsB: base.intendedConnections,
    shockEventB: { directlyAffected: ["node_2", "node_4"], indirectlyAffected: ["node_1"], explanation: "B depends on other routes." },
  };
}

