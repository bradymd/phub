import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decrypt, encrypt } from '../utils/crypto';
import { LocalStorageService } from './storage';
import { STORAGE_KEYS } from './storage-keys';

function createLocalStorageMock() {
  const store = new Map<string, string>();

  return {
    get length() {
      return store.size;
    },
    clear: vi.fn(() => store.clear()),
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    key: vi.fn((index: number) => Array.from(store.keys())[index] ?? null),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, value);
    }),
  };
}

function createMasterKeyString(fill = 7): string {
  const key = new Uint8Array(32);
  key.fill(fill);
  return btoa(String.fromCharCode(...key));
}

describe('LocalStorageService', () => {
  const masterKey = createMasterKeyString();

  beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    vi.stubGlobal('localStorage', createLocalStorageMock());
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it('saves data with schema metadata and reads the item array back', async () => {
    const mutations: string[] = [];
    const storage = new LocalStorageService(masterKey, key => mutations.push(key));
    const contacts = [
      { id: 'contact-1', name: 'Ada' },
      { id: 'contact-2', name: 'Grace' },
    ];

    await storage.save('contacts', contacts);

    expect(mutations).toEqual(['contacts']);
    await expect(storage.get('contacts')).resolves.toEqual(contacts);

    const stored = localStorage.getItem('contacts_encrypted');
    expect(stored).not.toBeNull();

    const encryptedBlob = JSON.parse(stored as string);
    const decrypted = JSON.parse(await decrypt(encryptedBlob, masterKey));
    expect(decrypted).toEqual({
      schemaVersion: 1,
      data: contacts,
    });
  });

  it('loads legacy encrypted arrays without schema metadata', async () => {
    const storage = new LocalStorageService(masterKey);
    const legacyContacts = [{ id: 'contact-1', name: 'Ada' }];
    const encryptedBlob = await encrypt(JSON.stringify(legacyContacts), masterKey);

    localStorage.setItem('contacts_encrypted', JSON.stringify(encryptedBlob));

    await expect(storage.get('contacts')).resolves.toEqual(legacyContacts);
  });

  it('surfaces unreadable encrypted data instead of treating it as an empty collection', async () => {
    const storage = new LocalStorageService(masterKey);
    const wrongKey = createMasterKeyString(9);
    const encryptedBlob = await encrypt(JSON.stringify([{ id: 'contact-1' }]), wrongKey);
    localStorage.setItem('contacts_encrypted', JSON.stringify(encryptedBlob));

    await expect(storage.get('contacts')).rejects.toThrow('Unable to read encrypted data for contacts');
  });

  it('notifies once for each successful write-style mutation', async () => {
    const mutations: string[] = [];
    const storage = new LocalStorageService(masterKey, key => mutations.push(key));

    await storage.add('contacts', { id: 'contact-1', name: 'Ada' });
    await storage.update('contacts', 'contact-1', { id: 'contact-1', name: 'Ada Lovelace' });
    await storage.delete('contacts', 'contact-1');
    await storage.clear('contacts');

    expect(mutations).toEqual(['contacts', 'contacts', 'contacts', 'contacts']);
  });

  it('clears every canonical storage key', async () => {
    const storage = new LocalStorageService(masterKey);

    await storage.clearAll();

    for (const key of STORAGE_KEYS) {
      expect(localStorage.removeItem).toHaveBeenCalledWith(`${key}_encrypted`);
    }
  });
});
