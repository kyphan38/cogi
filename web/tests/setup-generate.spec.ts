import { test, expect, type Page } from "@playwright/test";
import { bypassFirebaseAuth, ensureManualEntryMode, gotoAuthenticated, stubFirestoreReads } from "./helpers/auth-setup";

/**
 * Safety net for the shared setup hooks (flow/useSetupActions): a link with
 * autoGenerate=1 generates once and opens the exercise, and the setup draft comes back
 * after a reload. Scenario handoff is covered in topic-ideas.spec.ts and regenerate in
 * network-errors.spec.ts. POST /api/ai is stubbed by stubFirestoreReads.
 */

const TYPES = ["analytical", "systems", "evaluative"] as const;

/** Count POST /api/ai (create) requests from now on. */
function countCreateCalls(page: Page): () => number {
  let calls = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname === "/api/ai") calls += 1;
  });
  return () => calls;
}

test.describe("Setup step: auto-generate and draft", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  for (const type of TYPES) {
    test(`${type}: autoGenerate=1 generates once and opens the exercise`, async ({ page }) => {
      const calls = countCreateCalls(page);
      await gotoAuthenticated(page, `/exercise/${type}?domain=DevOps&autoGenerate=1`);
      await expect(page).toHaveURL(/resumeId=/, { timeout: 30_000 });
      await expect(page.getByRole("main").getByRole("button", { name: "Generate exercise" })).toBeHidden();
      expect(calls()).toBe(1);
    });

    test(`${type}: the setup draft comes back after a reload`, async ({ page }) => {
      await gotoAuthenticated(page, `/exercise/${type}`);
      await ensureManualEntryMode(page);
      const input = page.getByRole("main").getByRole("textbox", { name: "Domain" });
      await input.fill("Draft topic");
      await expect
        .poll(
          () =>
            page.evaluate(
              (scope) =>
                Object.keys(window.localStorage).some(
                  (k) => k.includes(scope) && (window.localStorage.getItem(k) ?? "").includes("Draft topic"),
                ),
              `setup_${type}`,
            ),
          { timeout: 5_000 },
        )
        .toBe(true);

      await page.reload();
      await expect(page.getByRole("main").getByRole("textbox", { name: "Domain" })).toHaveValue("Draft topic", {
        timeout: 15_000,
      });
    });
  }
});
