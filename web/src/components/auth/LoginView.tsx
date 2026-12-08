"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  getRedirectResult,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
} from "firebase/auth";
import { cn } from "@/lib/utils";
import { getFirebaseAuth } from "@/lib/auth/firebase-client";
import { EMULATOR_EMAIL, USE_EMULATORS } from "@/lib/emulator";

/** iPhone, iPad (iPadOS says "Macintosh") or the home-screen app. */
function prefersRedirect(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios || standalone;
}

function errorCode(err: unknown): string {
  return (err as { code?: string })?.code ?? "";
}

function signInMessage(err: unknown): string | null {
  switch (errorCode(err)) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The sign-in window closed. Please try again.";
    case "auth/network-request-failed":
      return "No network connection. Check your connection and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not allowed to sign in.";
    default:
      return "Sign-in failed. Please try again.";
  }
}

// Set right before a redirect sign-in and cleared once its result is in, so
// the login page skips getRedirectResult (and the iframe it loads) otherwise.
const REDIRECT_FLAG = "cogi.authRedirect";

function hasRedirectFlag(): boolean {
  try {
    return sessionStorage.getItem(REDIRECT_FLAG) === "1";
  } catch {
    return true; // no storage: check, as before
  }
}

function clearRedirectFlag() {
  try {
    sessionStorage.removeItem(REDIRECT_FLAG);
  } catch {
    // No storage: nothing to clear.
  }
}

async function redirectSignIn(auth: Auth, provider: GoogleAuthProvider) {
  try {
    sessionStorage.setItem(REDIRECT_FLAG, "1");
  } catch {
    // No storage: hasRedirectFlag already returns true.
  }
  try {
    await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
  } catch (err) {
    clearRedirectFlag();
    throw err;
  }
}

type LoginViewProps = {
  appName: string;
  subtitle?: string;
  className?: string;
  /** Error from the caller, e.g. the server session could not start. */
  externalError?: string | null;
};

export function LoginView({ appName, subtitle, className, externalError }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Back from a redirect sign-in: success goes through onAuthStateChanged in
  // LoginClientPage, only errors need showing here.
  useEffect(() => {
    // Only after our own redirect: the resolver loads the Google sign-in iframe.
    if (!hasRedirectFlag()) return;
    setLoading(true);
    getRedirectResult(getFirebaseAuth(), browserPopupRedirectResolver)
      .catch((err) => {
        console.warn("[auth] redirect result failed", err);
        setError(signInMessage(err));
      })
      .finally(() => {
        clearRedirectFlag();
        setLoading(false);
      });
  }, []);

  const onGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    const auth = getFirebaseAuth();
    // Emulator: sign in at once with a fake Google token (the emulator accepts
    // unsigned JSON). No popup, no real account.
    if (USE_EMULATORS) {
      try {
        const token = JSON.stringify({ sub: "dev-cogi", email: EMULATOR_EMAIL, email_verified: true });
        await signInWithCredential(auth, GoogleAuthProvider.credential(token));
      } catch (err) {
        setError(signInMessage(err));
      } finally {
        setLoading(false);
      }
      return;
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    // Redirect only works when the auth handler is on this same domain
    // (see rewrites in next.config.ts); otherwise Safari loses the result.
    const sameDomainHandler = auth.config.authDomain === window.location.host;
    try {
      if (sameDomainHandler && prefersRedirect()) {
        await redirectSignIn(auth, provider);
        return; // the page navigates away
      }
      await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    } catch (err) {
      const code = errorCode(err);
      if (sameDomainHandler && code === "auth/popup-blocked") {
        try {
          await redirectSignIn(auth, provider);
          return;
        } catch (redirectErr) {
          setError(signInMessage(redirectErr));
        }
      } else {
        setError(signInMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  // Same login screen as every ws/app app (after hodi): icon, name, one short
  // line, one outlined "Continue with Google" button. No Google logo.
  return (
    <main
      className={cn(
        "mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col items-center justify-center gap-8 bg-background px-5 pb-[12dvh] text-center",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <Image src="/branding/cogi-icon.svg" alt="" width={40} height={40} />
        <div>
          <h1 className="text-page font-medium tracking-tight text-foreground">{appName}</h1>
          {subtitle ? <p className="mt-1 text-body text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>

      <button
        type="button"
        onClick={() => void onGoogleSignIn()}
        disabled={loading}
        className="w-full max-w-xs rounded-full border border-border px-4 py-3 text-body text-foreground transition-colors hover:bg-foreground/[0.06] disabled:opacity-40"
      >
        {loading ? "Signing in…" : "Continue with Google"}
      </button>

      {error || externalError ? (
        <p role="alert" className="max-w-xs text-body text-muted-foreground">
          {error ?? externalError}
        </p>
      ) : null}
    </main>
  );
}
