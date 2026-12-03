import React from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from '@/lib/supabase';
import { ensureBackupFolder } from './backupValidator';
import { saveSilentBackup } from './exportManager';
import { createDocumentPdf } from './pdfGenerator';
import ReportDocumentView from '@/components/report/ReportDocumentView';
import InvoiceDocumentView from '@/components/invoice/InvoiceDocumentView';
import LetterheadDocumentView from '@/components/letterhead/LetterheadDocumentView';
import { generateDocumentSeal } from './cryptoSeal';
import {
  parseReceiptDate,
  computeDataFingerprint,
  loadSyncedLedger,
  getSyncedLedgerEntry,
} from './backupLedger';
import toast from 'react-hot-toast';

let isSyncRunning = false;
let lastSyncTimestamp = 0;
let followUpTimer: ReturnType<typeof setTimeout> | null = null;

const SYNC_THROTTLE_MS = 120_000; // 2 minutes between automatic focus checks
const MAX_DOCS_PER_PASS = 2; // Cap offscreen PDF renders per idle pass so UI never freezes

/**
 * Checks if running inside Tauri desktop environment
 */
export function isTauriEnvironment(): boolean {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
}

/**
 * Returns true if the user is actively editing a document, so background PDF
 * rasterization never competes with typing or clicks.
 */
function isInActiveEditorRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname || '';
  return (
    path.startsWith('/pas-report') ||
    path.startsWith('/invoice') ||
    path.startsWith('/pqs-letterhead') ||
    path.startsWith('/editor')
  );
}

function waitForIdleFrame(minDelayMs = 350): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void })
          .requestIdleCallback(() => resolve(), { timeout: 1000 });
      } else {
        resolve();
      }
    }, minDelayMs);
  });
}

/**
 * Waits for webfonts and all images inside an offscreen container to finish
 * loading/decoding before html2canvas captures the pages.
 */
async function waitForContainerAssets(container: HTMLElement): Promise<void> {
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    }
  } catch {
    // ignore font readiness errors
  }

  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.race([
    Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              resolve();
              return;
            }
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          })
      )
    ),
    new Promise((r) => setTimeout(r, 2500)),
  ]);

  await new Promise((r) => setTimeout(r, 250));
}

interface CloudReceiptRecord {
  id: string;
  password?: string;
  created_at?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any> | null;
}

/**
 * Generates an offscreen DOM element representing the document for PDF generation.
 * Uses the exact same React document components as the software editors for 100% pixel parity.
 */
async function buildOffscreenDocumentDOM(receipt: CloudReceiptRecord): Promise<{ container: HTMLElement; cleanup: () => void }> {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0px';
  container.style.width = '794px';
  container.style.zIndex = '-9999';
  container.style.background = '#ffffff';
  container.style.pointerEvents = 'none';
  document.body.appendChild(container);

  const type = receipt.data?.type || 'report';
  const formData = receipt.data?.formData || {};
  const items = receipt.data?.items || [];
  const tests = receipt.data?.tests || [];

  const root = createRoot(container);

  if (type === 'invoice') {
    root.render(
      <InvoiceDocumentView
        formData={{ ...formData, invoiceNo: receipt.id || formData.invoiceNo }}
        items={items}
        isReadOnly={true}
      />
    );
  } else if (type === 'letterhead') {
    const pages = receipt.data?.pages || [];
    root.render(
      <LetterheadDocumentView
        pages={pages}
        showStamp={Boolean(receipt.data?.showStamp)}
        stampPos={receipt.data?.stampPos}
        stampSize={receipt.data?.stampSize}
        blendMode={receipt.data?.blendMode}
        activeFont={receipt.data?.activeFont}
      />
    );
  } else {
    const sampleImages = receipt.data?.sampleImages || [];
    const sampleImage = receipt.data?.sampleImage;
    const extraPages = receipt.data?.extraPages || [];

    const computedSeal = await generateDocumentSeal(
      receipt.id || formData.reportNo,
      formData.reportDate || '',
      tests
    );

    root.render(
      <ReportDocumentView
        formData={{ ...formData, reportNo: receipt.id || formData.reportNo }}
        tests={tests}
        sampleImage={sampleImage}
        sampleImages={sampleImages}
        extraPages={extraPages}
        seal={computedSeal}
        isReadOnly={true}
      />
    );
  }

  await waitForContainerAssets(container);

  return {
    container,
    cleanup: () => {
      try {
        root.unmount();
      } catch {}
      if (container.parentNode) container.parentNode.removeChild(container);
    },
  };
}

/**
 * Core engine that runs on PC desktop launch and on window focus.
 * Automatically checks Supabase for files created or edited from mobile/web,
 * and creates the folder-wise backup on the user's decided location (Desktop LIMS BACKUP).
 */
export async function syncCloudFilesToLocalDesktop(forceFollowUp = false): Promise<number> {
  if (!isTauriEnvironment()) {
    return 0;
  }

  // Never hijack the main thread while the user is actively editing a document or tab is hidden
  if (isInActiveEditorRoute() || (typeof document !== 'undefined' && document.hidden)) {
    return 0;
  }

  // Throttle sync to prevent background loop thrashing on repeated window focus
  const now = Date.now();
  if (!forceFollowUp && now - lastSyncTimestamp < SYNC_THROTTLE_MS) {
    return 0;
  }

  if (isSyncRunning) {
    return 0;
  }

  isSyncRunning = true;
  lastSyncTimestamp = now;
  let hasMorePending = false;

  try {
    const { desktopDir } = await import('@tauri-apps/api/path');
    const { exists } = await import('@tauri-apps/plugin-fs');

    let basePath = localStorage.getItem('sr_backuppath');
    if (!basePath) {
      try {
        basePath = await desktopDir();
      } catch {
        basePath = 'D:\\';
      }
    }

    const primaryTarget = await ensureBackupFolder(basePath);
    if (!primaryTarget) {
      console.warn('[Cloud Sync Engine] Backup directory inaccessible.');
      return 0;
    }

    const baseValidPath = typeof primaryTarget === 'string' ? primaryTarget : `${basePath}\\LIMS BACKUP`;

    // Query recent receipts from Supabase (top 15 recent files)
    const { data: receipts, error } = await supabase
      .from('receipts')
      .select('id, data, password, created_at')
      .neq('id', 'GLOBAL_SETTINGS')
      .neq('id', 'SYSTEM_HEARTBEAT')
      .order('created_at', { ascending: false })
      .limit(15);

    if (error || !receipts || receipts.length === 0) {
      return 0;
    }

    const syncedLedger = loadSyncedLedger();
    let newlySyncedCount = 0;

    for (const receipt of receipts) {
      // Stop immediately if user navigated into an editor mid-sync
      if (isInActiveEditorRoute()) {
        hasMorePending = true;
        break;
      }
      if (newlySyncedCount >= MAX_DOCS_PER_PASS) {
        hasMorePending = true;
        break;
      }

      try {
        const type = (receipt.data?.type || 'report') as 'report' | 'invoice' | 'letterhead';
        const folderCategory = type === 'invoice' ? 'INVOICES' : type === 'letterhead' ? 'Letterhead' : 'REPORTS';
        const letterheadRawDate =
          type === 'letterhead' && Array.isArray(receipt.data?.pages) && receipt.data.pages[0]?.date
            ? String(receipt.data.pages[0].date).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
            : undefined;
        const rawDate =
          receipt.data?.formData?.reportDate ||
          receipt.data?.formData?.invoiceDate ||
          letterheadRawDate;
        const targetDate = parseReceiptDate(rawDate, receipt.created_at);

        const d = String(targetDate.getDate()).padStart(2, '0');
        const m = String(targetDate.getMonth() + 1).padStart(2, '0');
        const y = targetDate.getFullYear();
        const dateStr = `${d}-${m}-${y}`;
        const monthNames = [
          "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
          "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"
        ];
        const monthName = monthNames[targetDate.getMonth()];
        const safeId = receipt.id.replace(/[^a-zA-Z0-9-_ \.]/g, '_');

        const reportFolderPath = `${baseValidPath}\\${folderCategory}\\${y}\\${monthName}\\${dateStr}\\${safeId}`;
        const targetPdfPath = `${reportFolderPath}\\${safeId}.pdf`;

        const cloudHash = computeDataFingerprint(receipt.data);
        const ledgerEntry = getSyncedLedgerEntry(syncedLedger, receipt.id);
        const recordedPathExists = ledgerEntry?.path ? await exists(ledgerEntry.path) : false;
        const targetPathExists = await exists(targetPdfPath);

        if (ledgerEntry && ledgerEntry.hash === cloudHash && (recordedPathExists || targetPathExists)) {
          continue; // Already safely backed up with identical content
        }

        // Yield to UI thread before mounting and rasterizing high-DPI PDF offscreen
        await waitForIdleFrame(400);
        if (isInActiveEditorRoute()) {
          hasMorePending = true;
          break;
        }

        // Render PDF offscreen using exact unified component
        const { container: offscreenContainer, cleanup } = await buildOffscreenDocumentDOM(receipt);

        try {
          const pageElements = offscreenContainer.querySelectorAll('.report-a4-page, .pqs-a4-page');
          if (pageElements.length > 0) {
            const { blob } = await createDocumentPdf({
              pages: pageElements,
              filename: receipt.id,
              type,
            });

            await saveSilentBackup(receipt.id, blob, true, type, targetDate, receipt);
            newlySyncedCount++;
            console.log(`[Cloud Sync] Successfully generated and backed up ${receipt.id} to ${targetPdfPath}`);
          }
        } finally {
          cleanup();
        }
      } catch (itemErr) {
        console.error(`[Cloud Sync] Error processing receipt ${receipt.id}:`, itemErr);
      }
    }

    if (newlySyncedCount > 0) {
      toast.success(
        `Cloud Sync: Backed up ${newlySyncedCount} file${newlySyncedCount > 1 ? 's' : ''} from phone to Desktop!`,
        { duration: 5000, icon: '🔄' }
      );
    }

    return newlySyncedCount;
  } catch (err) {
    console.error('[Cloud Sync Engine] Sync run failed:', err);
    return 0;
  } finally {
    isSyncRunning = false;
    if (hasMorePending && !isInActiveEditorRoute()) {
      if (followUpTimer) clearTimeout(followUpTimer);
      followUpTimer = setTimeout(() => {
        followUpTimer = null;
        syncCloudFilesToLocalDesktop(true).catch(() => {});
      }, 4000);
    }
  }
}
