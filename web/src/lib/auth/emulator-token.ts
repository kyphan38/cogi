// Reads an Auth emulator ID token. The emulator does not sign tokens
// (alg "none"), so only call this in emulator mode (lib/emulator.ts).

export type EmulatorTokenPayload = {
  sub?: string;
  user_id?: string;
  email?: string;
  iss?: string;
  aud?: string;
  exp?: number;
};

function decodePart(part: string): unknown {
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "="));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/** Payload of an unexpired emulator token for this project, else null. */
export function readEmulatorToken(
  token: string,
  projectId: string,
  nowSeconds: number,
): EmulatorTokenPayload | null {
  const parts = token.split(".");
  // Unsigned: "header.payload." with an empty signature.
  if (parts.length !== 3 || parts[2] !== "") return null;
  try {
    const header = decodePart(parts[0]!) as { alg?: string };
    const payload = decodePart(parts[1]!) as EmulatorTokenPayload;
    if (header.alg !== "none") return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (payload.aud !== projectId) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) return null;
    if (typeof payload.sub !== "string" || payload.sub === "") return null;
    return payload;
  } catch {
    return null;
  }
}
