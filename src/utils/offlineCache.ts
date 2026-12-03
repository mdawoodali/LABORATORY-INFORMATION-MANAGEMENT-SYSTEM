import { del, get, set } from 'idb-keyval';
import { ensureBackupFolder } from './backupValidator';

export interface CachedReceiptRecord {
  id: string;
  password?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  created_at?: string;
}

const LEGACY_CACHE_KEY = 'lims_cached_receipts_v1';
const INDEX_KEY = 'lims_receipt_index_v2';
const ITEM_KEY_PREFIX = 'lims_receipt_item_';

function itemKey(id: string): string {
  return `${ITEM_KEY_PREFIX}${id}`;
}

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
}

/**
 * Recursively collects all `.json` receipt backup files inside a Tauri directory.
 */
async function collectJsonFiles(
  dirPath: string,
  readDirFn: (path: string) => Promise<Array<{ name?: string; isDirectory?: boolean }>>,
  maxDepth = 6
): Promise<string[]> {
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
 * Saves receipts fetched from Supabase into per-ID IndexedDB entries in small
 * yielded batches so caching never blocks the main UI thread.
 */
export async function saveReceiptsCache(receipts: CachedReceiptRecord[]): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const ids = receipts.filter((r) => Boolean(r?.id)).map((r) => r.id);
    await set(INDEX_KEY, ids);

    // Write items in small chunks with yields so large base64 payloads don't stall UI
    for (let i = 0; i < receipts.length; i++) {
      const r = receipts[i];
      if (!r?.id) continue;
      await set(itemKey(r.id), r);
      if (i % 3 === 2) {
        await new Promise((res) => setTimeout(res, 16));
      }
    }
  } catch (err) {
    console.warn('[OfflineCache] Failed to write IndexedDB cache:', err);
  }
}

/**
 * Upserts a single receipt into IndexedDB cache in O(1) without rewriting all other reports.
 */
export async function upsertReceiptCache(receipt: CachedReceiptRecord): Promise<void> {
  if (typeof window === 'undefined' || !receipt?.id) return;
  try {
    const existingItem = (await get(itemKey(receipt.id))) as CachedReceiptRecord | undefined;
    const recordWithTimestamp: CachedReceiptRecord = {
      ...receipt,
      created_at: receipt.created_at || existingItem?.created_at || new Date().toISOString(),
    };

    await set(itemKey(receipt.id), recordWithTimestamp);

    const existingIds = ((await get(INDEX_KEY)) as string[] | undefined) || [];
    if (!existingIds.includes(receipt.id)) {
      await set(INDEX_KEY, [receipt.id, ...existingIds]);
    }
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
    await del(itemKey(id));
    const existingIds = ((await get(INDEX_KEY)) as string[] | undefined) || [];
    if (existingIds.includes(id)) {
      await set(INDEX_KEY, existingIds.filter((itemId) => itemId !== id));
    }
    const legacy = ((await get(LEGACY_CACHE_KEY)) as CachedReceiptRecord[] | undefined);
    if (Array.isArray(legacy) && legacy.some((r) => r.id === id)) {
      await set(LEGACY_CACHE_KEY, legacy.filter((r) => r.id !== id));
    }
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
    const ids = ((await get(INDEX_KEY)) as string[] | undefined) || [];
    if (ids.length > 0) {
      const items = await Promise.all(ids.map((id) => get(itemKey(id)) as Promise<CachedReceiptRecord | undefined>));
      for (const item of items) {
        if (item?.id) byId.set(item.id, item);
      }
    }

    // Merge legacy monolithic cache if present
    const legacyCached = ((await get(LEGACY_CACHE_KEY)) as CachedReceiptRecord[] | undefined) || [];
    for (const item of legacyCached) {
      if (item?.id && !byId.has(item.id)) byId.set(item.id, item);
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
 * Finds a single cached/backed-up receipt by ID in O(1) before falling back to full scan.
 */
export async function getOfflineReceiptById(id: string): Promise<CachedReceiptRecord | null> {
  if (!id || typeof window === 'undefined') return null;
  try {
    const direct = (await get(itemKey(id))) as CachedReceiptRecord | undefined;
    if (direct?.id) return direct;
  } catch {
    // fall through
  }
  const all = await loadOfflineReceipts();
  return all.find((r) => r.id === id) || null;
}
