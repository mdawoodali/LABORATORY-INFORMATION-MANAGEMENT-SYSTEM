"use client";

import React from 'react';
import PQSWordmark from '@/components/report/PQSWordmark';
import PQSLogoImage from '@/components/report/PQSLogoImage';

export interface InvoiceItem {
  id: string;
  test?: string;
  testName?: string;
  method?: string;
  testMethod?: string;
  price?: string | number;
  samples?: string | number;
  noOfSample?: string | number;
}

export interface InvoiceFormData {
  invoiceNo?: string;
  invoiceDate?: string;
  customerName?: string;
  applicantName?: string;
  companyAddress?: string;
  applicantAddress?: string;
  responsiblePerson?: string;
  contactPerson?: string;
  contactDetail?: string;
  email?: string;
  ntn?: string;
  otherInformation?: string;
  discountPercent?: number | string;
  discount?: number | string;
  fieldLabels?: Record<string, string>;
}

export interface InvoiceDocumentViewProps {
  formData: InvoiceFormData;
  items: InvoiceItem[];
  onInvoiceDateChange?: (date: string) => void;
  isReadOnly?: boolean;
}

export const convertInvoiceDate = (d: string) => {
  if (!d) return '';
  const p = d.split('-');
  if (p.length !== 3) return d;
  return `${p[2]}-${p[1]}-${p[0]}`;
};

export function numberToWords(num: number): string {
  if (num === 0) return 'Zero Only';
  const isNegative = num < 0;
  const absNum = Math.abs(num);

  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const getWords = (n: number): string => {
    if (n < 20) return a[n] || '';
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : ' ');
    if (n < 1000) return a[Math.floor(n / 100)] + 'Hundred ' + (n % 100 !== 0 ? getWords(n % 100) : '');
    if (n < 1000000) return getWords(Math.floor(n / 1000)) + 'Thousand ' + (n % 1000 !== 0 ? getWords(n % 1000) : '');
    if (n < 1000000000) return getWords(Math.floor(n / 1000000)) + 'Million ' + (n % 1000000 !== 0 ? getWords(n % 1000000) : '');
    return '';
  };

  const words = getWords(Math.floor(absNum)).trim();
  return 'Pakistani Rupees ' + (isNegative ? 'Minus ' : '') + words + ' Only.';
}

const getWeight = (item: InvoiceItem) => {
  const testText = (item.test ?? item.testName ?? '').toString();
  const methodText = (item.method ?? item.testMethod ?? '').toString();
  const testLines = testText.split('\n').map((line: string) => Math.max(1, Math.ceil(line.length / 45))).reduce((a: number, b: number) => a + b, 0);
  const methodLines = methodText.split('\n').map((line: string) => Math.max(1, Math.ceil(line.length / 22))).reduce((a: number, b: number) => a + b, 0);
  return Math.max(1, testLines, methodLines);
};

export function chunkInvoiceItems(items: InvoiceItem[]): InvoiceItem[][] {
  const chunks: InvoiceItem[][] = [];
  let i = 0;
  while (i < items.length) {
    let remainingWeight = 0;
    for (let j = i; j < items.length; j++) {
      remainingWeight += getWeight(items[j]);
    }

    if (remainingWeight <= 12) {
      chunks.push(items.slice(i, items.length));
      break;
    } else {
      let currentWeight = 0;
      let take = 0;
      for (let j = i; j < items.length; j++) {
        const w = getWeight(items[j]);
        if (currentWeight + w > 16 && take > 0) {
          break;
        }
        currentWeight += w;
        take++;
      }
      chunks.push(items.slice(i, i + take));
      i += take;
    }
  }

  if (chunks.length > 0) {
    const lastChunk = chunks[chunks.length - 1];
    const lastWeight = lastChunk.reduce((sum, item) => sum + getWeight(item), 0);
    if (lastWeight > 12) {
      chunks.push([]);
    }
  }
  if (chunks.length === 0) chunks.push([]);
  return chunks;
}

function InvoiceDocumentView({
  formData,
  items,
  onInvoiceDateChange,
  isReadOnly = false,
}: InvoiceDocumentViewProps) {
  const safeItems = items || [];
  const getSamplesVal = (item: InvoiceItem) => {
    const raw = item.samples !== undefined ? item.samples : item.noOfSample;
    return raw === '' || raw === undefined ? 1 : Number(raw) || 0;
  };
  const getSamplesDisplay = (item: InvoiceItem) => {
    const raw = item.samples !== undefined ? item.samples : item.noOfSample;
    return raw === '' || raw === undefined ? 1 : raw;
  };

  const totalAmount = safeItems.reduce((sum, item) => sum + ((Number(item.price) || 0) * getSamplesVal(item)), 0);
  const discountPercent = Number(formData.discountPercent ?? formData.discount ?? 0) || 0;
  const discountAmount = totalAmount * (discountPercent / 100);
  const invoiceAmount = totalAmount - discountAmount;
  const amountInWords = numberToWords(invoiceAmount);

  const chunks = chunkInvoiceItems(safeItems);

  const customerName = formData.customerName ?? formData.applicantName ?? '';
  const companyAddress = formData.companyAddress ?? formData.applicantAddress ?? '';
  const responsiblePerson = formData.responsiblePerson ?? formData.contactPerson ?? '';

  return (
    <>
      {chunks.map((chunk, pageIndex) => {
        const isLastPage = pageIndex === chunks.length - 1;

        return (
          <div
            id={`invoice-page-${pageIndex}`}
            key={pageIndex}
            className="report-a4-page bg-white shadow-2xl border border-gray-300 shrink-0 py-8 px-10 flex flex-col font-sans relative mb-16"
            style={{ width: '794px', height: '1123px', fontSize: '13px' }}
          >
            {/* Header */}
            <div className="flex justify-between items-start mb-6 border-b-2 border-gray-800 pb-4">
              <div className="flex items-center gap-3">
                <PQSLogoImage className="w-[90px] h-[90px] object-contain" />
                <div className="flex flex-col">
                  <PQSWordmark className="mb-2" />
                  <div className="text-xs text-gray-500 mt-1">
                    R-332/9, Dastagir, F.B Area, Karachi, 75950.
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    Contact: 03322673373
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    Email: precisionqualityserviceslabs@gmail.com
                  </div>
                </div>
              </div>
              <div className="text-right flex flex-col items-end">
                <div className="mb-4">
                  <div className="text-2xl font-bold tracking-wider text-gray-800 border border-gray-800 px-4 py-1">INVOICE</div>
                </div>
                <div className="flex gap-2 text-sm">
                  <span className="font-bold w-20 text-right whitespace-nowrap">Inv #:</span>
                  <span className="w-28 text-left border-b border-gray-400">{formData.invoiceNo || ''}</span>
                </div>
                <div className="flex gap-2 text-sm mt-1">
                  <span className="font-bold w-20 text-right whitespace-nowrap">Invoice Date:</span>
                  {!isReadOnly && onInvoiceDateChange ? (
                    <label className="w-28 text-left border-b border-gray-400 relative cursor-pointer block">
                      {formData.invoiceDate || ''}
                      <input
                        type="date"
                        data-html2canvas-ignore="true"
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full no-print"
                        value={convertInvoiceDate(formData.invoiceDate || '')}
                        onChange={(e) => onInvoiceDateChange(convertInvoiceDate(e.target.value))}
                      />
                    </label>
                  ) : (
                    <span className="w-28 text-left border-b border-gray-400">{formData.invoiceDate || ''}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Client Details */}
            <div className="mb-4">
              <div className="font-bold text-lg mb-2 text-gray-700 underline">Client details:</div>
              <div className="flex flex-col gap-1 ml-4">
                <div className="flex"><span className="w-40 font-semibold text-gray-700">Company Name:</span><span className="font-bold underline">{customerName}</span></div>
                <div className="flex"><span className="w-40 font-semibold text-gray-700">Company Address:</span><span>{companyAddress}</span></div>
                <div className="flex"><span className="w-40 font-semibold text-gray-700">Contact Person:</span><span>{responsiblePerson}</span></div>
                <div className="flex"><span className="w-40 font-semibold text-gray-700">Contact detail:</span><span>{formData.contactDetail || ''}</span></div>
                <div className="flex"><span className="w-40 font-semibold text-gray-700">Email:</span><span>{formData.email || ''}</span></div>
                <div className="flex"><span className="w-40 font-semibold text-gray-700">NTN #:</span><span>{formData.ntn || ''}</span></div>
                <div className="flex"><span className="w-40 font-semibold text-gray-700">Other Information:</span><span>{formData.otherInformation || ''}</span></div>
              </div>
            </div>

            {/* Table */}
            <table className="w-full border-collapse border border-gray-800 text-[12px] table-fixed">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-800">
                  <th className="border-r border-gray-800 py-2 px-2 w-[40%] text-left font-bold uppercase">TEST</th>
                  <th className="border-r border-gray-800 py-2 px-2 w-[20%] text-center font-bold uppercase">METHOD</th>
                  <th className="border-r border-gray-800 py-2 px-2 w-[15%] text-center font-bold uppercase">PRICE (PKR)</th>
                  <th className="border-r border-gray-800 py-2 px-2 w-[10%] text-center font-bold uppercase">No of sample</th>
                  <th className="py-2 px-2 w-[15%] text-center font-bold uppercase">Amount (PKR)</th>
                </tr>
              </thead>
              <tbody>
                {chunk.map((item, idx) => (
                  <tr key={item.id || idx} className="align-top border-b border-gray-300">
                    <td className="border-r border-gray-800 p-2 break-words whitespace-pre-wrap">{item.test ?? item.testName ?? ''}</td>
                    <td className="border-r border-gray-800 p-2 text-center break-words whitespace-pre-wrap">{item.method ?? item.testMethod ?? ''}</td>
                    <td className="border-r border-gray-800 p-2 text-center">{(Number(item.price) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td className="border-r border-gray-800 p-2 text-center">{getSamplesDisplay(item)}</td>
                    <td className="p-2 text-right font-semibold">{((Number(item.price) || 0) * getSamplesVal(item)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}

                {isLastPage && (
                  <>
                    {/* Totals Section enclosed in table */}
                    <tr className="border-t border-gray-800 bg-gray-50">
                      <td colSpan={4} className="border-r border-gray-800 p-2 text-right font-bold text-gray-700">Total Amount (PKR)</td>
                      <td className="p-2 text-right font-bold">{totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    </tr>
                    <tr className="border-t border-gray-300 text-red-600 bg-gray-50">
                      <td colSpan={4} className="border-r border-gray-800 p-2 text-right font-bold">Discount ({discountPercent}%)</td>
                      <td className="p-2 text-right font-bold">- {discountAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    </tr>
                    <tr className="border-t-2 border-gray-800 bg-gray-100 text-[14px]">
                      <td colSpan={4} className="border-r border-gray-800 py-2 px-2 text-right font-black text-gray-800">Invoice Amount (PKR)</td>
                      <td className="py-2 px-2 text-right font-black text-blue-800">{invoiceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    </tr>
                    <tr className="border-t-2 border-gray-800">
                      <td colSpan={5} className="p-3 font-semibold text-[13px] bg-white">
                        Amount in words: <span className="font-bold underline decoration-dotted">{amountInWords}</span>
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>

            {/* Footer Area */}
            <div className="absolute bottom-10 left-0 w-full flex flex-col items-center">
              <div className="w-[80%] flex justify-between border-t border-gray-400 pt-3 text-xs text-gray-500">
                <span className="italic tracking-wide">This is a computer generated document and doesn&apos;t need a signature.</span>
                <span className="font-bold text-gray-700">Page {pageIndex + 1}/{chunks.length}</span>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

export default React.memo(InvoiceDocumentView);
