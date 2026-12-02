import { describe, expect, it } from "vitest";
import { createOneAtATime } from "./one-at-a-time";

function deferred() {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("createOneAtATime", () => {
  it("drops a second call while the first is still running", async () => {
    const once = createOneAtATime();
    const first = deferred();
    let runs = 0;
    const job = () => {
      runs++;
      return first.promise;
    };
    const a = once(job);
    const b = once(job);
    expect(runs).toBe(1);
    first.resolve();
    await Promise.all([a, b]);
    expect(runs).toBe(1);
  });

  it("runs again once the first call has finished", async () => {
    const once = createOneAtATime();
    let runs = 0;
    await once(async () => {
      runs++;
    });
    await once(async () => {
      runs++;
    });
    expect(runs).toBe(2);
  });

  it("frees itself after a failure and passes the error on", async () => {
    const once = createOneAtATime();
    await expect(
      once(async () => {
        throw new Error("Load failed");
      }),
    ).rejects.toThrow("Load failed");
    let ran = false;
    await once(async () => {
      ran = true;
    });
    expect(ran).toBe(true);
  });

  it("keeps separate guards apart", async () => {
    const a = createOneAtATime();
    const b = createOneAtATime();
    const hold = deferred();
    let runs = 0;
    const pending = a(() => {
      runs++;
      return hold.promise;
    });
    await b(async () => {
      runs++;
    });
    expect(runs).toBe(2);
    hold.resolve();
    await pending;
  });
});
