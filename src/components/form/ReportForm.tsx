import React from 'react';
import { Printer, Plus, Trash2, Image as ImageIcon, X, ArrowLeft, Save, ChevronDown, ArrowUp, ArrowDown, Copy, CheckCheck, Layers } from 'lucide-react';
import { ReportFormData, TestRow, migrateToDynamicFields, ExtraPage, is7ColumnReport, REPORT_STATUS_CONFIG, ReportStatus } from '@/types';
import DropdownInput from './DropdownInput';
import SaveStatusBadge, { SaveStatus } from '@/components/SaveStatusBadge';
import { TestPack, loadTestPacks, saveTestPack, deleteTestPack } from '@/utils/testPacks';
import { toast } from 'react-hot-toast';

interface ReportFormProps {
  formData: ReportFormData;
  updateField: <K extends keyof ReportFormData>(field: K, value: ReportFormData[K]) => void;
  tests: TestRow[];
  addTest: () => void;
  updateTest: (id: string, field: keyof TestRow, value: string) => void;
  removeTest: (id: string) => void;
  moveTest?: (id: string, direction: 'up' | 'down') => void;
  duplicateTest?: (id: string) => void;
  markAllEmptyPass?: () => void;
  onApplyTestPack?: (pack: TestPack, mode: 'append' | 'replace') => void;
  sampleImages: {id: string, src: string, name?: string}[];
  handleImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeImage: (id: string) => void;
  handlePrint: () => void;
  onSaveTemplate?: () => void;
  onGoHome?: () => void;
  onOpenSettings?: () => void;
  brandSettings?: { logoBase64: string; companyName: string; };
  updateDynamicField?: (id: string, value: string) => void;
  renameDynamicField?: (id: string, newLabel: string) => void;
  addDynamicField?: (label: string, value: string, bold: boolean) => void;
  removeDynamicField?: (id: string) => void;
  extraPages?: ExtraPage[];
  setExtraPages?: (pages: ExtraPage[]) => void;
  isGenerating?: boolean;
  isSuccess?: boolean;
  saveStatus?: SaveStatus;
  password?: string;
  setPassword?: (val: string) => void;
}

export default function ReportForm({
  formData,
  updateField,
  tests,
  addTest,
  updateTest,
  removeTest,
  moveTest,
  duplicateTest,
  markAllEmptyPass,
  onApplyTestPack,
  sampleImages,
  handleImageUpload,
  removeImage,
  handlePrint,
  onSaveTemplate,
  onGoHome,
  brandSettings,
  updateDynamicField,
  renameDynamicField,
  addDynamicField,
  removeDynamicField,
  extraPages,
  setExtraPages,
  isGenerating,
  isSuccess,
  saveStatus,
}: ReportFormProps) {
  const [isPage1FieldsOpen, setIsPage1FieldsOpen] = React.useState(false);
  const [isPage2TestsOpen, setIsPage2TestsOpen] = React.useState(false);
  const [isPage3AppendixOpen, setIsPage3AppendixOpen] = React.useState(false);
  const [testPacks, setTestPacks] = React.useState<TestPack[]>(() => loadTestPacks());
  const [isPacksMenuOpen, setIsPacksMenuOpen] = React.useState(false);
  const [isSavingPack, setIsSavingPack] = React.useState(false);
  const [packName, setPackName] = React.useState('');

  React.useEffect(() => {
    const refresh = () => setTestPacks(loadTestPacks());
    window.addEventListener('local-storage-synced', refresh);
    return () => window.removeEventListener('local-storage-synced', refresh);
  }, []);

  const is7Column = is7ColumnReport(formData, tests);
  const hasEmptyResults = tests.some((t) => !t.result?.trim());
  return (
    <div className="w-full md:w-[450px] bg-white border-r shadow-lg flex flex-col z-10 no-print h-full md:h-screen">
      <div className="p-4 border-b bg-slate-900 text-white flex flex-col gap-3 shrink-0">
        
        {/* Top row: Back + Title + Live Save Status */}
        <div className="flex items-center gap-3">
          {onGoHome && (
            <button onClick={onGoHome} className="bg-white/10 hover:bg-white/20 p-2 rounded-lg transition-all">
              <ArrowLeft size={16} />
            </button>
          )}
          {brandSettings?.logoBase64 && (
             <img src={brandSettings.logoBase64} alt="Logo" className="w-8 h-8 object-contain rounded-md bg-white p-0.5" />
          )}
          <h2 className="font-bold text-lg tracking-wider flex-1 truncate">L.I.M.S</h2>
          {saveStatus && <SaveStatusBadge status={saveStatus} dark />}
        </div>

        <div className="flex gap-2">
          <button 
            onClick={() => handlePrint()}
            disabled={isGenerating}
            className={`flex-1 ${isGenerating ? 'bg-slate-500 cursor-not-allowed' : isSuccess ? 'bg-green-600 hover:bg-green-500' : 'bg-blue-600 hover:bg-blue-500'} text-white font-bold py-2 px-3 md:px-4 rounded shadow transition-all active:scale-95 flex items-center justify-center gap-2 text-sm`}
          >
            <Printer size={16} /> 
            <span className="hidden sm:inline">{isGenerating ? 'Generating PDF...' : isSuccess ? 'Successful' : 'Generate PDF'}</span>
            <span className="sm:hidden">{isGenerating ? 'Wait...' : isSuccess ? 'Done' : 'Print'}</span>
          </button>
          {onSaveTemplate && (
            <button 
              onClick={onSaveTemplate}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-3 rounded shadow transition-all active:scale-95 flex items-center justify-center gap-1 text-xs"
              title="Save as Template"
            >
              <Save size={14} /> <span className="hidden sm:inline">Make Template</span><span className="sm:hidden">Save</span>
            </button>
          )}
        </div>
      </div>
      
      <div className="p-4 overflow-y-auto flex-1 pb-20 space-y-6">
        
        {/* General Info */}
        <section>
          <h3 className="font-bold text-xs text-slate-400 mb-2 uppercase tracking-widest">General Info</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
            <div className="col-span-2 flex items-center justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Report # <span className="text-slate-400 font-normal">(Auto)</span></label>
                <input type="text" value={formData.reportNo} readOnly disabled className="w-full border border-slate-200 rounded p-2 text-sm font-mono bg-gray-100 text-gray-500 cursor-not-allowed" />
              </div>
              <div className="w-36">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                <select
                  value={formData.status || 'Approved'}
                  onChange={(e) => updateField('status', e.target.value as ReportStatus)}
                  className={`w-full border rounded p-2 text-xs font-bold transition-all outline-none ${REPORT_STATUS_CONFIG[formData.status || 'Approved'].bg} ${REPORT_STATUS_CONFIG[formData.status || 'Approved'].text} ${REPORT_STATUS_CONFIG[formData.status || 'Approved'].border}`}
                >
                  <option value="Received">Sample Received</option>
                  <option value="In Testing">In Testing</option>
                  <option value="Draft">Draft</option>
                  <option value="Reviewed">Reviewed</option>
                  <option value="Approved">Approved</option>
                  <option value="Dispatched">Dispatched</option>
                </select>
              </div>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Report Date</label>
              <input 
                type="date" 
                value={formData.reportDate ? (formData.reportDate.split('-').length === 3 ? `${formData.reportDate.split('-')[2]}-${formData.reportDate.split('-')[1]}-${formData.reportDate.split('-')[0]}` : formData.reportDate) : ''} 
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    const parts = val.split('-');
                    if (parts.length === 3) updateField('reportDate', `${parts[2]}-${parts[1]}-${parts[0]}`);
                    else updateField('reportDate', val);
                  } else {
                    updateField('reportDate', '');
                  }
                }} 
                className="w-full border border-slate-200 rounded p-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all" 
              />
            </div>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Sample Details */}
        <section>
          <div className="flex justify-between items-center mb-2">
            <button onClick={() => setIsPage1FieldsOpen(!isPage1FieldsOpen)} className="flex items-center gap-1 font-bold text-xs text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors">
              <ChevronDown size={14} className={`transform transition-transform ${isPage1FieldsOpen ? 'rotate-180' : ''}`} />
              Page 1 Fields
            </button>
            <button onClick={() => {
              setIsPage1FieldsOpen(true);
              addDynamicField?.('NEW FIELD', '', false);
            }} className="text-xs text-blue-500 hover:text-blue-700 flex items-center gap-1 font-medium transition-colors">
              <Plus size={12} /> Add Field
            </button>
          </div>
          {isPage1FieldsOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3">
              {migrateToDynamicFields(formData).map((f) => (
                <div key={f.id} className={f.label === 'SAMPLE DESCRIPTION' || f.value.length > 30 ? 'col-span-2 group relative' : 'col-span-1 group relative'}>
                  <div className="flex justify-between items-center mb-1">
                    <input 
                      type="text"
                      value={f.label}
                      onChange={(e) => renameDynamicField?.(f.id, e.target.value)}
                      className="text-[11px] font-bold text-slate-500 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors w-full uppercase"
                    />
                    {removeDynamicField && (
                      <button onClick={() => removeDynamicField(f.id)} className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity ml-2 shrink-0" title="Remove Field">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                  <DropdownInput 
                    fieldKey={f.label} 
                    value={f.value} 
                    onChange={val => {
                      if (updateDynamicField) updateDynamicField(f.id, val);
                      else updateField(f.id as keyof ReportFormData, val); // fallback
                    }} 
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <hr className="border-slate-200" />

        {/* Test Details */}
        <section>
          <div className="flex justify-between items-center mb-2">
            <button onClick={() => setIsPage2TestsOpen(!isPage2TestsOpen)} className="flex items-center gap-1 font-bold text-xs text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors">
              <ChevronDown size={14} className={`transform transition-transform ${isPage2TestsOpen ? 'rotate-180' : ''}`} />
              Page 2 Tests
            </button>
          </div>
          {isPage2TestsOpen && (
            <>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="col-span-2 flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className={`font-semibold ${formData.hideTestConducted ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                Test Conducted :
              </span>
              {formData.hideTestConducted ? (
                <button
                  type="button"
                  onClick={() => updateField('hideTestConducted', false)}
                  className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                >
                  <Plus size={12} /> Add Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => updateField('hideTestConducted', true)}
                  className="inline-flex items-center gap-1 rounded bg-red-50 px-2.5 py-1 font-semibold text-red-600 border border-red-200 hover:bg-red-100 transition-colors"
                  title="Remove Test Conducted from report"
                >
                  <Trash2 size={12} /> Remove
                </button>
              )}
            </div>
            <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Testing Sentence</label>
                <DropdownInput
                  fieldKey="sampleDetails"
                  placeholder="Enter testing sentence..."
                  value={formData.sampleDetails}
                  onChange={val => updateField('sampleDetails', val)}
                  className="w-full border border-slate-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all bg-white"
                  multiline
                />
              </div>
              <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                  <DropdownInput
                    fieldKey="remarks"
                    placeholder="Optional remarks to show below table"
                    value={formData.remarks || ''}
                    onChange={val => updateField('remarks', val)}
                    className="w-full border border-slate-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all bg-white"
                    multiline
                  />
              </div>

            {/* Layout switch indicator */}
            <div className="col-span-2 flex items-center justify-between bg-slate-100 px-3 py-1.5 rounded text-xs border border-slate-200">
              <span className="font-semibold text-slate-600">
                Columns: <span className="font-bold text-blue-700">{is7Column ? '7 Columns (Criteria + Unit)' : '5 Columns (Classic)'}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (is7Column) {
                    updateField('tableLayout', '5-col');
                  } else {
                    updateField('tableLayout', '7-col');
                    if (!formData.tableHeader5 || formData.tableHeader5 === 'Result') updateField('tableHeader5', 'Criteria');
                    if (!formData.tableHeader6) updateField('tableHeader6', 'Unit');
                    if (!formData.tableHeader7) updateField('tableHeader7', 'Result');
                  }
                }}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline transition-colors"
              >
                {is7Column ? 'Switch to 5-col' : 'Switch to 7-col'}
              </button>
            </div>

            {is7Column ? (
              <>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 1 Header</label>
                  <DropdownInput fieldKey="tableHeader1" placeholder="Test" value={formData.tableHeader1} onChange={val => updateField('tableHeader1', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 2 Header</label>
                  <DropdownInput fieldKey="tableHeader2" placeholder="Test Method" value={formData.tableHeader2} onChange={val => updateField('tableHeader2', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 3 Header</label>
                  <DropdownInput fieldKey="tableHeader3" placeholder="Value" value={formData.tableHeader3} onChange={val => updateField('tableHeader3', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 4 Header</label>
                  <DropdownInput fieldKey="tableHeader4" placeholder="Unit" value={formData.tableHeader4} onChange={val => updateField('tableHeader4', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 5 Header</label>
                  <DropdownInput fieldKey="tableHeader5" placeholder="Criteria" value={formData.tableHeader5} onChange={val => updateField('tableHeader5', val)} defaultOptions={['Criteria', 'PEQS', 'Standard', 'Limit']} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 6 Header</label>
                  <DropdownInput fieldKey="tableHeader6" placeholder="Unit" value={formData.tableHeader6 || ''} onChange={val => updateField('tableHeader6', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 7 Header</label>
                  <DropdownInput fieldKey="tableHeader7" placeholder="Result" value={formData.tableHeader7 || ''} onChange={val => updateField('tableHeader7', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
              </>
            ) : (
              <>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 1 Header</label>
                  <DropdownInput fieldKey="tableHeader1" placeholder="Test" value={formData.tableHeader1} onChange={val => updateField('tableHeader1', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 2 Header</label>
                  <DropdownInput fieldKey="tableHeader2" placeholder="Test Method" value={formData.tableHeader2} onChange={val => updateField('tableHeader2', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 3 Header</label>
                  <DropdownInput fieldKey="tableHeader3" placeholder="Value" value={formData.tableHeader3} onChange={val => updateField('tableHeader3', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 4 Header</label>
                  <DropdownInput fieldKey="tableHeader4" placeholder="Unit" value={formData.tableHeader4} onChange={val => updateField('tableHeader4', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Col 5 Header</label>
                  <DropdownInput fieldKey="tableHeader5" placeholder="Result" value={formData.tableHeader5} onChange={val => updateField('tableHeader5', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
                </div>
              </>
            )}
            <div className="col-span-2 mb-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Table Footer Text</label>
                <DropdownInput fieldKey="footerText" placeholder="Average readings are reported." value={formData.footerText} onChange={val => updateField('footerText', val)} className="w-full border border-slate-300 rounded p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all" />
            </div>
          </div>
          
          {/* Reusable Test Packs Bar */}
          {onApplyTestPack && (
            <div className="mb-3 rounded-lg border border-blue-200/80 bg-blue-50/50 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPacksMenuOpen((v) => !v);
                    setIsSavingPack(false);
                  }}
                  className="inline-flex items-center gap-1.5 font-bold text-blue-800 hover:text-blue-950 transition-colors"
                >
                  <Layers size={13} />
                  <span>Test Packs ({testPacks.length})</span>
                  <ChevronDown size={13} className={`transition-transform ${isPacksMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSavingPack((v) => !v);
                    setIsPacksMenuOpen(false);
                    setPackName('');
                  }}
                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-semibold text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                >
                  <Plus size={11} /> Save Current as Pack
                </button>
              </div>

              {isSavingPack && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && packName.trim()) {
                        const updated = saveTestPack(packName, tests, {
                          sampleDetails: formData.sampleDetails,
                          is7Col: is7Column,
                        });
                        setTestPacks(updated);
                        setIsSavingPack(false);
                        setPackName('');
                        toast.success(`Saved Test Pack "${packName.trim()}"`);
                      } else if (e.key === 'Escape') {
                        setIsSavingPack(false);
                      }
                    }}
                    placeholder="e.g. ISO EN-15343 Pellets"
                    className="flex-1 min-w-0 rounded border border-blue-300 bg-white px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={!packName.trim()}
                    onClick={() => {
                      const trimmed = packName.trim();
                      if (!trimmed) return;
                      const updated = saveTestPack(trimmed, tests, {
                        sampleDetails: formData.sampleDetails,
                        is7Col: is7Column,
                      });
                      setTestPacks(updated);
                      setIsSavingPack(false);
                      setPackName('');
                      toast.success(`Saved Test Pack "${trimmed}"`);
                    }}
                    className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSavingPack(false)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-200"
                    title="Cancel"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {isPacksMenuOpen && (
                <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
                  {testPacks.length === 0 ? (
                    <p className="text-[11px] italic text-slate-500 py-1">
                      No saved packs yet. Add your recurring test rows and click &quot;Save Current as Pack&quot;.
                    </p>
                  ) : (
                    testPacks.map((pack) => (
                      <div
                        key={pack.id}
                        className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate">{pack.name}</div>
                          <div className="text-[10px] text-slate-400">{pack.rows.length} test row{pack.rows.length !== 1 ? 's' : ''}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onApplyTestPack(pack, 'append');
                              setIsPacksMenuOpen(false);
                            }}
                            className="rounded bg-blue-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-blue-700"
                            title="Insert pack rows into this report"
                          >
                            Insert
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTestPacks(deleteTestPack(pack.id));
                              toast.success(`Removed pack "${pack.name}"`);
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete Test Pack"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            {tests.map((test, testIdx) => (
              <div key={test.id} className="border border-slate-200 bg-slate-50 p-3 rounded-lg relative shadow-sm hover:shadow transition-all">
                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-200/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Row #{testIdx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {moveTest && (
                      <>
                        <button
                          type="button"
                          disabled={testIdx === 0}
                          onClick={() => moveTest(test.id, 'up')}
                          className="p-1 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-30 transition-colors"
                          title="Move Row Up"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={testIdx === tests.length - 1}
                          onClick={() => moveTest(test.id, 'down')}
                          className="p-1 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-30 transition-colors"
                          title="Move Row Down"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </>
                    )}
                    {duplicateTest && (
                      <button
                        type="button"
                        onClick={() => duplicateTest(test.id)}
                        className="p-1 rounded text-slate-500 hover:bg-blue-100 hover:text-blue-700 transition-colors"
                        title="Duplicate Row"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeTest(test.id)}
                      className="p-1 rounded bg-slate-800 text-white hover:bg-red-600 transition-colors shadow-xs"
                      title="Remove Row"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-2">
                  <div className="col-span-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Test Name</label>
                    <DropdownInput fieldKey="testName" placeholder="Test Name" value={test.test} onChange={val => updateTest(test.id, 'test', val)} className="w-full border-b border-slate-300 bg-transparent text-sm font-semibold py-1 focus:outline-none focus:border-blue-500 transition-colors" multiline />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400">Test Method</label>
                    <DropdownInput fieldKey="testMethod" placeholder="Test Method" value={test.method} onChange={val => updateTest(test.id, 'method', val)} className="w-full border-b border-slate-300 bg-transparent text-xs py-1 focus:outline-none focus:border-blue-500 transition-colors" multiline />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400">Value</label>
                    <DropdownInput fieldKey="testValue" placeholder="Value" value={test.value} onChange={val => updateTest(test.id, 'value', val)} className="w-full border-b border-slate-300 bg-transparent text-xs py-1 focus:outline-none focus:border-blue-500 transition-colors" multiline />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400">Unit</label>
                    <DropdownInput fieldKey="testUnit" placeholder="Unit" value={test.unit} onChange={val => {
                      updateTest(test.id, 'unit', val);
                      if (is7Column && !test.criteriaUnit) {
                        updateTest(test.id, 'criteriaUnit', val);
                      }
                    }} className="w-full border-b border-slate-300 bg-transparent text-xs py-1 focus:outline-none focus:border-blue-500 transition-colors" />
                  </div>
                  {is7Column ? (
                    <>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400">Criteria</label>
                        <DropdownInput fieldKey="testCriteria" placeholder="e.g. 6 - 9, <40" value={test.criteria || ''} onChange={val => updateTest(test.id, 'criteria', val)} defaultOptions={['6 - 9', '<40', '<80', 'Min. 80', 'Max. 50']} className="w-full border-b border-slate-300 bg-transparent text-xs py-1 focus:outline-none focus:border-blue-500 transition-colors" multiline />
                      </div>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400">Criteria Unit</label>
                        <DropdownInput fieldKey="testCriteriaUnit" placeholder="Unit" value={test.criteriaUnit || ''} onChange={val => updateTest(test.id, 'criteriaUnit', val)} className="w-full border-b border-slate-300 bg-transparent text-xs py-1 focus:outline-none focus:border-blue-500 transition-colors" />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] uppercase font-bold text-slate-400">Result</label>
                        <DropdownInput fieldKey="testResult" placeholder="Result" value={test.result} onChange={val => updateTest(test.id, 'result', val)} defaultOptions={['Pass', 'Fail']} className="w-full bg-white border border-slate-300 rounded text-sm p-1.5 focus:ring-2 focus:ring-blue-500 outline-none transition-all font-bold" />
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400">Result</label>
                      <DropdownInput fieldKey="testResult" placeholder="Result" value={test.result} onChange={val => updateTest(test.id, 'result', val)} defaultOptions={['Pass', 'Fail']} className="w-full bg-white border border-slate-300 rounded text-sm p-1.5 focus:ring-2 focus:ring-blue-500 outline-none transition-all font-bold" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={addTest}
              className="flex-1 border-2 border-dashed border-slate-300 text-slate-600 rounded-lg py-2.5 text-xs sm:text-sm font-bold hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex justify-center items-center gap-1.5"
            >
              <Plus size={16} /> ADD TEST ROW
            </button>
            {markAllEmptyPass && hasEmptyResults && (
              <button
                type="button"
                onClick={markAllEmptyPass}
                className="px-3 py-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition-all flex items-center gap-1.5 shrink-0"
                title="Set all empty Result cells to Pass"
              >
                <CheckCheck size={15} /> All Pass
              </button>
            )}
          </div>
            </>
          )}
        </section>

        <hr className="border-slate-200" />

        {/* Image Upload */}
        <section>
          <div className="flex justify-between items-center mb-2">
            <button onClick={() => setIsPage3AppendixOpen(!isPage3AppendixOpen)} className="flex items-center gap-1 font-bold text-xs text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors">
              <ChevronDown size={14} className={`transform transition-transform ${isPage3AppendixOpen ? 'rotate-180' : ''}`} />
              Page 3 Appendix
            </button>
          </div>
          {isPage3AppendixOpen && (
            <>
          <label className="w-full flex flex-col items-center px-4 py-8 bg-slate-50 rounded-lg shadow-sm tracking-wide border-dashed border-2 border-slate-300 cursor-pointer hover:bg-blue-50 hover:border-blue-400 hover:text-blue-600 transition-all">
              <ImageIcon size={28} className="text-slate-400 mb-3" />
              <span className="text-sm font-bold text-slate-600">Select Image Proof</span>
              <span className="text-xs text-slate-400 mt-1">PNG, JPG, JPEG</span>
              <input type='file' multiple className="hidden" accept="image/*" onChange={handleImageUpload} />
          </label>
            {sampleImages && sampleImages.length > 0 && (
              <div className="mt-4 flex flex-col gap-4">
                {sampleImages.map(img => (
                  <div key={img.id} className="relative group flex flex-col">
                    <div className="relative rounded-lg overflow-hidden border shadow-sm">
                      <img src={img.src} alt="Sample" className="w-full h-40 object-cover" />
                      <button onClick={() => removeImage(img.id)} className="absolute top-2 right-2 bg-slate-900 text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600">
                        <X size={14}/>
                      </button>
                    </div>
                    {img.name && (
                      <div className="mt-1.5 text-xs font-medium text-slate-500 truncate px-1 text-center" title={img.name}>
                        {img.name}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            </>
          )}
        </section>

        {/* Extra Pages */}
        {extraPages?.map((page, index) => {
          const pageName = `Page ${(sampleImages && sampleImages.length > 0) ? 4 + index : 3 + index} Appendix`;
          return (
            <section key={page.id} className="pt-4 border-t mt-4">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-xs text-slate-400 uppercase tracking-widest">{pageName}</span>
                <button onClick={() => setExtraPages?.(extraPages.filter(p => p.id !== page.id))} className="text-red-500 hover:text-red-700 bg-red-50 p-1.5 rounded transition-colors" title="Delete Page"><Trash2 size={14}/></button>
              </div>
              <div className="flex flex-col gap-3">
                <label className="w-full flex flex-col items-center px-4 py-4 bg-slate-50 rounded-lg shadow-sm tracking-wide border-dashed border-2 border-slate-300 cursor-pointer hover:bg-blue-50 hover:border-blue-400 hover:text-blue-600 transition-all">
                    <ImageIcon size={20} className="text-slate-400 mb-2" />
                    <span className="text-xs font-bold text-slate-600">Upload Image Proof</span>
                    <input type='file' className="hidden" accept="image/*" onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          setExtraPages?.(extraPages.map(p => p.id === page.id ? { ...p, image: reader.result as string } : p));
                        };
                        reader.readAsDataURL(file);
                      }
                    }} />
                </label>
                {page.image && (
                  <div className="relative group">
                    <img src={page.image} alt="Appendix" className="w-full h-32 object-cover rounded-lg border shadow-sm" />
                    <button onClick={() => setExtraPages?.(extraPages.map(p => p.id === page.id ? { ...p, image: null } : p))} className="absolute top-2 right-2 bg-slate-900 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"><X size={12}/></button>
                  </div>
                )}
                
                <textarea 
                  placeholder="Or type appendix text here..."
                  className="w-full border border-slate-300 rounded p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px] transition-colors"
                  value={page.text}
                  onChange={(e) => setExtraPages?.(extraPages.map(p => p.id === page.id ? { ...p, text: e.target.value } : p))}
                />
              </div>
            </section>
          );
        })}

        <button 
          onClick={() => setExtraPages?.([...(extraPages || []), { id: Date.now().toString(), image: null, text: '' }])}
          className="w-full mt-6 py-3 flex items-center justify-center gap-2 bg-blue-50 text-blue-600 border border-blue-200 rounded-lg font-bold text-sm hover:bg-blue-100 transition-all shadow-sm active:scale-95"
        >
          <Plus size={16} /> ADD PAGE
        </button>

      </div>
    </div>
  );
}
