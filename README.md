# cogi

Practice clear thinking with short daily exercises, simple checks, and AI feedback.

Reading about critical thinking rarely changes how you decide in a real meeting. `cogi` gives you 10-15 minute exercises. You give your answer first, code checks right and wrong, and AI explains what you missed.

![Answer key after an analytical exercise in cogi](docs/screenshots/analytical.png)
*Analytical mode: mark the weak points in a short text, then see what you found, what you missed, and what to ask next time.*

| | |
|---|---|
| ![Cause-and-effect map with a shock scenario](docs/screenshots/systems.png) **Follow a shock through a system** | ![Map answer for a closed sea strait](docs/screenshots/geo-lab.png) **Map quiz with real sources** |
| ![Loan simulator with a guess first](docs/screenshots/simulators.png) **Guess, then move the numbers** | ![Payoff table with the equilibrium marked](docs/screenshots/strategy.png) **Game theory with checked answers** |

## How It Works

```mermaid
flowchart LR
  A["1. Pick a topic"] --> B["2. Give your answer"]
  B --> C["3. Check + AI feedback"]
  C --> D["4. Review and use it"]
```

Code checks what you got right or wrong. Gemini explains why and gives one question to ask next time.

## What's Inside

- **9 exercise types (3 levels):** practice checking arguments, comparing choices, guessing numbers, cause-and-effect maps, game theory, and daily life choices.
- **6-step learning plan:** finds mistakes you make often from past exercises and picks your next topic.
- **Simple labs:** map quiz and key sea routes, loan/inflation simulators, and short news summaries with sources.
- **Long-term memory:** 5-minute spoken or typed drills, spaced term review (with Anki export), real-life predictions, and redo after 30 days.

## Quick Start

Needs Node.js 20+, Java 21, and your own `GEMINI_API_KEY`:

```bash
cd web
npm install
cp .env.example .env.local   # add your GEMINI_API_KEY

# Terminal 1: local Auth + Firestore emulators
PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH npm run emu

# Terminal 2: run the app with emulators
npm run dev:emu
```

Open `http://localhost:3000`, sign in as `dev@cogi.test`, and run `npm run seed` for sample topics. Tests: `npm run check` and `npm run test:e2e`.

## Security & Scope

- **One-user login:** only the owner's Google account can use the app (checked in the browser, Edge proxy, API routes, and `firestore.rules`).
- **Safe AI key:** `GEMINI_API_KEY` stays on the server with a 200 calls/day limit. Local emulator login is turned off in production builds.
- **Stack & docs:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Firebase, Gemini. More details in [`docs/technical-guide.md`](docs/technical-guide.md). [MIT License](LICENSE).
