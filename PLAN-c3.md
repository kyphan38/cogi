# PLAN-c3: split cogi files over 500 lines

Status: done 2026-12-08 (approved by owner the same day). Not pushed, not merged.
Branch: `refactor/c3-split-files` in worktree `~/ws/app/.worktrees/cogi` (upstream set to
`origin/main` locally, so `changed.ts` counts the new commits). Never push, never merge.

## Goal

Every source file in `cogi/web` is under about 500 lines, so `ws check cogi` stays green
when features are added later. Nothing the user sees changes.

## Fixed (do not change)

- Behaviour, API request and response shapes, HTTP status codes, error texts.
- Session persistence: `aiJobs` keys (`create_<type>`, `perspective_<id>`, `criteria_<id>`),
  local draft keys (`setup_<type>`, `feedback_<id>`), Firestore row fields.
- UI: JSX, class names, copy, every `data-testid`.
- `export const maxDuration` stays in each `route.ts` (Next reads it there).
- Existing import paths keep working: a moved module leaves a re-export at its old path
  when other files import from it (`validators/systems.ts`, `tests/helpers/auth-setup.ts`).
- Tests: no test removed or weakened. Unit tests may only change their import path.
- Move code, do not rewrite it. The only allowed new code is: one shared helper where
  the same block is copied 2+ times today (named below), and re-export lines.
- New files under about 400 lines.
- Never touch or stage `cogi/prompt.txt`. Stage exact paths only.

## Baseline (main 4e836579, recorded 2026-12-08)

The fingerprint commands TESTIDS and KEYS (same in Baseline and Acceptance; `sort -u` so moving a key
into a shared file does not change the hash, but a new or misspelled key does):

From `~/ws/app/.worktrees/cogi`:

```
git grep --untracked -hoE "data-testid[\"']?\s*[=:]\s*[^ >,]*" -- web/src | sort -u | md5
git grep --untracked -hoE '(create|perspective|criteria|setup|feedback)_[a-zA-Z${}.]+' -- web/src ':!*.test.ts' | sort -u | md5
```

Baseline: TESTIDS 299 unique, `f7fd06bdcc393504781ca48cb07fd55c`;
KEYS 26 unique, `db66a697bb846485c38f7da4caff59d2`.

- `npm run check`: exit 0; unit 129 files, 1016 tests passed.
- Playwright: 256 tests in 31 files (`npx playwright test --list`); pass count: see
  "Baseline E2E" at the end (filled when the run ends).
- `TESTIDS` and `KEYS` fingerprints (commands above) saved before the first change; must
  be equal after each step. A step that changes the key set on purpose lists it in its spec.

Files over 500 lines (wc -l):

| File | Lines |
|---|---|
| tests/helpers/auth-setup.ts | 1030 |
| src/app/api/ai/perspective/route.ts | 992 |
| src/components/exercises/evaluative/useEvaluativeFlow.tsx | 926 |
| src/components/exercises/systems/useSystemsFlow.tsx | 787 |
| src/lib/handbook/content.ts | 783 |
| src/components/exercises/analytical/useAnalyticalFlow.tsx | 769 |
| src/app/api/ai/route.ts | 678 |
| src/components/exercises/reframe/useReframeFlow.tsx | 668 |
| src/lib/exercise/exercise-domain-catalog.ts | 655 |
| src/components/exercises/HighlightTag.tsx | 614 |
| src/app/api/ai/route.test.ts | 584 (not in the task list; found here) |
| src/lib/ai/validators/systems.ts | 566 |
| src/app/globals.css | 533 |

## C3a: server AI routes and validators

### A0. Lock in today's route behaviour first (tests only, own commit)

Playwright stubs every `/api/ai*` call (`page.route("**/api/ai...")`), so E2E never runs
the two route files. Unit route tests are the only proof for A1 and A2, and today they
miss branches:

- `perspective/route.test.ts` covers common, analytical, systems, evaluative-matrix
  (+ one scoring case), and the reframe/judgment safety reply. Add one success case and
  one timeout case (504, "Exercise generation timed out. Please try again.") for:
  strategy, calibration, reframe, judgment, tricky, humor, evaluative-scoring,
  evaluative-uncertainty; one 400 case each where the branch has one.
- The two copied catch bodies differ (see A1). For one branch of each variant add:
  an error "Request time out" (variant R -> 504, variant I -> 500 with that message),
  an error "TIMEOUT" (R -> 504, I -> 500), and a plain error (500 with its message).
  This catches a branch wired to the wrong helper after A1.
- `route.test.ts` covers common, evaluative, systems, analytical (generated, real_data),
  errors, own-situation safety. Add one success case for strategy, reframe, tricky,
  humor, judgment, and one case with two invalid inputs at once (no domain and
  `custom_scenario` without text) to lock which 400 fires first.

New tests go in new files (`perspective/route-kinds.test.ts`, `route-types.test.ts`, each
under 400 lines; split by kind if longer) so the old test files do not grow. They must pass on today's code before any move.

### A1. `api/ai/perspective/route.ts` (992) -> dispatcher + per-kind handlers

Today: `POST` (auth, body, job tracking) then `handlePerspective(b, languageAppendix)`,
one long `if (b.kind ...)` chain with 10 branches. The branches only read `b`,
`languageAppendix` and module-level imports (no uid, job id or signal), so the handler
signature below loses nothing. Two `catch` bodies are copied (checked by md5):
variant R (timeout test `/time(d)? ?out/i`) 6 times, variant I (timeout test
`includes("timed out") || includes("timeout")`) 4 times + once at the end. The two tests
are not the same (case, "time out"), so both stay, each as one helper, byte-exact.

New private folder `src/app/api/ai/perspective/_handlers/` (Next ignores `_` folders for
routing; HTTP handlers stay next to their route, `src/lib/` stays free of `NextResponse`):

| File | Content |
|---|---|
| `coaching.ts` | `coachingRaw`, `generateCoaching`, `safetyConcernResponse`, and two helpers made from the copied catch bodies, byte-exact: `coachingErrorResponse(e)` (variant R) and `generationErrorResponse(e)` (variant I) |
| `handle-strategy.ts`, `handle-calibration.ts`, `handle-reframe.ts`, `handle-judgment.ts` | one branch each, moved as is |
| `handle-tricky-humor.ts` | tricky + humor branches (short, same shape) |
| `handle-evaluative.ts` | matrix, scoring, uncertainty + `evaluativeCards`, `evaluativeRefHeading` |
| `handle-systems.ts` | systems branch + `parseLookAhead`, `parseArchetype` |
| `handle-analytical.ts` | the final analytical branch |

Each handler: `(b: Record<string, unknown>, languageAppendix: string | undefined) => Promise<NextResponse>`.
`route.ts` keeps `maxDuration`, `POST` and `handlePerspective` as a dispatch on `b.kind`
in the same order, with the same fallthrough to analytical. Target: route.ts about 80 lines.
Tests: `perspective/route.test.ts` unchanged (it mocks `@/lib/ai/gemini` by path, which
still applies to the moved code).

### A2. `api/ai/route.ts` (678) -> create handlers

Today: `POST` then `handleCreateExercise`: about 60 lines of request parsing, then one
`try` with a branch per type, then one outer `catch`.

New private folder `src/app/api/ai/_create/` for the handlers; only the pure request
parser goes to `src/lib/ai/create-request.ts`:

| File | Content |
|---|---|
| `src/lib/ai/create-request.ts` | pure: `parseSetupMode` and the request parsing (domain, scenario, mode, appendix, levels) into one `CreateRequest` object. Parsing has no error path today; the two 400 checks stay in the route, in the same order, after parsing |
| `src/lib/ai/create-request.test.ts` | unit tests for `parseSetupMode` and `CreateRequest` defaults |
| `create-short.ts` | strategy, reframe, tricky, humor, judgment branches |
| `create-evaluative.ts` | evaluative branch |
| `create-analytical-systems.ts` | systems + analytical (they share the geo/sound-reasoning setup at lines 481-553) + `parseAndRepairAnalytical` |

Route keeps `maxDuration`, `POST`, the dispatch and the outer `catch`. Target about 120 lines.
`route.test.ts` (584): move the two analytical `describe` blocks (generated, real_data,
lines 385-539) to `route-analytical.test.ts`; bodies unchanged, same test count. The
shared mock setup (lines 1-197) is copied, not imported, only if it has no helper to
import; otherwise move it to `route-test-setup.ts` and import it in all three files.
(Calibration is not created by this route; it has no branch here.)

### A3. `validators/systems.ts` (566) -> three files + barrel

| File | Content (current lines) |
|---|---|
| `systems-schema.ts` | zod schemas and payload types (1-104) |
| `systems-parse.ts` | sanitize, `parseSystemsExerciseJson`, type guards (105-240) |
| `systems-semantics.ts` | connection/cycle/shock checks and the three `validate*Semantics` (241-537) |
| `systems.ts` | explicit named re-exports (`export { a, b, type C } from ...`, no `export *`, so a name clash fails `tsc`) + the three `*_RETRY_SUFFIX` strings |

Imports go one way only: semantics -> parse -> schema. No importer changes.
`systems.test.ts` unchanged. Check: the list of names exported by `systems.ts` is the same
before and after (`grep -o "export [a-z]* [A-Za-z_]*"` before, re-export list after).

Commits: one per step, e.g. `refactor(ai): split perspective route into per-kind handlers`.

## C3b: exercise flows and UI

Order inside C3b (changed after review): B2 per-flow moves first (pure moves, low risk),
then B1 the shared hooks in their own commits with their own review, then B3, B4.
Evaluative and systems only get under 500 after B1, which is fine: `changed.ts` only
fails a long file that grows, and B2 makes them shrink.

### B1. Shared setup hooks in `flow/` (after B2)

Evaluative, systems and analytical copy the same setup code (checked by diff: bodies and
dependency arrays; only the "has work" test in `regenerate` differs). Today the order
inside each hook is (evaluative line numbers):

1. setup state: domain, setupMode, entryMode, customScenarioText, domainSuggestions
2. `listRecentDomains` effect, `initialDomain` effect (185-193)
3. setup draft `useLocalDraftSync("setup_evaluative")` (195), fields differ per type
4. "open the finished create job" effect with `openedCreateRunRef` (345)
5. `generateNow` (359), type specific, closes over the setup state
6. `startGenerate`, scenario handoff effect, auto-generate effect, `regenerate` (428-473)

A single hook cannot hold 1, 2 and 6 without moving 3 and 5, which would change effect
order (review finding). So three small hooks, each called at the exact place of the code
it replaces, so the order stays 1-2, 3, 4, 5, 6:

| Hook | Replaces | Inputs |
|---|---|---|
| `flow/useSetupState.ts` | 1 + 2 | `initialDomain`, `resumeId`, `setDomain` source |
| `flow/useOpenCreateJob.ts` | 4 | `createJobResult`, `createJobRunId`, `step`, `exercise`, `open(data)` |
| `flow/useSetupActions.ts` | 6 | `generateNow`, `oneAtATime`, `hasWork()`, `setError`, handoff setters, `autoGenerate`, `initialDomain`, `resumeId` |

Every dependency array and eslint-disable comment is copied byte for byte; `generateNow`
stays in the flow, so there is no circular input. The flows return the same keys.

Scope: the three flows above. The other five flows with the step-4 effect (reframe,
strategy, judgment, tricky, humor) keep their copy in this round, because they are under
500 lines and both reviews flagged the risk. Owner choice: move them to
`useOpenCreateJob` too in one extra commit at the end (so there is only one way), or
leave them for a later change.

Before B1: list which E2E specs cover handoff from the New exercise page, auto-generate,
setup draft restore and resume for these three flows. Where one is missing, add one
Playwright test (additions only) and see it pass on the B2 commit.

Fallback if a stop rule hits: per-flow `use<Type>Setup.ts` in the type folder (pure move,
no sharing).

### B2. Per-type sub-hooks (same pattern as `useExerciseFlow`: a block of state + actions)

| Flow | Moves out | Where |
|---|---|---|
| evaluative (926) | `merged*Exercise`, `*Ready`, `weightedRowTotal`, scoring breakdown (pure) | `lib/exercise/evaluative-merge.ts` + test |
| evaluative | `submitPerspective`, criteria job effect, `finishExercise` | `evaluative/useEvaluativeSubmit.ts` (`.tsx` if a moved block has JSX) |
| systems (787) | `fetchSystemsPerspective`, `finishShockStep`, `finishCascadeStep`, `submitSwapAndPerspective`, `finishExercise` | `systems/useSystemsSubmit.ts` |
| analytical (769) | `submitHighlightsAndConfidence`, `submitMetaGuess`, `finishExercise` | `analytical/useAnalyticalSubmit.ts` |
| reframe (668) | JSX blocks built inside the hook (`scenarioBlock`, `feelingBlock`, `oneByOne`, `listLayout`, `monologue`, about 270 lines) | `reframe/reframe-views.tsx` as module-level render functions (`renderScenarioBlock(args)` etc., not components, so no new component boundary and no input remount); the hook calls them and returns the same keys |
| calibration (483), strategy (459) | no split (under 500); strategy gets B1 `useOpenCreateJob` | - |

Each `use<Type>Flow` keeps its exported `…FlowState` type and the same returned keys.
Targets: every flow hook under 450 lines.

### B3. `HighlightTag.tsx` (614)

| File | Content |
|---|---|
| `lib/highlight/selection-range.ts` | DOM range helpers (`selectionOffsetsWithin`, `rangesEqual`, `overlaps`, `pointAt`, `rangeRectFromOffsets`, `getAnchorRect`, `computeFloatingPosition`) |
| `lib/highlight/passage-pieces.ts` + test | pure `PassagePiece`, `highlightOver`, `sentencePieces`, `freePieces` |
| `exercises/HighlightTagBadge.tsx` | the badge component |

`HighlightTag.tsx` keeps the component, about 370 lines.

### B4. Data files (judged one by one)

| File | Decision | Why |
|---|---|---|
| `lib/handbook/content.ts` (783) | Split: entries by group into `lib/handbook/entries/<group>.ts`; `content.ts` keeps types, `HANDBOOK_START`, `HANDBOOK_GROUPS` and `HANDBOOK_ENTRIES = [...a, ...b]` in the same order | It grows with every feature (Handbook rule), so `ws check` would block the next feature |
| `lib/exercise/exercise-domain-catalog.ts` (655) | Split: the data array (24-387) to `exercise-domain-catalog-data.ts`; logic stays and re-exports it | Mixed data and logic; cheap |
| `app/globals.css` (533) | Split small: the motion block (lines 449-533: plain CSS, no `@apply`/`@layer`/`@theme`, top level, checked) to `app/motion.css`, imported in `app/layout.tsx` right after `./globals.css`, so it still comes last in the cascade. Claude does it | `changed.ts` counts `.css`, so keeping it would block the next CSS edit. `ws theme` reads colors, which stay in globals.css |
| `tests/helpers/auth-setup.ts` (1030) | Split: `makeMock*Payload` (527-1030, about 500 lines) to two files, `tests/helpers/mock-payloads-work.ts` (evaluative, systems, geo analytical, geo systems) and `tests/helpers/mock-payloads-short.ts` (judgment, strategy, geo strategy, reframe, tricky, humor); `stubFirestoreReads` (111-507) to `tests/helpers/firestore-stubs.ts`; `auth-setup.ts` re-exports both. New files never import from `auth-setup.ts` (no cycle); shared types go in `mock-payloads-work.ts` | 31 spec files import it; re-export keeps them unchanged |

## Who does what (DELEGATION.md)

| Step | Who | Why |
|---|---|---|
| A0 | Neon medium | Tests with a clear list; Claude reads them and sees them pass on today's code |
| A1, A2, A3 | Neon medium, one call per step | Pure moves with a clear spec and unit tests as proof. Server functions: Claude reads every line of the diff |
| B2 per-type sub-hooks, B3 | Neon medium, one call per flow | Moves with a clear target |
| B1 `useSetupState` / `useOpenCreateJob` / `useSetupActions` | Claude | Design of shared hooks (the API is a design choice) |
| B4 handbook, catalog, auth-setup | Hydrogen low | Mechanical moves |
| All acceptance, E2E runs, commits review | Claude | |

Before the first call: `agy -p /usage`; tell the owner if under 40% weekly.
Workers commit on this branch with exact paths; one commit per step.

## Acceptance (after every step)

From `~/ws/app/.worktrees/cogi`:

1. `cd web && npm run check` -> exit 0, unit test count = 1016 + new tests.
2. `node ~/ws/app/upkeep/checks/changed.ts ~/ws/app/.worktrees/cogi` -> exit 0
   (same check as `ws check cogi`, which only looks at the main checkout).
3. `node ~/ws/app/_shared/bin/kit.mjs check ~/ws/app/.worktrees/cogi/web` -> exit 0.
4. `ws theme` -> cogi line ok (for B steps).
5. `cd ~/ws/app/upkeep && npm run lint` -> exit 0.
6. `TESTIDS` and `KEYS` fingerprints equal to baseline (commands in Baseline).
7. `wc -l`: every new file under about 400; every touched old file under 500, or (only
   evaluative and systems between B2 and B1) smaller than before.
8. `git diff --stat` shows only files in the step's scope; `prompt.txt` untouched.
9. A0-A3: the route and validator unit tests are the proof (E2E stubs these routes).
   B steps: that type's Playwright spec; B4 auth-setup and globals.css: full suite.

End of C3a and end of C3b: full Playwright suite, passed = baseline passed + tests added
in this plan, failed = baseline failed (same names).

Review: Claude reads every worker diff (that is the cross-model review). For B1, which
Claude writes: `scripts/ai-review.sh cogi --by gemini`; if it prints NOT REVIEWED, tell
the owner.

## Stop if

- A move needs a logic change to compile (for example a closure over state that a
  sub-hook cannot reach without new state): stop, report, Claude decides.
- Any test count drops, or a testid fingerprint changes.
- The worker touches files outside the step.

## Order

E2E baseline (before any change) -> A0 -> A3 -> A1 -> A2 (commit each) -> full E2E ->
B4 auth-setup -> B2 (evaluative, systems, analytical, reframe) -> B1 (`useOpenCreateJob`,
then `useSetupGenerate`) -> B3 -> B4 handbook, catalog, globals.css -> full E2E.

Git safety: `push.default` is unset (git default `simple`), so a plain `git push` from
this branch is refused because its name differs from `main`. Nobody pushes anyway.

## Open question for owner

- E2E in the worktree needs `web/.env.local`: without it the dev server answers 503 on
  `/` and Playwright's webServer times out (checked 2026-12-08). The secret guard blocks
  Claude from linking it. The owner runs once:
  `ln -s ~/ws/app/cogi/web/.env.local ~/ws/app/.worktrees/cogi/web/.env.local`.

## Baseline E2E

256 passed of 256 (main 4e836579 + plan commit), 8.8 min, `--workers=2`.

## Result (2026-12-08)

- No source or test file over 500 lines (largest: evaluative.test.ts 491, GeoMap.tsx 490).
- Unit: 1016 -> 1063 (+35 route tests in A0, +6 create-request, +6 passage-pieces).
- E2E: 256 -> 262 passed of 262 (+6 in setup-generate.spec.ts). Also full runs after C3a
  and after B2: 256/256 each.
- Lint: 29 warnings -> 26, 0 errors. Fingerprints TESTIDS and KEYS unchanged.
- Changes from the plan:
  - B2 moved contiguous blocks into per-type sub-hooks (`use<Type>Work`) with a
    destructure-at-top recipe; pure merge helpers stayed in the sub-hook (no lib file).
  - Evaluative, systems and analytical needed a second pass (`use<Type>Setup`) to get
    under 500; B1 then replaced the copied open-job effect and the handoff,
    auto-generate and regenerate code inside those three with `flow/useOpenCreateJob`
    and `flow/useSetupActions`.
  - The other five flows (reframe, strategy, judgment, tricky, humor) keep their own
    open-job effect: the owner choice was not given, so the plan default applied.
- `changed.ts` needs `WS_ALLOW_TEST_CHANGES=1` for route.test.ts and auth-setup.ts
  (moved, not weakened: same test names, same code) and lists moved eslint-disable lines.
- origin/main moved on (7 commits: deps, auth perf, emulator mode, docs move). Only
  `AGENTS.md` overlaps. A merge needs a full E2E run again.

## Review log

- 2026-12-08, review 1 (`--by gemini` as the brief said, so Claude reviewed a Claude plan;
  not a cross-model review). Taken: A0 tests before A1/A2 (E2E stubs the routes),
  reframe as render functions, explicit re-exports, untracked fingerprints, key check.
- 2026-12-08, review 2 (`--by claude`, Gemini neon-high reviewed, CHANGES_REQUESTED).
  Taken: B1 as three hooks at the original places (effect order), B1 limited to three
  flows (owner choice for the other five), handlers in `_handlers/` private folders,
  timeout-variant tests, auth-setup payloads in two files, `sort -u` fingerprints,
  `.tsx` when JSX moves, consistent order and E2E count formula, motion.css checked as
  plain CSS.
- 2026-12-08, B1 code review (`ai-review.sh --by claude`, Gemini reviewed): APPROVE, 3 low
  findings. Taken: `generateNow` type must allow a no-argument call; spec header narrowed.
  Kept: open-job guard when runId is null (unchanged old behaviour).
