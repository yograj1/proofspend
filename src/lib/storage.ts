import { Receipt, ReportCurrency, SpendingPolicy } from '../types.ts';

const STORAGE_KEY = 'proofspend_session_v2';

export interface PersistedSession {
  batchName: string;
  targetCurrency: ReportCurrency;
  receipts: Receipt[];
  policies: SpendingPolicy[];
  savedAtUtc: string;
}

export async function computeFileHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function loadSessionState(): PersistedSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed || !Array.isArray(parsed.receipts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSessionState(session: PersistedSession): { saved: boolean; strippedMedia?: boolean } {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    return { saved: true };
  } catch {
    // Quota fallback: strip raw base64Data while preserving structured fields, audit trails, and imageUrls
    try {
      const compact: PersistedSession = {
        ...session,
        receipts: session.receipts.map((r) => ({
          ...r,
          base64Data: undefined,
          imageUrl: r.imageUrl && r.imageUrl.startsWith('data:') && r.imageUrl.length > 200_000 ? undefined : r.imageUrl,
        })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      return { saved: true, strippedMedia: true };
    } catch {
      return { saved: false };
    }
  }
}

export function clearSessionState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
