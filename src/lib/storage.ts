import { Receipt, ReportCurrency, SpendingPolicy } from '../types.ts';

const LEGACY_STORAGE_KEY = 'proofspend_session_v2';
const STORAGE_PREFIX = 'proofspend_media_cache_v3_';

export interface PersistedSession {
  batchName: string;
  targetCurrency: ReportCurrency;
  receipts: Receipt[];
  policies: SpendingPolicy[];
  savedAtUtc: string;
}

function keyForUser(uid?: string): string {
  return uid ? `${STORAGE_PREFIX}${uid}` : LEGACY_STORAGE_KEY;
}

export async function computeFileHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function loadSessionState(uid?: string): PersistedSession | null {
  try {
    const raw = window.localStorage.getItem(keyForUser(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed || !Array.isArray(parsed.receipts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSessionState(
  session: PersistedSession,
  uid?: string
): { saved: boolean; strippedMedia?: boolean } {
  const storageKey = keyForUser(uid);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(session));
    return { saved: true };
  } catch {
    // Quota fallback: strip raw base64Data while preserving structured fields, audit trails, and small imageUrls
    try {
      const compact: PersistedSession = {
        ...session,
        receipts: session.receipts.map((r) => ({
          ...r,
          base64Data: undefined,
          imageUrl:
            r.imageUrl && r.imageUrl.startsWith('data:') && r.imageUrl.length > 200_000
              ? undefined
              : r.imageUrl,
        })),
      };
      window.localStorage.setItem(storageKey, JSON.stringify(compact));
      return { saved: true, strippedMedia: true };
    } catch {
      return { saved: false };
    }
  }
}

export function clearSessionState(uid?: string): void {
  try {
    window.localStorage.removeItem(keyForUser(uid));
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
