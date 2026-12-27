import { test, expect } from "@playwright/test";
import {
  bypassFirebaseAuth,
  clickMainNavLink,
  gotoAuthenticated,
  stubFirestoreReads,
} from "./helpers/auth-setup";

test.describe("Home page - resume and navigation", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  test("renders the home heading", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await expect(
      page.getByRole("heading", { name: "Today", level: 1 }),
    ).toBeVisible();
  });

  test("shows one primary New exercise action that opens the picker", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await page.getByRole("main").getByRole("button", { name: /New exercise/ }).click();
    const dialog = page.getByRole("dialog", { name: "New exercise" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("link", { name: "Browse topic ideas" }).click();
    await page.waitForURL("/reasoning", { timeout: 15_000 });
  });

  test("All exercises: Today links to a grouped list of every exercise", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await page.getByTestId("all-exercises-link").click();
    await page.waitForURL("/reasoning#all-exercises", { timeout: 15_000 });
    const list = page.getByTestId("all-exercises");
    await expect(list).toBeVisible();
    await expect(list.getByText("People and yourself")).toBeVisible();
    await expect(list.getByTestId("all-exercises-row")).toHaveCount(9);
    await list.getByRole("link", { name: /Light replies/ }).click();
    await page.waitForURL("/exercise/humor", { timeout: 15_000 });
  });

  test("no longer shows math or learning notes on the start page", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await expect(page.getByRole("link", { name: "Math", exact: true })).toHaveCount(0);
    await expect(page.getByText("Learning Notes")).toHaveCount(0);
  });

  test("Today: one filled button, Next up can wait until tomorrow", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    const card = page.getByTestId("track-card");
    await expect(card.getByTestId("track-next-step")).toHaveText("Start");
    await expect(page.getByRole("main").locator(".bg-primary")).toHaveCount(1);
    await card.getByTestId("next-up-skip").click();
    await expect(card.getByTestId("track-next-step")).toHaveCount(0);
    await expect(card.getByTestId("next-up-skipped")).toContainText("Back tomorrow.");
    // Still hidden after a reload, the same day.
    await page.reload();
    await expect(page.getByTestId("next-up-skipped")).toBeVisible();
    await page.getByTestId("next-up-skipped").getByRole("button", { name: "show" }).click();
    await expect(card.getByTestId("track-next-step")).toBeVisible();
  });

  test("Today lists the Explore tools", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    for (const [name, url] of [["Daily map quiz", "/geo"], ["Simulators", "/simulators"], ["All tracks", "/tracks"]] as const) {
      await expect(page.getByRole("main").getByRole("link", { name: new RegExp(`^${name}`) }).last()).toHaveAttribute("href", url);
    }
  });
});

test.describe("Reasoning page - exercise picker and navigation", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  test("renders the heading and every mode behind change, none of the removed ones", async ({ page }) => {
    await gotoAuthenticated(page, "/reasoning");
    await expect(page.getByRole("heading", { name: "New exercise", level: 1 })).toBeVisible();
    await page.getByTestId("options-toggle").click();
    const modes = page.getByRole("radiogroup", { name: "Exercise mode" });
    await expect(modes.getByRole("radio")).toHaveText([
      "Picked for you", "Evaluative", "Systems", "Analytical", "Life situations", "Tricky questions", "Light replies", "Strategic situations", "Reframe", "Calibration",
    ]);
    await expect(modes.getByRole("radio", { name: "Picked for you" })).toHaveAttribute("aria-checked", "true");
    for (const name of [/Combo/, /Sequential/, /Generative/]) {
      await expect(modes.getByRole("radio", { name })).toHaveCount(0);
    }
  });

  test("a chosen mode: areas fit the mode; topics come for it and rows show no mode", async ({ page }) => {
    await gotoAuthenticated(page, "/reasoning");
    await expect(page.getByTestId("topic-row")).toHaveCount(5);
    await page.getByTestId("options-toggle").click();
    await page.getByRole("radiogroup", { name: "Exercise mode" }).getByRole("radio", { name: "Strategic situations" }).click();
    // Only areas that fit the mode: Strategy fits Business, not Mind & emotions.
    await expect(page.getByTestId("topic-group").locator("option", { hasText: "Business & economy" })).toHaveCount(1);
    await expect(page.getByTestId("topic-group").locator("option", { hasText: "Mind & emotions" })).toHaveCount(0);
    // The old list was for every mode: it goes until asked for again.
    await expect(page.getByTestId("topic-row")).toHaveCount(0);

    const request = page.waitForRequest((r) => r.url().endsWith("/api/ai/topic-ideas"));
    await page.getByTestId("topic-generate").click();
    expect(((await request).postDataJSON() as { mode: string }).mode).toBe("strategy");
    const rows = page.getByTestId("topic-row");
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).not.toContainText("Strategic situations");
    await rows.first().click();
    await page.waitForURL(/\/exercise\/strategy\?domain=Mock%20topic/, { timeout: 15_000 });
  });

  test("Calibration lists its question bank and opens the topic", async ({ page }) => {
    await gotoAuthenticated(page, "/reasoning");
    await page.getByTestId("options-toggle").click();
    await page.getByRole("radiogroup", { name: "Exercise mode" }).getByRole("radio", { name: "Calibration" }).click();
    await expect(page.getByTestId("topic-generate")).toHaveCount(0);
    await page.getByTestId("topic-row").filter({ hasText: "Vietnam" }).click();
    await page.waitForURL(/\/exercise\/calibration\?domain=Vietnam/, { timeout: 15_000 });
    await expect(page.getByTestId("calibration-topics").getByRole("button", { name: "Vietnam", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("the chosen mode is kept for the tab; own text goes straight into it", async ({ page }) => {
    await gotoAuthenticated(page, "/reasoning");
    await page.getByTestId("options-toggle").click();
    await page.getByRole("radiogroup", { name: "Exercise mode" }).getByRole("radio", { name: "Reframe" }).click();
    await page.reload();
    await expect(page.getByText("Mode: Reframe")).toBeVisible();
    const text = "I made a small mistake in a meeting and now I keep thinking everyone sees me as useless.";
    await page.getByLabel("What do you want to think about?").fill(text);
    await page.getByTestId("own-start").click();
    await page.waitForURL(/\/exercise\/reframe\?source=custom_scenario/, { timeout: 15_000 });
    await expect(page.getByLabel("My situation")).toHaveValue(text);
  });
});

test.describe("AppTopNav navigation", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  test("nav bar renders all primary links", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText([
      "cogi", "Practice", "Labs", "History", "Guide",
      "Today", "5-minute question", "Tracks", "New exercise",
    ]);
  });

  test("the Handbook tab opens the handbook, active in the nav", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await clickMainNavLink(page, "Guide", "/handbook");
    await expect(page.getByRole("heading", { name: "Handbook", level: 1 })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Guide" })).toHaveClass(/font-medium/);
    await expect(nav.getByRole("link", { name: "Handbook" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("handbook-start")).toContainText("Start here");
    // Every exercise type and tool has an entry, reachable from the contents.
    await expect(page.getByTestId("handbook-entry")).toHaveCount(25);
    await page.getByTestId("handbook-contents").getByRole("link", { name: "Strategic situations" }).click();
    await expect(page).toHaveURL(/#strategy$/);
  });

  test("the path shows where you are: section, then page", async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const [path, section, here] of [
      // The exercise page goes last: leaving it mid-load can abort the next goto.
      ["/tracks", "Practice", "Tracks"],
      ["/geo", "Labs", "Geo Lab"],
      ["/simulators", "Labs", "Simulators"],
      ["/terms", "History", "Terms"],
      ["/reasoning", "Practice", "New exercise"],
      ["/exercise/evaluative", "Practice", "Evaluative"],
    ] as const) {
      // A busy dev server can abort a goto that follows a heavy page; one retry.
      await gotoAuthenticated(page, path).catch(() => gotoAuthenticated(page, path));
      await expect(nav.getByRole("link", { name: section, exact: true })).toHaveClass(/font-medium/);
      await expect(nav.locator('[aria-current="page"]')).toHaveText(here);
    }
  });

  test("Labs opens Geo Lab, with its pages in the row below", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await clickMainNavLink(page, "Labs", "/geo");
    const tabs = page.getByTestId("group-pages");
    await expect(tabs.getByRole("link")).toHaveText(["Geo Lab", "Simulators", "Briefs"]);
    await expect(tabs.getByRole("link", { name: "Geo Lab" })).toHaveAttribute("aria-current", "page");
    await tabs.getByRole("link", { name: "Simulators" }).click();
    await expect(page).toHaveURL(/\/simulators$/);
    await expect(page.getByRole("heading", { name: "Simulators", level: 1 })).toBeVisible();
  });

  test("navigating to /settings via nav link", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await clickMainNavLink(page, "Guide", "/handbook");
    await clickMainNavLink(page, "Settings", "/settings");
  });

  test("navigating to /exercise/history via nav link", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    await clickMainNavLink(page, "History", "/exercise/history");
  });

  test("nav bar persists across route transitions", async ({ page }) => {
    await gotoAuthenticated(page, "/");
    const nav = page.getByRole("navigation", { name: "Main" });

    await clickMainNavLink(page, "Guide", "/handbook");
    await clickMainNavLink(page, "Settings", "/settings");
    await expect(nav).toBeVisible();

    await clickMainNavLink(page, "History", "/exercise/history");
    await expect(nav).toBeVisible();

    await clickMainNavLink(page, "Practice", "/");
    await expect(nav).toBeVisible();
  });

  test("sign out button is in Settings", async ({ page }) => {
    await gotoAuthenticated(page, "/settings");
    await expect(
      page.getByRole("button", { name: "Sign out" }),
    ).toBeVisible();
  });
});

test.describe("Exercise type routing", () => {
  test.beforeEach(async ({ page }) => {
    await bypassFirebaseAuth(page);
    await stubFirestoreReads(page);
  });

  test("unknown exercise type shows 404", async ({ page }) => {
    await gotoAuthenticated(page, "/exercise/nonexistent");
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });

  test("the three exercise types load without 404", async ({ page }) => {
    for (const type of ["analytical", "systems", "evaluative"]) {
      const response = await page.goto(`/exercise/${type}`);
      expect(response?.status()).not.toBe(404);
    }
  });

  test("removed exercise types and pages return 404", async ({ page }) => {
    // The [type] route calls notFound() while streaming, so it shows the 404 page with a 200.
    for (const type of ["sequential", "generative", "combo"]) {
      await page.goto(`/exercise/${type}`);
      await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    }
    for (const path of ["/dashboard", "/math", "/decisions", "/guide"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });
});
