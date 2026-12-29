import { createAutoBackup, pruneAutoBackups } from './backup';

const DEFAULT_AUTO_BACKUP_CHANGE_THRESHOLD = 5;
const DEFAULT_AUTO_BACKUPS_TO_KEEP = 5;
const CHANGE_COUNTER_KEY = 'changes_since_backup';

// Stores that change from just using the app (not from editing data).
// Writes to them must not count towards an auto-backup: opening a few
// panels would otherwise write a full (~200 MB) backup.
const UNTRACKED_STORES = new Set(['panel_usage']);

export function shouldTrackForBackup(storeName: string): boolean {
  return !UNTRACKED_STORES.has(storeName);
}

interface CounterStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface BackupSchedulerOptions {
  changeThreshold?: number;
  backupsToKeep?: number;
  counterStorage?: CounterStorage;
  createBackup?: () => Promise<unknown>;
  pruneBackups?: (keep: number) => Promise<unknown>;
  logger?: Pick<Console, 'error'>;
}

export class BackupScheduler {
  private readonly changeThreshold: number;
  private readonly backupsToKeep: number;
  private readonly counterStorage: CounterStorage;
  private readonly createBackup: () => Promise<unknown>;
  private readonly pruneBackups: (keep: number) => Promise<unknown>;
  private readonly logger: Pick<Console, 'error'>;
  private changesSinceBackup: number;
  private backupInProgress = false;

  constructor(options: BackupSchedulerOptions = {}) {
    this.changeThreshold = options.changeThreshold ?? DEFAULT_AUTO_BACKUP_CHANGE_THRESHOLD;
    this.backupsToKeep = options.backupsToKeep ?? DEFAULT_AUTO_BACKUPS_TO_KEEP;
    this.counterStorage = options.counterStorage ?? localStorage;
    this.createBackup = options.createBackup ?? createAutoBackup;
    this.pruneBackups = options.pruneBackups ?? pruneAutoBackups;
    this.logger = options.logger ?? console;
    this.changesSinceBackup = this.readChangeCount();
  }

  recordChange(): Promise<void> | null {
    this.changesSinceBackup += 1;
    this.persistChangeCount();

    if (this.changesSinceBackup >= this.changeThreshold) {
      return this.runIfNeeded();
    }

    return null;
  }

  async runIfNeeded(): Promise<void> {
    if (this.backupInProgress) return;
    if (this.changesSinceBackup === 0) return;

    this.backupInProgress = true;
    try {
      await this.createBackup();
      await this.pruneBackups(this.backupsToKeep);
      this.changesSinceBackup = 0;
      this.persistChangeCount();
    } catch (err) {
      this.logger.error('Auto-backup failed (non-critical):', err);
    } finally {
      this.backupInProgress = false;
    }
  }

  getPendingChangeCount(): number {
    return this.changesSinceBackup;
  }

  private readChangeCount(): number {
    const parsed = parseInt(this.counterStorage.getItem(CHANGE_COUNTER_KEY) || '0', 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private persistChangeCount(): void {
    this.counterStorage.setItem(CHANGE_COUNTER_KEY, String(this.changesSinceBackup));
  }
}
