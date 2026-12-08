// Generated from _shared/modules/data/draftStorage.ts. Edit there, then run: ws kit sync
// draft-storage v1 - UID-scoped localStorage drafts with TTL and timestamp guard.

export interface DraftEnvelope<T> {
  v: 1;
  savedAt: number;
  data: T;
}

const DEFAULT_TTL_MS = 7 * 86_400_000;

export function draftKey(app: string, uid: string, scope: string): string {
  return `${app}.draft.v1.${uid}.${scope}`;
}

export function writeLocalDraft<T>(key: string, data: T, now = Date.now()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const env: DraftEnvelope<T> = { v: 1, savedAt: now, data };
    localStorage.setItem(key, JSON.stringify(env));
  } catch {
    // Private mode or quota full.
  }
}

export function readLocalDraft<T>(
  key: string,
  opts: { ttlMs?: number; minSavedAt?: number; now?: number } = {},
): DraftEnvelope<T> | null {
  if (typeof localStorage === 'undefined') return null;
  const now = opts.now ?? Date.now();
  const ttlMs = opts.ttlMs ?? DEFAULT_TTL_MS;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftEnvelope<T>>;
    if (parsed?.v !== 1 || typeof parsed.savedAt !== 'number' || !('data' in parsed)) {
      localStorage.removeItem(key);
      return null;
    }
    if (now - parsed.savedAt > ttlMs) {
      localStorage.removeItem(key);
      return null;
    }
    // Ignore local drafts older than the server document.
    if (typeof opts.minSavedAt === 'number' && parsed.savedAt <= opts.minSavedAt) {
      return null;
    }
    return parsed as DraftEnvelope<T>;
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
    return null;
  }
}

export function clearLocalDraft(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}
