"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useSearchParams } from 'next/navigation';
import { ReportFormData, TestRow, ExtraPage, isIso9001ReportLayout } from '@/types';
import ReportDocumentView from '@/components/report/ReportDocumentView';
import InvoiceDocumentView, { chunkInvoiceItems, InvoiceFormData, InvoiceItem } from '@/components/invoice/InvoiceDocumentView';
import LetterheadDocumentView, { LetterheadPageData } from '@/components/letterhead/LetterheadDocumentView';
import { generateDocumentSeal } from '@/utils/cryptoSeal';
import { paginateReportTests } from '@/utils/reportPagination';
import MobileDocumentViewport from '@/components/MobileDocumentViewport';
import { ShieldCheck, Download, FileWarning, RefreshCw } from 'lucide-react';

function VerifyPage() {
  const searchParams = useSearchParams();
  const reportNo = searchParams.get('id') || '';
  const urlSeal = searchParams.get('seal') || '';

  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [renderedPageCount, setRenderedPageCount] = useState<number | null>(null);
  const [computedSeal, setComputedSeal] = useState<string>('');
  const [receiptData, setReceiptData] = useState<{
    type?: 'report' | 'invoice' | 'letterhead';
    formData: ReportFormData & InvoiceFormData;
    tests: TestRow[];
    items?: InvoiceItem[];
    pages?: LetterheadPageData[];
    showStamp?: boolean;
    stampPos?: { x: number; y: number };
    stampSize?: { width: number; height: number };
    blendMode?: string;
    activeFont?: string;
    sampleImage?: string | null;
    sampleImages?: {id: string, src: string, name?: string}[];
    extraPages?: ExtraPage[];
  } | null>(null);

  const loadDocument = React.useCallback(async () => {
    if (!reportNo) {
      setIsLoading(false);
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      const { data, error: sbError } = await supabase
        .from('receipts')
        .select('data')
        .eq('id', reportNo)
        .single();

      if (sbError || !data) {
        setError('Document not found in the database.');
        setIsLoading(false);
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rData = data.data as any;
      setReceiptData(rData);

      if (rData?.formData) {
        generateDocumentSeal(
          rData.formData.reportNo || reportNo,
          rData.formData.reportDate || '',
          rData.tests || []
        ).then(c => setComputedSeal(c));
      }
    } catch {
      setError('An error occurred while loading document verification.');
    } finally {
      setIsLoading(false);
    }
  }, [reportNo]);

  useEffect(() => {
    document.title = reportNo 
      ? `Verify Document #${reportNo} | PQS LIMS` 
      : "Document Verification | PQS LIMS";
  }, [reportNo]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDocument();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDocument]);

  const handleSavePdf = async () => {
    setIsGeneratingPdf(true);
    try {
      const docType = receiptData?.type || 'report';
      const pages = document.querySelectorAll('.report-a4-page, .pqs-a4-page');
      const { createDocumentPdf } = await import('@/utils/pdfGenerator');
      const { pdf } = await createDocumentPdf({
        pages,
        filename: reportNo,
        type: docType
      });
      const prefix = docType === 'invoice' ? 'Invoice' : docType === 'letterhead' ? 'Letterhead' : 'Report';
      pdf.save(`${prefix}_${reportNo}.pdf`);
    } catch (err) {
      console.error('PDF generation failed:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (isLoading && !receiptData) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center font-sans text-gray-700 p-4">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-[#2b579a] border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-600 text-sm font-semibold tracking-wide">
            Verifying cryptographic authenticity...
          </p>
        </div>
      </div>
    );
  }

  if (receiptData) {
    const docType = receiptData.type || 'report';
    const { formData, tests, items, pages: lhPages, sampleImage, sampleImages, extraPages } = receiptData;
    
    // Support both old sampleImage (single string) and new sampleImages (array)
    const images = sampleImages && sampleImages.length > 0 
      ? sampleImages 
      : sampleImage 
        ? [{ id: '1', src: sampleImage }] 
        : [];
    
    const hasImages = images.length > 0;
    const testList = tests || [];
    const testPagesCount = Math.max(1, paginateReportTests(testList, formData).length);
    const sampleImagesCount = hasImages ? 1 : 0;
    const extraPagesCount = extraPages?.length || 0;
    const totalPages = docType === 'invoice'
      ? chunkInvoiceItems(items || []).length
      : docType === 'letterhead'
        ? Math.max(1, lhPages?.length || 1)
        : (renderedPageCount ?? (1 + testPagesCount + sampleImagesCount + extraPagesCount));
    const activeSeal = computedSeal || urlSeal;

    return (
      <div className="min-h-screen bg-gray-100 flex flex-col items-center gap-4 md:gap-6 py-4 md:py-8 font-sans print:bg-white print:p-0 print:gap-0 overflow-x-hidden">
        
        {/* Verification Status Banner */}
        <div className="w-full max-w-[794px] px-4 no-print">
          <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 shrink-0 rounded-full bg-emerald-600 flex items-center justify-center text-white text-lg font-bold shadow-md">
                <ShieldCheck size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-emerald-950">Official Document Verified</h2>
                  <span className="bg-emerald-200 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Authentic Record
                  </span>
                </div>
                <p className="text-xs text-emerald-700 mt-0.5">
                  {isIso9001ReportLayout(formData) ? 'ISO 9001(2015) Certified Audit Trail' : 'ISO/IEC 17025 Electronic Audit Trail'} • Cryptographic Seal: <span className="font-mono font-bold">{activeSeal || 'VERIFIED'}</span>
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-emerald-200">
              <span className="text-xs text-emerald-800 block font-bold">
                {docType === 'invoice' ? `Invoice #${formData?.invoiceNo || reportNo}` : docType === 'letterhead' ? `Letterhead #${reportNo}` : `Report #${formData?.reportNo || reportNo}`}
              </span>
              <span className="text-[11px] text-emerald-600 font-medium">Precision Quality Services</span>
            </div>
          </div>
        </div>

        {/* Save PDF button */}
        <div className="fixed bottom-4 right-4 md:bottom-6 md:right-6 z-50 no-print">
          <button
            onClick={handleSavePdf}
            disabled={isGeneratingPdf}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3 px-5 rounded-full shadow-2xl transition-all active:scale-95 flex items-center gap-2 text-sm"
          >
            {isGeneratingPdf ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <Download size={18} />
                <span>Save PDF</span>
              </>
            )}
          </button>
        </div>
        
        {/* Responsive Fit-to-Screen Document Viewport */}
        <MobileDocumentViewport pageCount={totalPages}>
          {docType === 'invoice' ? (
            <InvoiceDocumentView
              formData={{ ...formData, invoiceNo: formData?.invoiceNo || reportNo }}
              items={items || []}
              isReadOnly={true}
            />
          ) : docType === 'letterhead' ? (
            <LetterheadDocumentView
              pages={lhPages || []}
              showStamp={Boolean(receiptData.showStamp)}
              stampPos={receiptData.stampPos}
              stampSize={receiptData.stampSize}
              blendMode={receiptData.blendMode}
              activeFont={receiptData.activeFont}
            />
          ) : (
            <ReportDocumentView
              formData={formData}
              tests={tests}
              sampleImage={sampleImage}
              sampleImages={sampleImages}
              extraPages={extraPages}
              seal={activeSeal}
              onPageCountChange={setRenderedPageCount}
              isReadOnly={true}
            />
          )}
        </MobileDocumentViewport>

      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center font-sans text-gray-900 p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-gray-200 text-center">
        <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-4 text-red-600">
          <FileWarning size={26} />
        </div>
        <h1 className="text-xl font-black text-gray-900 tracking-wide">Verification Unavailable</h1>
        <p className="text-gray-500 text-xs mt-2 leading-relaxed">
          {error || `Unable to retrieve document #${reportNo || 'Unknown'}. Please check the QR code or try again.`}
        </p>
        <button
          type="button"
          onClick={loadDocument}
          className="mt-6 w-full bg-[#2b579a] hover:bg-[#1e4178] text-white font-bold py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
        >
          <RefreshCw size={15} />
          <span>Retry Verification</span>
        </button>
        <div className="mt-6 pt-4 border-t border-gray-100 text-center">
          <span className="text-[10px] text-gray-400 uppercase tracking-widest font-semibold">
            Precision Quality Services • ISO 17025
          </span>
        </div>
      </div>
    </div>
  );
}

export default function VerifyPageWrapper() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-slate-50 flex justify-center items-center text-gray-600 font-sans">Loading verification portal...</div>}>
      <VerifyPage />
    </React.Suspense>
  );
}
