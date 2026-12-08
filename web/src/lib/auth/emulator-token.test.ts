import { describe, expect, it } from "vitest";
import { readEmulatorToken } from "./emulator-token";

const NOW = 1_800_000_000;

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function token(header: object, payload: object, signature = ""): string {
  return `${b64url(header)}.${b64url(payload)}.${signature}`;
}

const good = {
  sub: "u1",
  email: "dev@cogi.test",
  iss: "https://securetoken.google.com/demo-cogi",
  aud: "demo-cogi",
  exp: NOW + 60,
};

describe("readEmulatorToken", () => {
  it("accepts an unexpired emulator token for the project", () => {
    expect(readEmulatorToken(token({ alg: "none" }, good), "demo-cogi", NOW)?.email).toBe("dev@cogi.test");
  });

  it("rejects a signed token", () => {
    expect(readEmulatorToken(token({ alg: "RS256" }, good, "sig"), "demo-cogi", NOW)).toBeNull();
  });

  it("rejects another project", () => {
    expect(readEmulatorToken(token({ alg: "none" }, good), "kyphan38-cogi-app", NOW)).toBeNull();
  });

  it("rejects an expired token", () => {
    expect(readEmulatorToken(token({ alg: "none" }, { ...good, exp: NOW }), "demo-cogi", NOW)).toBeNull();
  });

  it("rejects a token with a signature part", () => {
    expect(readEmulatorToken(token({ alg: "none" }, good, "sig"), "demo-cogi", NOW)).toBeNull();
  });

  it("reads non-ASCII claims", () => {
    const t = token({ alg: "none" }, { ...good, name: "Kỳ" });
    expect((readEmulatorToken(t, "demo-cogi", NOW) as { name?: string } | null)?.name).toBe("Kỳ");
  });

  it("rejects garbage", () => {
    expect(readEmulatorToken("not-a-token", "demo-cogi", NOW)).toBeNull();
    expect(readEmulatorToken("a.b.c", "demo-cogi", NOW)).toBeNull();
  });
});
