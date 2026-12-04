/* eslint-disable */
"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { extractAndSaveOptions } from '@/lib/sync';
import { Printer, ArrowLeft, Plus, Trash2, FileText } from 'lucide-react';
import { toast } from 'react-hot-toast';
import UnsavedModal, { UnsavedAction } from '@/components/UnsavedModal';
import DropdownInput from '@/components/form/DropdownInput';
import MobileDocumentViewport from '@/components/MobileDocumentViewport';
import InvoiceDocumentView, { convertInvoiceDate, chunkInvoiceItems } from '@/components/invoice/InvoiceDocumentView';
import { parseReceiptDate } from '@/utils/backupLedger';
import SaveStatusBadge, { SaveStatus } from '@/components/SaveStatusBadge';
import { findClientProfile, harvestClientProfileFromRecord } from '@/utils/clientProfiles';
import { stageReportFromInvoice } from '@/utils/invoiceToReport';

const convertDate = convertInvoiceDate;

function InvoiceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams?.get('id');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isLoading, setIsLoading] = useState(!!id);
  const initialStateRef = useRef<string>('');
  const allowNavigationRef = useRef(false);
  
  const generateInvoiceNo = () => {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    const random = Math.floor(100000 + Math.random() * 900000);
    return `pqs-${mm}${yy}-${random}`;
  };
  
  const getTodayDate = () => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  };

  const updateField = (field: keyof typeof formData, value: string) => {
    let autoFilledCompany: string | null = null;
    setFormData(prev => {
      const next = { ...prev, [field]: value };
      if (field === 'customerName' && value.trim()) {
        const profile = findClientProfile(value);
        if (profile) {
          let filledAny = false;
          if (!next.companyAddress.trim() && profile.address) {
            next.companyAddress = profile.address;
            filledAny = true;
          }
          if (!next.responsiblePerson.trim() && profile.contactPerson) {
            next.responsiblePerson = profile.contactPerson;
            filledAny = true;
          }
          if (!next.contactDetail.trim() && profile.phone) {
            next.contactDetail = profile.phone;
            filledAny = true;
          }
          if (!next.email.trim() && profile.email) {
            next.email = profile.email;
            filledAny = true;
          }
          if (!next.ntn.trim() && profile.ntn) {
            next.ntn = profile.ntn;
            filledAny = true;
          }
          if (!next.otherInformation.trim() && profile.otherInformation) {
            next.otherInformation = profile.otherInformation;
            filledAny = true;
          }
          if (filledAny) autoFilledCompany = profile.name;
        }
      }
      return next;
    });
    if (autoFilledCompany) {
      toast.success(`Auto-filled saved details for ${autoFilledCompany}`, { duration: 2200 });
    }
  };

  const [formData, setFormData] = useState({
    invoiceNo: '',
    invoiceDate: '',
    customerName: '',
    companyAddress: '',
    responsiblePerson: '',
    contactDetail: '',
    email: '',
    ntn: '',
    otherInformation: '',
    discountPercent: 0,
    fieldLabels: {
      customerName: 'Applicant Name',
      companyAddress: 'Company Address',
      responsiblePerson: 'Contact Person',
      contactDetail: 'Contact detail',
      email: 'Email',
      ntn: 'NTN #',
      otherInformation: 'Other Information',
      test: 'Test Name',
      method: 'Test Method',
      price: 'PRICE (PKR)',
      samples: 'No of sample'
    } as Record<string, string>
  });

  const updateLabel = (field: string, newLabel: string) => {
    setFormData(prev => ({
      ...prev,
      fieldLabels: {
        ...(prev.fieldLabels || {
          customerName: 'Applicant Name',
          companyAddress: 'Company Address',
          responsiblePerson: 'Contact Person',
          contactDetail: 'Contact detail',
          email: 'Email',
          ntn: 'NTN #',
          otherInformation: 'Other Information',
          test: 'Test Name',
          method: 'Test Method',
          price: 'PRICE (PKR)',
          samples: 'No of sample'
        }),
        [field]: newLabel
      }
    }));
  };

  const [items, setItems] = useState<any[]>( 
[
    { id: '1', test: 'Water Analysis', method: 'ISO 1234', price: '', samples: '' },
  ]);

  // Hydrate on mount to avoid hydration mismatch with random/date values, or load from DB / offline cache
  useEffect(() => {
    if (id) {
      const loadInvoice = async () => {
        let loadedData: any = null;
        try {
          const { data, error } = await supabase.from('receipts').select('*').eq('id', id).single();
          if (!error && data?.data) loadedData = data.data;
        } catch {}

        if (!loadedData) {
          const { getOfflineReceiptById } = await import('@/utils/offlineCache');
          const offline = await getOfflineReceiptById(id);
          if (offline?.data) loadedData = offline.data;
        }

        if (loadedData) {
          const loadedForm = { 
              ...formData, 
              ...loadedData.formData, 
              fieldLabels: { 
                ...(formData.fieldLabels || {}), 
                ...(loadedData.formData?.fieldLabels || {}) 
              } 
          };
          const loadedItems = loadedData.items || [];
          setFormData(loadedForm);
          setItems(loadedItems);
          initialStateRef.current = JSON.stringify({ formData: loadedForm, items: loadedItems });
          harvestClientProfileFromRecord({ type: 'invoice', formData: loadedForm }, false);
        }
        setTimeout(() => setIsLoading(false), 0);
      };
      loadInvoice();
    } else {
      const newInvoiceNo = generateInvoiceNo();
      const newInvoiceDate = getTodayDate();
      const initialForm = {
        ...formData,
        invoiceNo: newInvoiceNo,
        invoiceDate: newInvoiceDate
      };
      setFormData(initialForm);
      initialStateRef.current = JSON.stringify({ formData: initialForm, items });
      setTimeout(() => setIsLoading(false), 0);
    }
  }, [id]);

  useEffect(() => {
    if (formData.invoiceNo) {
      document.title = `Invoice #${formData.invoiceNo} | PQS LIMS`;
    }
  }, [formData.invoiceNo]);

  const lastBackedUpDataRef = React.useRef<string>('');
  const autoSaveMountedRef = React.useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !formData.invoiceNo) return;

    if (!autoSaveMountedRef.current) {
      autoSaveMountedRef.current = true;
      if (lastBackedUpDataRef.current === '') {
        lastBackedUpDataRef.current = JSON.stringify({ formData, items });
      }
      return;
    }

    setSaveStatus('unsaved');

    const timer = setTimeout(async () => {
      try {
        const currentData = JSON.stringify({ formData, items });
        if (currentData === lastBackedUpDataRef.current) {
          setSaveStatus('saved');
          return;
        }

        setSaveStatus('saving');
        const { supabase } = await import('@/lib/supabase');
        extractAndSaveOptions(formData, 'invoice');
        const payload = { formData, items, type: 'invoice' };
        harvestClientProfileFromRecord(payload, false);
        import('@/utils/offlineCache').then(({ upsertReceiptCache }) => {
          upsertReceiptCache({ id: formData.invoiceNo, password: '', data: payload }).catch(() => {});
        });
        if (formData.invoiceNo) {
          const { error } = await supabase.from('receipts').upsert({
            id: formData.invoiceNo,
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

        lastBackedUpDataRef.current = currentData;
      } catch (e) {
        setSaveStatus('offline');
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [formData, items]);

  const deferredFormData = useDeferredValue(formData);
  const deferredItems = useDeferredValue(items);
  const previewFormData = isGenerating ? formData : deferredFormData;
  const previewItems = isGenerating ? items : deferredItems;
  const chunks = useMemo(() => chunkInvoiceItems(previewItems), [previewItems]);
  const handleInvoiceDateChange = useCallback((date: string) => {
    setFormData(prev => ({ ...prev, invoiceDate: date }));
  }, []);

  const updateItem = (id: string, field: string, value: string | number) => {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const handlePrint = async () => {

    // Bulletproof Auto-Save of all Dropdown options!
    const forceSaveOption = (key: string, val: string) => {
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
      }
    };

    forceSaveOption(formData.fieldLabels?.customerName || 'Applicant Name', formData.customerName);
    forceSaveOption(formData.fieldLabels?.companyAddress || 'Company Address', formData.companyAddress);
    forceSaveOption(formData.fieldLabels?.responsiblePerson || 'Contact Person', formData.responsiblePerson);
    forceSaveOption(formData.fieldLabels?.contactDetail || 'Contact detail', formData.contactDetail);
    forceSaveOption(formData.fieldLabels?.email || 'Email', formData.email);
    forceSaveOption(formData.fieldLabels?.ntn || 'NTN #', formData.ntn);
    forceSaveOption(formData.fieldLabels?.otherInformation || 'Other Information', formData.otherInformation);

    items.forEach(item => {
      forceSaveOption(formData.fieldLabels?.test || 'Test Name', item.test);
      forceSaveOption(formData.fieldLabels?.method || 'Test Method', item.method);
      if (item.price !== '') forceSaveOption(formData.fieldLabels?.price || 'PRICE (PKR)', item.price);
      if (item.samples !== '') forceSaveOption(formData.fieldLabels?.samples || 'No of sample', item.samples);
    });

    setIsGenerating(true);
    setSaveStatus('saving');
    try {
      // 1. Save to offline cache and cloud DB
      const payload = { formData, items, type: 'invoice' };
      harvestClientProfileFromRecord(payload, true);
      if (formData.invoiceNo) {
        await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
          upsertReceiptCache({ id: formData.invoiceNo, password: '', data: payload }).catch(() => {})
        );
        try {
          const { supabase } = await import('@/lib/supabase');
          const { error } = await supabase.from('receipts').upsert({
            id: formData.invoiceNo,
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
          console.warn("Supabase unavailable during invoice save:", cloudErr);
          setSaveStatus('offline');
        }
      }

      await new Promise(r => setTimeout(r, 300));
      const pages = document.querySelectorAll('.report-a4-page');
      if (pages.length === 0) throw new Error("No pages found");

      const { createDocumentPdf } = await import('@/utils/pdfGenerator');
      const { blob } = await createDocumentPdf({
        pages,
        filename: formData.invoiceNo,
        type: 'invoice'
      });
      
      const { saveSilentBackup } = await import('@/utils/exportManager');
      const targetDate = formData.invoiceDate ? parseReceiptDate(formData.invoiceDate) : undefined;
      
      await saveSilentBackup(formData.invoiceNo, blob, false, 'invoice', targetDate, {
        id: formData.invoiceNo,
        password: '',
        data: payload
      });
      initialStateRef.current = JSON.stringify({ formData, items });
      setIsSuccess(true);
      setTimeout(() => setIsSuccess(false), 5000);
      setIsGenerating(false);
    } catch (e: unknown) {
      console.error(e);
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(`PDF generation failed: ${msg}`);
      setIsGenerating(false);
    }
  };
  const [mobileStep, setMobileStep] = React.useState<1 | 2>(1);
  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
  const [unsavedAction, setUnsavedAction] = useState<UnsavedAction>(null);

  const isDirty = () => {
    if (allowNavigationRef.current) return false;
    if (isLoading) return false;

    if (initialStateRef.current) {
      const currentData = JSON.stringify({ formData, items });
      if (currentData === initialStateRef.current) return false;
    }

    if (!id) {
      const hasItems = items.some((i: any) => 
        (i.test !== '' && i.test !== 'Water Analysis') || 
        (i.method !== '' && i.method !== 'ISO 1234') || 
        i.price !== '' || 
        i.samples !== ''
      );
      const hasClientInfo = Boolean(formData.customerName?.trim() || formData.companyAddress?.trim() || formData.contactDetail?.trim());
      if (!hasItems && !hasClientInfo) return false;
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
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (unlisten) unlisten();
    };
  }, [items, formData, isLoading]);

  const handleSilentSave = async (filename: string) => {
    setIsGenerating(true);
    const targetId = formData.invoiceNo || filename;
    
    try {
      extractAndSaveOptions(formData, 'invoice');
      const payload = { formData, items, type: 'invoice' };
      await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
        upsertReceiptCache({ id: targetId, password: '', data: payload }).catch(() => {})
      );

      try {
        const { supabase } = await import('@/lib/supabase');
        await supabase.from('receipts').upsert({
          id: targetId,
          password: '',
          data: payload
        });
      } catch (cloudErr) {
        console.warn("Cloud connection unavailable, saving invoice locally:", cloudErr);
      }

      try {
        await new Promise(r => setTimeout(r, 150));
        const pageElements = document.querySelectorAll('.report-a4-page');
        const { createDocumentPdf } = await import('@/utils/pdfGenerator');
        const { blob: pdfBlob } = await createDocumentPdf({
          pages: pageElements,
          filename: targetId,
          type: 'invoice'
        });

        if (typeof window !== 'undefined' && (window as any).__TAURI__) {
          const { saveSilentBackup } = await import('@/utils/exportManager');
          const targetDate = formData.invoiceDate ? parseReceiptDate(formData.invoiceDate) : undefined;
          await saveSilentBackup(targetId, pdfBlob, true, 'invoice', targetDate, {
            id: targetId,
            password: '',
            data: payload
          });
        }
      } catch (pdfErr) {
        console.warn("Silent PDF backup error:", pdfErr);
      }

      toast.success("Progress saved successfully!");
      
      allowNavigationRef.current = true;
      setUnsavedModalOpen(false);
      
      if (unsavedAction === 'BACK' || !unsavedAction) {
        router.push('/');
      } else if (unsavedAction === 'CLOSE') {
        if ((window as any).__TAURI__) {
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

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center text-gray-500">Loading invoice...</div>;
  }

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-slate-50 overflow-hidden font-sans">
      <UnsavedModal 
        isOpen={unsavedModalOpen}
        action={unsavedAction}
        defaultFilename="Untitled Invoice"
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
      
      {/* Sidebar Form */}
      <div className={`${mobileStep === 1 ? 'flex' : 'hidden'} md:flex w-full md:w-[450px] bg-white border-r shadow-lg flex-col z-10 no-print h-full pb-14 md:pb-0`}>
        <div className="p-4 border-b bg-slate-900 text-white flex gap-3 shrink-0 items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => {
            if (isDirty()) {
              setUnsavedAction('BACK');
              setUnsavedModalOpen(true);
            } else {
              allowNavigationRef.current = true;
              router.push('/');
            }
          }} className="bg-white/10 hover:bg-white/20 p-2 rounded-lg transition-all">
              <ArrowLeft size={16} />
            </button>
            <h2 className="font-bold text-lg tracking-wider">Invoice Editor</h2>
          </div>
          <SaveStatusBadge status={saveStatus} dark />
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          <section>
            <h3 className="font-bold text-xs text-slate-400 mb-2 uppercase tracking-widest">Header Details</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600">Invoice #</label>
                <input type="text" value={formData.invoiceNo} readOnly className="w-full border rounded p-2 text-sm bg-gray-100 text-gray-500 cursor-not-allowed focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Invoice Date</label>
                <input type="date" value={convertDate(formData.invoiceDate)} onChange={(e) => updateField('invoiceDate', convertDate(e.target.value))} className="w-full border rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </div>
          </section>

          <section>
            <h3 className="font-bold text-xs text-slate-400 mb-2 uppercase tracking-widest">Client Details</h3>
            <div className="space-y-3">
              <div>
                <input type="text" value={formData.fieldLabels?.customerName || "Applicant Name"} onChange={e => updateLabel("customerName", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.customerName} onChange={v => updateField("customerName", v)} fieldKey={formData.fieldLabels?.customerName || "Applicant Name"} className="w-full border rounded p-2 text-sm" />
              </div>
              <div>
                <input type="text" value={formData.fieldLabels?.companyAddress || "Company Address"} onChange={e => updateLabel("companyAddress", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.companyAddress} onChange={v => updateField("companyAddress", v)} fieldKey={formData.fieldLabels?.companyAddress || "Company Address"} className="w-full border rounded p-2 text-sm" />
              </div>
              <div>
                <input type="text" value={formData.fieldLabels?.responsiblePerson || "Contact Person"} onChange={e => updateLabel("responsiblePerson", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.responsiblePerson} onChange={v => updateField("responsiblePerson", v)} fieldKey={formData.fieldLabels?.responsiblePerson || "Contact Person"} className="w-full border rounded p-2 text-sm" />
              </div>
              <div>
                <input type="text" value={formData.fieldLabels?.contactDetail || "Contact detail"} onChange={e => updateLabel("contactDetail", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.contactDetail} onChange={v => updateField("contactDetail", v)} fieldKey={formData.fieldLabels?.contactDetail || "Contact detail"} className="w-full border rounded p-2 text-sm" />
              </div>
              <div>
                <input type="text" value={formData.fieldLabels?.email || "Email"} onChange={e => updateLabel("email", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.email} onChange={v => updateField("email", v)} fieldKey={formData.fieldLabels?.email || "Email"} className="w-full border rounded p-2 text-sm" />
              </div>
              <div>
                <input type="text" value={formData.fieldLabels?.ntn || "NTN #"} onChange={e => updateLabel("ntn", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.ntn} onChange={v => updateField("ntn", v)} fieldKey={formData.fieldLabels?.ntn || "NTN #"} className="w-full border rounded p-2 text-sm" />
              </div>
              <div>
                <input type="text" value={formData.fieldLabels?.otherInformation || "Other Information"} onChange={e => updateLabel("otherInformation", e.target.value)} className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                  <DropdownInput value={formData.otherInformation} onChange={v => updateField("otherInformation", v)} fieldKey={formData.fieldLabels?.otherInformation || "Other Information"} className="w-full border rounded p-2 text-sm" />
              </div>
            </div>
          </section>

            <section>
              <h3 className="font-bold text-xs text-slate-400 mb-2 uppercase tracking-widest">Table Items</h3>
              {items.map((item, index) => (
                <div key={item.id} className="border p-3 rounded mb-2 bg-slate-50 relative mt-4 shadow-sm hover:shadow transition-all">
                  <div className="absolute -top-2 -right-2">
                    <button onClick={() => setItems(items.filter(i => i.id !== item.id))} className="bg-slate-800 text-white rounded-full p-1.5 hover:bg-red-600 transition-colors shadow"><Trash2 size={12} /></button>
                  </div>
                    <div className="space-y-2">
                      <div>
                        <input type="text" value={formData.fieldLabels?.test || "Test Name"} onChange={e => updateLabel("test", e.target.value)} className="text-[10px] font-bold text-slate-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                        <DropdownInput fieldKey={formData.fieldLabels?.test || "Test Name"} value={item.test} onChange={val => updateItem(item.id, 'test', val)} className="w-full border rounded p-1 text-sm font-semibold" placeholder=" " multiline />
                      </div>
                      <div>
                        <input type="text" value={formData.fieldLabels?.method || "Test Method"} onChange={e => updateLabel("method", e.target.value)} className="text-[10px] font-bold text-slate-400 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase mb-1" />
                        <DropdownInput fieldKey={formData.fieldLabels?.method || "Test Method"} value={item.method} onChange={val => updateItem(item.id, 'method', val)} className="w-full border rounded p-1 text-sm" placeholder=" " multiline />
                      </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-500">PRICE (PKR)</label>
                        <DropdownInput fieldKey="inv_item_price" placeholder="0" value={item.price?.toString() || ''} onChange={val => updateItem(item.id, 'price', val)} className="w-full border rounded p-1 text-sm text-right" />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500">No of sample</label>
                        <DropdownInput fieldKey="inv_item_samples" placeholder="1" value={item.samples?.toString() || ''} onChange={val => updateItem(item.id, 'samples', val)} className="w-full border rounded p-1 text-sm text-right" />
                      </div>
                    </div>
                  </div>
                </div>
            ))}
            <div className="mt-4 border-t pt-4">
              <button onClick={() => setItems([...items, { id: Date.now().toString(), test: '', method: '', price: '', samples: '' }])} className="w-full py-2 border-2 border-dashed rounded text-blue-600 font-bold text-sm flex items-center justify-center gap-2"><Plus size={16}/> Add Test</button>
            </div>
          </section>

             <section>
               <h3 className="font-bold text-xs text-slate-400 mb-2 uppercase tracking-widest">Discount</h3>
               <div>
                  <label className="text-xs font-semibold text-slate-600">Discount %</label>
                  <input type="number" placeholder="0" value={formData.discountPercent} onChange={e => updateField('discountPercent', e.target.value)} className="w-full border rounded p-2 text-sm" />
               </div>
            </section>
  
          </div>

          <div className="p-4 border-t bg-slate-900 flex flex-col gap-3 mt-auto shrink-0 z-10">
            
            <div className="flex gap-2">
                <button 
                  onClick={handlePrint}
                  disabled={isGenerating}
                  className={`flex-1 ${isGenerating ? 'bg-slate-500 cursor-not-allowed' : isSuccess ? 'bg-green-600 hover:bg-green-500' : 'bg-blue-600 hover:bg-blue-500'} text-white font-bold py-2 px-3 md:px-4 rounded shadow transition-all active:scale-95 flex items-center justify-center gap-2 text-sm`}
                >
                  <Printer size={16} /> 
                  <span className="hidden sm:inline">{isGenerating ? 'Generating PDF...' : isSuccess ? 'Successful' : 'Generate PDF'}</span>
                  <span className="sm:hidden">{isGenerating ? 'Wait...' : isSuccess ? 'Done' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const payload = { formData, items, type: 'invoice' as const };
                    harvestClientProfileFromRecord(payload, true);
                    if (formData.invoiceNo) {
                      await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
                        upsertReceiptCache({ id: formData.invoiceNo, password: '', data: payload }).catch(() => {})
                      );
                      try {
                        await supabase.from('receipts').upsert({ id: formData.invoiceNo, password: '', data: payload });
                      } catch {}
                    }
                    stageReportFromInvoice(formData, items, formData.invoiceNo);
                    allowNavigationRef.current = true;
                    router.push('/pas-report/?fromInvoice=1');
                  }}
                  disabled={isGenerating}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-2 px-3 rounded shadow transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs shrink-0"
                  title="Create a new Lab Report pre-filled with this invoice's client & tests"
                >
                  <FileText size={15} />
                  <span>Create Report</span>
                </button>
              </div>
          </div>
        </div>

      {/* Preview Area */}
      <div className={`${mobileStep === 2 ? 'flex' : 'hidden'} md:flex flex-1 overflow-y-auto pb-20 md:pb-8 p-4 md:p-8 flex-col items-center bg-gray-400 print:bg-white print:p-0 ${isGenerating ? 'is-generating-pdf' : ''}`}>
        
        {/* Mobile floating generate button */}
        <div className="md:hidden w-full max-w-[794px] mb-4 sticky top-4 z-50">
           <button 
             onClick={handlePrint}
             disabled={isGenerating}
             className={`w-full ${isGenerating ? 'bg-slate-500' : isSuccess ? 'bg-green-600' : 'bg-blue-600'} text-white font-bold py-3 rounded-xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2`}
           >
             <Printer size={20} /> 
             <span>{isGenerating ? 'Generating PDF...' : isSuccess ? 'Successful!' : 'Generate PDF'}</span>
           </button>
        </div>
        <MobileDocumentViewport pageCount={chunks.length}>
          <InvoiceDocumentView
            formData={previewFormData}
            items={previewItems}
            onInvoiceDateChange={handleInvoiceDateChange}
            isReadOnly={isGenerating}
          />
        </MobileDocumentViewport>
      </div>
    </div>
  );
}



export default function InvoicePage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-gray-500">Loading...</div>}>
      <InvoiceContent />
    </Suspense>
  );
}
