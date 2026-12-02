"use client";

import { useEffect, useRef } from "react";
import { getCurrentUidOrThrow } from "@/lib/auth/firebase-client";
import {
  clearLocalDraft,
  draftKey,
  readLocalDraft,
  writeLocalDraft,
} from "@/lib/storage/draft-storage";

export function safeUid(): string {
  try {
    return getCurrentUidOrThrow();
  } catch {
    return "anon";
  }
}

export function cogiDraftKey(scope: string): string {
  return draftKey("cogi", safeUid(), scope);
}

/**
 * Keeps a localStorage draft in sync with `data` when `enabled` is true,
 * and flushes synchronously on `pagehide` (H1).
 */
export function useLocalDraftSync<T>(
  scope: string | null,
  enabled: boolean,
  data: T,
  onRestore?: (saved: T) => void,
  minSavedAt?: number,
): { clear: () => void } {
  const restoredFor = useRef<string | null>(null);
  const latestRef = useRef(data);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pageHideRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!scope || !enabled || restoredFor.current === scope) return;
    restoredFor.current = scope;
    const found = readLocalDraft<T>(cogiDraftKey(scope), { minSavedAt });
    if (found) onRestore?.(found.data);
  }, [scope, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    latestRef.current = data;
    if (!scope || !enabled) return;
    const key = cogiDraftKey(scope);
    const t = setTimeout(() => {
      timerRef.current = null;
      writeLocalDraft(key, latestRef.current);
    }, 250);
    timerRef.current = t;
    const onPageHide = () => writeLocalDraft(key, latestRef.current);
    pageHideRef.current = onPageHide;
    window.addEventListener("pagehide", onPageHide);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pageHideRef.current) {
        window.removeEventListener("pagehide", pageHideRef.current);
        pageHideRef.current = null;
      }
    };
  }, [scope, enabled, data]);

  return {
    clear: () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pageHideRef.current) {
        window.removeEventListener("pagehide", pageHideRef.current);
        pageHideRef.current = null;
      }
      if (scope) clearLocalDraft(cogiDraftKey(scope));
    },
  };
}

export function readSessionJson<T>(key: string): T | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeSessionJson<T>(key: string, value: T | null): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota/private mode errors.
  }
}
