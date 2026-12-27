# PLAN-cogi-ui: flat calm layout and bottom sheets

Status: done 2026-12-27, reviewed by Claude.

## Goal
Refactor `cogi` (`web/`) to match the calm, flat, single-focus style implemented in `logi` (`89720f4`) and `fina` (`1e0b871`):
- Add `--text-figure` (40px anchor figure) and `--sunk` tokens, pure sheet-drag motion helpers (`sheetShouldClose`, `dragOffset`), shared `src/components/ui.ts`, `SheetShell`, and `WordSelect`.
- Consolidate nav group `Memory` -> `History` (`Exercises`, `Terms`, `Forecasts`; `/terms/review` shows `Review` inline after `Terms`). All existing URLs stay intact.
- Add anchor figures and de-box `Today`, `Exercises`, `Terms`, `Forecasts`, `Handbook`, `TopicSuggestionPicker`, `LevelPicker`, exercise choices, and `Geo Lab` cards/panels.
- Split `NewExercise.tsx` (`start-own.ts` + `TopicRows.tsx`) and `exercise/history/page.tsx` (`history-view.ts`, `HistoryFilters.tsx`, `HistoryReviewSheet.tsx`, `DeleteExerciseSheet.tsx`), keeping every file under 500 lines.
- Add `NewExerciseSheet` on `Today` for starting from your own prompt without leaving the screen.

## Non-goals
- No Firestore schema, auth, security rules, or AI route/prompt changes.
- No URL route changes.
- Keep frames on tools that need them (`GeoMap` canvas/controls/tooltips, `EvaluativeMatrixBoard`, `SystemsFlowCanvas`, floating `HighlightTag` popover).
- Do not touch `navi` or `noda`.

## Key constraints
- `type-scale.test.ts`: non-exempt files only use `text-figure`, `text-page`, `text-lead`, `text-body`, `text-meta`, `text-label`.
- `no-zinc.test.ts`: no `*-zinc-*` or `(bg|text|border)-white`.
- `upkeep/checks/lint-rules.ts`: no em dashes, no underlines, no emoji, `overflow-y-auto`/`scroll` paired with `overflow-x-hidden` on the same line, max 500 lines per code file.
- `dashboard-features.spec.ts`: `.bg-primary` count on `/` inside `<main>` is strictly `1`.

## Review decisions (2026-12-27)
1. `history-page.spec.ts`: close `HistoryReviewSheet` and assert dialog is gone before tapping the heatmap day cell again.
2. `NewExerciseSheet`: never lock closing while `starting`; closing/unmounting aborts `resolveOwnExerciseHref` (`AbortController` + `closedRef`) so `router.push` never fires later.
3. `NewExerciseSheet` draft: reuse `/reasoning`'s `sessionStorage` key (`cogi:new-exercise`) via `readNewExerciseDraft`, `patchNewExerciseDraft`, and `clearNewExerciseDraftText`; preserve `groupId`, `domain`, `ideas`; clear `text` after a successful start.
4. `Forecasts`: restore the 1-99% `<Slider>` with step 1 and live percentage next to the label so Handbook ("from 1% to 99%") stays accurate.
5. `Today`: show streak once (big figure); line under it shows only date and `N completed`. The `New exercise` row is one full-row button opening `NewExerciseSheet` with `Start ›` on the right; remove `write`.
6. `HistoryReviewSheet`: pin the header (title, `Delete`, `Close`) above the scrolling body inside `SheetShell`.
7. Close/Cancel buttons in sheets go through `SheetCloseButton` / `useSheetClose` so they play the same exit motion as `Esc` and backdrop tap.
8. `SheetShell`: trap `Tab`/`Shift+Tab` inside the active unlocked sheet, move focus in on open, and return focus to the opener on close.
9. `HistoryReviewSheet`: when `getExercise` rejects or returns null, show `"Could not load this exercise."` with `"Try again"`.
10. `DeleteExerciseSheet`: disable `Cancel` while `submitting`.
11. Names: page titles match tabs (`Exercises`, `Terms`); replace `"Past exercises"` and `"My terms"` in UI and Handbook; remove the extra `Terms` link from the `Exercises` header.
12. `src/components/ui.ts`: remove unused exports (`CHIP`, `STEP_BTN`, `SEG_TRACK`, `segCell`).
13. Restore "why" comments in `HomeContent.tsx`, `NewExercise.tsx`, and `TopicRows.tsx`.
14. Store this plan in `cogi/PLAN-cogi-ui.md` (uncommitted).

## Verification
- `WS_ALLOW_TEST_CHANGES=1 ws check cogi`
- `npx playwright test history-page term-review dashboard-features ideas-2026-11 new-exercise-sheet --workers=2 --reporter=list`
- Full `npx playwright test --workers=2 --reporter=list`
