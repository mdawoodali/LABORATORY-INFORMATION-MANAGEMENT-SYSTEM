import { get, set } from 'idb-keyval';
import { ensureBackupFolder } from './backupValidator';

export interface CachedReceiptRecord {
  id: string;
  password?: string;
  data: any;
  created_at?: string;
}

const CACHE_KEY = 'lims_cached_receipts_v1';

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
}

/**
 * Recursively collects all `.json` receipt backup files inside a Tauri directory.
 */
async function collectJsonFiles(dirPath: string, readDirFn: any, maxDepth = 6): Promise<string[]> {
  if (maxDepth <= 0) return [];
  const results: string[] = [];
  try {
    const entries = await readDirFn(dirPath);
    for (const entry of entries) {
      const name = entry.name;
      if (!name) continue;
      const sep = dirPath.endsWith('\\') || dirPath.endsWith('/') ? '' : '\\';
      const fullPath = `${dirPath}${sep}${name}`;
      if (entry.isDirectory) {
        const nested = await collectJsonFiles(fullPath, readDirFn, maxDepth - 1);
        results.push(...nested);
      } else if (name.toLowerCase().endsWith('.json')) {
        results.push(fullPath);
      }
    }
  } catch {
    // Ignore unreadable subdirectories
  }
  return results;
}

/**
 * Scans the local Tauri backup folder (`LIMS BACKUP`) for `.json` backups.
 */
export async function scanTauriLocalBackups(): Promise<CachedReceiptRecord[]> {
  if (!isTauriEnv()) return [];

  try {
    const { desktopDir } = await import('@tauri-apps/api/path');
    const { readDir, readTextFile, exists } = await import('@tauri-apps/plugin-fs');

    let basePath = localStorage.getItem('sr_backuppath');
    if (!basePath) {
      try {
        basePath = await desktopDir();
      } catch {
        basePath = 'D:\\';
      }
    }

    const primaryTarget = await ensureBackupFolder(basePath);
    const baseValidPath = typeof primaryTarget === 'string' ? primaryTarget : `${basePath}\\LIMS BACKUP`;

    if (!(await exists(baseValidPath))) return [];

    const jsonPaths = await collectJsonFiles(baseValidPath, readDir);
    const records: CachedReceiptRecord[] = [];

    for (const filePath of jsonPaths) {
      try {
        const raw = await readTextFile(filePath);
        const parsed = JSON.parse(raw);
        if (parsed && parsed.id && parsed.data) {
          records.push({
            id: String(parsed.id),
            password: parsed.password,
            data: parsed.data,
            created_at: parsed.created_at,
          });
        }
      } catch {
        // Ignore malformed JSON files
      }
    }

    return records;
  } catch (err) {
    console.warn('[OfflineCache] Failed to scan Tauri backups:', err);
    return [];
  }
}

/**
 * Saves receipts fetched from Supabase into IndexedDB for offline resilience.
 */
export async function saveReceiptsCache(receipts: CachedReceiptRecord[]): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await set(CACHE_KEY, receipts);
  } catch (err) {
    console.warn('[OfflineCache] Failed to write IndexedDB cache:', err);
  }
}

/**
 * Upserts a single receipt into IndexedDB cache (and writes JSON backup in Tauri if available).
 */
export async function upsertReceiptCache(receipt: CachedReceiptRecord): Promise<void> {
  if (typeof window === 'undefined' || !receipt?.id) return;
  try {
    const existing = ((await get(CACHE_KEY)) as CachedReceiptRecord[] | undefined) || [];
    const idx = existing.findIndex((r) => r.id === receipt.id);
    const recordWithTimestamp: CachedReceiptRecord = {
      ...receipt,
      created_at: receipt.created_at || (idx >= 0 ? existing[idx].created_at : new Date().toISOString()),
    };

    const updated =
      idx >= 0
        ? existing.map((r, i) => (i === idx ? recordWithTimestamp : r))
        : [recordWithTimestamp, ...existing];

    await set(CACHE_KEY, updated);
  } catch (err) {
    console.warn('[OfflineCache] Failed to upsert cache record:', err);
  }
}

/**
 * Removes a receipt from IndexedDB cache when deleted.
 */
export async function deleteReceiptCache(id: string): Promise<void> {
  if (typeof window === 'undefined' || !id) return;
  try {
    const existing = ((await get(CACHE_KEY)) as CachedReceiptRecord[] | undefined) || [];
    await set(
      CACHE_KEY,
      existing.filter((r) => r.id !== id)
    );
  } catch (err) {
    console.warn('[OfflineCache] Failed to delete cache record:', err);
  }
}

/**
 * Loads all locally known receipts from IndexedDB and (if on Desktop) `LIMS BACKUP` JSON files.
 */
export async function loadOfflineReceipts(): Promise<CachedReceiptRecord[]> {
  if (typeof window === 'undefined') return [];

  const byId = new Map<string, CachedReceiptRecord>();

  try {
    const cached = ((await get(CACHE_KEY)) as CachedReceiptRecord[] | undefined) || [];
    for (const item of cached) {
      if (item?.id) byId.set(item.id, item);
    }
  } catch {
    // Ignore IDB read failures
  }

  const tauriBackups = await scanTauriLocalBackups();
  for (const item of tauriBackups) {
    if (item?.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tB - tA;
  });
}

/**
 * Finds a single cached/backed-up receipt by ID when cloud DB is offline.
 */
export async function getOfflineReceiptById(id: string): Promise<CachedReceiptRecord | null> {
  if (!id) return null;
  const all = await loadOfflineReceipts();
  return all.find((r) => r.id === id) || null;
}
