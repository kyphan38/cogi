import "server-only";

import { App, cert, getApps, initializeApp } from "firebase-admin/app";
import { Auth, getAuth } from "firebase-admin/auth";
import { Firestore, getFirestore } from "firebase-admin/firestore";
import {
  EMULATOR_AUTH_HOST,
  EMULATOR_FIRESTORE_HOST,
  EMULATOR_PROJECT_ID,
  USE_EMULATORS,
} from "@/lib/emulator";

function readFirebaseAdminEnv() {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Missing Firebase Admin env. Required: FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, FIREBASE_ADMIN_PRIVATE_KEY.",
    );
  }

  return { projectId, clientEmail, privateKey };
}

let appSingleton: App | null = null;
let authSingleton: Auth | null = null;

export function getFirebaseAdminApp(): App {
  // With emulator hosts set, the Admin SDK trusts unsigned tokens. Only the
  // local emulator mode may set them.
  if (!USE_EMULATORS && (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST)) {
    throw new Error("[firebaseAdmin] Emulator host env is set outside emulator mode.");
  }
  if (appSingleton) return appSingleton;

  if (getApps().length > 0) {
    appSingleton = getApps()[0]!;
    return appSingleton;
  }

  if (USE_EMULATORS) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = EMULATOR_AUTH_HOST;
    process.env.FIRESTORE_EMULATOR_HOST = EMULATOR_FIRESTORE_HOST;
    appSingleton = initializeApp({ projectId: EMULATOR_PROJECT_ID });
    return appSingleton;
  }
  const serviceAccount = readFirebaseAdminEnv();
  appSingleton = initializeApp({ credential: cert(serviceAccount) });
  return appSingleton;
}

export function getFirebaseAdminAuth(): Auth {
  if (authSingleton) return authSingleton;
  authSingleton = getAuth(getFirebaseAdminApp());
  return authSingleton;
}

let dbSingleton: Firestore | null = null;

export function getFirebaseAdminDb(): Firestore {
  if (dbSingleton) return dbSingleton;
  dbSingleton = getFirestore(getFirebaseAdminApp());
  return dbSingleton;
}
