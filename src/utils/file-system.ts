/**
 * Cross-platform File System API
 * File access via the Electron preload API
 */

// Type definitions for dialog options
export interface SaveDialogOptions {
  defaultPath?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}

export interface OpenDialogOptions {
  defaultPath?: string;
  multiple?: boolean;
  filters?: Array<{ name: string; extensions: string[] }>;
}

// Detect runtime environment
const isElectron = typeof window !== 'undefined' && 'electronAPI' in window;

/**
 * Show save file dialog
 */
export async function showSaveDialog(options: SaveDialogOptions): Promise<string | null> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.dialog.save(options);
    if (result.canceled || result.error) {
      return null;
    }
    return result.filePath || null;
  }

  throw new Error('File dialogs not supported in browser environment');
}

/**
 * Show open file dialog
 */
export async function showOpenDialog(
  options: OpenDialogOptions
): Promise<string | string[] | null> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.dialog.open(options);
    if (result.canceled || result.error) {
      return null;
    }
    return options.multiple ? result.filePaths || null : result.filePath || null;
  }

  throw new Error('File dialogs not supported in browser environment');
}

/**
 * Read text file (absolute path)
 */
export async function readTextFile(filePath: string): Promise<string> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.fs.readSelectedTextFile(filePath);
    if (!result.success || !result.content) {
      throw new Error(result.error || 'Failed to read file');
    }
    return result.content;
  }

  throw new Error('File operations not supported in browser environment');
}

/**
 * Write text file (absolute path)
 */
export async function writeTextFile(filePath: string, content: string): Promise<void> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.fs.writeSelectedTextFile(filePath, content);
    if (!result.success) {
      throw new Error(result.error || 'Failed to write file');
    }
    return;
  }

  throw new Error('File operations not supported in browser environment');
}

/**
 * Check if file exists in data directory (relative path)
 */
export async function checkDataFileExists(relativePath: string): Promise<boolean> {
  if (isElectron && window.electronAPI) {
    const result = await window.electronAPI.fs.exists(relativePath);
    return result.exists;
  }

  // In browser, check localStorage
  return localStorage.getItem('master_password_hash') !== null;
}
