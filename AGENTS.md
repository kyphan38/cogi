# Agent instructions (cogi)

Workspace rules in `../AGENTS.md` also apply (small files, English in code, no em dash, no co-author, minimal UI copy).

## Scope: which app keeps which terms

Owner decision (2026-11-15), shared with navi:

- cogi: terms about thinking and reasoning (from "Learn first" in exercises).
- navi: terms about work and tech (career, engineering, AI).
- English vocabulary: Anki, not an app.

Do not add work/tech terms or English vocabulary review to cogi.

## Git commits

Follow `.cursor/rules/git-commits.mdc` - loaded automatically in this workspace.

Format: `<type>(<scope>): <summary>`

Git root is this folder (`cogi/`). App code is in `web/`.

Commit only. Do not push unless explicitly asked.

## Handbook (user docs) - keep it in sync

The in-app Handbook (`/handbook`, under Guide in the top bar) explains every
user-facing feature. Its content lives in `web/src/lib/handbook/entries/` (one file per group), joined in `content.ts`.

When you add a feature or change how one works (a new exercise type, a level, a tool, a
page), update its Handbook entry **in the same change**:

- Each entry has: what it trains, what you get, how to practise, levels (for exercises),
  and tips. Plain English, short sentences (about IELTS 6), one idea per line.
- New exercise type: add an entry with `exerciseType` set; `content.test.ts` fails until
  you do.
- Removed or renamed feature: remove or rename its entry, and fix any steps that mention it.
- Check the levels text against the level config (`*-levels.ts`) so the two never disagree.

## Code layout: keep files small
- Each exercise type lives in `web/src/components/exercises/<type>/` (flow, state hook, steps,
  shared). To add a type, follow `web/docs/add-exercise-type.md`.
- A file over about 500 lines is split before a feature is added to it: a step to `steps/`, a
  pure function to `lib/` (with a test), or a block of state to its own hook.

## UI copy: as little as possible
- In-app guide pages are the exception to minimal UI copy (the Handbook).

## Map
- Types & exercise catalog: `web/src/lib/types/exercise.ts`, `web/src/lib/exercise/`.
- Exercise UI flows: `web/src/components/exercises/<type>/` (analytical, systems, evaluative, judgment, strategy, reframe, calibration, tricky, humor).
- AI routes & validators: `web/src/app/api/ai/` (`route.ts`, `perspective/route.ts`), `web/src/lib/ai/validators/`.
- Data & Handbook: `web/src/lib/db/`, `web/src/lib/handbook/` (`content.ts`, `entries/`).
