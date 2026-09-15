import { describe, expect, it } from 'vitest';
import { canonicalStorageKey, LEGACY_IMPORT_KEY_ALIASES, STORAGE_KEYS } from './storage-keys';
import { SCHEMA_VERSIONS } from './migrations';

describe('storage key registry', () => {
  it('registers every canonical storage key for schema versioning', () => {
    for (const key of STORAGE_KEYS) {
      expect(SCHEMA_VERSIONS[key]).toBe(1);
    }
  });

  it('maps old backup keys to the names used by current panels', () => {
    expect(LEGACY_IMPORT_KEY_ALIASES).toMatchObject({
      certificates: 'documents_certificates',
      education: 'education_records',
      employment: 'employment_records',
      pension_items: 'pensions',
    });

    expect(canonicalStorageKey('certificates')).toBe('documents_certificates');
    expect(canonicalStorageKey('contacts')).toBe('contacts');
  });
});
