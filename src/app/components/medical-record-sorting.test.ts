import { describe, expect, it } from 'vitest';
import { sortMedicalRecords } from './medical-record-sorting';

describe('sortMedicalRecords', () => {
  it('puts the nearest upcoming appointments first, then past records newest first', () => {
    const records = [
      { id: 'far-future', date: '2026-11-12' },
      { id: 'old', date: '2024-02-01' },
      { id: 'next', date: '2026-09-20' },
      { id: 'recent', date: '2026-04-05' },
      { id: 'today', date: '2026-09-16' },
    ];

    expect(sortMedicalRecords(records, new Date(2026, 8, 16)).map(record => record.id)).toEqual([
      'today', 'next', 'far-future', 'recent', 'old',
    ]);
    expect(records[0].id).toBe('far-future');
  });

  it('places invalid legacy dates after dated records', () => {
    const records = [
      { id: 'unknown', date: 'not a date' },
      { id: 'future', date: '2026-09-17' },
    ];

    expect(sortMedicalRecords(records, new Date(2026, 8, 16)).map(record => record.id)).toEqual([
      'future', 'unknown',
    ]);
  });
});
