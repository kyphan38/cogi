export function makeMockJudgmentPayload(n: 3 | 4) {
  const responses = [
    { id: "r1", text: "Argue back in the meeting.", expertRank: n, why: "Public and defensive." },
    { id: "r2", text: "Talk to the manager in private after the meeting.", expertRank: 1, why: "Saves face and fixes the record." },
    { id: "r3", text: "Say nothing and fix it quietly.", expertRank: 2, why: "Calm, but the cause stays hidden." },
    { id: "r4", text: "Complain to coworkers.", expertRank: 3, why: "Spreads blame." },
  ].slice(0, n);
  return {
    title: "Criticized in a meeting",
    scenario: "Your manager calls your report careless in front of everyone. One number came from another team.",
    concepts: [
      { term: "Saving face", plain: "Keeping respect in front of others.", example: "Correct a relative in private." },
      { term: "Circle of control", plain: "Focus on what you can change.", example: "You cannot stop rain, but you can bring an umbrella." },
      { term: "Cooling off", plain: "Wait until feelings calm down.", example: "Reply to an angry message tomorrow." },
    ],
    conceptChecks: [
      { question: "Why talk in private?", options: ["To win", "To keep respect on both sides", "To avoid work"], answerIndex: 1, explanation: "Private talks let both sides keep face." },
    ],
    lensQuestions: [
      { lens: "think", question: "What is the real problem?", options: ["The wrong number", "The manager", "The team"], answerIndex: 0, explanation: "Fix the number and its source." },
      { lens: "people", question: "What might the manager feel?", options: ["Bored", "Stressed about the report", "Happy"], answerIndex: 1, explanation: "Stress, not malice." },
      { lens: "steady", question: "What can you control?", options: ["Your next step", "The past", "Others' opinions"], answerIndex: 0, explanation: "Focus on what you do next." },
    ],
    responses,
  };
}

/** A food-truck price war (prisoner's dilemma): equilibrium a2|b2 (both cut). Expert adds a third choice. */
export function makeMockStrategyPayload(expert: boolean) {
  const optionsA = [
    { id: "a1", label: "Keep price" },
    { id: "a2", label: "Cut price" },
    ...(expert ? [{ id: "a3", label: "Add a free drink" }] : []),
  ];
  const cells = [
    { a: "a1", b: "b1", payoffA: 7, payoffB: 7, story: "Both keep prices and share good profits." },
    { a: "a1", b: "b2", payoffA: 1, payoffB: 10, story: "Burrito Bar cuts and steals the crowd." },
    { a: "a2", b: "b1", payoffA: 10, payoffB: 1, story: "Taco Town cuts and steals the crowd." },
    { a: "a2", b: "b2", payoffA: 3, payoffB: 3, story: "Both cut and barely profit." },
    ...(expert
      ? [
          { a: "a3", b: "b1", payoffA: 6, payoffB: 4, story: "A free drink wins some customers from a steady rival." },
          { a: "a3", b: "b2", payoffA: 2, payoffB: 6, story: "The free drink cannot beat a price cut." },
        ]
      : []),
  ];
  return {
    title: "Food truck price war",
    scenario: "Taco Town and Burrito Bar park side by side and set prices each morning without talking.",
    concepts: [
      { term: "Best reply", plain: "Your best choice given what the other side does.", example: "Bring an umbrella if rain is coming." },
      { term: "Nash equilibrium", plain: "An outcome where nobody wants to change alone.", example: "Everyone drives on the same side of the road." },
      { term: "Dominant strategy", plain: "A choice that is best whatever others do.", example: "Studying helps whatever the exam is." },
    ],
    conceptChecks: [
      { question: "What is a best reply?", options: ["Your best choice given the other's choice", "The fairest choice", "The first choice"], answerIndex: 0, explanation: "It depends on what the other side does." },
    ],
    players: [
      { id: "A", name: "Taco Town", goal: "the most profit" },
      { id: "B", name: "Burrito Bar", goal: "the most profit" },
    ],
    optionsA,
    optionsB: [
      { id: "b1", label: "Keep price" },
      { id: "b2", label: "Cut price" },
    ],
    cells,
    gameType: "prisoners_dilemma",
    insight: "Each side's best reply leads both to a worse outcome.",
  };
}

/**
 * A geopolitical game (PLAN-geopolitics.md G3): a made-up game of chicken. Equilibria:
 * Outcome 2 (Norland firm, Estova backs down) and Outcome 3 (the reverse).
 */
export function makeMockGeoStrategyPayload() {
  const base = makeMockStrategyPayload(false);
  return {
    ...base,
    title: "Rockets on the island",
    scenario: "Suppose Norland finds that Estova has placed rockets on an island near Norland's coast. Both must choose at once.",
    players: [
      { id: "A", name: "Norland", goal: "get the rockets removed without a war" },
      { id: "B", name: "Estova", goal: "keep its rockets without a war" },
    ],
    optionsA: [
      { id: "a1", label: "Keep up the blockade" },
      { id: "a2", label: "Ease off" },
    ],
    optionsB: [
      { id: "b1", label: "Keep the rockets" },
      { id: "b2", label: "Remove the rockets" },
    ],
    cells: [
      { a: "a1", b: "b1", payoffA: 0, payoffB: 0, story: "Neither backs down and war breaks out." },
      { a: "a1", b: "b2", payoffA: 9, payoffB: 2, story: "Estova removes the rockets and looks weak." },
      { a: "a2", b: "b1", payoffA: 2, payoffB: 9, story: "Norland eases off and the rockets stay." },
      { a: "a2", b: "b2", payoffA: 6, payoffB: 6, story: "Both step back and talk." },
    ],
    gameType: "chicken",
    insight: "When neither side backs down, both lose the most.",
  };
}

/**
 * A Reframe exercise. Guided: 4 thoughts (t4 realistic); Standard and Expert: 6
 * thoughts (t4 and t6 realistic). t2 (catastrophizing) is the one to rewrite.
 */
export function makeMockReframePayload(level: "guided" | "standard" | "expert") {
  const thoughts = [
    { id: "t1", text: "She thinks I am useless.", trap: "mind_reading", alsoAccepted: [], why: "It guesses her thoughts." },
    { id: "t2", text: "I will lose my job over this.", trap: "catastrophizing", alsoAccepted: ["fortune_telling"], why: "It jumps to the worst result." },
    { id: "t3", text: "I should never make mistakes.", trap: "should_statements", alsoAccepted: ["all_or_nothing"], why: "A rigid rule nobody can meet." },
    { id: "t4", text: "One number in my report was wrong, and I need to fix it today.", trap: "realistic", alsoAccepted: [], why: "Specific and fair, even if unpleasant." },
    ...(level === "guided"
      ? []
      : [
          { id: "t5", text: "I always mess things up.", trap: "overgeneralizing", alsoAccepted: ["labeling"], why: "One event becomes always." },
          { id: "t6", text: "My manager was stressed about the deadline too.", trap: "realistic", alsoAccepted: [], why: "A fact that explains her tone." },
        ]),
  ];
  return {
    safety: "ok",
    title: "A comment in the meeting",
    scenario: "In a team meeting, Minh's manager points out a wrong number in his report. Minh's face goes hot.",
    concepts: [
      { term: "Catastrophizing", plain: "Jumping to the worst possible result.", example: "\"One late bus and my whole day is ruined.\"" },
      { term: "Mind reading", plain: "Guessing what others think without asking.", example: "\"He did not smile, so he hates my idea.\"" },
      { term: "Realistic thought", plain: "A fair thought based on facts, even if unpleasant.", example: "\"I was late, and I will apologise.\"" },
    ],
    conceptChecks: [
      { question: "Which thought is realistic?", options: ["Everyone hates me", "I missed the deadline by a day", "Nothing ever works"], answerIndex: 1, explanation: "It states a fact, in proportion." },
    ],
    thoughts,
    rewrite: {
      thoughtId: "t2",
      question: "Which is the most balanced way to think about it?",
      options: [
        "It does not matter at all; everything is fine.",
        "One wrong number is a real mistake, but people rarely lose a job over one. I can fix it today.",
        "I am the worst person on this team.",
      ],
      answerIndex: 1,
      explanation: "It keeps the real mistake and drops the worst-case jump.",
      balancedExample: "I made a real mistake, and I can fix it today; one error rarely costs a job.",
    },
  };
}

/**
 * A geopolitics brief (PLAN-geopolitics.md G1). "guided": framing bias + missing actor
 * and 1 trap; "full": all four issue types and 2 traps. Hidden view: ASEAN neutral broker.
 */
export function makeMockTrickyPayload(rounds: 2 | 3) {
  const questions = [
    "Between Minh and Lan, who would you pick for the new project?",
    "I hear you, but if you had to pick one right now?",
    "Others already told me who they prefer. So, who?",
  ];
  return {
    safety: "ok",
    title: "Pick one of two colleagues",
    setting: "Your manager calls you into a small room after the weekly meeting. They need one person for a new project.",
    asker: "Your manager",
    concepts: [
      { term: "False choice", plain: "A question that hides other good answers.", example: "Tea or coffee? Maybe water." },
      { term: "Criteria first", plain: "Say what the job needs before you name a person.", example: "Speed or care?" },
      { term: "Decision owner", plain: "The person whose call it is.", example: "Your manager picks the team." },
    ],
    conceptChecks: [
      {
        question: "What does criteria first mean?",
        options: ["Name what the work needs first", "Name your favourite first", "Never answer"],
        answerIndex: 0,
        explanation: "Criteria keep the choice about the work.",
      },
    ],
    rounds: questions.slice(0, rounds).map((question, i) => ({
      question,
      trap: i === 0 ? "Forced choice" : "Closing the exit",
      trapWhy: "Any name can hurt the other person.",
      options: [
        { text: `Mock poor ${i + 1}: I really can't answer that.`, quality: "poor", why: "A flat dodge looks weak." },
        { text: `Mock best ${i + 1}: It depends on what the project needs. For speed, Minh; for client work, Lan. Your call.`, quality: "best", why: "Criteria, a fair view, and the call stays with the manager." },
        { text: `Mock ok ${i + 1}: Minh, because he is faster.`, quality: "ok", why: "A clear view, but nothing fair about Lan." },
      ],
    })),
  };
}

export function makeMockHumorPayload(rounds: 3 | 4, withSerious: boolean) {
  const moments = [
    "You join the video call and your camera shows the ceiling. Your manager says: \"Nice view.\"",
    "Your friend looks at your new haircut and says: \"Did you lose a bet?\"",
    "A colleague says quietly: \"My father is in hospital, I may be slow this week.\"",
    "Your joke in the meeting gets total silence.",
  ];
  return {
    safety: "ok",
    title: "Camera on the ceiling",
    setting: "It is Monday morning. Your team is on a video call and everyone is a bit tired.",
    concepts: [
      { term: "Laugh at yourself", plain: "Make the small mistake the joke, gently.", example: "My camera wanted a break too." },
      { term: "Agree and exaggerate", plain: "Accept the tease and make it bigger.", example: "Yes, and I lost two bets." },
      { term: "Callback", plain: "Link back to something said before.", example: "At least the ceiling is ready." },
    ],
    conceptChecks: [
      {
        question: "What is the safest kind of joke?",
        options: ["Laughing at yourself", "Laughing at a colleague", "Laughing at a boss"],
        answerIndex: 0,
        explanation: "Nobody gets hurt.",
      },
    ],
    rounds: moments.slice(0, rounds).map((moment, i) => {
      const serious = withSerious && i === 2;
      return {
        moment,
        serious,
        trap: serious ? "Joking at the wrong time" : "Over-explaining",
        trapWhy: serious ? "Wanting to lighten the mood can feel cold." : "A long excuse makes the moment heavier.",
        options: [
          { text: `Mock poor ${i + 1}: Sorry, my laptop is old, the stand broke, and...`, quality: "poor", why: "Too long and defensive." },
          { text: `Mock best ${i + 1}: The ceiling has been asking for more screen time.`, quality: "best", why: "Short, kind, and a light twist." },
          { text: `Mock ok ${i + 1}: Oops, one second.`, quality: "ok", why: "Safe, but flat." },
        ],
      };
    }),
  };
}
