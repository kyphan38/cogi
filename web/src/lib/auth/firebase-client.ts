"use client";

import { FirebaseApp, FirebaseOptions, getApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
} from "firebase/auth";
import {
  Firestore,
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";
import { markAuthKnown, pendingUidHint } from "@/lib/auth/uid-hint";
import { DB_ID } from "@/lib/firebase-db-id";
import {
  EMULATOR_AUTH_HOST,
  EMULATOR_FIRESTORE_HOST,
  EMULATOR_PROJECT_ID,
  USE_EMULATORS,
} from "@/lib/emulator";

// Hot reload re-runs this module but the SDK keeps its instances, and a second
// connect*Emulator call on a started instance throws: connect each one once.
const emulatorConnected: WeakSet<object> = ((globalThis as { __cogiEmu?: WeakSet<object> }).__cogiEmu ??=
  new WeakSet());

function connectOnce(target: object, connect: () => void): void {
  if (!USE_EMULATORS || emulatorConnected.has(target)) return;
  emulatorConnected.add(target);
  connect();
}

function readFirebaseConfig(): FirebaseOptions {
  // Emulator mode needs no real project config (see lib/emulator.ts).
  if (USE_EMULATORS) {
    return {
      apiKey: "demo-key",
      authDomain: `${EMULATOR_PROJECT_ID}.firebaseapp.com`,
      projectId: EMULATOR_PROJECT_ID,
      appId: "demo-app",
    };
  }
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim();
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim();
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    throw new Error(
      "Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_APP_ID.",
    );
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    messagingSenderId,
    storageBucket,
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedFirestore: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  const config = readFirebaseConfig();
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(config);
  return cachedApp;
}

/**
 * Auth without a popup/redirect resolver (same as logi): with one, every open
 * loads the Google sign-in iframe (~135KB) and waits for it before reporting
 * the signed-in user. LoginView passes the resolver to sign-in calls.
 * Persistence is the list getAuth uses, so existing sessions stay.
 */
function createAuth(firebase: FirebaseApp): Auth {
  if (typeof window === "undefined") return getAuth(firebase);
  try {
    return initializeAuth(firebase, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
  } catch {
    // Hot reload: auth already exists for this app.
    return getAuth(firebase);
  }
}

export function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = createAuth(getFirebaseApp());
  const auth = cachedAuth;
  connectOnce(auth, () => connectAuthEmulator(auth, `http://${EMULATOR_AUTH_HOST}`, { disableWarnings: true }));
  // From auth's first answer on, data access stops using last session's uid.
  if (typeof window !== "undefined") onAuthStateChanged(cachedAuth, markAuthKnown);
  return cachedAuth;
}

export function getFirebaseFirestore(): Firestore {
  if (cachedFirestore) return cachedFirestore;
  const app = getFirebaseApp();
  if (typeof window !== "undefined") {
    try {
      cachedFirestore = initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        DB_ID,
      );
    } catch {
      cachedFirestore = getFirestore(app, DB_ID);
    }
  } else {
    cachedFirestore = getFirestore(app, DB_ID);
  }
  const db = cachedFirestore;
  connectOnce(db, () => {
    const [host, port] = EMULATOR_FIRESTORE_HOST.split(":");
    connectFirestoreEmulator(db, host!, Number(port));
  });
  return cachedFirestore;
}

export function getCurrentUidOrThrow(): string {
  if (
    typeof window !== "undefined" &&
    (window as unknown as Record<string, unknown>).__E2E_AUTH_BYPASS__
  ) {
    return "e2e-test-user-uid";
  }
  // While auth is still loading, last session's uid: reads come from the cache at once.
  const uid = getFirebaseAuth().currentUser?.uid || pendingUidHint();
  if (!uid) {
    throw new Error("Authenticated Firebase user is required for data access.");
  }
  return uid;
}
