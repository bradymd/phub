/**
 * Storage Context
 * Provides storage service to all components via React Context
 * Implements Key Wrapping Pattern for secure password changes
 *
 * Architecture:
 * - Master Key: Random 256-bit key that encrypts all data (never changes)
 * - User Password: Wraps (encrypts) the Master Key
 * - Password change: Only re-wraps Master Key, doesn't re-encrypt all data
 */

import { createContext, useContext, ReactNode, useState, useEffect, useRef, useCallback } from 'react';
import { StorageService, createStorageService } from '../services/storage';
import { DocumentService, createDocumentService } from '../services/document-service';
import { hashPassword } from '../utils/crypto';
import { generateMasterKey, wrapMasterKey, unwrapMasterKey, masterKeyToString } from '../services/master-key';
import { masterKeyExists, readWrappedMasterKey, writeWrappedMasterKey } from '../services/master-key-storage';
import { createAutoBackup, pruneAutoBackups } from '../services/backup';

// Auto-backup after this many data changes
const AUTO_BACKUP_CHANGE_THRESHOLD = 5;

interface StorageContextType {
  storage: StorageService;
  documentService: DocumentService;
  masterPassword: string;
  masterKeyString: string;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  dataVersion: number;
  notifyDataChange: (options?: { trackForBackup?: boolean }) => void;
}

const StorageContext = createContext<StorageContextType | null>(null);

interface StorageProviderProps {
  masterPassword: string;
  children: ReactNode;
}

export function StorageProvider({ masterPassword, children }: StorageProviderProps) {
  const [masterKeyString, setMasterKeyString] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageService | null>(null);
  const [documentService, setDocumentService] = useState<DocumentService | null>(null);
  const [currentPassword, setCurrentPassword] = useState(masterPassword);
  const [isInitialized, setIsInitialized] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  // Persist change counter across sessions so we don't create identical backups
  const changesSinceBackupRef = useRef(
    parseInt(localStorage.getItem('changes_since_backup') || '0', 10)
  );
  const backupInProgressRef = useRef(false);

  const runAutoBackup = useCallback(() => {
    if (backupInProgressRef.current) return;
    if (changesSinceBackupRef.current === 0) return; // Nothing changed — skip
    backupInProgressRef.current = true;
    createAutoBackup()
      .then(() => pruneAutoBackups(5))
      .then(() => {
        changesSinceBackupRef.current = 0;
        localStorage.setItem('changes_since_backup', '0');
      })
      .catch(err => console.error('Auto-backup failed (non-critical):', err))
      .finally(() => {
        backupInProgressRef.current = false;
      });
  }, []);

  // Call this after updating data to trigger reminder refresh
  const notifyDataChange = useCallback((options: { trackForBackup?: boolean } = {}) => {
    setDataVersion(v => v + 1);
    if (options.trackForBackup === false) return;

    changesSinceBackupRef.current += 1;
    localStorage.setItem('changes_since_backup', String(changesSinceBackupRef.current));
    if (changesSinceBackupRef.current >= AUTO_BACKUP_CHANGE_THRESHOLD) {
      runAutoBackup();
    }
  }, [runAutoBackup]);

  // Initialize master key on mount
  useEffect(() => {
    async function initializeMasterKey() {
      try {
        const keyExists = await masterKeyExists();

        let masterKey: Uint8Array;

        if (keyExists) {
          // Existing user: Unwrap master key with password
          console.log('Master key exists, unwrapping...');
          const wrappedKey = await readWrappedMasterKey();
          masterKey = await unwrapMasterKey(wrappedKey, masterPassword);
        } else {
          // New user or migration: Generate master key and wrap it
          console.log('No master key found, generating new one...');
          masterKey = generateMasterKey();
          const wrappedKey = await wrapMasterKey(masterKey, masterPassword);
          await writeWrappedMasterKey(wrappedKey);
          console.log('Master key generated and saved');
        }

        // Convert to string for storage services
        const keyString = masterKeyToString(masterKey);
        setMasterKeyString(keyString);

        // Create storage services with master key
        setStorage(createStorageService(keyString, () => notifyDataChange()));
        setDocumentService(createDocumentService(keyString, () => notifyDataChange({ trackForBackup: false })));
        setIsInitialized(true);

        // Auto-backup on startup (non-blocking)
        runAutoBackup();
      } catch (err) {
        console.error('Failed to initialize master key:', err);
        throw new Error('Failed to initialize encryption. Please check your password.');
      }
    }

    initializeMasterKey();
  }, [masterPassword, notifyDataChange, runAutoBackup]);

  const changePassword = async (oldPassword: string, newPassword: string) => {
    // 1. Verify current password
    if (oldPassword !== currentPassword) {
      throw new Error('Current password is incorrect');
    }

    if (!masterKeyString) {
      throw new Error('Master key not initialized');
    }

    // 2. Read current wrapped master key
    const wrappedKey = await readWrappedMasterKey();

    // 3. Unwrap with old password to verify it's correct
    const masterKey = await unwrapMasterKey(wrappedKey, oldPassword);

    // 4. Re-wrap master key with new password
    const newWrappedKey = await wrapMasterKey(masterKey, newPassword);

    // 5. Save re-wrapped master key
    await writeWrappedMasterKey(newWrappedKey);

    // 6. Update the password hash in localStorage (browser/dev fallback only;
    //    Electron verifies the password by unwrapping the .master.key file)
    const isElectron = typeof window !== 'undefined' && 'electronAPI' in window;
    if (!isElectron) {
      const newPasswordHash = await hashPassword(newPassword);
      localStorage.setItem('master_password_hash', newPasswordHash);
    }

    // 7. Update current password in context
    setCurrentPassword(newPassword);

    console.log('Password changed successfully - only master key was re-wrapped, no data re-encryption needed');
  };

  // Don't render children until master key is initialized
  if (!isInitialized || !storage || !documentService) {
    return null; // Or a loading spinner
  }

  return (
    <StorageContext.Provider value={{ storage, documentService, masterPassword: currentPassword, masterKeyString: masterKeyString!, changePassword, dataVersion, notifyDataChange }}>
      {children}
    </StorageContext.Provider>
  );
}

// Custom hook to use storage service in components
export function useStorage(): StorageService {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error('useStorage must be used within a StorageProvider');
  }

  return context.storage;
}

// Custom hook to get document service
export function useDocumentService(): DocumentService {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error('useDocumentService must be used within a StorageProvider');
  }

  return context.documentService;
}

// Custom hook to get master password (for backup encryption)
export function useMasterPassword(): string {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error('useMasterPassword must be used within a StorageProvider');
  }

  return context.masterPassword;
}

// Custom hook to get master key string (for legacy backup import)
export function useMasterKey(): string {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error('useMasterKey must be used within a StorageProvider');
  }

  return context.masterKeyString;
}

// Custom hook to access password change functionality
export function useChangePassword() {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error('useChangePassword must be used within a StorageProvider');
  }

  return context.changePassword;
}

// Custom hook to get data version and notify function for triggering reminder refresh
export function useDataVersion(): {
  dataVersion: number;
  notifyDataChange: (options?: { trackForBackup?: boolean }) => void;
} {
  const context = useContext(StorageContext);

  if (!context) {
    throw new Error('useDataVersion must be used within a StorageProvider');
  }

  return { dataVersion: context.dataVersion, notifyDataChange: context.notifyDataChange };
}
