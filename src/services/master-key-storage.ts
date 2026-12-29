/**
 * Cross-platform Master Key Storage
 * Stores wrapped master key in ~/Documents/PersonalHub/.master.key
 * Electron desktop app only
 */

// Detect runtime environment
const isElectron = typeof window !== 'undefined' && 'electronAPI' in window;

// Type definitions for Electron API
// window.electronAPI type lives in src/types/electron-api.d.ts

/**
 * Check if wrapped master key file exists
 */
export async function masterKeyExists(): Promise<boolean> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.masterKey.exists();
    return result.exists;
  }

  throw new Error('Master key storage requires the Personal Hub desktop app');
}

/**
 * Read wrapped master key from file
 */
export async function readWrappedMasterKey(): Promise<string> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.masterKey.read();
    if (!result.success || !result.content) {
      throw new Error(result.error || 'Failed to read master key');
    }
    return result.content;
  }

  throw new Error('Master key storage requires the Personal Hub desktop app');
}

/**
 * Write wrapped master key to file
 */
export async function writeWrappedMasterKey(wrappedKey: string): Promise<void> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.masterKey.write(wrappedKey);
    if (!result.success) {
      throw new Error(result.error || 'Failed to write master key');
    }
    return;
  }

  throw new Error('Master key storage requires the Personal Hub desktop app');
}
