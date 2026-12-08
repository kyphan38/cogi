// ============================================================
// cogi - Local emulator mode (npm run emu + npm run dev:emu)
//
// Auth and Firestore run on this machine with the fake project 'demo-cogi':
// no real Google account, no real data. The emulator signs no tokens, so this
// must never be on in a production build or on Vercel.
// ============================================================

// NODE_ENV is the real guard: `next build` inlines "production", so this is
// false in every deployed bundle. VERCEL also blocks it on Vercel servers.
export const USE_EMULATORS =
  process.env.NEXT_PUBLIC_USE_EMULATORS === "1" &&
  process.env.NODE_ENV !== "production" &&
  !process.env.VERCEL;

export const EMULATOR_PROJECT_ID = "demo-cogi";

/** The fake account. Keep in sync with scripts/emu-rules.mjs and dev:emu in package.json. */
export const EMULATOR_EMAIL = "dev@cogi.test";

export const EMULATOR_AUTH_HOST = "127.0.0.1:9099";
export const EMULATOR_FIRESTORE_HOST = "127.0.0.1:8080";
