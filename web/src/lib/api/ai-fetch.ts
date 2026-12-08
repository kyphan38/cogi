import { getFirebaseAuth } from "@/lib/auth/firebase-client";
import { getLanguageLevelForRequest } from "@/lib/db/settings";
import { NETWORK_MESSAGE, isNetworkError } from "@/shared/errors/networkError";

function isE2EAuthBypass(): boolean {
  return (
    typeof window !== "undefined" &&
    !!(window as unknown as Record<string, unknown>).__E2E_AUTH_BYPASS__
  );
}

/**
 * Merge the current Language Level setting into a JSON request body, unless the
 * caller already set it explicitly. This lets every `/api/ai/*` call stay
 * language-aware without each call site having to fetch and thread the setting
 * itself.
 */
async function withLanguageLevel(
  body: BodyInit | null | undefined,
): Promise<BodyInit | null | undefined> {
  if (typeof body !== "string") return body;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return body;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return body;
  const obj = parsed as Record<string, unknown>;
  if ("languageLevel" in obj) return body;
  const languageLevel = await getLanguageLevelForRequest();
  return JSON.stringify({ ...obj, languageLevel });
}

/**
 * fetch() that turns a dropped connection (iOS "Load failed" when the app goes to the
 * background) into a clear message. AbortError passes through untouched.
 */
async function sendOrExplain(path: string, init: RequestInit | undefined): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch (e) {
    if (isNetworkError(e)) throw new Error(NETWORK_MESSAGE, { cause: e });
    throw e;
  }
}

/**
 * POST (or other) to `/api/ai/...` with Firebase ID token when available.
 */
export async function aiFetch(path: string, init?: RequestInit): Promise<Response> {
  const body = await withLanguageLevel(init?.body);
  const resolvedInit: RequestInit | undefined = init ? { ...init, body } : init;

  if (isE2EAuthBypass()) {
    const headers = new Headers(resolvedInit?.headers);
    if (resolvedInit?.body != null && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return sendOrExplain(path, { ...resolvedInit, headers });
  }

  const auth = getFirebaseAuth();
  // A page can render from last session's uid before auth has answered.
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    return Promise.reject(new Error("Not signed in - please refresh and sign in again."));
  }
  const headers = new Headers(resolvedInit?.headers);
  let idToken: string;
  try {
    idToken = await user.getIdToken();
  } catch {
    return Promise.reject(
      new Error("Session expired - please refresh the page to sign in again."),
    );
  }
  headers.set("Authorization", `Bearer ${idToken}`);
  if (resolvedInit?.body != null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return sendOrExplain(path, { ...resolvedInit, headers });
}

/**
 * Parse an AI fetch response with proper HTTP status checking.
 * Throws a user-friendly Error when the response is not OK,
 * instead of letting JSON.parse fail on HTML error pages.
 */
export async function safeAiJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg: string;
    try {
      const body = (await res.json()) as { error?: string };
      msg = body.error || `Server error (${res.status})`;
      if (res.status === 401 || res.status === 403) {
        // Auth errors from the server are technical ("Missing auth token"); keep them
        // for debugging and show the learner what to do instead.
        console.warn(`[ai-fetch] ${res.status}: ${msg}`);
        msg = "Your session has expired. Refresh the page and sign in again.";
      }
    } catch {
      msg =
        res.status === 504
          ? "Exercise generation timed out. Please try again."
          : `Server error (${res.status}). Please try again.`;
    }
    throw new Error(msg);
  }
  try {
    return (await res.json()) as T;
  } catch (e) {
    // The connection can also drop while the body is still arriving.
    if (isNetworkError(e)) throw new Error(NETWORK_MESSAGE, { cause: e });
    throw e;
  }
}
