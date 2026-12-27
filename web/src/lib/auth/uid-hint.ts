"use client";

// Last signed-in uid on this device (same idea as logi, legi, hodi, navi).
// With it, pages and Firestore reads start from the local cache before
// Firebase Auth has read IndexedDB. If auth then says signed out or not
// allowed, FirebaseAuthGate goes to /login and the hint is cleared.

import { clearKept } from "@/shared/data/kept";

const UID_HINT_KEY = "cogi.uid";

let authKnown = false;

export function readUidHint(): string {
  try {
    return localStorage.getItem(UID_HINT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeUidHint(uid: string | null): void {
  // Signed out or another account: nothing of the last one stays in memory.
  if (uid !== readUidHint()) clearKept();
  try {
    if (uid) localStorage.setItem(UID_HINT_KEY, uid);
    else localStorage.removeItem(UID_HINT_KEY);
  } catch {
    // Private mode: no hint, pages wait for auth as before.
  }
}

/** For useSyncExternalStore: the hint is read once, it does not change while a page is open. */
export const noSubscribe = () => () => {};

/** Called on Firebase Auth's first answer (firebase-client.ts). */
export function markAuthKnown(): void {
  authKnown = true;
}

/** Last session's uid while auth is still loading, "" once auth has answered. */
export function pendingUidHint(): string {
  return authKnown ? "" : readUidHint();
}
