import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encrypt } from '../utils/crypto';
import { ElectronStorageService } from './electron-storage';

function keyString(fill: number): string {
  const bytes = new Uint8Array(32).fill(fill);
  return btoa(String.fromCharCode(...bytes));
}

describe('ElectronStorageService', () => {
  beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it('rejects unreadable encrypted blobs instead of returning an empty collection', async () => {
    const encrypted = await encrypt(JSON.stringify([{ id: 'file-1' }]), keyString(9));
    vi.stubGlobal('window', {
      electronAPI: {
        fs: {
          ensureDataDir: vi.fn().mockResolvedValue({ success: true }),
          exists: vi.fn().mockResolvedValue({ exists: true }),
          readTextFile: vi.fn().mockResolvedValue({ success: true, content: JSON.stringify(encrypted) }),
        },
      },
    });
    const storage = new ElectronStorageService(keyString(7));

    await expect(storage.get('user_files')).rejects.toThrow('Unable to read encrypted data for user_files');
  });

  it('backs up legacy data before returning migrated records', async () => {
    const legacy = await encrypt(JSON.stringify([{ id: 'legacy-1' }]), keyString(9));
    const createAutoBackup = vi.fn().mockResolvedValue({ success: true });
    vi.stubGlobal('window', {
      electronAPI: {
        fs: {
          ensureDataDir: vi.fn().mockResolvedValue({ success: true }),
          exists: vi.fn().mockResolvedValue({ exists: true }),
          readTextFile: vi.fn().mockResolvedValue({ success: true, content: JSON.stringify(legacy) }),
        },
        backup: { createAutoBackup },
      },
    });
    const storage = new ElectronStorageService(keyString(9));

    await expect(storage.get<{ id: string }>('user_files')).resolves.toEqual([{ id: 'legacy-1' }]);
    await storage.get<{ id: string }>('user_files');

    expect(createAutoBackup).toHaveBeenCalledTimes(1);
  });

  it('does not create a migration backup for current-format data', async () => {
    const current = await encrypt(JSON.stringify({ schemaVersion: 1, data: [{ id: 'current-1' }] }), keyString(9));
    const createAutoBackup = vi.fn().mockResolvedValue({ success: true });
    vi.stubGlobal('window', {
      electronAPI: {
        fs: {
          ensureDataDir: vi.fn().mockResolvedValue({ success: true }),
          exists: vi.fn().mockResolvedValue({ exists: true }),
          readTextFile: vi.fn().mockResolvedValue({ success: true, content: JSON.stringify(current) }),
        },
        backup: { createAutoBackup },
      },
    });
    const storage = new ElectronStorageService(keyString(9));

    await expect(storage.get<{ id: string }>('user_files')).resolves.toEqual([{ id: 'current-1' }]);
    expect(createAutoBackup).not.toHaveBeenCalled();
  });
});
