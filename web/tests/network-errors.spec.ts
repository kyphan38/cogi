import { test, expect, type Page, type Route } from "@playwright/test";
import { bypassFirebaseAuth, gotoAuthenticated, stubFirestoreReads } from "./helpers/auth-setup";
import { advanceSystemsToCanvas, generateExercise } from "./helpers/exercise-flow";

// Same text as NETWORK_MESSAGE in src/shared/errors/networkError.ts.
const NETWORK_MESSAGE = "Connection lost before the reply came. Stay on this page and try again.";
// What browsers put in a dropped fetch: none of it may reach the screen.
const RAW_FETCH_ERROR = /Load failed|Failed to fetch|NetworkError/;

/**
 * From now on, POST /api/ai drops at the network layer after `delayMs`, like iOS
 * cutting the request when the app goes to the background. Registered after the
 * default stub, so it wins.
 */
async function dropGenerateRequests(page: Page, delayMs = 600): Promise<void> {
  await page.route("**/api/ai", async (route: Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await new Promise((r) => setTimeout(r, delayMs));
    await route.abort("failed");
  });
}

const errorAlert = (page: Page) => page.getByRole("alert").filter({ hasText: "Error" });

test.describe("Network drops while waiting for AI", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  test("a double tap on Generate sends only one AI request", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/ai", async (route: Route) => {
      if (route.request().method() !== "POST") return route.fallback();
      calls++;
      await new Promise((r) => setTimeout(r, 800));
      await route.fallback();
    });

    await gotoAuthenticated(page, "/exercise/analytical");
    const main = page.getByRole("main");
    await main.getByRole("textbox", { name: "Domain" }).fill("Technology");
    await main.getByRole("button", { name: "Generate exercise" }).dblclick();

    await expect(page.getByText("Structural reasoning passage")).toBeVisible({ timeout: 15_000 });
    expect(calls).toBe(1);
    await expect(errorAlert(page)).toHaveCount(0);
  });

  test("Regenerate shows it is busy, and a dropped connection keeps the passage with a clear message", async ({
    page,
  }) => {
    await gotoAuthenticated(page, "/exercise/analytical");
    await generateExercise(page, "Technology");
    await expect(page.getByText("Structural reasoning passage")).toBeVisible({ timeout: 15_000 });

    await dropGenerateRequests(page);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Regenerate" }).click();

    const busy = main.getByRole("button", { name: /Regenerating/ });
    await expect(busy).toBeVisible();
    await expect(busy).toBeDisabled();

    await expect(errorAlert(page)).toContainText(NETWORK_MESSAGE, { timeout: 10_000 });
    await expect(errorAlert(page)).not.toContainText(RAW_FETCH_ERROR);
    await expect(page.getByText("Structural reasoning passage")).toBeVisible();
    await expect(main.getByRole("button", { name: "Regenerate" })).toBeEnabled();

    await errorAlert(page).getByRole("button", { name: "Dismiss" }).click();
    await expect(errorAlert(page)).toHaveCount(0);
  });

  test("an error from Setup does not follow you back into the exercise", async ({ page }) => {
    await gotoAuthenticated(page, "/exercise/analytical");
    await generateExercise(page, "Technology");
    await expect(page.getByText("Structural reasoning passage")).toBeVisible({ timeout: 15_000 });

    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Back", exact: true }).click();
    await dropGenerateRequests(page);
    await main.getByRole("button", { name: "Generate exercise" }).click();
    await expect(errorAlert(page)).toContainText(NETWORK_MESSAGE, { timeout: 10_000 });

    await main.getByRole("button", { name: "Continue existing exercise" }).click();
    await expect(page.getByText("Structural reasoning passage")).toBeVisible();
    await expect(errorAlert(page)).toHaveCount(0);
  });

  test("Systems: Regenerate is disabled while it runs and a drop shows the clear message", async ({
    page,
  }) => {
    await gotoAuthenticated(page, "/exercise/systems");
    await generateExercise(page, "Cloud Architecture");
    await advanceSystemsToCanvas(page);
    const main = page.getByRole("main");
    const regenerate = main.getByRole("button", { name: "Regenerate" });
    await expect(regenerate).toBeVisible({ timeout: 15_000 });

    await dropGenerateRequests(page);
    await regenerate.click();
    const busy = main.getByRole("button", { name: /Regenerating/ });
    await expect(busy).toBeDisabled();

    await expect(errorAlert(page)).toContainText(NETWORK_MESSAGE, { timeout: 10_000 });
    await expect(errorAlert(page)).not.toContainText(RAW_FETCH_ERROR);
    await errorAlert(page).getByRole("button", { name: "Dismiss" }).click();
    await expect(errorAlert(page)).toHaveCount(0);
  });
});
