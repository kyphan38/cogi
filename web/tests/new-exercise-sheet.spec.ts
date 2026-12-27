import { test, expect } from "@playwright/test";
import { bypassFirebaseAuth, gotoAuthenticated, stubFirestoreReads } from "./helpers/auth-setup";

test.describe("New exercise sheet on Today", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  test("closing while mode is being picked cancels navigation", async ({ page }) => {
    await page.route("**/api/ai/recommend-mode", async (route) => {
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          recommendations: [{ mode: "evaluative", reason: "test" }],
        }),
      });
    });

    await gotoAuthenticated(page, "/");
    await page.getByRole("main").getByRole("button", { name: /New exercise/ }).click();
    const dialog = page.getByRole("dialog", { name: "New exercise" });
    await dialog.getByLabel("What do you want to think about?").fill("Should I switch to a cheaper apartment closer to work?");
    await dialog.getByRole("button", { name: "Start" }).click();
    await expect(dialog.getByRole("button", { name: /Finding a mode/ })).toBeVisible();

    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.waitForTimeout(750);
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("keeps draft across close and /reasoning, returns focus, and clears after start", async ({ page }) => {
    const draft = "We cut onboarding time by half after dropping two forms, did quality drop too?";
    await gotoAuthenticated(page, "/");

    const opener = page.getByRole("main").getByRole("button", { name: /New exercise/ });
    await opener.focus();
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "New exercise" });
    const textarea = dialog.getByLabel("What do you want to think about?");
    await expect(textarea).toBeFocused();

    await textarea.fill(draft);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();

    // Draft survives Escape and carries over to /reasoning.
    await opener.click();
    await expect(page.getByRole("dialog").getByLabel("What do you want to think about?")).toHaveValue(draft);
    await page.getByRole("dialog").getByRole("link", { name: "Browse topic ideas" }).click();
    await page.waitForURL("/reasoning", { timeout: 15_000 });
    await expect(page.getByTestId("own-topic")).toHaveValue(draft);

    // Starting clears the draft text for the next visit.
    await gotoAuthenticated(page, "/");
    await page.getByRole("main").getByRole("button", { name: /New exercise/ }).click();
    const sheet = page.getByRole("dialog", { name: "New exercise" });
    await sheet.getByRole("radio", { name: "Reframe" }).click();
    await sheet.getByRole("button", { name: "Start" }).click();
    await page.waitForURL(/\/exercise\/reframe\?source=custom_scenario/, { timeout: 15_000 });

    await gotoAuthenticated(page, "/");
    await page.getByRole("main").getByRole("button", { name: /New exercise/ }).click();
    await expect(page.getByRole("dialog").getByLabel("What do you want to think about?")).toHaveValue("");
  });
});
