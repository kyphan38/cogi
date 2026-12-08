"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { onIdTokenChanged, signOut } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/auth/firebase-client";
import { hasAllowlistConfig, isAllowedUser } from "@/lib/auth/allowed-user";
import { noSubscribe, readUidHint, writeUidHint } from "@/lib/auth/uid-hint";
import { awaitRouterReplace } from "@/lib/nav/await-router-replace";

type FirebaseAuthGateProps = {
  children: React.ReactNode;
};

function isAbortError(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "name" in e &&
    (e as { name: string }).name === "AbortError"
  );
}

/**
 * With last session's uid on this device (uid-hint.ts), children show at once
 * without waiting for Firebase Auth. Only a signed-out or not-allowed answer
 * goes to /login.
 */
export function FirebaseAuthGate({ children }: FirebaseAuthGateProps) {
  const router = useRouter();
  const pathname = usePathname();
  // Always start "loading" so SSR and the first client render match (avoids hydration
  // mismatch when E2E sets __E2E_AUTH_BYPASS__ via init script).
  // "out": auth said signed out or not allowed. Children hide at once, even with a hint.
  const [status, setStatus] = useState<"loading" | "ready" | "out">("loading");
  const authListenerEpoch = useRef(0);
  const hint = useSyncExternalStore(noSubscribe, readUidHint, () => "");

  const targetNext = useMemo(() => {
    if (!pathname || pathname === "/") return "";
    return `?next=${encodeURIComponent(pathname)}`;
  }, [pathname]);

  /** No AbortSignal: aborting session fetch produced AbortErrors that Next dev still logged as unhandled. */
  const syncServerSession = useCallback(async (idToken: string | null) => {
    const method = idToken ? "POST" : "DELETE";
    try {
      await fetch("/api/auth/session", {
        method,
        headers: idToken ? { "Content-Type": "application/json" } : undefined,
        body: idToken ? JSON.stringify({ idToken }) : undefined,
      });
    } catch (e) {
      if (isAbortError(e)) return;
      // Best-effort sync; Edge proxy still checks session cookie for allowlisted deployments.
    }
  }, []);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      (window as unknown as Record<string, unknown>).__E2E_AUTH_BYPASS__
    ) {
      // E2E only: there is no auth listener to wait for, so mark ready once on mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus("ready");
      return;
    }
    const epoch = ++authListenerEpoch.current;
    const auth = getFirebaseAuth();
    const unsub = onIdTokenChanged(auth, (user) => {
      void (async () => {
        try {
          if (!hasAllowlistConfig()) {
            if (!user) {
              writeUidHint(null);
              setStatus("out");
              await syncServerSession(null);
              if (epoch !== authListenerEpoch.current) return;
              await awaitRouterReplace(router, `/login${targetNext}`);
              return;
            }
            const idToken = await user.getIdToken();
            await syncServerSession(idToken);
            if (epoch !== authListenerEpoch.current) return;
            writeUidHint(user.uid);
            setStatus("ready");
            return;
          }
          if (isAllowedUser(user)) {
            const idToken = await user?.getIdToken();
            await syncServerSession(idToken ?? null);
            if (epoch !== authListenerEpoch.current) return;
            writeUidHint(user?.uid ?? null);
            setStatus("ready");
            return;
          }
          writeUidHint(null);
          setStatus("out");
          await syncServerSession(null);
          if (epoch !== authListenerEpoch.current) return;
          if (user) {
            await signOut(auth);
          }
          if (epoch !== authListenerEpoch.current) return;
          await awaitRouterReplace(router, `/login${targetNext}`);
        } catch (e) {
          if (isAbortError(e)) return;
          console.error("[FirebaseAuthGate] onIdTokenChanged", e);
        }
      })().catch((e) => {
        if (isAbortError(e)) return;
        console.error("[FirebaseAuthGate] onIdTokenChanged (async)", e);
      });
    });
    return () => {
      unsub();
      authListenerEpoch.current++;
    };
  }, [router, syncServerSession, targetNext]);

  if (status === "out" || (status === "loading" && !hint)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-8 text-body text-muted-foreground">
        Checking access...
      </div>
    );
  }

  return <>{children}</>;
}
