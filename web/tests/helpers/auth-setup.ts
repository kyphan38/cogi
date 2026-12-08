import { expect, type Page, type Route } from "@playwright/test";

/**
 * Injects the E2E auth bypass flag into the page so that FirebaseAuthGate
 * immediately transitions to "ready" and getCurrentUidOrThrow returns a
 * deterministic UID - all without touching real Firebase.
 *
 * Call this BEFORE every `page.goto(...)` that lands inside the (main) layout.
 */
export async function bypassFirebaseAuth(page: Page): Promise<void> {
  const setBypass = () => {
    (window as unknown as Record<string, unknown>).__E2E_AUTH_BYPASS__ = true;
  };
  await page.context().addInitScript(setBypass);
  await page.addInitScript(setBypass);

  const baseURL =
    process.env.PLAYWRIGHT_BASE_URL?.replace(/\/$/, "") ??
    "http://localhost:3000";
  await page.context().addCookies([
    {
      name: "cogi_e2e",
      value: "1",
      url: `${baseURL}/`,
    },
  ]);

  // Intercept session and auth endpoints so they succeed.
  await page.route("**/api/auth/session", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.route("**/api/auth/verify", async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, uid: "e2e-test-user-uid" }),
    });
  });
}

/** Navigate past FirebaseAuthGate before asserting on protected UI. */
export async function gotoAuthenticated(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page
    .getByText("Checking access...")
    .waitFor({ state: "hidden", timeout: 30_000 })
    .catch(() => {
      /* already past gate */
    });
  await page
    .getByRole("navigation", { name: "Main" })
    .waitFor({ state: "visible", timeout: 15_000 });
  await ensureManualEntryMode(page);
}

/**
 * Exercise setup screens (Evaluative/Analytical/Systems)
 * default to a "Suggested topics" entry mode. Its AI topic-suggestions fetch
 * always fails in e2e (no real Firebase ID token for the server to verify),
 * but the manual Domain/Source/Generate controls stay hidden until the user
 * switches tabs. Defensively switch to "Type your own" wherever that toggle
 * exists so setup-form locators used across the suite resolve. No-op on
 * pages without this toggle (e.g. settings).
 */
export async function ensureManualEntryMode(page: Page): Promise<void> {
  const manualToggle = page.getByRole("main").getByRole("button", { name: "Type your own" });
  await manualToggle
    .first()
    .waitFor({ state: "visible", timeout: 3_000 })
    .then(() => manualToggle.first().click())
    .catch(() => {
      /* not an exercise setup screen, or already in manual mode */
    });
}

const NAV_URL_TIMEOUT = 15_000;

/** Click a main nav link and wait for client navigation (hydration can delay URL updates). */
export async function clickMainNavLink(
  page: Page,
  linkName: string,
  url: string | RegExp,
): Promise<void> {
  const link = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: linkName });
  await expect(link).toBeVisible({ timeout: NAV_URL_TIMEOUT });

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    await link.click();
    try {
      await page.waitForURL(url, { timeout: 5_000, waitUntil: "commit" });
      return;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

export async function gotoLayoutFixtures(page: Page): Promise<void> {
  await page.goto("/dev/layout-fixtures", { waitUntil: "domcontentloaded" });
  await page
    .getByText("Checking access...")
    .waitFor({ state: "hidden", timeout: 30_000 })
    .catch(() => {
      /* already past gate */
    });
  await page.getByRole("heading", { name: "Layout fixtures" }).waitFor({
    timeout: 30_000,
  });
}

export { stubAnalyticalAi, stubFirestoreReads } from "./firestore-stubs";
export {
  makeMockGeoAnalyticalPayload,
  makeMockGeoSystemsPayload,
} from "./mock-payloads-work";
export {
  makeMockGeoStrategyPayload,
  makeMockHumorPayload,
  makeMockJudgmentPayload,
  makeMockReframePayload,
  makeMockStrategyPayload,
  makeMockTrickyPayload,
} from "./mock-payloads-short";
