/**
 * Electron File System Storage Service
 * Uses Electron's IPC to store encrypted data in ~/Documents/PersonalHub/
 * Mirrors TauriStorageService functionality with Electron-specific implementation
 */

import { encrypt, decrypt } from '../utils/crypto';
import type { StorageService, ProgressCallback, StorageMutationCallback } from './storage';
import { needsDataMigration, unwrapAndMigrate, wrapWithVersion } from './migrations';
import { STORAGE_KEYS } from './storage-keys';

// Electron API type definition
// window.electronAPI type lives in src/types/electron-api.d.ts

export class ElectronStorageService implements StorageService {
  constructor(
    private masterPassword: string,
    private onMutation?: StorageMutationCallback
  ) {
    this.ensureDataDir();
  }

  private migrationBackupPromise: Promise<void> | null = null;

  /**
   * Preserve the on-disk state before any legacy data is migrated and later
   * saved in the current format. One backup is shared across all reads during
   * this app session.
   */
  private async ensureMigrationBackup(): Promise<void> {
    if (this.migrationBackupPromise) return this.migrationBackupPromise;

    this.migrationBackupPromise = (async () => {
      const backupApi = window.electronAPI?.backup;
      if (!backupApi?.createAutoBackup) {
        throw new Error('Cannot migrate legacy data without the backup service');
      }

      const result = await backupApi.createAutoBackup();
      if (!result.success) {
        throw new Error(result.error || 'Automatic pre-migration backup failed');
      }

      console.log('Created automatic backup before migrating legacy data');
    })();

    try {
      await this.migrationBackupPromise;
    } catch (err) {
      this.migrationBackupPromise = null;
      throw err;
    }
  }

  private notifyMutation(key: string): void {
    this.onMutation?.(key);
  }

  // Ensure the data directory exists
  private async ensureDataDir(): Promise<void> {
    try {
      if (!window.electronAPI) {
        throw new Error('Electron API not available');
      }

      const result = await window.electronAPI.fs.ensureDataDir();
      if (!result.success) {
        console.error('Failed to create data directory:', result.error);
      } else {
        console.log('Data directory ready: ~/Documents/PersonalHub/data');
      }
    } catch (err) {
      console.error('Failed to ensure data directory:', err);
    }
  }

  // Get the file path for a storage key
  private getFilePath(key: string): string {
    return `${key}.encrypted.json`;
  }

  async get<T>(key: string): Promise<T[]> {
    try {
      if (!window.electronAPI) {
        throw new Error('Electron API not available');
      }

      const filePath = this.getFilePath(key);
      const existsResult = await window.electronAPI.fs.exists(filePath);

      if (!existsResult.exists) {
        console.log(`File not found: ${filePath}, returning empty array`);
        return [];
      }

      const readResult = await window.electronAPI.fs.readTextFile(filePath);

      if (!readResult.success || !readResult.content) {
        throw new Error(readResult.error || 'Failed to read file');
      }

      const encryptedData = JSON.parse(readResult.content);

      // Support both blob and individual item formats (same as Tauri version)
      if (typeof encryptedData === 'string') {
        // Single encrypted blob format
        try {
          const decryptedJson = await decrypt(encryptedData, this.masterPassword);
          const parsed = JSON.parse(decryptedJson);
          if (needsDataMigration(key, parsed)) {
            await this.ensureMigrationBackup();
          }
          const data = unwrapAndMigrate<T>(key, parsed);

          if (Array.isArray(data)) {
            return data;
          } else {
            throw new Error(`Encrypted data for ${key} is not an array`);
          }
        } catch (err) {
          console.error(`Failed to decrypt blob for ${key}:`, err);
          throw new Error(`Unable to read encrypted data for ${key}`);
        }
      }

      // Individual encrypted items format
      const decryptedItems: T[] = [];
      for (const encrypted of encryptedData) {
        try {
          const decryptedJson = await decrypt(encrypted.data, this.masterPassword);
          decryptedItems.push(JSON.parse(decryptedJson));
        } catch (err) {
          console.error(`Failed to decrypt item in ${key}:`, err);
          throw new Error(`Unable to read an encrypted item in ${key}`);
        }
      }

      if (needsDataMigration(key, decryptedItems)) {
        await this.ensureMigrationBackup();
      }

      return unwrapAndMigrate<T>(key, decryptedItems);
    } catch (err) {
      console.error(`Failed to load ${key}:`, err);
      throw new Error(`Failed to load ${key}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }

  async save<T extends { id: string }>(
    key: string,
    items: T[],
    onProgress?: ProgressCallback
  ): Promise<void> {
    try {
      if (!window.electronAPI) {
        throw new Error('Electron API not available');
      }

      await this.ensureDataDir();

      if (onProgress) onProgress(50, 100);

      // Encrypt entire array as single blob (same as Tauri version)
      const allJson = JSON.stringify(wrapWithVersion(key, items));
      const encryptedBlob = await encrypt(allJson, this.masterPassword);

      if (onProgress) onProgress(75, 100);

      // Write to file
      const filePath = this.getFilePath(key);
      const writeResult = await window.electronAPI.fs.writeTextFile(filePath, JSON.stringify(encryptedBlob));

      if (!writeResult.success) {
        throw new Error(writeResult.error || 'Failed to write file');
      }

      this.notifyMutation(key);

      if (onProgress) onProgress(100, 100);
    } catch (err) {
      console.error(`Failed to save ${key}:`, err);
      throw new Error(`Failed to save ${key}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async add<T extends { id: string }>(key: string, item: T): Promise<void> {
    try {
      const items = await this.get<T>(key);
      await this.save(key, [...items, item]);
    } catch (err) {
      console.error(`Failed to add item to ${key}:`, err);
      throw new Error(`Failed to add item: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }

  async update<T extends { id: string }>(key: string, id: string, updatedItem: T): Promise<void> {
    try {
      const items = await this.get<T>(key);
      const index = items.findIndex(item => item.id === id);

      if (index === -1) {
        throw new Error(`Item with id ${id} not found in ${key}`);
      }

      items[index] = updatedItem;
      await this.save(key, items);
    } catch (err) {
      console.error(`Failed to update item in ${key}:`, err);
      throw new Error(`Failed to update item: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }

  async delete(key: string, id: string): Promise<void> {
    try {
      const items = await this.get<any>(key);
      const filtered = items.filter(item => item.id !== id);

      if (filtered.length === items.length) {
        throw new Error(`Item with id ${id} not found in ${key}`);
      }

      await this.save(key, filtered);
    } catch (err) {
      console.error(`Failed to delete item from ${key}:`, err);
      throw new Error(`Failed to delete item: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }

  async clear(key: string): Promise<void> {
    try {
      if (!window.electronAPI) {
        throw new Error('Electron API not available');
      }

      const filePath = this.getFilePath(key);
      const existsResult = await window.electronAPI.fs.exists(filePath);

      if (existsResult.exists) {
        const removeResult = await window.electronAPI.fs.remove(filePath);
        if (!removeResult.success) {
          throw new Error(removeResult.error || 'Failed to delete file');
        }
        this.notifyMutation(key);
      }
    } catch (err) {
      console.error(`Failed to clear ${key}:`, err);
      throw new Error(`Failed to clear ${key}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }

  async clearAll(): Promise<void> {
    try {
      for (const key of STORAGE_KEYS) {
        await this.clear(key);
      }
    } catch (err) {
      console.error('Failed to clear all data:', err);
      throw new Error(`Failed to clear all data: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
}
