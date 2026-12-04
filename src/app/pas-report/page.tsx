/* eslint-disable */
"use client";

const EndOfReportMarker = () => (
  <div className="w-full flex items-center mt-6 px-10 mb-4">
    <div className="flex-1 border-b-[2px] border-black mr-4"></div>
    <div className="font-bold whitespace-nowrap text-[#002f6c]" style={{ fontSize: '14px', fontFamily: 'sans-serif' }}>End of Report</div>
  </div>
);


import React, { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SettingsModal from '@/components/SettingsModal';
import ReportForm from '@/components/form/ReportForm';
import ReportDocumentView from '@/components/report/ReportDocumentView';
import { ReportFormData, TestRow, Template, DEFAULT_FORM_DATA, DEFAULT_TESTS, AppSettings, DEFAULT_SETTINGS, migrateToDynamicFields, ExtraPage, SampleImageItem, is7ColumnReport } from '@/types';
import { supabase } from '@/lib/supabase';
import { extractAndSaveOptions, pushGlobalSettings } from '@/lib/sync';
import UnsavedModal, { UnsavedAction } from '@/components/UnsavedModal';
import { toast } from 'react-hot-toast';
import { Undo2, Redo2, ZoomIn, ZoomOut, Printer } from 'lucide-react';
import { generateDocumentSeal } from '@/utils/cryptoSeal';
import MobileDocumentViewport from '@/components/MobileDocumentViewport';
import { parseReceiptDate, computeDataFingerprint } from '@/utils/backupLedger';
import { paginateReportTests } from '@/utils/reportPagination';
import { findClientProfile, harvestClientProfileFromRecord } from '@/utils/clientProfiles';
import { TestPack, instantiateTestPackRows } from '@/utils/testPacks';
import { INVOICE_HANDOFF_KEY, InvoiceToReportHandoff } from '@/utils/invoiceToReport';
import { SaveStatus } from '@/components/SaveStatusBadge';

function hideExportArtifacts(): () => void {
  const hiddenElements: { el: HTMLElement; prev: string }[] = [];
  document.querySelectorAll('[class*="react-resizable-handle"], .react-draggable > div > div:first-child + div, .toolbar-hide').forEach(el => {
    const htmlEl = el as HTMLElement;
    hiddenElements.push({ el: htmlEl, prev: htmlEl.style.display });
    htmlEl.style.display = 'none';
  });
  const ringElements: { el: HTMLElement; prev: string }[] = [];
  document.querySelectorAll('.ring-2, .ring-blue-500').forEach(el => {
    const htmlEl = el as HTMLElement;
    ringElements.push({ el: htmlEl, prev: htmlEl.style.boxShadow });
    htmlEl.style.boxShadow = 'none';
  });
  const handleDots: { el: HTMLElement; prev: string }[] = [];
  document.querySelectorAll('.canva-wrapper div[style]').forEach(el => {
    const htmlEl = el as HTMLElement;
    const style = htmlEl.getAttribute('style') || '';
    if (style.includes('border-radius') && style.includes('12px')) {
      handleDots.push({ el: htmlEl, prev: htmlEl.style.display });
      htmlEl.style.display = 'none';
    }
  });
  return () => {
    hiddenElements.forEach(({ el, prev }) => { el.style.display = prev; });
    ringElements.forEach(({ el, prev }) => { el.style.boxShadow = prev; });
    handleDots.forEach(({ el, prev }) => { el.style.display = prev; });
  };
}

function EditorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const templateId = searchParams.get('template');
  const reportId = searchParams.get('report') || searchParams.get('id');
  const fromInvoice = searchParams.get('fromInvoice');

  const [formData, setFormData] = useState<ReportFormData>(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    const todayDate = `${dd}-${mm}-${yyyy}`;

    const dynamicFields = DEFAULT_FORM_DATA.dynamicFields && DEFAULT_FORM_DATA.dynamicFields.length > 0 
      ? [...DEFAULT_FORM_DATA.dynamicFields] 
      : migrateToDynamicFields(DEFAULT_FORM_DATA);
      
    const index = dynamicFields.findIndex(f => f.id === 'f20');
    if (index !== -1 && !dynamicFields[index].value) {
      dynamicFields[index] = { ...dynamicFields[index], value: todayDate };
    }

    return {
      ...DEFAULT_FORM_DATA,
      reportNo: String(Math.floor(100000 + Math.random() * 900000)),
      dynamicFields
    };
  });

  const [tests, setTests] = useState<TestRow[]>([...DEFAULT_TESTS]);
  const [sampleImages, setSampleImages] = useState<SampleImageItem[]>([]);
  const [extraPages, setExtraPages] = useState<ExtraPage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isLoaded, setIsLoaded] = useState(false);
  const initialStateRef = useRef<string>('');
  const allowNavigationRef = useRef(false);
  
  // Undo/Redo state (base64 extraPage images are cached by ref key so history stays tiny)
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isUndoRedoAction = React.useRef(false);
  const extraPageImageCacheRef = useRef<Map<string, string>>(new Map());

  // Zoom state
  const [zoom, setZoom] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  const [mobileStep, setMobileStep] = useState<1 | 2>(1);
  const [seal, setSeal] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(() => {
      generateDocumentSeal(formData.reportNo || '', formData.reportDate || '', tests || []).then(code => {
        if (isMounted) setSeal(code);
      });
    }, 250);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [formData.reportNo, formData.reportDate, tests]);

  const [brandSettings, setBrandSettings] = useState({
    logoBase64: '',
    companyName: 'L.I.M.S'
  });

  const getTodayDate = () => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  };


  const loadReport = async (id: string) => {
    try {
      let record: { data?: any; password?: string } | null = null;
      try {
        const { data, error } = await supabase
          .from('receipts')
          .select('data, password')
          .eq('id', id)
          .single();
        if (!error && data?.data) {
          record = data;
        }
      } catch {
        // Cloud unavailable, fall back to offline cache
      }

      if (!record?.data) {
        const { getOfflineReceiptById } = await import('@/utils/offlineCache');
        const offline = await getOfflineReceiptById(id);
        if (offline?.data) {
          record = offline;
        }
      }

      if (record?.data) {
        const reportData = record.data as Record<string, unknown>;
        const loadedForm = (reportData.formData || {}) as ReportFormData;
        const loadedTests = (reportData.tests || []) as TestRow[];
        let loadedImages: any[] = [];
        if (reportData.sampleImages) {
          loadedImages = reportData.sampleImages as any[];
        } else if (reportData.sampleImage) {
          loadedImages = [{ id: '1', src: reportData.sampleImage as string }];
        }
        const loadedExtra = (reportData.extraPages || []) as ExtraPage[];
        if (reportData.formData) setFormData(loadedForm);
        if (reportData.tests) setTests(loadedTests);
        setSampleImages(loadedImages);
        if (reportData.extraPages) setExtraPages(loadedExtra);
        initialStateRef.current = computeDataFingerprint({
          formData: loadedForm,
          tests: loadedTests,
          sampleImages: loadedImages,
          extraPages: loadedExtra
        });
        lastBackedUpDataRef.current = initialStateRef.current;
        setSaveStatus('saved');
        harvestClientProfileFromRecord({ formData: loadedForm }, false);
      }
    } catch (e) {
      console.error('Failed to load report:', e);
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem('sr_brand_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
         
        setBrandSettings(parsed);
        if (parsed.companyName) {
          document.title = parsed.companyName;
        }
      } catch {}
    }
  }, []);

  // Sync document title with report number and laboratory brand
  useEffect(() => {
    document.title = formData.reportNo 
      ? `Report #${formData.reportNo} | PQS LIMS` 
      : (brandSettings.companyName || "Report Editor | PQS LIMS");
  }, [formData.reportNo, brandSettings.companyName]);

  const [renderedPageCount, setRenderedPageCount] = useState<number | null>(null);
  const deferredFormData = useDeferredValue(formData);
  const deferredTests = useDeferredValue(tests);
  const previewFormData = isGenerating ? formData : deferredFormData;
  const previewTests = isGenerating ? tests : deferredTests;
  const testPagesCount = useMemo(
    () => Math.max(1, paginateReportTests(previewTests, previewFormData).length),
    [previewTests, previewFormData]
  );
  const totalPages = renderedPageCount ?? (1 + testPagesCount + (sampleImages.length > 0 ? 1 : 0) + extraPages.length);

  // Load template, invoice handoff, or existing report
  useEffect(() => {
    if (fromInvoice) {
      const handoffRaw = sessionStorage.getItem(INVOICE_HANDOFF_KEY);
      if (handoffRaw) {
        try {
          const handoff: InvoiceToReportHandoff = JSON.parse(handoffRaw);
          if (handoff?.formData) {
            setFormData(handoff.formData);
            setTests(handoff.tests && handoff.tests.length > 0 ? handoff.tests : [...DEFAULT_TESTS]);
            sessionStorage.removeItem(INVOICE_HANDOFF_KEY);
            initialStateRef.current = '';
            lastBackedUpDataRef.current = '';
            setSaveStatus('unsaved');
            toast.success(
              handoff.sourceInvoiceNo
                ? `Pre-filled from Invoice #${handoff.sourceInvoiceNo}`
                : 'Pre-filled from Invoice!'
            );
          }
        } catch (e: unknown) {
          console.error('Failed to parse invoice handoff:', e);
        }
      }
    } else if (templateId) {
      const templateData = sessionStorage.getItem('sr_template_data');
      if (templateData) {
        try {
          const template: Template = JSON.parse(templateData);
          
          // Auto date logic
          const dynamicFields = template.formData.dynamicFields && template.formData.dynamicFields.length > 0 
            ? [...template.formData.dynamicFields] 
            : migrateToDynamicFields(template.formData);
          const index = dynamicFields.findIndex(f => f.id === 'f20');
          if (index !== -1 && !dynamicFields[index].value) {
            dynamicFields[index] = { ...dynamicFields[index], value: getTodayDate() };
          }

           
          const newFormData: ReportFormData = {
            ...template.formData,
            reportLayout: 'v2-iso9001',
            dynamicFields,
            reportNo: String(Math.floor(100000 + Math.random() * 900000)),
          };
          setFormData(newFormData);
          setTests(template.tests);
          sessionStorage.removeItem('sr_template_data');
          initialStateRef.current = computeDataFingerprint({ formData: newFormData, tests: template.tests, sampleImages: [], extraPages: [] });
          lastBackedUpDataRef.current = initialStateRef.current;
        } catch (e: unknown) {
          console.error('Failed to load template:', e);
        }
      }
    } else if (reportId) {
      loadReport(reportId);
    }
     
    setIsLoaded(true);
  }, [templateId, reportId, fromInvoice]);

  // Capture history (debounced)
  useEffect(() => {
    if (!isLoaded) return;
    if (isUndoRedoAction.current) {
      isUndoRedoAction.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const compactExtraPages = extraPages.map((p) => {
        if (p.image && p.image.length > 512) {
          const imgKey = `${p.id}_${p.image.length}_${p.image.slice(0, 32)}`;
          extraPageImageCacheRef.current.set(imgKey, p.image);
          return { ...p, image: `__imgref:${imgKey}` };
        }
        return p;
      });
      const stateStr = JSON.stringify({ formData, tests, extraPages: compactExtraPages });
      setHistory(prev => {
        const newHistory = prev.slice(0, historyIndex + 1);
        if (newHistory.length > 0 && newHistory[newHistory.length - 1] === stateStr) return prev;
        newHistory.push(stateStr);
        if (newHistory.length > 50) newHistory.shift();
        setHistoryIndex(newHistory.length - 1);
        return newHistory;
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [formData, tests, extraPages, isLoaded, historyIndex]);

  const restoreHistoryExtraPages = (rawPages: ExtraPage[] = []): ExtraPage[] =>
    rawPages.map((p) => {
      if (typeof p.image === 'string' && p.image.startsWith('__imgref:')) {
        const key = p.image.slice('__imgref:'.length);
        return { ...p, image: extraPageImageCacheRef.current.get(key) ?? null };
      }
      return p;
    });

  const handleUndo = () => {
    if (historyIndex > 0) {
      isUndoRedoAction.current = true;
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      const parsed = JSON.parse(history[newIndex]);
      setFormData(parsed.formData);
      setTests(parsed.tests);
      setExtraPages(restoreHistoryExtraPages(parsed.extraPages || []));
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      isUndoRedoAction.current = true;
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      const parsed = JSON.parse(history[newIndex]);
      setFormData(parsed.formData);
      setTests(parsed.tests);
      setExtraPages(restoreHistoryExtraPages(parsed.extraPages || []));
    }
  };

  const handlePrint = async (isSilent: boolean = false) => {
    if (!isSilent) {
      // Bulletproof Auto-Save of all Dropdown options!
      let optionsChanged = false;
      const forceSaveOption = (key: string, val: string | undefined) => {
        if (!val || !val.toString().trim()) return;
        const storageKey = `sr_options_${key.trim().toLowerCase()}`;
        let options: string[] = [];
        try {
          const saved = localStorage.getItem(storageKey);
          if (saved) options = JSON.parse(saved);
        } catch (e) {}
        const trimmed = val.toString().trim();
        if (!options.includes(trimmed)) {
          localStorage.setItem(storageKey, JSON.stringify([trimmed, ...options]));
          optionsChanged = true;
        }
      };

      formData.dynamicFields?.forEach(f => {
        forceSaveOption(f.label, f.value);
      });
      forceSaveOption('tableHeader1', formData.tableHeader1);
      forceSaveOption('tableHeader2', formData.tableHeader2);
      forceSaveOption('tableHeader3', formData.tableHeader3);
      forceSaveOption('tableHeader4', formData.tableHeader4);
      forceSaveOption('tableHeader5', formData.tableHeader5);
      if (formData.tableHeader6) forceSaveOption('tableHeader6', formData.tableHeader6);
      if (formData.tableHeader7) forceSaveOption('tableHeader7', formData.tableHeader7);
      forceSaveOption('footerText', formData.footerText);
      forceSaveOption('sampleDetails', formData.sampleDetails);
      forceSaveOption('remarks', formData.remarks);

      tests.forEach(test => {
        forceSaveOption('testName', test.test);
        forceSaveOption('testMethod', test.method);
        forceSaveOption('testValue', test.value);
        forceSaveOption('testUnit', test.unit);
        if (test.criteria) forceSaveOption('testCriteria', test.criteria);
        if (test.criteriaUnit) forceSaveOption('testCriteriaUnit', test.criteriaUnit);
        forceSaveOption('testResult', test.result);
      });

      if (optionsChanged) {
        window.dispatchEvent(new Event('local-storage-synced'));
        pushGlobalSettings();
      }
    }
    
    if (!isSilent) setIsGenerating(true);

    try {
      // 1. Try to save to DB and offline cache
      const autoBackup = true;
      const payload = { formData, tests, sampleImages, extraPages };
      if (autoBackup && formData.reportNo) {
        extractAndSaveOptions(formData, 'report', tests);
        harvestClientProfileFromRecord({ formData }, true);
        setSaveStatus('saving');
        await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
          upsertReceiptCache({ id: formData.reportNo, password: '', data: payload }).catch(() => {})
        );
        try {
          const { error } = await supabase.from('receipts').upsert({
            id: formData.reportNo,
            password: '',
            data: payload
          });
          if (error) {
            console.error("Supabase Error:", error);
            setSaveStatus('offline');
          } else {
            setSaveStatus('saved');
          }
        } catch (cloudErr) {
          console.warn("Supabase unavailable during report save:", cloudErr);
          setSaveStatus('offline');
        }
      }

      // Wait a tick for isGenerating state to apply CSS class hiding handles
      await new Promise(r => setTimeout(r, 300));

      // Force-hide react-rnd resize handles and ring borders before capture
      const restoreArtifacts = hideExportArtifacts();

      try {
        const pages = document.querySelectorAll('.report-a4-page');
        const { createDocumentPdf } = await import('@/utils/pdfGenerator');
        const { pdf, blob } = await createDocumentPdf({
          pages,
          filename: formData.reportNo,
          type: 'report'
        });

        // Save using Tauri natively, or fallback to browser download
        const { saveSilentBackup } = await import('@/utils/exportManager');
        const targetDate = formData.reportDate ? parseReceiptDate(formData.reportDate) : undefined;
        await saveSilentBackup(formData.reportNo, blob, isSilent, 'report', targetDate, {
          id: formData.reportNo,
          password: '',
          data: payload
        });
        initialStateRef.current = computeDataFingerprint({ formData, tests, sampleImages, extraPages });
        lastBackedUpDataRef.current = initialStateRef.current;
        
        if (!isSilent) {
          setIsSuccess(true);
          setTimeout(() => setIsSuccess(false), 5000);
          setIsGenerating(false);
        }
      } finally {
        // Restore hidden elements AFTER capture completes
        restoreArtifacts();
      }
      } catch (err: unknown) {
        console.error(err);
        if (!isSilent) {
          const msg = err instanceof Error ? err.message : String(err);
          toast.error(`PDF generation failed: ${msg}`);
          setIsGenerating(false);
        }
      }
    };

  const lastBackedUpDataRef = React.useRef<string>('');
  const autoSaveMountedRef = React.useRef(false);

  useEffect(() => {
    if (!isLoaded || typeof window === 'undefined') return;

    // Skip initial mount baseline without synchronously stringifying multi-MB images on every keystroke
    if (!autoSaveMountedRef.current) {
      autoSaveMountedRef.current = true;
      if (lastBackedUpDataRef.current === '') {
        lastBackedUpDataRef.current = computeDataFingerprint({ formData, tests, sampleImages, extraPages });
      }
      return;
    }

    setSaveStatus('unsaved');

    // Debounce auto-save by 3 seconds of inactivity (fingerprint runs only after typing pauses)
    const timer = setTimeout(async () => {
      try {
        const currentFp = computeDataFingerprint({ formData, tests, sampleImages, extraPages });
        if (currentFp === lastBackedUpDataRef.current) {
          setSaveStatus('saved');
          return;
        }

        setSaveStatus('saving');
        const payload = { formData, tests, sampleImages, extraPages };
        harvestClientProfileFromRecord({ formData }, false);
        if (formData.reportNo) {
          import('@/utils/offlineCache').then(({ upsertReceiptCache }) => {
            upsertReceiptCache({ id: formData.reportNo, password: '', data: payload }).catch(() => {});
          });
          const { error } = await supabase.from('receipts').upsert({
            id: formData.reportNo,
            password: '',
            data: payload
          });
          if (error) {
            console.error("Supabase Error:", error);
            setSaveStatus('offline');
          } else {
            setSaveStatus('saved');
          }
        } else {
          setSaveStatus('saved');
        }

        lastBackedUpDataRef.current = currentFp;
      } catch (e) {
        setSaveStatus('offline');
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [isLoaded, formData, tests, extraPages, sampleImages]);

  const updateField = <K extends keyof ReportFormData>(field: K, value: ReportFormData[K]) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const updateDynamicField = (id: string, value: string) => {
    let autoFilledCompany: string | null = null;
    setFormData(prev => {
      const dynamicFields = prev.dynamicFields && prev.dynamicFields.length > 0 ? [...prev.dynamicFields] : migrateToDynamicFields(prev);
      const index = dynamicFields.findIndex(f => f.id === id);
      if (index !== -1) {
        dynamicFields[index] = { ...dynamicFields[index], value };

        // Smart Client Auto-Fill when Applicant matches a saved client profile
        const editedLabel = dynamicFields[index].label.trim().toUpperCase();
        if (editedLabel === 'APPLICANT' && value.trim()) {
          const profile = findClientProfile(value);
          if (profile) {
            let filledAny = false;
            for (let i = 0; i < dynamicFields.length; i++) {
              const lbl = dynamicFields[i].label.trim().toUpperCase();
              const cur = (dynamicFields[i].value || '').trim();
              if (!cur) {
                if (lbl === 'ADDRESS' && profile.address) {
                  dynamicFields[i] = { ...dynamicFields[i], value: profile.address };
                  filledAny = true;
                } else if ((lbl.includes('PHONE') || lbl === 'CONTACT') && profile.phone) {
                  dynamicFields[i] = { ...dynamicFields[i], value: profile.phone };
                  filledAny = true;
                }
              }
            }
            if (filledAny) autoFilledCompany = profile.name;
          }
        }

        return { ...prev, dynamicFields };
      }
      return prev;
    });
    if (autoFilledCompany) {
      toast.success(`Auto-filled saved details for ${autoFilledCompany}`, { duration: 2200 });
    }
  };

  const renameDynamicField = (id: string, newLabel: string) => {
    setFormData(prev => {
      const dynamicFields = prev.dynamicFields && prev.dynamicFields.length > 0 ? [...prev.dynamicFields] : migrateToDynamicFields(prev);
      const index = dynamicFields.findIndex(f => f.id === id);
      if (index !== -1) {
        dynamicFields[index] = { ...dynamicFields[index], label: newLabel };
        return { ...prev, dynamicFields };
      }
      return prev;
    });
  };

  const addDynamicField = (label: string, value: string, bold: boolean = false) => {
    setFormData(prev => {
      const dynamicFields = prev.dynamicFields && prev.dynamicFields.length > 0 ? [...prev.dynamicFields] : migrateToDynamicFields(prev);
      dynamicFields.push({ id: `f_${Date.now()}`, label, value, bold });
      return { ...prev, dynamicFields };
    });
  };

  const removeDynamicField = (id: string) => {
    setFormData(prev => {
      const dynamicFields = prev.dynamicFields && prev.dynamicFields.length > 0 ? [...prev.dynamicFields] : migrateToDynamicFields(prev);
      return { ...prev, dynamicFields: dynamicFields.filter(f => f.id !== id) };
    });
  };

  const addTest = () => {
    const is7Col = is7ColumnReport(formData, tests);
    setTests([
      ...tests,
      {
        id: Date.now().toString(),
        test: '',
        method: '',
        value: '',
        unit: '',
        ...(is7Col ? { criteria: '', criteriaUnit: '' } : {}),
        result: ''
      }
    ]);
  };

  const updateTest = (id: string, field: keyof TestRow, value: string) => {
    setTests(tests.map(t => t.id === id ? { ...t, [field]: value } : t));
  };

  const removeTest = (id: string) => {
    setTests(tests.filter(t => t.id !== id));
  };

  const moveTest = (id: string, direction: 'up' | 'down') => {
    setTests((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const duplicateTest = (id: string) => {
    setTests((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx === -1) return prev;
      const copy: TestRow = {
        ...prev[idx],
        id: `${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const markAllEmptyPass = () => {
    setTests((prev) =>
      prev.map((t) => (t.result?.trim() ? t : { ...t, result: 'Pass' }))
    );
    toast.success('Marked empty results as Pass');
  };

  const handleApplyTestPack = (pack: TestPack, mode: 'append' | 'replace') => {
    const is7Col = is7ColumnReport(formData, tests);
    const packRows = instantiateTestPackRows(pack, is7Col);
    setTests((prev) => {
      const isOnlySingleBlank =
        prev.length === 1 &&
        !prev[0].test?.trim() &&
        !prev[0].method?.trim() &&
        !prev[0].value?.trim() &&
        !prev[0].result?.trim();
      if (mode === 'replace' || isOnlySingleBlank) {
        return packRows;
      }
      return [...prev, ...packRows];
    });
    if (pack.sampleDetails && !formData.sampleDetails?.trim()) {
      updateField('sampleDetails', pack.sampleDetails);
    }
    toast.success(`Inserted "${pack.name}" (${packRows.length} rows)`);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setSampleImages((prev) => [
            ...prev,
            { id: `${Date.now()}_${Math.random()}`, src: reader.result as string, name: file.name },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSaveTemplate = () => {
    const name = prompt('Enter a name for this template:');
    if (!name) return;

    const template: Template = {
      id: Date.now().toString(),
      name,
      formData: { ...formData, reportNo: '' },
      tests: [...tests],
      createdAt: new Date().toISOString(),
    };

    const existing = localStorage.getItem('sr_templates');
    const templates: Template[] = existing ? JSON.parse(existing) : [];
    templates.push(template);
    localStorage.setItem('sr_templates', JSON.stringify(templates));
    toast.success(`Template "${name}" saved!`);
  };


  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
  const [unsavedAction, setUnsavedAction] = useState<UnsavedAction>(null);

  const isDirty = () => {
    if (allowNavigationRef.current) return false;
    if (!isLoaded) return false;

    if (initialStateRef.current) {
      const currentFp = computeDataFingerprint({ formData, tests, sampleImages, extraPages });
      if (currentFp === initialStateRef.current) return false;
    }

    if (!reportId && !templateId) {
      const isFormModified = Boolean(formData.applicant?.trim());
      const hasTests = tests.some(t => Boolean(t.test?.trim() || t.method?.trim() || t.result?.trim()));
      if (!isFormModified && !hasTests) return false;
    }

    return true;
  };

  const isPageEmpty = () => !isDirty();

  useEffect(() => {
    let unlisten: () => void;
    if (typeof window !== 'undefined' && (window as any).__TAURI__) {
      import('@tauri-apps/api/window').then((module) => {
        const appWindow = module.getCurrentWindow ? module.getCurrentWindow() : (module as any).appWindow;
        if (appWindow && appWindow.onCloseRequested) {
            appWindow.onCloseRequested((event: any) => {
              if (allowNavigationRef.current) return;
              if (isDirty()) {
                event.preventDefault();
                setUnsavedAction('CLOSE');
                setUnsavedModalOpen(true);
              }
            }).then((unl: any) => { unlisten = unl; });
        }
      });
    }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (allowNavigationRef.current) return;
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (unlisten) unlisten();
    };
  }, [formData, tests, sampleImages, extraPages, isLoaded]);

  const handleSilentSave = async (filename: string) => {
    setIsGenerating(true);
    const targetId = formData.reportNo || filename;
    try {
      extractAndSaveOptions(formData, 'report', tests);
      const payload = { formData, tests, sampleImages, extraPages };
      await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
        upsertReceiptCache({ id: targetId, password: '', data: payload }).catch(() => {})
      );

      try {
        const { supabase } = await import('@/lib/supabase');
        const { error: sbErr } = await supabase.from('receipts').upsert({
          id: targetId,
          password: '',
          data: payload
        });
        if (sbErr) console.warn("Supabase upsert warning:", sbErr);
      } catch (cloudErr) {
        console.warn("Cloud connection unavailable, saving locally:", cloudErr);
      }

      let restoreSilentArtifacts: (() => void) | null = null;
      try {
        await new Promise(r => setTimeout(r, 300));
        restoreSilentArtifacts = hideExportArtifacts();
        const pages = document.querySelectorAll('.report-a4-page');
        const { createDocumentPdf } = await import('@/utils/pdfGenerator');
        const { blob: pdfBlob } = await createDocumentPdf({
          pages,
          filename: targetId,
          type: 'report'
        });

        if (typeof window !== 'undefined' && (window as any).__TAURI__) {
          const { saveSilentBackup } = await import('@/utils/exportManager');
          const targetDate = formData.reportDate ? parseReceiptDate(formData.reportDate) : undefined;
          await saveSilentBackup(targetId, pdfBlob, true, 'report', targetDate, {
            id: targetId,
            password: '',
            data: payload
          });
        }
      } catch (pdfErr) {
        console.warn("Silent PDF backup error:", pdfErr);
      } finally {
        restoreSilentArtifacts?.();
      }

      toast.success("Progress saved successfully!");
      
      allowNavigationRef.current = true;
      setUnsavedModalOpen(false);
      
      if (unsavedAction === 'BACK' || !unsavedAction) {
        router.push('/');
      } else if (unsavedAction === 'CLOSE') {
        if (typeof window !== 'undefined' && (window as any).__TAURI__) {
          import('@tauri-apps/api/window').then((m) => {
            const w = m.getCurrentWindow ? m.getCurrentWindow() : (m as any).appWindow;
            if (w && w.destroy) w.destroy();
            else import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          }).catch(() => {
            import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          });
        }
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to save progress. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUnsavedDontSave = async () => {
      allowNavigationRef.current = true;
      setUnsavedModalOpen(false);
      if (unsavedAction === 'BACK') {
        router.push('/');
      } else if (unsavedAction === 'CLOSE') {
        if (typeof window !== 'undefined' && (window as any).__TAURI__) {
          import('@tauri-apps/api/window').then((m) => {
            const w = m.getCurrentWindow ? m.getCurrentWindow() : (m as any).appWindow;
            if (w && w.destroy) w.destroy();
            else import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          }).catch(() => {
            import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          });
        }
      }
  };

  const handlePrintRef = useRef(handlePrint);
  const handleSilentSaveRef = useRef(handleSilentSave);
  useEffect(() => {
    handlePrintRef.current = handlePrint;
    handleSilentSaveRef.current = handleSilentSave;
  });

  useEffect(() => {
    const handleGlobalHotkeys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSilentSaveRef.current(formData.reportNo || 'Untitled');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrintRef.current();
        return;
      }
    };
    window.addEventListener('keydown', handleGlobalHotkeys);
    return () => window.removeEventListener('keydown', handleGlobalHotkeys);
  }, [formData.reportNo]);

  const handleReportingDateChange = useCallback((date: string) => {
    setFormData(prev => ({ ...prev, reportDate: date }));
  }, []);

  const handleSampleImageRectChange = useCallback(
    (id: string, rect: { x: number; y: number; width: number; height: number }) => {
      setSampleImages((prev) => prev.map((img) => (img.id === id ? { ...img, ...rect } : img)));
    },
    []
  );

  const handleExtraPageRectChange = useCallback(
    (id: string, rect: { x: number; y: number; width: number; height: number }) => {
      setExtraPages((prev) => prev.map((page) => (page.id === id ? { ...page, ...rect } : page)));
    },
    []
  );

  if (!isLoaded) {
    return <div className="flex h-screen items-center justify-center bg-slate-200 text-gray-500">Initializing editor...</div>;
  }

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-slate-50 overflow-hidden font-sans">
      <UnsavedModal 
        isOpen={unsavedModalOpen}
        action={unsavedAction}
        defaultFilename={formData.reportNo || "Untitled"}
        onCancel={() => setUnsavedModalOpen(false)}
        onDontSave={handleUnsavedDontSave}
        onSave={handleSilentSave}
      />
      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-white border-t border-gray-200 flex z-[100] shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        <button 
          onClick={() => setMobileStep(1)}
          className={`flex-1 flex flex-col items-center justify-center gap-1 ${mobileStep === 1 ? 'text-[#2b579a]' : 'text-gray-400'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider">1. Edit Data</span>
        </button>
        <button 
          onClick={() => setMobileStep(2)}
          className={`flex-1 flex flex-col items-center justify-center gap-1 ${mobileStep === 2 ? 'text-[#2b579a]' : 'text-gray-400'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider">2. Preview & Generate</span>
        </button>
      </div>

      {showSettings && (
        <SettingsModal 
          onClose={() => setShowSettings(false)}
          brandSettings={brandSettings}
          setBrandSettings={setBrandSettings}
        />
      )}
      
      {/* Step 1: Form (Hidden on mobile if step 2) */}
      <div className={`${mobileStep === 1 ? 'flex' : 'hidden'} md:flex h-full w-full md:w-auto pb-14 md:pb-0 overflow-hidden`}>
        <ReportForm 
          formData={formData}
          updateField={updateField}
          updateDynamicField={updateDynamicField}
          renameDynamicField={renameDynamicField}
          addDynamicField={addDynamicField}
          removeDynamicField={removeDynamicField}
          tests={tests}
          addTest={addTest}
          updateTest={updateTest}
          removeTest={removeTest}
          moveTest={moveTest}
          duplicateTest={duplicateTest}
          markAllEmptyPass={markAllEmptyPass}
          onApplyTestPack={handleApplyTestPack}
          sampleImages={sampleImages}
          handleImageUpload={handleImageUpload}
          removeImage={(id) => setSampleImages(prev => prev.filter(img => img.id !== id))}
          handlePrint={handlePrint}
          isGenerating={isGenerating}
          isSuccess={isSuccess}
          saveStatus={saveStatus}
          onSaveTemplate={handleSaveTemplate}
          onGoHome={() => {
            if (isDirty()) {
              setUnsavedAction('BACK');
              setUnsavedModalOpen(true);
            } else {
              allowNavigationRef.current = true;
              router.push('/');
            }
          }}
          onOpenSettings={() => setShowSettings(true)}
          brandSettings={brandSettings}
          extraPages={extraPages}
          setExtraPages={setExtraPages}
        />
      </div>

      {/* Step 2: Preview (Hidden on mobile if step 1) */}
      <div className={`${mobileStep === 2 ? 'flex' : 'hidden'} md:flex flex-1 overflow-y-auto pb-20 md:pb-8 p-4 md:p-8 flex-col gap-4 md:gap-8 print:p-0 print:gap-0 print:overflow-visible items-center bg-gray-50 relative ${isGenerating ? 'is-generating-pdf' : ''}`}>
        
        {/* Mobile floating generate button */}
        <div className="md:hidden w-full max-w-[794px] mb-4 sticky top-4 z-50">
           <button 
             onClick={() => handlePrint()}
             disabled={isGenerating}
             className={`w-full ${isGenerating ? 'bg-slate-500' : isSuccess ? 'bg-green-600' : 'bg-blue-600'} text-white font-bold py-3 rounded-xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2`}
           >
             <Printer size={20} /> 
             <span>{isGenerating ? 'Generating PDF...' : isSuccess ? 'Successful!' : 'Generate PDF'}</span>
           </button>
        </div>
        
        {/* Floating Toolbar (Desktop) */}
        <div className="hidden md:flex fixed top-4 right-4 md:top-6 md:right-6 z-50 flex-col gap-2 bg-white/90 backdrop-blur-md p-2 rounded-xl shadow-lg border border-slate-200 no-print items-center">
          <button onClick={handleUndo} disabled={historyIndex <= 0} className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30 transition-all text-slate-700" title="Undo">
            <Undo2 size={18} />
          </button>
          <button onClick={handleRedo} disabled={historyIndex >= history.length - 1} className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30 transition-all text-slate-700" title="Redo">
            <Redo2 size={18} />
          </button>
          <div className="w-6 h-px bg-slate-300 my-1 self-center" />
          <button onClick={() => setZoom(z => Math.min(2, z + 0.1))} className="p-2 rounded-lg hover:bg-slate-100 transition-all text-slate-700" title="Zoom In">
            <ZoomIn size={18} />
          </button>
          <span className="text-[10px] font-bold font-mono text-slate-500 self-center text-center leading-none">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom(z => Math.max(0.4, z - 0.1))} className="p-2 rounded-lg hover:bg-slate-100 transition-all text-slate-700" title="Zoom Out">
            <ZoomOut size={18} />
          </button>
        </div>

        <MobileDocumentViewport pageCount={totalPages} onScaleChange={setZoom}>
          <ReportDocumentView
            formData={previewFormData}
            tests={previewTests}
            sampleImages={sampleImages}
            extraPages={extraPages}
            seal={seal}
            onReportingDateChange={handleReportingDateChange}
            onPageCountChange={setRenderedPageCount}
            onSampleImageRectChange={handleSampleImageRectChange}
            onExtraPageRectChange={handleExtraPageRectChange}
            isReadOnly={isGenerating}
          />
        </MobileDocumentViewport>
      </div>
    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-slate-200 text-gray-500">Loading editor...</div>}>
      <EditorContent />
    </Suspense>
  );
}
