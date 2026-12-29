import { describe, expect, it } from 'vitest';
import { parseBackupTime, selectBackupsToDelete } from './backup-retention.cjs';

// Midday UTC so the local calendar day is the same in any nearby timezone.
const name = (isoDate, hh = '12', mm = '00') => `auto-${isoDate}T${hh}-${mm}-00-000Z.phub`;

describe('auto-backup retention', () => {
  it('parses the timestamp in an auto-backup filename', () => {
    expect(parseBackupTime('auto-2026-12-29T09-30-21-452Z.phub')?.toISOString())
      .toBe('2026-12-29T09:30:21.452Z');
    expect(parseBackupTime('notes.txt')).toBeNull();
    expect(parseBackupTime('auto-2026-12-29T09-30-21-452Z.phub.partial')).toBeNull();
  });

  it('keeps older history when one session makes many backups', () => {
    // The real-world failure: 5 backups in ten minutes pushed out 18-28 Dec.
    const older = [name('2026-12-18'), name('2026-12-22'), name('2026-12-28')];
    const burst = ['00', '02', '04', '06', '08', '10'].map(m => name('2026-12-29', '12', m));

    const toDelete = selectBackupsToDelete([...older, ...burst]);

    for (const f of older) expect(toDelete).not.toContain(f);
    // Only the oldest of the 6 same-day backups goes (5 recent kept)
    expect(toDelete).toEqual([name('2026-12-29', '12', '00')]);
  });

  it('keeps the newest backup per day for the last 7 days with backups', () => {
    const days = Array.from({ length: 10 }, (_, i) => `2026-12-${String(10 + i).padStart(2, '0')}`);
    const files = days.flatMap(d => [name(d, '10'), name(d, '14')]);

    const kept = files.filter(f => !selectBackupsToDelete(files, { recent: 0, weekly: 0 }).includes(f));

    expect(kept).toEqual(days.slice(-7).map(d => name(d, '14')));
  });

  it('keeps one backup per week for the last 4 weeks with backups', () => {
    // One backup each Monday for 8 weeks
    const mondays = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23',
      '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'].map(d => name(d));

    const toDelete = selectBackupsToDelete(mondays, { recent: 0, daily: 0, weekly: 4 });

    expect(toDelete.sort()).toEqual(mondays.slice(0, 4).sort());
  });

  it('never deletes files it cannot parse', () => {
    const files = ['manual-copy.phub', name('2026-12-01'), name('2026-12-02')];
    const toDelete = selectBackupsToDelete(files, { recent: 0, daily: 0, weekly: 0 });
    expect(toDelete).not.toContain('manual-copy.phub');
    expect(toDelete.sort()).toEqual([name('2026-12-01'), name('2026-12-02')]);
  });
});
