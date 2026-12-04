import { DEFAULT_FORM_DATA, ReportFormData, TestRow, migrateToDynamicFields } from '@/types';
import { InvoiceFormData, InvoiceItem } from '@/components/invoice/InvoiceDocumentView';

export const INVOICE_HANDOFF_KEY = 'sr_report_from_invoice';

export interface InvoiceToReportHandoff {
  sourceInvoiceNo: string;
  formData: ReportFormData;
  tests: TestRow[];
}

function getTodayDDMMYYYY(): string {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function buildReportPrefillFromInvoice(
  invoiceForm: InvoiceFormData,
  invoiceItems: InvoiceItem[],
  sourceInvoiceNo?: string
): InvoiceToReportHandoff {
  const todayDate = getTodayDDMMYYYY();
  const applicant = (invoiceForm.customerName ?? invoiceForm.applicantName ?? '').trim();
  const address = (invoiceForm.companyAddress ?? invoiceForm.applicantAddress ?? '').trim();
  const phone = (invoiceForm.contactDetail ?? '').trim();
  const buyer = (invoiceForm.responsiblePerson ?? invoiceForm.contactPerson ?? '').trim();

  const baseFields = migrateToDynamicFields({
    ...DEFAULT_FORM_DATA,
    applicant,
    address,
    phone,
    buyerName: buyer,
    sampleReportingDate: todayDate,
  });

  const dynamicFields = baseFields.map((f) => {
    const lbl = f.label.trim().toUpperCase();
    if (lbl === 'APPLICANT') return { ...f, value: applicant };
    if (lbl === 'ADDRESS') return { ...f, value: address };
    if (lbl.includes('PHONE')) return { ...f, value: phone };
    if (lbl === 'SAMPLE REPORTING DATE') return { ...f, value: todayDate };
    return f;
  });

  const formData: ReportFormData = {
    ...DEFAULT_FORM_DATA,
    reportNo: String(Math.floor(100000 + Math.random() * 900000)),
    reportDate: todayDate,
    applicant,
    address,
    phone,
    buyerName: buyer,
    sampleReportingDate: todayDate,
    reportLayout: 'v2-iso9001',
    status: 'In Testing',
    dynamicFields,
  };

  const baseTs = Date.now();
  const mappedTests: TestRow[] = (invoiceItems || [])
    .filter((item) => Boolean((item.test ?? item.testName ?? '').toString().trim() || (item.method ?? item.testMethod ?? '').toString().trim()))
    .map((item, idx) => ({
      id: `${baseTs}_${idx}`,
      test: (item.test ?? item.testName ?? '').toString(),
      method: (item.method ?? item.testMethod ?? '').toString(),
      value: '',
      unit: '',
      criteria: '',
      criteriaUnit: '',
      result: '',
    }));

  return {
    sourceInvoiceNo: sourceInvoiceNo || invoiceForm.invoiceNo || '',
    formData,
    tests:
      mappedTests.length > 0
        ? mappedTests
        : [{ id: String(baseTs), test: '', method: '', value: '', unit: '', criteria: '', criteriaUnit: '', result: '' }],
  };
}

export function stageReportFromInvoice(
  invoiceForm: InvoiceFormData,
  invoiceItems: InvoiceItem[],
  sourceInvoiceNo?: string
): InvoiceToReportHandoff {
  const handoff = buildReportPrefillFromInvoice(invoiceForm, invoiceItems, sourceInvoiceNo);
  if (typeof window !== 'undefined') {
    sessionStorage.setItem(INVOICE_HANDOFF_KEY, JSON.stringify(handoff));
  }
  return handoff;
}
