import { TestRow } from '@/types';
import { pushGlobalSettings } from '@/lib/sync';

export interface TestPackItem {
  test: string;
  method: string;
  unit: string;
  criteria?: string;
  criteriaUnit?: string;
}

export interface TestPack {
  id: string;
  name: string;
  sampleDetails?: string;
  is7Col?: boolean;
  rows: TestPackItem[];
  createdAt: string;
}

const TEST_PACKS_KEY = 'sr_test_packs';

export function loadTestPacks(): TestPack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TEST_PACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTestPack(
  name: string,
  tests: TestRow[],
  options?: { sampleDetails?: string; is7Col?: boolean }
): TestPack[] {
  if (typeof window === 'undefined') return [];
  const trimmedName = name.trim();
  if (!trimmedName) return loadTestPacks();

  const cleanedRows: TestPackItem[] = tests
    .filter((t) => Boolean(t.test?.trim() || t.method?.trim()))
    .map((t) => ({
      test: t.test || '',
      method: t.method || '',
      unit: t.unit || '',
      ...(t.criteria !== undefined ? { criteria: t.criteria } : {}),
      ...(t.criteriaUnit !== undefined ? { criteriaUnit: t.criteriaUnit } : {}),
    }));

  if (cleanedRows.length === 0) return loadTestPacks();

  const existing = loadTestPacks();
  const pack: TestPack = {
    id: `pack_${Date.now()}`,
    name: trimmedName,
    sampleDetails: options?.sampleDetails?.trim() || undefined,
    is7Col: options?.is7Col,
    rows: cleanedRows,
    createdAt: new Date().toISOString(),
  };

  // Replace pack with same name (case-insensitive) if it already exists
  const next = [
    pack,
    ...existing.filter((p) => p.name.trim().toLowerCase() !== trimmedName.toLowerCase()),
  ];

  localStorage.setItem(TEST_PACKS_KEY, JSON.stringify(next));
  pushGlobalSettings([TEST_PACKS_KEY]);
  return next;
}

export function deleteTestPack(id: string): TestPack[] {
  if (typeof window === 'undefined') return [];
  const next = loadTestPacks().filter((p) => p.id !== id);
  localStorage.setItem(TEST_PACKS_KEY, JSON.stringify(next));
  pushGlobalSettings([TEST_PACKS_KEY]);
  return next;
}

export function instantiateTestPackRows(pack: TestPack, is7Col: boolean): TestRow[] {
  const baseTs = Date.now();
  return pack.rows.map((item, idx) => ({
    id: `${baseTs}_${idx}_${Math.floor(Math.random() * 10000)}`,
    test: item.test || '',
    method: item.method || '',
    value: '',
    unit: item.unit || '',
    ...(is7Col || item.criteria !== undefined || item.criteriaUnit !== undefined
      ? { criteria: item.criteria || '', criteriaUnit: item.criteriaUnit || '' }
      : {}),
    result: '',
  }));
}
