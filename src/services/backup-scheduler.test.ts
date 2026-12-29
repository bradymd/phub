import { describe, expect, it, vi } from 'vitest';
import { BackupScheduler, shouldTrackForBackup } from './backup-scheduler';

function createCounterStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));

  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

describe('BackupScheduler', () => {
  it('persists pending changes without backing up before the threshold', () => {
    const storage = createCounterStorage();
    const createBackup = vi.fn();
    const pruneBackups = vi.fn();
    const scheduler = new BackupScheduler({
      changeThreshold: 3,
      counterStorage: storage,
      createBackup,
      pruneBackups,
    });

    expect(scheduler.recordChange()).toBeNull();
    expect(scheduler.recordChange()).toBeNull();

    expect(scheduler.getPendingChangeCount()).toBe(2);
    expect(storage.setItem).toHaveBeenLastCalledWith('changes_since_backup', '2');
    expect(createBackup).not.toHaveBeenCalled();
    expect(pruneBackups).not.toHaveBeenCalled();
  });

  it('creates and prunes backups when the threshold is reached', async () => {
    const storage = createCounterStorage();
    const createBackup = vi.fn().mockResolvedValue(undefined);
    const pruneBackups = vi.fn().mockResolvedValue(undefined);
    const scheduler = new BackupScheduler({
      changeThreshold: 2,
      backupsToKeep: 7,
      counterStorage: storage,
      createBackup,
      pruneBackups,
    });

    scheduler.recordChange();
    await scheduler.recordChange();

    expect(createBackup).toHaveBeenCalledTimes(1);
    expect(pruneBackups).toHaveBeenCalledWith(7);
    expect(scheduler.getPendingChangeCount()).toBe(0);
    expect(storage.setItem).toHaveBeenLastCalledWith('changes_since_backup', '0');
  });

  it('runs a startup backup when pending changes exist', async () => {
    const storage = createCounterStorage({ changes_since_backup: '4' });
    const createBackup = vi.fn().mockResolvedValue(undefined);
    const pruneBackups = vi.fn().mockResolvedValue(undefined);
    const scheduler = new BackupScheduler({
      counterStorage: storage,
      createBackup,
      pruneBackups,
    });

    await scheduler.runIfNeeded();

    expect(createBackup).toHaveBeenCalledTimes(1);
    expect(scheduler.getPendingChangeCount()).toBe(0);
  });

  it('keeps the pending change count when backup creation fails', async () => {
    const storage = createCounterStorage();
    const logger = { error: vi.fn() };
    const scheduler = new BackupScheduler({
      changeThreshold: 1,
      counterStorage: storage,
      createBackup: vi.fn().mockRejectedValue(new Error('disk full')),
      pruneBackups: vi.fn(),
      logger,
    });

    await scheduler.recordChange();

    expect(scheduler.getPendingChangeCount()).toBe(1);
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('shouldTrackForBackup', () => {
  it('ignores panel usage stats but tracks real data stores', () => {
    expect(shouldTrackForBackup('panel_usage')).toBe(false);
    expect(shouldTrackForBackup('dental_records')).toBe(true);
    expect(shouldTrackForBackup('medical_history')).toBe(true);
  });
});
