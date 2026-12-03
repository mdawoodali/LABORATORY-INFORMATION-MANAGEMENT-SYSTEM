/* eslint-disable */
import { supabase } from './supabase';

export async function pullGlobalSettings() {
  if (typeof window === 'undefined') return;
  
  try {
    const { data, error } = await supabase
      .from('receipts')
      .select('data')
      .eq('id', 'GLOBAL_SETTINGS')
      .single();
      
    if (data?.data && !error) {
      const cloudData = data.data as Record<string, any>;
      let hasChanges = false;
      
      for (const [key, cloudValue] of Object.entries(cloudData)) {
        if (key.startsWith('sr_')) {
          const localValue = localStorage.getItem(key);
          
          if (key.startsWith('sr_options_')) {
            try {
              const cloudArr = typeof cloudValue === 'string' ? JSON.parse(cloudValue) : cloudValue;
              const localArr = localValue ? JSON.parse(localValue) : [];
              const mergedArr = Array.from(new Set([...localArr, ...(Array.isArray(cloudArr) ? cloudArr : [])]));
              const mergedStr = JSON.stringify(mergedArr);
              if (mergedStr !== localValue) {
                localStorage.setItem(key, mergedStr);
                hasChanges = true;
              }
            } catch (e: unknown) {
              // ignore parse errors
            }
          } else {
            if (!localValue && typeof cloudValue === 'string') {
              localStorage.setItem(key, cloudValue);
              hasChanges = true;
            }
          }
        }
      }
      
      if (hasChanges) {
        window.dispatchEvent(new Event('local-storage-synced'));
      }
    }
  } catch (err) {
    console.error("Failed to pull global settings", err);
  }
}

let pushChain: Promise<void> = Promise.resolve();
const pendingAuthoritativeKeys = new Set<string>();

export async function pushGlobalSettings(authoritativeKeys?: string[]) {
  if (typeof window === 'undefined') return;

  if (authoritativeKeys) {
    authoritativeKeys.forEach(k => pendingAuthoritativeKeys.add(k));
  }

  pushChain = pushChain
    .catch(() => {})
    .then(async () => {
      const authSnapshot = new Set(pendingAuthoritativeKeys);
      pendingAuthoritativeKeys.clear();

      try {
        const dump: Record<string, string> = {};
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          // Exclude backuppath as it's device-specific
          if (key && key.startsWith('sr_') && key !== 'sr_backuppath') {
            dump[key] = localStorage.getItem(key) || '';
          }
        }

        const { data } = await supabase
          .from('receipts')
          .select('data')
          .eq('id', 'GLOBAL_SETTINGS')
          .single();

        let mergedDump: Record<string, any> = { ...dump };

        if (data?.data) {
          const cloudData = data.data as Record<string, any>;
          mergedDump = { ...cloudData, ...dump };

          for (const [key, cloudValue] of Object.entries(cloudData)) {
            if (key.startsWith('sr_options_')) {
              if (authSnapshot.has(key)) {
                mergedDump[key] = dump[key] ?? JSON.stringify([]);
                continue;
              }
              try {
                const cloudArr = typeof cloudValue === 'string' ? JSON.parse(cloudValue) : cloudValue;
                const localArr = dump[key] ? JSON.parse(dump[key]) : [];
                const mergedArr = Array.from(
                  new Set([
                    ...(Array.isArray(localArr) ? localArr : []),
                    ...(Array.isArray(cloudArr) ? cloudArr : [])
                  ])
                );
                mergedDump[key] = JSON.stringify(mergedArr);
              } catch {}
            }
          }
        }

        await supabase.from('receipts').upsert({
          id: 'GLOBAL_SETTINGS',
          password: 'admin',
          data: mergedDump
        });
      } catch (err) {
        console.error("Failed to push global settings", err);
      }
    });

  return pushChain;
}

function dispatchOptionSyncEvent(storageKey?: string) {
  if (typeof window === 'undefined') return;
  if (storageKey && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent('local-storage-synced', { detail: { storageKey } }));
  } else {
    window.dispatchEvent(new Event('local-storage-synced'));
  }
}

export function saveOptionToLocalStorage(
  fieldKey: string,
  val: string,
  defaultOptions?: string[]
): string[] {
  const normalizedKey = fieldKey.trim().toLowerCase();
  if (!normalizedKey) return defaultOptions || [];
  const trimmed = val.trim();
  const storageKey = `sr_options_${normalizedKey}`;

  if (typeof window === 'undefined') {
    return defaultOptions || [];
  }

  let currentOptions: string[] = [];
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) currentOptions = parsed;
    } catch {
      currentOptions = Array.isArray(defaultOptions) ? [...defaultOptions] : [];
    }
  } else {
    currentOptions = Array.isArray(defaultOptions) ? [...defaultOptions] : [];
  }

  if (!trimmed) return currentOptions;

  if (!currentOptions.some(o => typeof o === 'string' && o.trim() === trimmed)) {
    currentOptions = [trimmed, ...currentOptions];
    localStorage.setItem(storageKey, JSON.stringify(currentOptions));
    dispatchOptionSyncEvent(storageKey);
    pushGlobalSettings();
  }

  return currentOptions;
}

export function deleteOptionFromLocalStorage(
  fieldKey: string,
  optionToDelete: string,
  defaultOptions?: string[]
): string[] {
  const normalizedKey = fieldKey.trim().toLowerCase();
  if (!normalizedKey) return defaultOptions || [];
  const storageKey = `sr_options_${normalizedKey}`;

  if (typeof window === 'undefined') {
    return defaultOptions || [];
  }

  let currentOptions: string[] = [];
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) currentOptions = parsed;
    } catch {
      currentOptions = Array.isArray(defaultOptions) ? [...defaultOptions] : [];
    }
  } else {
    currentOptions = Array.isArray(defaultOptions) ? [...defaultOptions] : [];
  }

  const nextOptions = currentOptions.filter(o => o !== optionToDelete);
  localStorage.setItem(storageKey, JSON.stringify(nextOptions));
  dispatchOptionSyncEvent(storageKey);
  pushGlobalSettings([storageKey]);
  return nextOptions;
}

export function extractAndSaveOptions(formData: any, type: 'report' | 'invoice', tests?: any[]) {
  if (typeof window === 'undefined') return;
  
  let changed = false;

  const processField = (label?: string, value?: string) => {
    if (!label || !value) return;
    const l = label.trim().toLowerCase();
    const v = value.trim();
    if (!l || !v) return;

    const key = `sr_options_${l}`;
    let opts: string[] = [];
    try {
      const saved = localStorage.getItem(key);
      if (saved) opts = JSON.parse(saved);
    } catch {}

    if (!opts.includes(v)) {
      opts = [v, ...opts];
      localStorage.setItem(key, JSON.stringify(opts));
      changed = true;
    }
  };

  if (type === 'invoice') {
    processField(formData.fieldLabels?.customerName || 'Applicant Name', formData.customerName);
    processField(formData.fieldLabels?.companyAddress || 'Company Address', formData.companyAddress);
    processField(formData.fieldLabels?.responsiblePerson || 'Contact Person', formData.responsiblePerson);
    processField(formData.fieldLabels?.contactDetail || 'Contact detail', formData.contactDetail);
    processField(formData.fieldLabels?.email || 'Email', formData.email);
    processField(formData.fieldLabels?.ntn || 'NTN #', formData.ntn);
    processField(formData.fieldLabels?.otherInformation || 'Other Information', formData.otherInformation);
    
    // Also process invoice items
    if (formData.items) {
      formData.items.forEach((item: any) => {
        processField(formData.fieldLabels?.test || 'Test Name', item.test);
        processField(formData.fieldLabels?.method || 'Test Method', item.method);
      });
    }
  } else {
    // Process dynamic fields
    const dynamicFields = formData.dynamicFields || [];
    dynamicFields.forEach((f: any) => {
      processField(f.label, f.value);
    });
    // Process static dropdowns
    processField('tableHeader1', formData.tableHeader1);
    processField('tableHeader2', formData.tableHeader2);
    processField('tableHeader3', formData.tableHeader3);
    processField('tableHeader4', formData.tableHeader4);
    processField('tableHeader5', formData.tableHeader5);
    if (formData.tableHeader6) processField('tableHeader6', formData.tableHeader6);
    if (formData.tableHeader7) processField('tableHeader7', formData.tableHeader7);
    processField('footerText', formData.footerText);
    processField('sampleDetails', formData.sampleDetails);
    processField('remarks', formData.remarks);

    if (Array.isArray(tests)) {
      tests.forEach((t: any) => {
        processField('testName', t.test);
        processField('testMethod', t.method);
        processField('testValue', t.value);
        processField('testUnit', t.unit);
        processField('testCriteria', t.criteria);
        processField('testCriteriaUnit', t.criteriaUnit);
        processField('testResult', t.result);
      });
    }
  }

  if (changed) {
    pushGlobalSettings();
    window.dispatchEvent(new Event('local-storage-synced'));
  }
}
