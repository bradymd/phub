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

  it('orders same-day upcoming appointments by time, earliest first', () => {
    const records = [
      { id: 'afternoon', date: '2026-12-22', time: '15:30' },
      { id: 'no-time', date: '2026-12-22' },
      { id: 'morning', date: '2026-12-22', time: '09:15' },
    ];

    expect(sortMedicalRecords(records, new Date(2026, 11, 18)).map(record => record.id)).toEqual([
      'morning', 'afternoon', 'no-time',
    ]);
  });

  it('orders same-day past records by time, latest first', () => {
    const records = [
      { id: 'morning', date: '2026-12-01', time: '09:15' },
      { id: 'afternoon', date: '2026-12-01', time: '15:30' },
    ];

    expect(sortMedicalRecords(records, new Date(2026, 11, 18)).map(record => record.id)).toEqual([
      'afternoon', 'morning',
    ]);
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
