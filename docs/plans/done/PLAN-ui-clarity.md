# Plan: cogi UI clarity audit fixes

Tracking open plan across 4 small commits (Phases 1a, 1b, 2, 3), aligned with
`DESIGN.md`, `cogi` commits `ab1b40df` and `311dbcce`, and `noda` commit `2f25b12`.

## Author, Reviewer, and Review Notes
- Author: Gemini (Antigravity); cross-reviewer: Claude via `scripts/ai-review.sh cogi --by gemini`.
- Plan review Round 1 (Claude Opus): returned `CHANGES_REQUESTED`; every High/Medium/Low
  finding was verified against the codebase and incorporated below:
  - Verified `EvaluativeMatrixBoard` grading (`evaluative-score.ts`, `EvaluativeAnswerKey.tsx`,
    and quadrant corner labels) all treat `axisX` as horizontal and `axisY` as vertical.
    Only the two outer axis headers were swapped. UI-only fix, pinned by a unit test.
  - Verified `uncertaintyReady()` did not guard against `NaN` and `EvaluativeOutcomeInputRow`
    coerced blank input to `0`. Fixed with local string state, finite-number parsing,
    and deleting empty keys from `userPayoffs` (never storing `undefined` or `NaN`).
  - Added `revealed` lock + single-write `createSettleGuard()` on `/terms/review` so
    `Show answer` cannot double-write SRS state.
  - Verified `EvaluateStep` `Back` saves `currentStep: 1` while calling `setStep(0)`;
    no other flow has this mismatch. Fixed to `setStep(1)`.
  - `SystemsPerspectiveCompare` `buildImpactMap` returns `{}` when `shockEventB` is absent.
  - Dropped `humor`/`tricky` `Edit` button as out-of-scope new feature.
  - Introduced shared `ClarityParts.tsx` and pure helpers in `clarity-helpers.ts`.
  - Updated Handbook (`evaluative` entry) for tap-or-drag matrix placement.
  - Verified no target `.tsx` file exceeds 500 lines (`GeoMap.tsx` untouched at 490 lines).
- Plan review Round 2: `ai-plan-review.sh` returned `NOT REVIEWED` due to a Claude CLI
  output glitch (`<invoke name="Bash">` emitted as text). Do not switch reviewers.

## Preserved E2E Contracts
- `geo-lab.spec.ts`: `quiz-feedback` exact `"Here it is on the map."` when skipped;
  `strait-score` exact `"You found 2 of 4. 1 of your picks was not on the list."`;
  `strait-answer` contains `"You got it."`; `history-geo-strait` contains `"Found: China, India"`.
- `geo-timelines.spec.ts`: `decision-result` contains `"What happened: ..."`;
  `order-result` contains `"in the right place"`.
- `geopolitics-levels.spec.ts`: `geo-reveal` contains `"Right viewpoint"`,
  `"(you picked: US-aligned think tank)"`, `"You also picked 1 actor"`;
  `predict-b-result` contains `"1 of 2"`; button `"Show Country B's view"`.
- `evaluative-exercise.spec.ts`: contains `"Options - drag into a quadrant"`.
- `evaluative-dealbreaker-uncertainty.spec.ts`: contains `"Your payoff"`.
- `simulators.spec.ts`: `predict-feedback` contains `"Right."` / `"Not quite."`.
- `ideas-2026-11.spec.ts`: `track-skip` direct click (no confirm), label `"What will happen?"`.
- `humor-exercise.spec.ts`, `tricky-exercise.spec.ts`: `Answer` stays clickable and
  errors with `"Write what you would say"` when too short.
- `highlight-tag-mobile.spec.ts`: `tag-selection-hint` visible.

## Phases

### Phase 1a: Shared Primitives and Real Bugs (done, `6a79af9e`)
- `components/shared/ClarityParts.tsx` (`MinCounter`, `VerdictLine`, `YoursLine`).
- `lib/exercise/clarity-helpers.ts` + `clarity-helpers.test.ts`.
- `EvaluativeMatrixBoard.tsx` (fix swapped X/Y headers, add tap/keyboard placement,
  type tokens) + `handbook/entries/exercises.ts` sync.
- `SystemsFlowCanvas.tsx` (`canvasClassName`) + `SystemsPerspectiveCompare.tsx`
  (height fix + per-perspective `buildImpactMap`).
- `EvaluateStep.tsx` + `EvaluativeOutcomeInputRow.tsx` + `useEvaluativeWork.ts`
  (live slider values, dealbreaker label, matrix count, probability sum, finite payoff
  handling deleting empty keys, `Back` `setStep(1)`).
- `app/(main)/terms/review/page.tsx` (`loadError` + Retry, `Show answer` with
  single-write SRS guard, visible prompt, dimmed/struck wrong pick, `text-lead` verdict).
- `app/global-error.tsx` (`hover:bg-muted` on `Home` link).

### Phase 1b: High-Priority Counters, Interactions, and Inverted Hierarchies (done, `115993f1`)
- `CriteriaStep.tsx`, `EvaluativeStakeholderMappingCard.tsx`.
- 10-char counters in `quick/page.tsx`, `NewExercise.tsx`, `NewExerciseSheet.tsx`.
- `GeoPerspectiveStep.tsx`, `LearnFirst.tsx`, `reframe/steps/WorkStep.tsx`,
  `judgment/steps/WorkStep.tsx`, `humor`/`tricky` `WorkStep.tsx`.
- `NextUp.tsx` (`skip` -> `skip step`).
- `HighlightTag.tsx` (`free`-mode hint + clickable `tag-selection-hint` button).
- `CloseTheStrait.tsx` (fix `<X />` on right route, dividers, `text-lead`, counts).
- `StrategyAnswerKey.tsx`, `SystemsAnswerKey.tsx`, `ReframeAnswerKey.tsx`,
  `reframe/shared.tsx` + `reframe-views.tsx`, `AIPerspective.tsx`, `HistoryPerspectiveBody.tsx`.

### Phase 2: Medium Exercise Flows and Remaining Answer Keys (done, `ae0ca54a`)
- `humor`/`judgment`/`reframe`/`tricky` `SetupStep.tsx` (40-char counter).
- `judgment/shared.tsx` (`ChoiceButtons`), `humor`/`judgment`/`tricky` `WorkStep.tsx`.
- `strategy/steps/WorkStep.tsx`, `judgment/steps/WorkStep.tsx`,
  `reframe/steps/WorkStep.tsx`, `reframe-views.tsx`, `calibration/steps/WorkStep.tsx`.
- `SystemsLookAheadForm.tsx`, `CriticalityStep.tsx`, `DecomposeStep.tsx`,
  `CascadeStep.tsx`, `GeoGuessStep.tsx`.
- `CalibrationAnswerKey.tsx`, `EvaluativeAnswerKey.tsx`, `HumorAnswerKey.tsx`,
  `TrickyAnswerKey.tsx`, `JudgmentAnswerKey.tsx`, `PayoffMatrix.tsx`.
- Low polish: `EvaluativeWeightAlignment.tsx`, `SystemsFlowCanvas.tsx` (`Cancel` + maxEdges),
  `GuidedWalkthrough.tsx`, `AnalyticalAnswerKey.tsx`, `HighlightStep.tsx`,
  `analytical`/`systems` `SetupStep.tsx` (3,000-char counter).

### Phase 3: Labs, History, App Pages, and Shared Polish (done)
- `quick/page.tsx` + `QuickReview.tsx`, `TimelineGame.tsx` (`RankList` `readOnly`),
  `GeoCasePanel.tsx` + `ActorCards.tsx`, `GeoLabHistoryCard.tsx`, `MapQuiz.tsx`,
  `PredictQuestion.tsx`, `BriefView.tsx`, `RedoPanel.tsx`.
- `forecasts/page.tsx`, `settings/page.tsx`, `terms/page.tsx`.
- `toast.tsx`, `DomainInput.tsx`, `ConfidenceSlider.tsx`, `PracticeFinishCard.tsx`,
  `HistoryActivityHeatmap.tsx`, `RecapBody.tsx`, `NewExercise.tsx`,
  `NewExerciseSheet.tsx`, `geo/page.tsx`, `tracks/page.tsx`.
- Move this file to `docs/plans/done/` in the Phase 3 commit.
