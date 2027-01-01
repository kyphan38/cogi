import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Vercel's runtime refuses require() of an ES module, while plain Node 24
// allows it. So a dependency update can pass locally and break login in
// production. Load the Admin SDK with the same limit here.
describe("firebase-admin on the Vercel runtime", () => {
  it.each(["app", "auth", "firestore"])("loads firebase-admin/%s without require(esm)", (name) => {
    const result = spawnSync(
      process.execPath,
      ["--no-experimental-require-module", "-e", `require("firebase-admin/${name}")`],
      { encoding: "utf8" },
    );
    expect(result.stderr).not.toContain("ERR_REQUIRE_ESM");
    expect(result.status).toBe(0);
  }, 30_000);
});
