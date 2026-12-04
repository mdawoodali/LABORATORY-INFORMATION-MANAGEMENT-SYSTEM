"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Template, DEFAULT_FORM_DATA, DEFAULT_TESTS, DEFAULT_TEMPLATES, ReportStatus, REPORT_STATUS_CONFIG } from '@/types';
import { FileText, Clock, ChevronRight, Search, Plus, Trash2, Edit2, Copy, Settings, Layout, Download, ChevronDown, Check, LogOut, AlertTriangle, RefreshCw, HardDrive, FilePlus2, ArrowUpDown, Calendar, Command, X } from 'lucide-react';
import TemplateUploadToast from '@/components/TemplateUploadToast';
import { toast } from 'react-hot-toast';
import PQSWordmark from '@/components/report/PQSWordmark';
import { motion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import packageJson from '../../package.json';
import { pushGlobalSettings, pullGlobalSettings } from '@/lib/sync';
import PWAInstallPrompt from '@/components/PWAInstallPrompt';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { saveReceiptsCache, loadOfflineReceipts, deleteReceiptCache, upsertReceiptCache, CachedReceiptRecord } from '@/utils/offlineCache';
import { harvestClientProfileFromRecord } from '@/utils/clientProfiles';
import { stageReportFromInvoice } from '@/utils/invoiceToReport';
import { syncCloudFilesToLocalDesktop, isTauriEnvironment } from '@/utils/cloudSyncEngine';
import CommandPalette from '@/components/CommandPalette';

function generateRandomSixDigits(): number {
  return Math.floor(100000 + Math.random() * 900000);
}

type FileTypeFilter = 'all' | 'report' | 'invoice' | 'letterhead';
type DateRangeFilter = 'all' | 'today' | 'week' | 'month';
type SortOption = 'newest' | 'oldest' | 'applicant' | 'fileNo';

interface DashboardRow {
  id: string;
  reportNo: string;
  applicant: string;
  date: string;
  timestamp: number;
  password: string;
  type: string;
  status: ReportStatus;
  searchableText: string;
  rawData: Record<string, unknown>;
}

export default function HomePage() {
  const router = useRouter();
  const appVersion = packageJson.version;
  const { logout } = useAdminAuth();

  const handleLogout = () => {
    if (confirm("Are you sure you want to log out of PQS LIMS? You will need to enter your administrator credentials to sign back in.")) {
      logout();
      toast.success("Logged out successfully");
    }
  };

  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);

  const mapReceiptToRow = (r: CachedReceiptRecord): DashboardRow => {
    const applicantField = r.data?.formData?.dynamicFields?.find((f: Record<string, unknown>) => f.label === 'APPLICANT');
    let applicantValue = 'Untitled';
    if (r.data?.type === 'invoice') {
      applicantValue = r.data?.formData?.customerName || r.data?.formData?.applicantName || 'Unknown Customer';
    } else {
      applicantValue = (applicantField?.value as string) || r.data?.formData?.applicant || 'Untitled';
    }

    const rawStatus = r.data?.formData?.status as ReportStatus | undefined;
    const status: ReportStatus = rawStatus || (r.data?.type === 'invoice' ? 'Dispatched' : 'Approved');
    const ts = r.created_at ? new Date(r.created_at).getTime() : 0;

    // Build extra search index (sample description, sampleDetails, test names)
    const testNames = Array.isArray(r.data?.tests)
      ? r.data.tests.map((t: { test?: string; method?: string }) => `${t?.test || ''} ${t?.method || ''}`).join(' ')
      : Array.isArray(r.data?.items)
        ? r.data.items.map((it: { test?: string; method?: string }) => `${it?.test || ''} ${it?.method || ''}`).join(' ')
        : '';
    const sampleDetails = String(r.data?.formData?.sampleDetails || '');

    return {
      id: r.id,
      reportNo: r.id,
      applicant: applicantValue,
      date: r.created_at ? new Date(r.created_at).toLocaleDateString() : '-',
      timestamp: Number.isNaN(ts) ? 0 : ts,
      password: r.data?.type === 'invoice' ? '-' : (r.password || '-'),
      type: r.data?.type || 'report',
      status,
      searchableText: `${sampleDetails} ${testNames}`.trim(),
      rawData: (r.data || {}) as Record<string, unknown>
    };
  };

  useEffect(() => {
    document.title = "Dashboard | Precision Quality Services LIMS";
  }, []);

  const { data: recentReports = [], isLoading: reportsLoading, isFetching: reportsFetching } = useQuery({
    queryKey: ['recentReports'],
    queryFn: async () => {
      try {
        const { data: reports, error } = await supabase
          .from('receipts')
          .select('id, data, password, created_at')
          .neq('id', 'GLOBAL_SETTINGS')
          .neq('id', 'SYSTEM_HEARTBEAT')
          .order('created_at', { ascending: false });

        if (error) {
          throw new Error(error.message || 'Cloud database returned an error');
        }

        if (reports) {
          setCloudError(null);
          setIsOfflineFallback(false);
          saveReceiptsCache(reports as CachedReceiptRecord[]).catch(() => {});
          // Harvest saved client profiles silently from fetched reports/invoices
          (reports as CachedReceiptRecord[]).forEach((rec) => {
            harvestClientProfileFromRecord(rec.data, false);
          });
          return reports.map(mapReceiptToRow);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[Dashboard] Cloud DB unreachable, falling back to local backups:', msg);
        setCloudError(msg || 'Unable to connect to cloud database.');
        const offlineRecords = await loadOfflineReceipts();
        setIsOfflineFallback(true);
        offlineRecords.forEach((rec) => harvestClientProfileFromRecord(rec.data, false));
        return offlineRecords.map(mapReceiptToRow);
      }

      return [];
    }
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>('all');
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [activeStatusDropdown, setActiveStatusDropdown] = useState<string | null>(null);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ oldId: string; newId: string } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);

  async function loadData() {

    // Load templates from localStorage
    const savedTemplates = localStorage.getItem('sr_templates');
    let loadedTemplates = DEFAULT_TEMPLATES;
    if (savedTemplates) {
      try {
        loadedTemplates = JSON.parse(savedTemplates);
      } catch {
        console.error('Failed to parse templates');
      }
    }

    const hasPqsReport = loadedTemplates.some((t: Template) => t.id === 'pqs-report');
    const hasPqsInvoice = loadedTemplates.some((t: Template) => t.id === 'pqs-invoice');
    const hasPqsLetterhead = loadedTemplates.some((t: Template) => t.id === 'pqs-letterhead');
    
    const updatedTemplates = [...loadedTemplates];
    
    // Add PQS templates to the very beginning if they don't exist
    if (!hasPqsLetterhead) {
      updatedTemplates.unshift({
        id: 'pqs-letterhead',
        name: 'PQS LETTERHEAD',
        formData: DEFAULT_FORM_DATA,
        tests: [],
        createdAt: new Date().toISOString(),
        thumbnail: 'pqs-letterhead'
      });
    }
    if (!hasPqsInvoice) {
      updatedTemplates.unshift({
        id: 'pqs-invoice',
        name: 'PQS INVOICE',
        formData: DEFAULT_FORM_DATA,
        tests: [],
        createdAt: new Date().toISOString(),
        thumbnail: 'pqs-invoice'
      });
    }
    if (!hasPqsReport) {
      updatedTemplates.unshift({
        id: 'pqs-report',
        name: 'PQS REPORT',
        formData: DEFAULT_FORM_DATA,
        tests: [],
        createdAt: new Date().toISOString(),
        thumbnail: 'pqs-report'
      });
    }
    
    if (!hasPqsReport || !hasPqsInvoice || !hasPqsLetterhead) {
      localStorage.setItem('sr_templates', JSON.stringify(updatedTemplates));
    }

    setTemplates(updatedTemplates);
    setTemplatesLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, []);

  const isLoading = reportsLoading || templatesLoading;

  const filteredReports = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const list = recentReports.filter((report) => {
      const matchesSearch =
        !term ||
        report.reportNo.toLowerCase().includes(term) ||
        report.applicant.toLowerCase().includes(term) ||
        report.date.toLowerCase().includes(term) ||
        report.searchableText.toLowerCase().includes(term);

      const matchesStatus = statusFilter === 'All' || report.status === statusFilter;
      const matchesType = typeFilter === 'all' || report.type === typeFilter;

      let matchesDate = true;
      if (dateRangeFilter === 'today') {
        matchesDate = report.timestamp >= startOfToday;
      } else if (dateRangeFilter === 'week') {
        matchesDate = report.timestamp >= startOfWeek;
      } else if (dateRangeFilter === 'month') {
        matchesDate = report.timestamp >= startOfMonth;
      }

      return matchesSearch && matchesStatus && matchesType && matchesDate;
    });

    const sorted = [...list];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.timestamp - b.timestamp);
    } else if (sortBy === 'applicant') {
      sorted.sort((a, b) => a.applicant.localeCompare(b.applicant));
    } else if (sortBy === 'fileNo') {
      sorted.sort((a, b) => a.reportNo.localeCompare(b.reportNo));
    } else {
      sorted.sort((a, b) => b.timestamp - a.timestamp);
    }
    return sorted;
  }, [recentReports, searchTerm, statusFilter, typeFilter, dateRangeFilter, sortBy]);

  const handleUpdateStatus = async (
    e: React.MouseEvent,
    id: string,
    newStatus: ReportStatus,
    rawData: Record<string, unknown>
  ) => {
    e.stopPropagation();
    setActiveStatusDropdown(null);
    try {
      const prevFormData = (rawData?.formData as Record<string, unknown> | undefined) || {};
      const updatedData = {
        ...rawData,
        formData: {
          ...prevFormData,
          status: newStatus
        }
      };
      await upsertReceiptCache({ id, data: updatedData });
      const { error } = await supabase.from('receipts').update({ data: updatedData }).eq('id', id);
      if (error && !isOfflineFallback) throw error;
      queryClient.invalidateQueries({ queryKey: ['recentReports'] });
      toast.success(`Updated ${id} to "${REPORT_STATUS_CONFIG[newStatus].label}"`);
    } catch (err) {
      console.error(err);
      toast.error('Updated locally (Cloud sync unavailable)');
    }
  };

  const deleteTemplate = (id: string) => {
    const updated = templates.filter(t => t.id !== id);
    setTemplates(updated);
    localStorage.setItem('sr_templates', JSON.stringify(updated));
    toast.success("Template deleted");
  };

  const handleSaveTemplate = (name: string, docxBase64?: string, thumbnailBase64?: string, extractedFields: string[] = []) => {
    try {
      const dynamicFields = extractedFields.map((field, index) => ({
        id: `f_${Date.now()}_${index}`,
        label: field,
        value: '',
        bold: false
      }));

      const newTemplate: Template = {
        id: Date.now().toString(),
        name,
        formData: { 
          ...DEFAULT_FORM_DATA, 
          reportNo: '', 
          dynamicFields: dynamicFields.length > 0 ? dynamicFields : undefined 
        },
        tests: [...DEFAULT_TESTS],
        createdAt: new Date().toISOString(),
        fileData: docxBase64,
        thumbnail: thumbnailBase64,
      };
      
      const updatedTemplates = [...templates];
      updatedTemplates.unshift(newTemplate);
      
      setTemplates(updatedTemplates);
      localStorage.setItem('sr_templates', JSON.stringify(updatedTemplates));
      pushGlobalSettings();
      toast.success('Template saved successfully!');
    } catch (error) {
      toast.error('Failed to save template. File might be too large for browser storage.');
      console.error(error);
    }
  };

  const queryClient = useQueryClient();
  
  const handleDeleteReport = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to delete ${id}?`)) {
      await deleteReceiptCache(id);
      try {
        await supabase.from('receipts').delete().eq('id', id);
      } catch {}
      queryClient.invalidateQueries({ queryKey: ['recentReports'] });
      toast.success("Report deleted!");
    }
  };

  const [isCopying, setIsCopying] = useState<string | null>(null);

  const handleCopyReport = async (e: React.MouseEvent, report: Pick<DashboardRow, 'id' | 'type'>) => {
    e.stopPropagation();
    if (isCopying) return;

    setIsCopying(report.id);
    const toastId = toast.loading(`Duplicating ${report.id}...`);

    try {
      const { data: original, error: fetchErr } = await supabase
        .from('receipts')
        .select('*')
        .eq('id', report.id)
        .single();

      if (fetchErr || !original) {
        toast.error("Could not load original file to copy", { id: toastId });
        setIsCopying(null);
        return;
      }

      // Generate a brand new unique ID
      let newId = '';
      let isUnique = false;
      const type = (original.data?.type || report.type || 'report').toLowerCase();

      for (let attempts = 0; attempts < 10; attempts++) {
        const random6 = generateRandomSixDigits();
        if (type === 'invoice' || String(report.id).startsWith('pqs-')) {
          const d = new Date();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const yy = String(d.getFullYear()).slice(-2);
          newId = `pqs-${mm}${yy}-${random6}`;
        } else if (type === 'letterhead' || String(report.id).toLowerCase().includes('letth')) {
          newId = `letth-${random6}`;
        } else {
          newId = String(random6);
        }

        const { data: existing } = await supabase
          .from('receipts')
          .select('id')
          .eq('id', newId)
          .maybeSingle();

        if (!existing) {
          isUnique = true;
          break;
        }
      }

      if (!isUnique || !newId) {
        toast.error("Failed to generate a unique file number. Try again.", { id: toastId });
        setIsCopying(null);
        return;
      }

      const duplicatedData = JSON.parse(JSON.stringify(original.data || {}));
      if (duplicatedData.formData) {
        duplicatedData.formData.reportLayout = 'v2-iso9001';
        if (duplicatedData.formData.reportNo !== undefined) {
          duplicatedData.formData.reportNo = newId;
        }
        if (duplicatedData.formData.invoiceNo !== undefined) {
          duplicatedData.formData.invoiceNo = newId;
        }
        if (Array.isArray(duplicatedData.formData.dynamicFields)) {
          duplicatedData.formData.dynamicFields.forEach((f: { label?: string; value?: string }) => {
            const lbl = (f?.label || '').toUpperCase();
            if (lbl.includes('REPORT NO') || lbl.includes('REPORT #') || lbl.includes('INVOICE NO') || lbl.includes('INVOICE #')) {
              f.value = newId;
            }
          });
        }
      }

      const createdAt = new Date().toISOString();
      const { error: insertErr } = await supabase.from('receipts').insert({
        id: newId,
        password: '',
        data: duplicatedData,
        created_at: createdAt
      });

      if (insertErr) {
        toast.error(`Failed to duplicate: ${insertErr.message}`, { id: toastId });
      } else {
        await upsertReceiptCache({ id: newId, password: '', data: duplicatedData, created_at: createdAt });
        queryClient.invalidateQueries({ queryKey: ['recentReports'] });
        toast.success(`Duplicated as ${newId}!`, { id: toastId });
      }
    } catch (err: unknown) {
      console.error(err);
      toast.error("Failed to duplicate file", { id: toastId });
    } finally {
      setIsCopying(null);
    }
  };

  const handleRenameReport = (e: React.MouseEvent, oldId: string) => {
    e.stopPropagation();
    setRenameTarget({ oldId, newId: oldId });
  };

  const submitRenameReport = async () => {
    if (!renameTarget) return;
    const oldId = renameTarget.oldId;
    const newId = renameTarget.newId.trim();
    if (!newId || newId === oldId) {
      setRenameTarget(null);
      return;
    }

    const toastId = toast.loading(`Renaming ${oldId} → ${newId}...`);
    try {
      const { data } = await supabase.from('receipts').select('*').eq('id', oldId).single();
      if (!data) {
        toast.error("Could not find file to rename.", { id: toastId });
        return;
      }

      const updatedDocData = JSON.parse(JSON.stringify(data.data || {}));
      if (updatedDocData.formData) {
        if (updatedDocData.formData.reportNo !== undefined) {
          updatedDocData.formData.reportNo = newId;
        }
        if (updatedDocData.formData.invoiceNo !== undefined) {
          updatedDocData.formData.invoiceNo = newId;
        }
        if (Array.isArray(updatedDocData.formData.dynamicFields)) {
          updatedDocData.formData.dynamicFields.forEach((f: { label?: string; value?: string }) => {
            const lbl = (f?.label || '').toUpperCase();
            if (lbl.includes('REPORT NO') || lbl.includes('REPORT #') || lbl.includes('INVOICE NO') || lbl.includes('INVOICE #')) {
              f.value = newId;
            }
          });
        }
      }

      const { error } = await supabase.from('receipts').insert({
        ...data,
        id: newId,
        data: updatedDocData,
      });

      if (!error) {
        await supabase.from('receipts').delete().eq('id', oldId);
        await deleteReceiptCache(oldId);
        await upsertReceiptCache({
          id: newId,
          password: data.password || '',
          data: updatedDocData,
          created_at: data.created_at,
        });
        queryClient.invalidateQueries({ queryKey: ['recentReports'] });
        toast.success(`Renamed to ${newId}!`, { id: toastId });
        setRenameTarget(null);
      } else {
        toast.error("Failed to rename. File # might already exist.", { id: toastId });
      }
    } catch {
      toast.error("Failed to rename file.", { id: toastId });
    }
  };

  const handleCreateReportFromInvoice = (e: React.MouseEvent, report: DashboardRow) => {
    e.stopPropagation();
    const raw = report.rawData || {};
    const invForm = (raw.formData as Record<string, unknown>) || {};
    const invItems = Array.isArray(raw.items) ? raw.items : [];
    stageReportFromInvoice(invForm, invItems, report.reportNo);
    router.push('/pas-report/?fromInvoice=1');
  };

  const handleSyncNow = async () => {
    if (isManualSyncing) return;
    setIsManualSyncing(true);
    const toastId = toast.loading('Syncing cloud data...');
    try {
      await pullGlobalSettings();
      await queryClient.invalidateQueries({ queryKey: ['recentReports'] });
      if (isTauriEnvironment()) {
        const synced = await syncCloudFilesToLocalDesktop(true);
        toast.success(
          synced > 0
            ? `Synced! Backed up ${synced} updated file${synced > 1 ? 's' : ''} locally.`
            : 'All cloud files & local backups are up to date!',
          { id: toastId }
        );
      } else {
        toast.success('Cloud files & dropdown options synced!', { id: toastId });
      }
    } catch {
      toast.error('Sync failed. Check connection.', { id: toastId });
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleOpenTemplate = useCallback((template: Template) => {
    if (template.id === 'pqs-letterhead') {
      router.push('/pqs-letterhead/');
      return;
    }
    if (template.id === 'pqs-invoice' || template.id === 'pas-invoice') {
      router.push('/invoice/');
      return;
    }
    // All report templates use the modern PQS Report engine (/pas-report/)
    sessionStorage.setItem('sr_template_data', JSON.stringify(template));
    router.push('/pas-report/?template=' + template.id);
  }, [router]);

  const handleOpenReport = useCallback((report: { type: string; reportNo: string }) => {
    if (report.type === 'invoice') {
      router.push('/invoice/?id=' + encodeURIComponent(report.reportNo));
    } else if (report.type === 'letterhead') {
      router.push('/pqs-letterhead/?id=' + encodeURIComponent(report.reportNo));
    } else {
      router.push('/pas-report/?id=' + encodeURIComponent(report.reportNo));
    }
  }, [router]);

  return (
    <div className="min-h-screen bg-[#f3f3f3] font-sans">
      
      {/* Top Header Bar */}
      <header className="bg-white px-4 sm:px-8 py-3 sm:py-4 flex justify-between items-center shadow-sm border-b border-gray-200">
        <h1 className="sr-only">Precision Quality Services LIMS Dashboard</h1>
        <div className="flex items-center gap-3 sm:gap-6">
          {/* Typographic Logo */}
          <div className="flex items-center gap-2.5 sm:gap-4 text-[#2b579a]">
            <img src="/pqs-logo.png" alt="PQS Logo" width={64} height={64} className="w-10 h-10 sm:w-16 sm:h-16 object-contain shrink-0" />
            <div className="flex flex-col justify-center gap-0.5 mt-0.5">
              <img src="/pqs-wordmark.png" alt="PQS Wordmark" width={180} height={24} className="h-4 sm:h-6 object-contain origin-left" style={{ objectPosition: 'left center' }} />
              <span className="text-[8.5px] sm:text-[10.5px] font-semibold text-gray-500 uppercase tracking-wider sm:tracking-widest leading-none">
                Laboratory Information Management System
              </span>
            </div>
          </div>
        </div>
        <nav className="flex items-center gap-2" aria-label="Administrative controls">
          <PWAInstallPrompt variant="button" />
          <button
            type="button"
            onClick={() => setIsPaletteOpen(true)}
            className="hidden sm:flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-all text-xs text-slate-600 font-medium cursor-pointer border border-slate-200"
            title="Quick Search & Actions (Ctrl+K)"
          >
            <Command size={13} />
            <span>Quick Jump</span>
            <kbd className="text-[10px] font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-500">Ctrl+K</kbd>
          </button>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={isManualSyncing || reportsFetching}
            className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-[#2b579a] px-3 py-2 rounded-lg transition-all text-xs sm:text-sm font-medium border border-blue-200 cursor-pointer"
            title="Sync Cloud Data & Backups Now"
          >
            <RefreshCw size={14} className={isManualSyncing || reportsFetching ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">{isManualSyncing ? 'Syncing...' : 'Sync Now'}</span>
          </button>
          <button
            onClick={() => router.push('/settings/')}
            className="flex items-center gap-1.5 sm:gap-2 bg-gray-100 hover:bg-gray-200 px-3 sm:px-4 py-2 rounded-lg transition-all text-xs sm:text-sm text-gray-700 cursor-pointer"
            title="System Settings"
          >
            <Settings size={15} />
            <span className="hidden sm:inline">Settings</span>
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 sm:gap-2 bg-red-50 hover:bg-red-100 text-red-700 px-3 sm:px-4 py-2 rounded-lg transition-all text-xs sm:text-sm font-medium border border-red-200 cursor-pointer"
            title="Log Out Administrator"
          >
            <LogOut size={15} />
            <span className="hidden sm:inline">Log Out</span>
          </button>
        </nav>
      </header>

      <main id="main-content" className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10">

        {/* NEW REPORT Section */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-12"
        >
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-5">New</h2>
          <div className="flex gap-5 flex-wrap">
            
            {/* Template Cards */}
            {templates.map((template, idx) => (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.1 }}
                key={template.id} 
                className="relative group flex flex-col gap-2"
              >
                <motion.button
                  whileHover={{ y: -5 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleOpenTemplate(template)}
                  className="w-[180px] h-[240px] bg-white border border-gray-200 rounded-lg flex flex-col justify-between p-4 hover:shadow-lg hover:border-[#2b579a] transition-all cursor-pointer relative overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-white/90 via-white/40 to-transparent z-10 pointer-events-none" />
                  {(template.thumbnail === 'pas-report' || template.thumbnail === 'pqs-report') ? (
                        <div className="absolute inset-0 bg-white opacity-80 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-start border border-gray-200 rounded p-4 pt-8">
                          <PQSWordmark style={{ height: '16px', width: 'auto' }} className="mb-3 opacity-80 group-hover:opacity-100 transition-opacity" />
                          <div className="w-full h-1 bg-[#071b3d] rounded mb-1"></div>
                          <div className="w-3/4 h-1 bg-gray-300 rounded mb-4"></div>
                          <div className="w-full h-[1px] bg-gray-200 mb-1"></div>
                          <div className="w-full h-[1px] bg-gray-200 mb-1"></div>
                          <div className="w-3/4 h-[1px] bg-gray-200"></div>
                        </div>
                      ) : (template.thumbnail === 'pas-invoice' || template.thumbnail === 'pqs-invoice') ? (
                      <div className="absolute inset-0 bg-white opacity-80 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-start border border-gray-200 rounded p-4 pt-8">
                        <PQSWordmark style={{ height: '16px', width: 'auto' }} className="mb-3 opacity-80 group-hover:opacity-100 transition-opacity" />
                        <div className="w-full h-2 bg-orange-300 rounded mb-2"></div>
                        <div className="w-full h-[1px] bg-gray-200 mb-1"></div>
                        <div className="w-full h-[1px] bg-gray-200 mb-1"></div>
                        <div className="w-full h-[1px] bg-gray-200 mb-1"></div>
                      </div>
                    ) : template.thumbnail === 'pqs-letterhead' ? (
                      <div className="absolute inset-0 bg-white opacity-80 group-hover:opacity-100 transition-opacity flex flex-col items-start justify-start border border-gray-200 rounded p-4 pt-6">
                        <PQSWordmark style={{ height: '12px', width: 'auto' }} className="mb-2 opacity-80 group-hover:opacity-100 transition-opacity" />
                        <div className="w-full h-0.5 bg-[#071b3d] rounded mb-2"></div>
                        <div className="w-full h-[1px] bg-gray-200 mb-1 mt-4"></div>
                        <div className="w-3/4 h-[1px] bg-gray-200 mb-1"></div>
                        <div className="w-5/6 h-[1px] bg-gray-200 mb-1"></div>
                        <div className="w-full h-[1px] bg-gray-200 mb-1"></div>
                      </div>
                    ) : template.thumbnail ? (
                      <div className="absolute inset-0 bg-cover bg-top opacity-60 group-hover:opacity-100 transition-opacity" style={{ backgroundImage: `url(${template.thumbnail})` }} />
                    ) : (
                      <div className="w-full h-[140px] bg-gradient-to-b from-gray-50 to-gray-100 rounded flex items-center justify-center border border-gray-100 relative z-0 mt-2">
                        <Layout size={36} className="text-gray-300" />
                      </div>
                    )}

                  <div className="mt-auto relative z-20 bg-white/80 backdrop-blur-sm p-2 -mx-2 rounded">
                    <div className="text-sm font-bold text-gray-700 truncate">{template.name}</div>
                    <div className="text-[10px] text-gray-400 mt-0.5">{new Date(template.createdAt).toLocaleDateString()}</div>
                  </div>
                </motion.button>
                
                {template.fileData && (
                  <a
                    href={template.fileData}
                    download={`${template.name}.docx`}
                    className="absolute top-2 left-2 z-30 bg-[#2b579a] text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#1e4178] shadow"
                    title="Download DOCX"
                  >
                    <Download size={12} />
                  </a>
                )}
                
                <button
                  onClick={(e) => { e.stopPropagation(); deleteTemplate(template.id); }}
                  className="absolute top-2 right-2 z-30 bg-red-500 text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow"
                  title="Delete Template"
                >
                  <Trash2 size={12} />
                </button>
              </motion.div>
            ))}

            {/* Add Template Card */}
            <motion.button
              whileHover={{ y: -5 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => toast.custom((t) => <TemplateUploadToast t={t} onSave={handleSaveTemplate} />, { duration: Infinity })}
              className="group w-[180px] h-[240px] bg-white/50 border border-dashed border-gray-200 rounded-lg flex flex-col justify-center items-center gap-2 hover:border-[#2b579a] hover:bg-blue-50/30 transition-all cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                <Plus size={20} className="text-gray-400 group-hover:text-[#2b579a]" />
              </div>
              <span className="text-xs text-gray-400 group-hover:text-[#2b579a] font-bold">Add Template</span>
            </motion.button>

          </div>
        </motion.div>

        {/* RECENT REPORTS Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest flex items-center gap-2">
                <Clock size={14} />
                Recent Files
              </h2>
              <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full font-semibold">
                {filteredReports.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Date Range Selector */}
              <div className="relative flex items-center">
                <Calendar size={13} className="absolute left-2.5 text-gray-400 pointer-events-none" />
                <select
                  value={dateRangeFilter}
                  onChange={(e) => setDateRangeFilter(e.target.value as DateRangeFilter)}
                  className="pl-7 pr-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-medium text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#2b579a]"
                  aria-label="Filter by date range"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="week">Last 7 Days</option>
                  <option value="month">This Month</option>
                </select>
              </div>

              {/* Sort Selector */}
              <div className="relative flex items-center">
                <ArrowUpDown size={13} className="absolute left-2.5 text-gray-400 pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="pl-7 pr-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-medium text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#2b579a]"
                  aria-label="Sort files"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="applicant">Applicant A–Z</option>
                  <option value="fileNo">File #</option>
                </select>
              </div>

              {/* Search Bar */}
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search size={14} className="text-gray-400" />
                </div>
                <input
                  type="text"
                  placeholder="Search file #, client, test..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2b579a] transition-shadow bg-white"
                />
              </div>
            </div>
          </div>

          {/* File Type Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-1 scrollbar-none text-xs">
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'report', label: 'Reports' },
                { id: 'invoice', label: 'Invoices' },
                { id: 'letterhead', label: 'Letterheads' },
              ] as { id: FileTypeFilter; label: string }[]
            ).map((tab) => {
              const count =
                tab.id === 'all'
                  ? recentReports.length
                  : recentReports.filter((r) => r.type === tab.id).length;
              const isActive = typeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`px-3 py-1 rounded-lg font-semibold transition-all shrink-0 ${
                    isActive
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {tab.label} <span className="opacity-70 text-[10px]">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Offline / Cloud Connection Banner */}
          {cloudError && (
            <div className="mb-4 bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <div className="font-bold text-amber-950 flex items-center gap-2">
                    <span>Cloud Database Unreachable (Offline Mode)</span>
                    {recentReports.length > 0 && (
                      <span className="inline-flex items-center gap-1 bg-amber-200/60 text-amber-900 px-2 py-0.5 rounded-full text-[10px]">
                        <HardDrive size={10} />
                        Showing {recentReports.length} local backups
                      </span>
                    )}
                  </div>
                  <p className="text-amber-800 mt-0.5">
                    Could not connect to Supabase ({cloudError}). Your Supabase project may be paused due to inactivity or offline — open{' '}
                    <a
                      href="https://supabase.com/dashboard"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-semibold hover:text-amber-950"
                    >
                      supabase.com/dashboard
                    </a>{' '}
                    to restore/unpause it, or check your internet connection. Your Desktop backups in <span className="font-mono font-semibold">LIMS BACKUP</span> are safe.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => queryClient.invalidateQueries({ queryKey: ['recentReports'] })}
                disabled={reportsFetching}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 rounded-lg shadow-xs transition-all cursor-pointer"
              >
                <RefreshCw size={13} className={reportsFetching ? 'animate-spin' : ''} />
                <span>{reportsFetching ? 'Retrying...' : 'Retry Sync'}</span>
              </button>
            </div>
          )}

          {/* Status Pipeline Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 scrollbar-none text-xs">
            <button
              onClick={() => setStatusFilter('All')}
              className={`px-3 py-1 rounded-full font-semibold transition-all shrink-0 ${statusFilter === 'All' ? 'bg-[#2b579a] text-white shadow-xs' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}
            >
              All Files ({recentReports.length})
            </button>
            {(['Received', 'In Testing', 'Draft', 'Reviewed', 'Approved', 'Dispatched'] as ReportStatus[]).map((st) => {
              const count = recentReports.filter(r => r.status === st).length;
              const conf = REPORT_STATUS_CONFIG[st];
              const isActive = statusFilter === st;
              return (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-full font-semibold transition-all shrink-0 flex items-center gap-1.5 border ${
                    isActive 
                      ? `${conf.bg} ${conf.text} ${conf.border} ring-2 ring-offset-1 ring-blue-400 shadow-xs` 
                      : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                  {conf.label}
                  <span className="opacity-60 text-[10px]">({count})</span>
                </button>
              );
            })}
          </div>

          {isLoading ? (
            <div className="bg-white rounded-lg p-10 text-center text-gray-400 text-sm">Loading...</div>
          ) : filteredReports.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-10 text-center text-gray-400">
              <FileText size={40} className="mx-auto mb-3 text-gray-300" />
              {cloudError && recentReports.length === 0 ? (
                <p className="text-sm text-amber-700 font-medium">
                  Could not load cloud reports and no local JSON backups were found on this browser/device. Restore your Supabase project or check your connection, then click Retry Sync above.
                </p>
              ) : recentReports.length === 0 ? (
                <p className="text-sm">No reports yet. Click a template above to create one.</p>
              ) : (
                <p className="text-sm">No reports match your filter criteria.</p>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Cards View (screens < 768px, eliminates horizontal scroll) */}
              <div className="block md:hidden space-y-3">
                {filteredReports.map((report) => {
                  const conf = REPORT_STATUS_CONFIG[report.status] || REPORT_STATUS_CONFIG['Approved'];
                  return (
                    <div
                      key={`mobile-${report.id}`}
                      onClick={() => handleOpenReport(report)}
                      className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs active:bg-blue-50/50 transition-all flex flex-col gap-3 relative"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-[#2b579a]">{report.reportNo}</span>
                          <span className="text-[10px] font-semibold uppercase bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{report.type}</span>
                        </div>
                        
                        <div className="relative" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setActiveStatusDropdown(activeStatusDropdown === `m-${report.id}` ? null : `m-${report.id}`)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${conf.bg} ${conf.text} ${conf.border}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                            <span>{conf.label}</span>
                            <ChevronDown size={11} className="opacity-60" />
                          </button>
                          {activeStatusDropdown === `m-${report.id}` && (
                            <div className="absolute right-0 mt-1 w-44 bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-1 text-xs">
                              <div className="px-3 py-1 text-[10px] uppercase font-bold text-gray-400 border-b border-gray-100">Update Status</div>
                              {(['Received', 'In Testing', 'Draft', 'Reviewed', 'Approved', 'Dispatched'] as ReportStatus[]).map((st) => {
                                const sConf = REPORT_STATUS_CONFIG[st];
                                const isCurrent = report.status === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={(e) => {
                                      handleUpdateStatus(e, report.id, st, report.rawData);
                                      setActiveStatusDropdown(null);
                                    }}
                                    className={`w-full text-left px-3 py-2 hover:bg-gray-50 flex items-center justify-between transition-colors ${isCurrent ? 'font-bold text-[#2b579a] bg-blue-50/50' : 'text-gray-700'}`}
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className={`w-1.5 h-1.5 rounded-full ${sConf.dot}`} />
                                      <span>{sConf.label}</span>
                                    </div>
                                    {isCurrent && <Check size={12} className="text-[#2b579a]" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold text-gray-800 line-clamp-1">{report.applicant || 'No applicant name'}</h4>
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-gray-500">
                          <span>📅 {report.date}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-gray-100 pt-2.5 mt-0.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          {report.type === 'invoice' && (
                            <button
                              type="button"
                              onClick={(e) => handleCreateReportFromInvoice(e, report)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                              title="Create Lab Report from this Invoice"
                            >
                              <FilePlus2 size={13} /> Report
                            </button>
                          )}
                          <button
                            onClick={(e) => handleCopyReport(e, report)}
                            disabled={isCopying === report.id}
                            className="p-1.5 rounded-md text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                            title="Duplicate File"
                          >
                            <Copy size={15} />
                          </button>
                          <button
                            onClick={(e) => handleRenameReport(e, report.id)}
                            className="p-1.5 rounded-md text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="Rename"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={(e) => handleDeleteReport(e, report.id)}
                            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <button
                          onClick={() => handleOpenReport(report)}
                          className="text-xs font-bold text-[#2b579a] flex items-center gap-1 hover:underline"
                        >
                          <span>Open</span>
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Structured Table View (screens >= 768px) */}
              <div className="hidden md:block bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-6 py-3 font-semibold">File #</th>
                      <th className="px-6 py-3 font-semibold">File Type</th>
                      <th className="px-6 py-3 font-semibold">Applicant</th>
                      <th className="px-6 py-3 font-semibold">Status</th>
                      <th className="px-6 py-3 font-semibold">Date</th>
                      <th className="px-6 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReports.map((report, idx) => (
                      <tr
                        key={report.id}
                        className={`border-b border-gray-100 hover:bg-blue-50/50 transition-colors cursor-pointer ${idx % 2 === 1 ? 'bg-gray-50/30' : ''}`}
                        onClick={() => handleOpenReport(report)}
                      >
                        <td className="px-6 py-4 font-mono font-bold text-[#2b579a]">{report.reportNo}</td>
                        <td className="px-6 py-4 text-gray-500 capitalize">{report.type}</td>
                        <td className="px-6 py-4 text-gray-700">{report.applicant}</td>
                        <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                          <div className="relative inline-block">
                            {(() => {
                              const conf = REPORT_STATUS_CONFIG[report.status] || REPORT_STATUS_CONFIG['Approved'];
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setActiveStatusDropdown(activeStatusDropdown === report.id ? null : report.id)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${conf.bg} ${conf.text} ${conf.border} hover:shadow-xs transition-all`}
                                    title="Click to update sample status"
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                                    <span>{conf.label}</span>
                                    <ChevronDown size={11} className="opacity-60" />
                                  </button>
                                  {activeStatusDropdown === report.id && (
                                    <div className="absolute left-0 mt-1 w-44 bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-1 text-xs">
                                      <div className="px-3 py-1 text-[10px] uppercase font-bold text-gray-400 border-b border-gray-100">Update Status</div>
                                      {(['Received', 'In Testing', 'Draft', 'Reviewed', 'Approved', 'Dispatched'] as ReportStatus[]).map((st) => {
                                        const sConf = REPORT_STATUS_CONFIG[st];
                                        const isCurrent = report.status === st;
                                        return (
                                          <button
                                            key={st}
                                            type="button"
                                            onClick={(e) => handleUpdateStatus(e, report.id, st, report.rawData)}
                                            className={`w-full text-left px-3 py-1.5 hover:bg-gray-50 flex items-center justify-between transition-colors ${isCurrent ? 'font-bold text-[#2b579a] bg-blue-50/50' : 'text-gray-700'}`}
                                          >
                                            <div className="flex items-center gap-2">
                                              <span className={`w-1.5 h-1.5 rounded-full ${sConf.dot}`} />
                                              <span>{sConf.label}</span>
                                            </div>
                                            {isCurrent && <Check size={12} className="text-[#2b579a]" />}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-gray-500">{report.date}</td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-3">
                            {report.type === 'invoice' && (
                              <button
                                type="button"
                                onClick={(e) => handleCreateReportFromInvoice(e, report)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                                title="Create Lab Report pre-filled from this Invoice"
                              >
                                <FilePlus2 size={13} /> Create Report
                              </button>
                            )}
                            <button onClick={(e) => handleCopyReport(e, report)} disabled={isCopying === report.id} className="text-gray-400 hover:text-emerald-600 transition-colors disabled:opacity-50" title="Duplicate File"><Copy size={16} /></button>
                            <button onClick={(e) => handleRenameReport(e, report.id)} className="text-gray-400 hover:text-blue-600 transition-colors" title="Rename"><Edit2 size={16} /></button>
                            <button onClick={(e) => handleDeleteReport(e, report.id)} className="text-gray-400 hover:text-red-600 transition-colors" title="Delete"><Trash2 size={16} /></button>
                            <ChevronRight size={16} className="text-gray-400 inline" />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </motion.div>

        {/* Semantic Footer */}
        <footer className="mt-10 mb-4 text-center flex flex-col items-center justify-center gap-1.5 text-[10.5px] text-gray-400">
          <span>© {new Date().getFullYear()} Precision Quality Services • ISO/IEC 17025 Accredited Testing Laboratory</span>
          <div className="flex items-center gap-2 text-[10px]">
            <span>v{appVersion}</span>
            <span>•</span>
            <span>
              Engineered by <a href="https://www.linkedin.com/in/areeb-iqbal-63b444247/" target="_blank" rel="noopener noreferrer" className="hover:text-[#2b579a] hover:underline font-medium transition-colors">Areeb Iqbal</a>
            </span>
          </div>
        </footer>
      </main>

      {/* Ctrl+K Quick Command Palette */}
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        files={recentReports}
        onOpenFile={(file) => handleOpenReport(file)}
        onNewReport={() => router.push('/pas-report/')}
        onNewInvoice={() => router.push('/invoice/')}
        onNewLetterhead={() => router.push('/pqs-letterhead/')}
        onOpenSettings={() => router.push('/settings/')}
        onSyncNow={handleSyncNow}
      />

      {/* Custom Rename Modal (replaces native browser prompt) */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRenameTarget(null);
          }}
        >
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-800">Rename File #{renameTarget.oldId}</h3>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="p-1 rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                <X size={15} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-xs font-semibold text-slate-600">New File #</label>
              <input
                type="text"
                value={renameTarget.newId}
                onChange={(e) => setRenameTarget({ ...renameTarget, newId: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitRenameReport();
                  else if (e.key === 'Escape') setRenameTarget(null);
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#2b579a]"
                autoFocus
              />
              <p className="text-[11px] text-slate-400">
                Updates both the database ID and the Report/Invoice # inside the document.
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitRenameReport()}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#2b579a] text-white hover:bg-[#1e4178] transition-colors"
              >
                Rename
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
