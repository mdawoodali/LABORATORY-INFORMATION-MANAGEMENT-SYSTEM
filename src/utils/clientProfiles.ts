import { pushGlobalSettings } from '@/lib/sync';

export interface ClientProfile {
  name: string;
  address?: string;
  phone?: string;
  contactPerson?: string;
  email?: string;
  ntn?: string;
  otherInformation?: string;
  updatedAt: string;
}

const CLIENT_PROFILES_KEY = 'sr_client_profiles';

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function loadClientProfiles(): ClientProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CLIENT_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function findClientProfile(name: string | undefined): ClientProfile | null {
  if (!name || !name.trim()) return null;
  const target = normalizeName(name);
  const profiles = loadClientProfiles();
  return profiles.find((p) => normalizeName(p.name) === target) || null;
}

/**
 * Merges non-empty client details into the saved client directory (`sr_client_profiles`)
 * and syncs globally across devices via pushGlobalSettings().
 */
export function saveClientProfile(
  input: Omit<ClientProfile, 'updatedAt'>,
  syncToCloud = true
): ClientProfile | null {
  if (typeof window === 'undefined') return null;
  const cleanName = (input.name || '').trim();
  if (!cleanName || cleanName.toLowerCase() === 'untitled') return null;

  const profiles = loadClientProfiles();
  const targetKey = normalizeName(cleanName);
  const existingIdx = profiles.findIndex((p) => normalizeName(p.name) === targetKey);
  const existing = existingIdx >= 0 ? profiles[existingIdx] : undefined;

  const pick = (incoming?: string, prev?: string) => {
    const trimmed = (incoming || '').trim();
    return trimmed ? trimmed : prev;
  };

  const merged: ClientProfile = {
    name: cleanName,
    address: pick(input.address, existing?.address),
    phone: pick(input.phone, existing?.phone),
    contactPerson: pick(input.contactPerson, existing?.contactPerson),
    email: pick(input.email, existing?.email),
    ntn: pick(input.ntn, existing?.ntn),
    otherInformation: pick(input.otherInformation, existing?.otherInformation),
    updatedAt: new Date().toISOString(),
  };

  // Only persist if at least one secondary field is present (or updating an existing profile)
  const hasSecondaryDetail = Boolean(
    merged.address ||
      merged.phone ||
      merged.contactPerson ||
      merged.email ||
      merged.ntn ||
      merged.otherInformation
  );
  if (!hasSecondaryDetail && !existing) return null;

  const changed =
    !existing ||
    existing.name !== merged.name ||
    existing.address !== merged.address ||
    existing.phone !== merged.phone ||
    existing.contactPerson !== merged.contactPerson ||
    existing.email !== merged.email ||
    existing.ntn !== merged.ntn ||
    existing.otherInformation !== merged.otherInformation;

  if (!changed) return existing;

  const nextProfiles =
    existingIdx >= 0
      ? [merged, ...profiles.filter((_, idx) => idx !== existingIdx)]
      : [merged, ...profiles];

  try {
    localStorage.setItem(CLIENT_PROFILES_KEY, JSON.stringify(nextProfiles.slice(0, 300)));
    if (syncToCloud) {
      pushGlobalSettings();
    }
  } catch {
    // ignore storage quota issues
  }
  return merged;
}

/**
 * Extracts a ClientProfile from a Report or Invoice `data` blob and merges it silently.
 */
export function harvestClientProfileFromRecord(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  recordData: Record<string, any> | null | undefined,
  syncToCloud = false
): void {
  if (!recordData || typeof window === 'undefined') return;
  const fd = recordData.formData;
  if (!fd || typeof fd !== 'object') return;

  if (recordData.type === 'invoice') {
    saveClientProfile(
      {
        name: fd.customerName || fd.applicantName || '',
        address: fd.companyAddress || fd.applicantAddress || '',
        contactPerson: fd.responsiblePerson || fd.contactPerson || '',
        phone: fd.contactDetail || '',
        email: fd.email || '',
        ntn: fd.ntn || '',
        otherInformation: fd.otherInformation || '',
      },
      syncToCloud
    );
    return;
  }

  const fields = Array.isArray(fd.dynamicFields) ? fd.dynamicFields : [];
  const getDyn = (patterns: string[]): string => {
    const found = fields.find((f: { label?: string; value?: string }) => {
      const lbl = (f?.label || '').trim().toUpperCase();
      return patterns.some((p) => lbl === p || lbl.includes(p));
    });
    return (found?.value || '').trim();
  };

  const name = getDyn(['APPLICANT']) || fd.applicant || '';
  const address = getDyn(['ADDRESS']) || fd.address || '';
  const phone = getDyn(['PHONE', 'CONTACT']) || fd.phone || '';

  saveClientProfile({ name, address, phone }, syncToCloud);
}
