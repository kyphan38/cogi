import { describe, expect, it } from "vitest";
import { createConfirmController } from "./confirm-controller";

describe("createConfirmController", () => {
  it("resolves boolean confirm requests", async () => {
    const ctrl = createConfirmController();
    expect(ctrl.current()).toBeNull();

    const p1 = ctrl.ask({
      title: "Delete this forecast?",
      confirmLabel: "Delete",
      destructive: true,
    });
    expect(ctrl.current()?.title).toBe("Delete this forecast?");
    ctrl.resolveCurrent("confirm");
    await expect(p1).resolves.toBe(true);

    const p2 = ctrl.ask({
      title: "Discard work?",
      confirmLabel: "Discard",
      destructive: true,
    });
    ctrl.resolveCurrent("cancel");
    await expect(p2).resolves.toBe(false);
    expect(ctrl.current()).toBeNull();
  });

  it("supports three-way choice requests", async () => {
    const ctrl = createConfirmController();

    const p1 = ctrl.askChoice({
      title: "Import mode?",
      confirmLabel: "Merge",
      secondaryLabel: "Replace",
    });
    expect(ctrl.current()?.secondaryLabel).toBe("Replace");
    ctrl.resolveCurrent("secondary");
    await expect(p1).resolves.toBe("secondary");

    const p2 = ctrl.askChoice({
      title: "Import mode?",
      confirmLabel: "Merge",
      secondaryLabel: "Replace",
    });
    ctrl.resolveCurrent("cancel");
    await expect(p2).resolves.toBe("cancel");
  });

  it("queues concurrent requests in FIFO order and cancels all on cleanup", async () => {
    const ctrl = createConfirmController();
    const titles: Array<string | null> = [];
    const unsubscribe = ctrl.subscribe(() => {
      titles.push(ctrl.current()?.title ?? null);
    });

    const p1 = ctrl.ask({ title: "First?", confirmLabel: "Yes" });
    const p2 = ctrl.askChoice({
      title: "Second?",
      confirmLabel: "Merge",
      secondaryLabel: "Replace",
    });
    expect(ctrl.current()?.title).toBe("First?");

    ctrl.cancelAll();
    await expect(p1).resolves.toBe(false);
    await expect(p2).resolves.toBe("cancel");
    expect(ctrl.current()).toBeNull();
    expect(titles).toEqual(["First?", null]);

    // Resolving when empty is a safe no-op.
    ctrl.resolveCurrent("confirm");
    expect(ctrl.current()).toBeNull();
    unsubscribe();
  });
});
