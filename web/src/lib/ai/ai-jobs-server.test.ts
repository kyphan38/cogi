import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => {} }));

import {
  claimAiJob,
  completeAiJob,
  failAiJob,
  hashJobInput,
  type JobDb,
  type JobDocRef,
  type JobTx,
} from "./ai-jobs-server";

function createFakeDb(): {
  db: JobDb;
  docs: Map<string, Record<string, unknown>>;
  ref: (path: string) => JobDocRef;
} {
  const docs = new Map<string, Record<string, unknown>>();
  const db: JobDb = {
    async runTransaction<R>(fn: (tx: JobTx) => Promise<R>): Promise<R> {
      const staged = new Map<string, Record<string, unknown>>();
      const tx: JobTx = {
        async get(ref) {
          const p = ref.path ?? "default";
          const data = staged.get(p) ?? docs.get(p);
          return {
            exists: data !== undefined,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set(ref, data, opts) {
          const p = ref.path ?? "default";
          const prev = staged.get(p) ?? docs.get(p) ?? {};
          staged.set(p, opts?.merge ? { ...prev, ...structuredClone(data) } : structuredClone(data));
        },
      };
      const res = await fn(tx);
      for (const [k, v] of staged.entries()) {
        docs.set(k, v);
      }
      return res;
    },
  };
  return { db, docs, ref: (path) => ({ path }) };
}

describe("ai-jobs-server (v1)", () => {
  it("claims a fresh job and prevents concurrent duplicate claims before expiry", async () => {
    const { db, ref } = createFakeDb();
    const jobRef = ref("users/u1/settings/aiJob__p1");

    const c1 = await claimAiJob(db, jobRef, {
      kind: "perspective",
      ttlMs: 60_000,
      inputHash: hashJobInput({ a: 1 }),
      now: 1_000,
      newRunId: () => "run-1",
    });
    expect(c1).toEqual({ claimed: true, runId: "run-1" });

    const c2 = await claimAiJob(db, jobRef, {
      kind: "perspective",
      ttlMs: 60_000,
      inputHash: hashJobInput({ a: 2 }),
      now: 10_000,
      newRunId: () => "run-2",
    });
    expect(c2).toEqual({
      claimed: false,
      status: "pending",
      runId: "run-1",
      inputHash: hashJobInput({ a: 1 }),
    });
  });

  it("rejects late run A completion after expiry and run B reclaim (C1)", async () => {
    const { db, docs, ref } = createFakeDb();
    const jobRef = ref("users/u1/settings/aiJob__p1");
    const domainRef = ref("users/u1/exercises/ex1");
    docs.set("users/u1/exercises/ex1", { id: "ex1", aiPerspective: null });

    const c1 = await claimAiJob(db, jobRef, {
      kind: "perspective",
      ttlMs: 5_000,
      now: 1_000,
      newRunId: () => "run-A",
    });
    expect(c1).toEqual({ claimed: true, runId: "run-A" });

    // Run A times out; Run B claims after expiresAt (6_000).
    const c2 = await claimAiJob(db, jobRef, {
      kind: "perspective",
      ttlMs: 5_000,
      now: 7_000,
      newRunId: () => "run-B",
    });
    expect(c2).toEqual({ claimed: true, runId: "run-B" });

    // Run A finishes late and tries to overwrite both job and domain doc.
    const lateOk = await completeAiJob(
      db,
      jobRef,
      "run-A",
      { result: { text: "stale-A" }, now: 8_000 },
      (tx) => tx.set(domainRef, { aiPerspective: "stale-A" }, { merge: true }),
    );
    expect(lateOk).toBe(false);
    expect(docs.get("users/u1/exercises/ex1")?.aiPerspective).toBeNull();
    expect(docs.get("users/u1/settings/aiJob__p1")?.runId).toBe("run-B");
    expect(docs.get("users/u1/settings/aiJob__p1")?.status).toBe("pending");

    // Run A failing late also cannot clobber Run B.
    const lateFail = await failAiJob(db, jobRef, "run-A", "late error", 8_500);
    expect(lateFail).toBe(false);
    expect(docs.get("users/u1/settings/aiJob__p1")?.status).toBe("pending");

    // Run B completes cleanly and updates domain doc atomically.
    const bOk = await completeAiJob(
      db,
      jobRef,
      "run-B",
      { result: { text: "fresh-B" }, now: 9_000 },
      (tx) => tx.set(domainRef, { aiPerspective: "fresh-B" }, { merge: true }),
    );
    expect(bOk).toBe(true);
    expect(docs.get("users/u1/exercises/ex1")?.aiPerspective).toBe("fresh-B");
    expect(docs.get("users/u1/settings/aiJob__p1")?.status).toBe("done");
  });

  it("returns cached done result when inputHash matches", async () => {
    const { db, ref } = createFakeDb();
    const jobRef = ref("users/u1/settings/aiJob__p1");
    const inputHash = hashJobInput({ q: "same" });

    await claimAiJob(db, jobRef, {
      kind: "brief",
      ttlMs: 5_000,
      inputHash,
      now: 1_000,
      newRunId: () => "run-1",
    });
    await completeAiJob(db, jobRef, "run-1", { result: { title: "Cached" }, now: 2_000 });

    const again = await claimAiJob(db, jobRef, {
      kind: "brief",
      ttlMs: 5_000,
      inputHash,
      now: 3_000,
      newRunId: () => "run-2",
    });
    expect(again).toEqual({
      claimed: false,
      status: "done",
      runId: "run-1",
      result: { title: "Cached" },
    });
  });
});
