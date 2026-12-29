export const STORAGE_KEYS = [
  'contacts',
  'properties',
  'vehicles',
  'finance_items',
  'pensions',
  'budget_items',
  'custom_categories',
  'kakeibo_months',
  'documents_certificates',
  'education_records',
  'employment_records',
  'medical_history',
  'medical_profile',
  'dental_records',
  'dental_plans',
  'health_plans',
  'pets',
  'holiday_plans',
  'user_files',
  'file_categories',
  'virtual_street',
  'photos',
  'panel_usage',
] as const;

export type StorageKey = typeof STORAGE_KEYS[number];

export const LEGACY_IMPORT_KEY_ALIASES: Record<string, StorageKey> = {
  certificates: 'documents_certificates',
  education: 'education_records',
  employment: 'employment_records',
  pension_items: 'pensions',
};

export function canonicalStorageKey(key: string): string {
  return LEGACY_IMPORT_KEY_ALIASES[key] || key;
}
