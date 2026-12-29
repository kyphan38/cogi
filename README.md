# cogi

Practice clear reasoning through short interactive exercises, rule-based checks, and AI coaching.

Reading about critical thinking, systems, or game theory rarely changes how you react in a meeting, weigh a trade-off, or read a one-sided article. `cogi` gives you 10-15 minute drills where you commit to an answer first, code scores it against an answer key, and AI explains what you missed and what to ask next time.

![Analytical reasoning feedback in cogi](docs/screenshots/analytical.png)
*Analytical mode: tag weak claims in a passage, check against a deterministic answer key, and get a "Next time, ask" question.*

| | |
|---|---|
| ![Today page and adaptive track](docs/screenshots/today.png) **Today & adaptive track** | ![Systems causal canvas](docs/screenshots/systems.png) **Systems causal canvas** |
| ![Geo Lab strait-closure map](docs/screenshots/geo-lab.png) **Geo Lab map quiz & chokepoints** | ![Loan payment formula simulator](docs/screenshots/simulators.png) **Formula simulators** |

## How It Works

```mermaid
flowchart LR
  A["1. Pick or paste a topic"] --> B["2. Commit to your answer"]
  B --> C["3. Rule check + AI coaching"]
  C --> D["4. Retain & apply in real life"]
```

Code grades what matched, missed, or stayed close. Gemini writes the plain-English explanation, real-life examples, and follow-up questions.

## What's Inside

- **9 exercise modes (`Guided` -> `Expert`):** arguments (*Analytical*), option trade-offs (*Evaluative*), probability and base rates (*Calibration*), causal loops (*Systems*), game theory (*Strategic situations*), and everyday judgment (*Life situations*, *Tricky questions*, *Light replies*, *Reframe*).
- **Adaptive 6-step tracks:** detects recurring blind spots from your recent history and builds your next cycle (`new -> fix -> new -> redo -> new -> your own`).
- **Interactive labs:** **Geo Lab** (daily map quiz, strait-closure map, country cards, crisis timelines), **Simulators** (loans, inflation, import prices), and multi-angle news **Briefs**.
- **Built-in retention:** 5-minute spoken or written drills, spaced term review (with Anki export), real-life **Forecasts** (Brier score), 7-day follow-ups, and 30-day blind redos.

## Quick Start

Run locally against the Firebase Auth and Firestore emulators (requires Node.js 20+, Java 21, and a `GEMINI_API_KEY`):

```bash
cd web
npm install
cp .env.example .env.local   # add GEMINI_API_KEY

# Terminal 1: local Auth + Firestore emulators
PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH npm run emu

# Terminal 2: start the app against the emulators
npm run dev:emu
```

Open `http://localhost:3000` and click **Continue with Google** (signs in locally as `dev@cogi.test`). Run checks with `npm run check` and `npm run test:e2e`.

## Stack & Notes

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Firebase (Auth + Firestore), Gemini (`@google/genai`), Vitest, Playwright.
- **Scope:** Built as a single-user personal app (Google account allowlist; no public sign-up). Live exercise generation and coaching require a `GEMINI_API_KEY`.
- **More details:** Full Firebase setup, routing, AI model tiers, deployment notes, and contributor guides live in [`docs/technical-guide.md`](docs/technical-guide.md).
