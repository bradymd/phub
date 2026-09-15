import { describe, expect, it } from 'vitest';
import { unwrapAndMigrate, wrapWithVersion } from './migrations';

describe('migration data wrappers', () => {
  it('wraps data with the current schema version for the storage key', () => {
    const data = [{ id: 'contact-1', name: 'Ada' }];

    expect(wrapWithVersion('contacts', data)).toEqual({
      schemaVersion: 1,
      data,
    });
  });

  it('unwraps versioned data and still accepts legacy arrays', () => {
    const data = [{ id: 'contact-1', name: 'Ada' }];

    expect(unwrapAndMigrate('contacts', { schemaVersion: 1, data })).toEqual(data);
    expect(unwrapAndMigrate('contacts', data)).toEqual(data);
  });

  it('accepts legacy storage aliases during migration', () => {
    const data = [{ id: 'certificate-1', title: 'Qualification' }];

    expect(wrapWithVersion('certificates', data)).toEqual({
      schemaVersion: 1,
      data,
    });
    expect(unwrapAndMigrate('certificates', data)).toEqual(data);
  });
});
