# cogi Technical Guide

Operational, architecture, and motion notes for contributors working in `web/`. For the product overview and Quick Start, see [`../README.md`](../README.md).

## Related docs in `web/docs/`

- [`USER_GUIDE.md`](../web/docs/USER_GUIDE.md) - pointer to the in-app Handbook (`/handbook`).
- [`EXPERIENCE_TUNING.md`](../web/docs/EXPERIENCE_TUNING.md) - product notes for adjusting UX and AI behavior.
- [`MIGRATE_GEMINI_TO_CLAUDE.md`](../web/docs/MIGRATE_GEMINI_TO_CLAUDE.md) - steps and length limits for switching the AI provider to Claude.
- [`FIRESTORE_READINESS.md`](../web/docs/FIRESTORE_READINESS.md) - query and index inventory, rules checklist, and missing-index runbook.
- [`add-exercise-type.md`](../web/docs/add-exercise-type.md) - checklist for adding a new exercise mode.

## Routing and auth gate

The Next.js App Router lives in `web/src/app/`. Main user-facing routes sit under `web/src/app/(main)/`:

| Route | Purpose |
|---|---|
| `/` | Today: active learning track step, in-progress exercises, due Terms, 7-day follow-up, Forecasts due |
| `/reasoning` | New exercise: topic input with AI mode recommendation, suggested topics, saved topics, full exercise list |
| `/exercise/[type]` | Single-type exercise flow (`analytical`, `systems`, `evaluative`, `judgment`, `tricky`, `humor`, `strategy`, `reframe`, `calibration`); unknown types return 404 |
| `/exercise/history` | Finished exercises, activity grid, monthly reviews, 30-day redos |
| `/tracks` | Adaptive 6-step learning tracks and topic packs |
| `/quick` | 5-minute written or spoken drill |
| `/geo` | Geo Lab: daily map quiz, chokepoint closure simulator, country cards, crisis timelines |
| `/simulators` | Interactive formula simulators (loans, savings vs. inflation, import prices) |
| `/briefs` | Multi-angle news briefs from web search (limit 4 per month) |
| `/terms`, `/terms/review` | Saved reasoning terms and spaced review (with Anki export) |
| `/forecasts` | Yes/no forecasts and Brier score tracking |
| `/handbook` | In-app user Handbook (source in `web/src/lib/handbook/entries/`) |
| `/settings` | Personal context, hints toggle, theme, AI cost display |
| `/dev/ai-smoke`, `/dev/layout-fixtures` | Local dev smoke test and layout fixture pages |

Auth and allowlist checks run in three layers:

1. **Client gate:** `FirebaseAuthGate` checks `NEXT_PUBLIC_ALLOWED_USER_UID` or `NEXT_PUBLIC_ALLOWED_EMAIL`. Unauthenticated users are sent to `/login` for Google Sign-In.
2. **Edge proxy (`web/src/proxy.ts`):** When allowlist env vars are set, HTML routes require a valid `cogi_session` cookie or `Authorization: Bearer` token (Next.js 16 `proxy` convention).
3. **Server API routes:** Every `/api/ai/*` handler and `/api/auth/session` verifies the token and server allowlist (`ALLOWED_USER_UID` or `ALLOWED_USER_EMAIL`) via `requireAuthenticatedRouteUser`. Missing or non-allowlisted callers get `401`/`403`.

In local emulator mode (`web/src/lib/emulator.ts`), Auth and Firestore point to `demo-cogi` on `127.0.0.1:9099` and `127.0.0.1:8080`. The switch requires `NEXT_PUBLIC_USE_EMULATORS=1`, `NODE_ENV !== "production"`, and no `VERCEL` env var, so it is compiled out of production builds.

## Gemini model tiers

All AI calls go through `web/src/lib/ai/gemini.ts` using `@google/genai`.

- **No hidden SDK retries:** `retryOptions` is intentionally unset. `generateValidatedJson` (`web/src/lib/ai/generate-validated.ts`) owns the single retry after a JSON parse or semantic validation error, appending the failure reason to the prompt.
- **Cost logging and safety cap:** Successful calls increment `aiUsage/{YYYY-MM}` in Firestore (non-fatal if logging fails). A daily guard (`AI_DAILY_LIMIT = 200` in `web/src/lib/ai/daily-limit-core.ts`) stops runaway loops.
- **Default tiers** (override per call via `GEMINI_MODEL_<TIER>` and `GEMINI_THINKING_<TIER>`):

| Tier | Default model | Default thinking level | Used for |
|---|---|---|---|
| `fast` | `gemini-3.8-flash` | `low` | Lists, labels, and shorter exercises (strategy, judgment, reframe) |
| `create` | `gemini-4-hydrogen` | `low` | Analytical-style exercise creation |
| `thinking` | `gemini-helium` | `low` | Coaching feedback, deep dive, and own-situation safety check |

## Phase 0 smoke gate (IMP-12)

With valid Firebase client/admin env vars and `GEMINI_API_KEY` in `web/.env.local`, sign in at `/dev/ai-smoke` and click **Generate** five times across different domains or contexts. At least four responses should return `{ "ok": true, "data": ... }` without changing the prompt between runs.

Run the automated helper against a running dev server (default `http://127.0.0.1:3000`):

```bash
cd web
GATE_ID_TOKEN="<Firebase ID token for an allowlisted user>" npm run gate:phase0
```

Quick `curl` check against `/api/ai`:

```bash
curl -sS -X POST http://localhost:3000/api/ai \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $GATE_ID_TOKEN" \
  -d '{"domain":"DevOps / SRE"}' | head -c 400
```

Without an `Authorization` header, the endpoint returns HTTP `401` with `{ "ok": false, "error": "Missing auth token" }` (or a similar auth error).

## Vercel deploy and AI route timeouts

Route handlers under `web/src/app/api/ai/*` export their own `maxDuration`:

- `30` seconds: `recommend-mode`, `topic-suggestions`
- `60` seconds: `route.ts`, `deep-dive`, `evaluative-criteria-feedback`, `quick`, `geo-strait`, `topic-ideas`, `brief`, `monthly-review`
- `180` seconds: `perspective`

`web/vercel.json` also sets `"maxDuration": 180` for `src/app/api/ai/**/*.ts`. The actual ceiling still depends on your Vercel plan (lower tiers stop functions earlier). If generations time out, check your plan limit or lower model latency.

## Firestore index and rules rollout

Firestore runs in your configured Firebase project, database `(default)`.

When query patterns change to new `where`/`orderBy`/`limit` combinations, deploy indexes and rules together from `web/`:

```bash
firebase deploy --only firestore
```

Use plain `--only firestore` rather than `--only firestore:rules` (firebase-tools #10447 can silently skip the rules deploy). If the browser console reports `failed-precondition` with an index hint URL, follow `web/docs/FIRESTORE_READINESS.md`.

## Motion system

Motion uses short opacity and transform transitions only, matching `ws/app/DESIGN.md`. Shared classes live in `web/src/app/globals.css` and `web/src/app/motion.css` (`fade-in`, `fade-out`, `rise`, `pop`, `breathe`, plus `toast-cogi-*`, `cogi-modal-*`, and `cogi-main-route-enter` on `--ease-soft`). `prefers-reduced-motion` turns all animations and transitions off.

- `web/src/lib/motion.ts` (`reducedMotion`, `leavingItems`) is unit-tested in Vitest; `web/src/lib/hooks/usePresence.ts` keeps elements mounted while exiting.
- Waiting states: `InlineSpinner` is a fading dot rather than a spinning ring; loading skeletons `breathe` instead of pulsing.
- Toasts slide out over 200ms after closing (a leaving toast ignores taps). History delete dialogs use `ModalShell`: backdrop click or `Esc` plays the exit animation before closing; buttons inside close immediately.
- Practice flow: `ExerciseShell` fades content over 240ms via `el.animate` only when the step moves by one (`setup` -> `work` -> `feedback`), keeping the existing element mounted so typed text is not lost. Jumps (opening a saved exercise) and first render show immediately.
- Fresh AI feedback: rows rise in 40ms apart (`.rise-list`, capping delay from row 6 onward), with notes and takeaways fading in last. `ExerciseShell` exposes `useFreshFeedback()` so feedback opened from History stays still.
- "Go deeper": a single arrow rotates open, the body rises in, and `Thinking...` breathes.
- Generated lists (`TopicIdeasPanel`, `TopicSuggestionPicker`) stagger in only when newly returned by the AI (`fresh`); restored lists appear immediately.
- Press feedback: practice cards, level options, suggestion cards, and topic rows scale to `0.99` while pressed; `Button` shifts `1px`. "Saved" after Finish fades in once.
- Top bar links transition color over 150ms when switching pages.
- History list: a row removed by a live delete stays 180ms with `row-out` (`inert`) while lower rows slide up (`useRowMotion` + `useFlip`). Filter changes, initial load, and swaps over 3 rows skip animation.
- Page changes use `cogi-main-route-enter` (220ms). Because `ExerciseShell` skips animation on first render, the two never stack.
- Playwright helpers bypass real Google sign-in via `bypassFirebaseAuth` in `web/tests/helpers/auth-setup.ts`.
