const LEDGER_STORAGE_KEY = 'sr_synced_receipt_ledger';

export interface SyncedLedgerEntry {
  v: 4;
  hash: string;
  path?: string;
}

/**
 * Deterministic JSON serialization that sorts object keys so Postgres jsonb
 * key reordering never invalidates local vs cloud equality checks.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (typeof value === 'string' && value.length > 4096) {
    // Fast deterministic digest for multi-MB base64 images without blocking the main thread
    const mid = Math.floor(value.length / 2);
    return JSON.stringify(
      `__blob:${value.length}:${value.slice(0, 512)}:${value.slice(mid, mid + 512)}:${value.slice(-512)}`
    );
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJsonStringify(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    '{' +
    keys
      .map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`)
      .join(',') +
    '}'
  );
}

/**
 * Computes a deterministic fingerprint for receipt data so desktop backups
 * are only regenerated when cloud data actually differs from the local backup.
 */
export function computeDataFingerprint(data: unknown): string {
  const str = canonicalJsonStringify(data ?? {});
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `v4:${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}-${str.length}`;
}

/**
 * Parses DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, or ISO timestamp into a valid Date.
 */
export function parseReceiptDate(dateStr?: string, createdAt?: string): Date {
  if (dateStr) {
    const trimmed = dateStr.trim();
    if (trimmed.includes('/')) {
      const parts = trimmed.split('/');
      if (parts.length === 3) {
        const d = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const y = parseInt(parts[2], 10);
        const date = new Date(y, m, d);
        if (!isNaN(date.getTime())) return date;
      }
    } else if (trimmed.includes('-')) {
      const parts = trimmed.split('-');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const date = new Date(trimmed);
          if (!isNaN(date.getTime())) return date;
        } else {
          const d = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const y = parseInt(parts[2], 10);
          const date = new Date(y, m, d);
          if (!isNaN(date.getTime())) return date;
        }
      }
    }
  }

  if (createdAt) {
    const cd = new Date(createdAt);
    if (!isNaN(cd.getTime())) return cd;
  }

  return new Date();
}

export function loadSyncedLedger(): Record<string, SyncedLedgerEntry | string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore corrupt ledger
  }
  return {};
}

export function saveSyncedLedger(ledger: Record<string, SyncedLedgerEntry | string>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // ignore storage quota errors
  }
}

export function getSyncedLedgerEntry(
  ledger: Record<string, SyncedLedgerEntry | string>,
  id: string
): SyncedLedgerEntry | null {
  const entry = ledger[id];
  if (entry && typeof entry === 'object' && entry.v === 4 && typeof entry.hash === 'string') {
    return entry;
  }
  return null;
}

export function recordSyncedLedgerEntry(id: string, data: unknown, filePath?: string): void {
  if (!id || typeof window === 'undefined') return;
  const ledger = loadSyncedLedger();
  ledger[id] = {
    v: 4,
    hash: computeDataFingerprint(data),
    path: filePath,
  };
  saveSyncedLedger(ledger);
}
