import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { EMULATOR_PROJECT_ID, USE_EMULATORS } from "@/lib/emulator";
import { readEmulatorToken } from "@/lib/auth/emulator-token";

type FirebaseTokenPayload = JWTPayload & {
  user_id?: string;
  email?: string;
};

function norm(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
const allowedUid =
  process.env.ALLOWED_USER_UID?.trim() || process.env.NEXT_PUBLIC_ALLOWED_USER_UID?.trim() || "";
const allowedEmail = norm(
  process.env.ALLOWED_USER_EMAIL || process.env.NEXT_PUBLIC_ALLOWED_EMAIL || "",
);
export const AUTH_SESSION_COOKIE_NAME = process.env.AUTH_COOKIE_NAME?.trim() || "cogi_session";

const jwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

export function hasEdgeAllowlistConfig(): boolean {
  return Boolean(allowedUid || allowedEmail);
}

export function isEdgeAllowedUser(payload: FirebaseTokenPayload): boolean {
  const uid = (payload.user_id ?? payload.sub ?? "").trim();
  if (allowedUid && uid === allowedUid) return true;
  if (allowedEmail && norm(payload.email) === allowedEmail) return true;
  return false;
}

export async function verifyFirebaseJwt(token: string): Promise<FirebaseTokenPayload | null> {
  // Emulator tokens are unsigned: accept them only in local emulator mode.
  if (USE_EMULATORS) {
    return token ? readEmulatorToken(token, EMULATOR_PROJECT_ID, Math.floor(Date.now() / 1000)) : null;
  }
  if (!projectId || !token) return null;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    return payload as FirebaseTokenPayload;
  } catch {
    return null;
  }
}

export function readBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const m = authHeader.match(/^Bearer\s+(.+)$/i);
  return m ? m[1]!.trim() : null;
}
