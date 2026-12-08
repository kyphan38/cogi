import type { HandbookEntry } from "../content";

export const BASICS_ENTRIES: HandbookEntry[] = [
  {
    id: "practice-loop",
    title: "How an exercise works",
    href: "/reasoning",
    group: "basics",
    trains: "Every exercise has the same three steps: Setup, the work, then AI feedback.",
    benefits: [
      "You always know where you are and what comes next.",
      "Feedback compares your work with a reasoned answer, so you can see your own thinking.",
    ],
    howToPractice: [
      "Setup: choose a level and a topic, then press Generate.",
      "Learn first: read the ideas, then press \"Check yourself\". The ideas hide while you answer, so you practise remembering them. Stuck? Tap \"Show the ideas again\".",
      "Do the work. Your answers save by themselves, so you can stop and come back from Today > In progress.",
      "Do not want to finish one? Tap the small bin icon next to it in Continue (on a computer, it shows when you point at the row).",
      "Before feedback, set how sure you are. Later, compare it with your result.",
      "Finish with one takeaway line and, if you like, where you will use it this week. Memory > Past exercises keeps everything.",
    ],
    tips: [
      "Do not rush to the feedback. The thinking you do first is the practice.",
      "If a passage or story is unclear, press Regenerate for a new one.",
    ],
  },
  {
    id: "choosing",
    title: "Choosing what to practise",
    href: "/reasoning",
    group: "basics",
    trains: "Three ways to start, from Today > New exercise: type what is on your mind, pick a suggested topic, or open an exercise from the full list.",
    benefits: [
      "You never get stuck on a blank topic box.",
      "Every topic ends up in the exercise that trains it best.",
    ],
    howToPractice: [
      "Type what you want to think about: a decision, a claim, a news story, or paste a whole article. Press Start.",
      "The AI picks the mode that fits your text and opens it with your text filled in.",
      "Want a mode yourself? Press \"change\" and pick one. Then Start goes straight into it, with no AI step.",
      "A long text (120 words or more) in Analytical is analysed as it is. A shorter one becomes the base of a new passage.",
      "Strategic situations and Calibration start from a topic, not from your own text.",
      "Or pick one of the suggested topics. The first time you open the page, you get a set of 10 (5 show, press \"more\" for the rest). Press \"new set\" for others. Topics you have already practised do not come back.",
      "Under \"change\" you can also choose an area and a domain. Then press \"get topics\" for topics that fit.",
      "Tap a topic to open the exercise with it filled in. You still choose your level there.",
      "Like a topic? Tap the bookmark next to it. Saved topics show under \"Saved topics\", so you can start them later. Tap the bookmark again to remove one.",
      "At the bottom, \"All exercises\" lists every exercise in three groups: Reason well, Systems and games, People and yourself. Tap one to open it with no topic yet.",
      "On Today, \"All exercises\" under New exercise jumps straight to that list.",
      "Go back from an exercise and your text, mode and topics are still there.",
      "Left an exercise half way? Back, Forward or a reload opens it at the same step. Open the same topic again and you can choose Continue or Start over.",
      "Inside an exercise, the quick buttons (Work, Family, Negotiation...) are a shortcut for a broad area. New exercise is for a specific topic.",
      "Calibration uses a checked question bank, so it offers its own topics (Science, History, Vietnam...) without the AI.",
    ],
    tips: [
      "Not sure where to start? Leave the mode on \"Picked for you\" and the area on \"Any\".",
      "Saved topics are kept with your account, so they are on every device.",
      "Stories are made up. If your topic names a real person or company, the AI keeps to well-known facts about them and gives made-up details to made-up people.",
    ],
  },
  {
    id: "levels",
    title: "Levels: Guided, Standard, Expert",
    href: "/reasoning",
    group: "basics",
    trains: "Each exercise type has three levels. Help is removed step by step as you improve.",
    benefits: [
      "You start with enough help to succeed, so you do not get lost or bored.",
      "You can see your progress when you move up.",
    ],
    howToPractice: [
      "Pick the level on the Setup screen. Each type remembers its own level.",
      "After 3 good results in a row, the app suggests the next level. After 2 hard ones, it suggests the level below.",
      "You always decide. \"Not now\" waits until you have a new run of results.",
    ],
    tips: [
      "Moving up is not a test. Use the level where you can think, not the level that looks impressive.",
      "Geopolitics topics have their own levels. See \"Geopolitics topics\" below.",
    ],
  },
  {
    id: "feedback",
    title: "Reading the feedback",
    href: "/exercise/history",
    group: "basics",
    trains: "The answer key shows what matched and what did not. The AI explains each row.",
    benefits: [
      "Right and wrong are decided by the app's own checks, so they are reliable.",
      "Each row gives a reason, a clue and a question for next time.",
    ],
    howToPractice: [
      "Why: the reason in a few short sentences, ending with a real-life example.",
      "Clue: the words in the text that point to it, and what kind of signal they are. Learn to notice these.",
      "Next time, ask: the question to ask yourself in a new situation. This is the part to remember.",
      "Take with you: one or two lessons for the next exercise.",
      "Analytical only: press \"Go deeper\" under a row for a longer explanation. It is saved, so it opens again in Past exercises for free.",
      "In Past exercises, tap a day on the activity grid to see what you did that day: type, level, score and the main miss. Tap a row to open its review.",
    ],
    tips: [
      "For judgment calls (weights, life situations), the app says \"close\" or \"different\", never \"wrong\". The model is a reference, not the only answer.",
      "Look first at what you missed. That is where you learn the most.",
    ],
  },
];
