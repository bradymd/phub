/**
 * Electron Main Process
 * Handles window management, file system IPC, and auto-updates
 */

const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const os = require('os');
const { ZipArchive } = require('archiver');
const yauzl = require('yauzl');
const { selectBackupsToDelete } = require('./backup-retention.cjs');
const {
  clearDecryptedTempDirs,
  assertSelectedPath,
  atomicWriteFile,
  rememberSelectedPath,
  safeJoin,
} = require('./ipc-utils.cjs');

// Wrap console methods to prevent EPIPE errors
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;
const originalConsoleLog = console.log;

console.warn = (...args) => {
  try {
    originalConsoleWarn.apply(console, args);
  } catch (err) {
    if (err.code !== 'EPIPE') throw err;
    // Silently ignore EPIPE errors
  }
};

console.error = (...args) => {
  try {
    originalConsoleError.apply(console, args);
  } catch (err) {
    if (err.code !== 'EPIPE') throw err;
    // Silently ignore EPIPE errors
  }
};

console.log = (...args) => {
  try {
    originalConsoleLog.apply(console, args);
  } catch (err) {
    if (err.code !== 'EPIPE') throw err;
    // Silently ignore EPIPE errors
  }
};

// Auto-updater configuration
autoUpdater.autoDownload = false; // Don't auto-download, let user decide
autoUpdater.autoInstallOnAppQuit = true;

// Store reference to main window for sending update notifications
let mainWindow = null;

// Use system's locale for proper date formatting (must be before app.ready)
// Get the system locale from environment or OS settings
const systemLocale = process.env.LANG?.split('.')[0]?.replace('_', '-') ||
                     process.env.LC_ALL?.split('.')[0]?.replace('_', '-') ||
                     process.env.LC_TIME?.split('.')[0]?.replace('_', '-') ||
                     app.getLocale();

console.log('System locale detected:', systemLocale);
app.commandLine.appendSwitch('lang', systemLocale);

// Data directories
const hubDir = path.join(os.homedir(), 'Documents', 'PersonalHub');
const dataDir = path.join(hubDir, 'data');
const docsDir = path.join(hubDir, 'documents');
// Document base dir: ~/Documents/
const documentsDir = path.join(os.homedir(), 'Documents');
// Master key file location
const masterKeyFile = path.join(hubDir, '.master.key');

const selectedReadPaths = new Set();
const selectedWritePaths = new Set();

// Create main window
function createWindow() {
  // Try to use the icon - use absolute path for better debugging
  const iconPath = path.resolve(path.join(__dirname, '../build/test-icon.png'));
  console.log('Loading icon from:', iconPath);
  console.log('Icon exists:', fsSync.existsSync(iconPath));

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const isDev = process.env.NODE_ENV === 'development';

  // Content-Security-Policy (production only — the Vite dev server needs inline
  // scripts and a websocket for HMR). Restricts what a compromised/XSS'd renderer
  // can do: no remote scripts, no remote network connections. Allowances:
  //  - style 'unsafe-inline': Tailwind/inline style attributes
  //  - img https:: website favicons (Virtual High Street) + data/blob previews
  //  - worker/blob: pdf.js renders via a web worker; print uses blob URLs
  if (!isDev) {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' blob: data:",
      "worker-src 'self' blob:",
      "frame-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'none'"
    ].join('; ');
    mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp]
        }
      });
    });
  }

  // Navigation guard: keep the renderer pinned to the app. Open real external
  // links (http/https) in the system browser instead of in-app, and block any
  // other navigation. window.open('', '_blank') used for print/preview resolves
  // to about:blank, which is allowed through.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url === '') {
      return { action: 'allow' };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const isLocalApp = url.startsWith('http://localhost:5173') || url.startsWith('file://');
    if (!isLocalApp) {
      event.preventDefault();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url);
      }
    }
  });

  // Load app
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Check for updates after window is ready (production only)
  // Delay to ensure React components have mounted and set up listeners
  if (process.env.NODE_ENV !== 'development') {
    // Check for updates if packaged (AppImage, deb, Windows installer, macOS)
    if (app.isPackaged) {
      mainWindow.webContents.once('did-finish-load', () => {
        setTimeout(() => {
          autoUpdater.checkForUpdates().catch(err => {
            console.log('Auto-update check failed:', err.message);
          });
        }, 3000); // 3 second delay for React to mount
      });
    } else {
      console.log('Skipping auto-update check - running from source');
    }
  }
}

// Get system locale - prioritize LC_TIME for date formatting
function getSystemLocale() {
  // Check environment for LC_TIME (for date/time formatting specifically)
  const lcTime = process.env.LC_TIME;
  if (lcTime) {
    // Convert en_GB.UTF-8 to en-GB
    const locale = lcTime.replace(/_/g, '-').replace('.UTF-8', '').replace('.utf8', '');
    console.log('System locale detected from LC_TIME:', locale);
    return locale;
  }

  // Fall back to app.getLocale()
  const locale = app.getLocale() || 'en-GB';
  console.log('System locale detected from app.getLocale():', locale);
  return locale;
}

// Expose locale to renderer via IPC
ipcMain.handle('app:getLocale', async () => {
  const locale = getSystemLocale();
  console.log('Returning locale to renderer:', locale);
  return { locale };
});

// App lifecycle
app.whenReady().then(() => {
  // Remove decrypted copies left from documents opened externally last session
  // (or from a crash, when will-quit never ran).
  clearDecryptedTempDirs(hubDir);
  createWindow();

  // Create custom menu with Help items
  const template = [
    {
      label: 'File',
      submenu: [
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Life Planning Guide',
          click: async () => {
            if (mainWindow) {
              mainWindow.webContents.send('menu:lifePlanningGuide');
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Release Notes',
          click: async () => {
            shell.openExternal('https://github.com/bradymd/phub/blob/main/CHANGELOG.md');
          }
        },
        {
          label: 'Check for Updates',
          click: async () => {
            if (app.isPackaged) {
              autoUpdater.checkForUpdates();
            } else {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Updates Not Available',
                message: 'Update checking is not available in development mode.',
                buttons: ['OK']
              });
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Report an Issue',
          click: async () => {
            shell.openExternal('https://github.com/bradymd/phub/issues');
          }
        },
        { type: 'separator' },
        {
          label: 'Version',
          click: async () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Version',
              message: `Personal Hub v${app.getVersion()}`,
              detail: 'A secure, private desktop app for organizing your life.\n\nAll data is encrypted with AES-256-GCM and stored locally.'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
});

// Don't leave decrypted document copies on disk after the app closes.
app.on('will-quit', () => {
  clearDecryptedTempDirs(hubDir);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Auto-updater event handlers
autoUpdater.on('checking-for-update', () => {
  console.log('Checking for updates...');
  if (mainWindow) {
    mainWindow.webContents.send('updater:checking');
  }
});

autoUpdater.on('update-available', (info) => {
  console.log('Update available:', info.version);
  if (mainWindow) {
    mainWindow.webContents.send('updater:available', {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: info.releaseNotes
    });
  }
});

autoUpdater.on('update-not-available', (info) => {
  console.log('No update available. Current version:', info.version);
  if (mainWindow) {
    mainWindow.webContents.send('updater:not-available', {
      version: info.version
    });
  }
});

autoUpdater.on('download-progress', (progress) => {
  console.log(`Download progress: ${progress.percent.toFixed(1)}%`);
  if (mainWindow) {
    mainWindow.webContents.send('updater:progress', {
      percent: progress.percent,
      bytesPerSecond: progress.bytesPerSecond,
      transferred: progress.transferred,
      total: progress.total
    });
  }
});

autoUpdater.on('update-downloaded', (info) => {
  console.log('Update downloaded:', info.version);
  if (mainWindow) {
    mainWindow.webContents.send('updater:downloaded', {
      version: info.version,
      releaseNotes: info.releaseNotes
    });
  }
});

autoUpdater.on('error', (err) => {
  console.error('Auto-updater error:', err.message);
  if (mainWindow) {
    mainWindow.webContents.send('updater:error', {
      message: err.message
    });
  }
});

// Auto-updater IPC handlers
ipcMain.handle('updater:check', async () => {
  try {
    const result = await autoUpdater.checkForUpdates();
    return { success: true, updateInfo: result?.updateInfo };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('updater:download', async () => {
  try {
    await autoUpdater.downloadUpdate();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('updater:install', () => {
  autoUpdater.quitAndInstall(false, true);
});

ipcMain.handle('updater:getVersion', () => {
  return { version: app.getVersion() };
});

ipcMain.handle('updater:getCapabilities', () => {
  const isAppImage = process.env.APPIMAGE !== undefined;
  const isWindowsInstaller = process.platform === 'win32';
  const isMac = process.platform === 'darwin';

  // Auto-update only works for AppImage, Windows installer, and macOS
  const canAutoUpdate = app.isPackaged && (isAppImage || isWindowsInstaller || isMac);

  return {
    canCheck: app.isPackaged,
    canAutoUpdate,
    platform: process.platform,
    installType: isAppImage ? 'appimage' : (process.platform === 'linux' ? 'deb' : 'installer')
  };
});

// File system IPC handlers

// Ensure data directory exists
ipcMain.handle('fs:ensureDataDir', async () => {
  try {
    await fs.mkdir(dataDir, { recursive: true });
    return { success: true };
  } catch (err) {
    console.error('Failed to create data directory:', err);
    return { success: false, error: err.message };
  }
});

// Check if file exists
ipcMain.handle('fs:exists', async (event, filePath) => {
  try {
    const fullPath = safeJoin(dataDir, filePath);
    await fs.access(fullPath);
    return { exists: true };
  } catch {
    return { exists: false };
  }
});

// Read text file
ipcMain.handle('fs:readTextFile', async (event, filePath) => {
  try {
    const fullPath = safeJoin(dataDir, filePath);
    const content = await fs.readFile(fullPath, 'utf-8');
    return { success: true, content };
  } catch (err) {
    console.error('Failed to read file:', err);
    return { success: false, error: err.message };
  }
});

// Write text file
ipcMain.handle('fs:writeTextFile', async (event, filePath, content) => {
  try {
    const fullPath = safeJoin(dataDir, filePath);
    await atomicWriteFile(fullPath, content, 'utf-8');
    return { success: true };
  } catch (err) {
    console.error('Failed to write file:', err);
    return { success: false, error: err.message };
  }
});

// Delete file
ipcMain.handle('fs:remove', async (event, filePath) => {
  try {
    const fullPath = safeJoin(dataDir, filePath);
    await fs.unlink(fullPath);
    return { success: true };
  } catch (err) {
    console.error('Failed to delete file:', err);
    return { success: false, error: err.message };
  }
});

// File dialogs

// Show save dialog
ipcMain.handle('dialog:save', async (event, options) => {
  try {
    const result = await dialog.showSaveDialog({
      defaultPath: options.defaultPath ? options.defaultPath.replace('~', os.homedir()) : undefined,
      filters: options.filters || []
    });

    if (result.canceled) {
      return { canceled: true };
    }

    rememberSelectedPath(result.filePath, selectedWritePaths);
    return { filePath: result.filePath };
  } catch (err) {
    console.error('Save dialog failed:', err);
    return { error: err.message };
  }
});

// Show open dialog
ipcMain.handle('dialog:open', async (event, options) => {
  try {
    const result = await dialog.showOpenDialog({
      defaultPath: options.defaultPath ? options.defaultPath.replace('~', os.homedir()) : undefined,
      filters: options.filters || [],
      properties: options.multiple ? ['openFile', 'multiSelections'] : ['openFile']
    });

    if (result.canceled) {
      return { canceled: true };
    }

    for (const selectedPath of result.filePaths) {
      rememberSelectedPath(selectedPath, selectedReadPaths);
    }

    // Return single file path or array based on multiple flag
    if (options.multiple) {
      return { filePaths: result.filePaths };
    } else {
      return { filePath: result.filePaths[0] };
    }
  } catch (err) {
    console.error('Open dialog failed:', err);
    return { error: err.message };
  }
});

// Read a text file that the user selected through this session's open dialog.
ipcMain.handle('fs:readSelectedTextFile', async (event, filePath) => {
  try {
    const selectedPath = assertSelectedPath(filePath, selectedReadPaths);
    const content = await fs.readFile(selectedPath, 'utf-8');
    return { success: true, content };
  } catch (err) {
    console.error('Failed to read file:', err);
    return { success: false, error: err.message };
  }
});

// Write a text file that the user selected through this session's save dialog.
ipcMain.handle('fs:writeSelectedTextFile', async (event, filePath, content) => {
  try {
    const selectedPath = assertSelectedPath(filePath, selectedWritePaths);
    await atomicWriteFile(selectedPath, content, 'utf-8');
    return { success: true };
  } catch (err) {
    console.error('Failed to write file:', err);
    return { success: false, error: err.message };
  }
});

// Write decrypted document bytes only to a path selected in this session.
ipcMain.handle('fs:writeSelectedBinaryFile', async (event, filePath, content) => {
  try {
    const selectedPath = assertSelectedPath(filePath, selectedWritePaths);
    if (!(content instanceof Uint8Array)) {
      throw new Error('Invalid binary file content');
    }
    await atomicWriteFile(selectedPath, Buffer.from(content));
    return { success: true };
  } catch (err) {
    console.error('Failed to write downloaded file:', err);
    return { success: false, error: err.message };
  }
});

// Document directory operations (relative to ~/Documents/PersonalHub/)

// Check if document file/directory exists
ipcMain.handle('docs:exists', async (event, relativePath) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    await fs.access(fullPath);
    return { exists: true };
  } catch {
    return { exists: false };
  }
});

// Create directory for documents
ipcMain.handle('docs:mkdir', async (event, relativePath) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    await fs.mkdir(fullPath, { recursive: true });
    return { success: true };
  } catch (err) {
    console.error('Failed to create directory:', err);
    return { success: false, error: err.message };
  }
});

// Read document file
ipcMain.handle('docs:readTextFile', async (event, relativePath) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    const content = await fs.readFile(fullPath, 'utf-8');
    return { success: true, content };
  } catch (err) {
    console.error('Failed to read document:', err);
    return { success: false, error: err.message };
  }
});

// Write document file
ipcMain.handle('docs:writeTextFile', async (event, relativePath, content) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    await atomicWriteFile(fullPath, content, 'utf-8');
    return { success: true };
  } catch (err) {
    console.error('Failed to write document:', err);
    return { success: false, error: err.message };
  }
});

// Write binary file from base64 data
ipcMain.handle('docs:writeBinaryFile', async (event, relativePath, base64Data) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    const buffer = Buffer.from(base64Data, 'base64');
    await atomicWriteFile(fullPath, buffer);
    return { success: true, path: fullPath };
  } catch (err) {
    console.error('Failed to write binary file:', err);
    return { success: false, error: err.message };
  }
});

// Delete document file
ipcMain.handle('docs:remove', async (event, relativePath) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    await fs.unlink(fullPath);
    return { success: true };
  } catch (err) {
    console.error('Failed to delete document:', err);
    return { success: false, error: err.message };
  }
});

// Open file or URL with system default application
ipcMain.handle('shell:openPath', async (event, filePath) => {
  try {
    const tempDir = path.join(documentsDir, 'PersonalHub', 'temp');
    const fullPath = safeJoin(tempDir, path.relative(tempDir, path.resolve(filePath || '')));
    const result = await shell.openPath(fullPath);
    if (result) {
      // If result is non-empty string, it's an error message
      return { success: false, error: result };
    }
    return { success: true };
  } catch (err) {
    console.error('Failed to open path:', err);
    return { success: false, error: err.message };
  }
});

// Master Key operations

// Check if master key file exists
ipcMain.handle('masterKey:exists', async () => {
  try {
    await fs.access(masterKeyFile);
    return { exists: true };
  } catch {
    return { exists: false };
  }
});

// Read wrapped master key
ipcMain.handle('masterKey:read', async () => {
  try {
    const content = await fs.readFile(masterKeyFile, 'utf-8');
    return { success: true, content };
  } catch (err) {
    console.error('Failed to read master key:', err);
    return { success: false, error: err.message };
  }
});

// Write wrapped master key
ipcMain.handle('masterKey:write', async (event, content) => {
  try {
    await atomicWriteFile(masterKeyFile, content, 'utf-8');
    return { success: true };
  } catch (err) {
    console.error('Failed to write master key:', err);
    return { success: false, error: err.message };
  }
});

// List files in a directory (relative to ~/Documents/)
ipcMain.handle('docs:listDir', async (event, relativePath) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    const entries = await fs.readdir(fullPath, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
      if (entry.isFile()) {
        const filePath = path.join(fullPath, entry.name);
        const stat = await fs.stat(filePath);
        files.push({
          path: entry.name,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString()
        });
      }
    }

    return { success: true, files };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { success: true, files: [] };
    }
    console.error('Failed to list directory:', err);
    return { success: false, error: err.message };
  }
});

// List subdirectories in a directory (relative to ~/Documents/)
ipcMain.handle('docs:listSubDirs', async (event, relativePath) => {
  try {
    const fullPath = safeJoin(documentsDir, relativePath);
    const entries = await fs.readdir(fullPath, { withFileTypes: true });
    const dirs = entries.filter(e => e.isDirectory()).map(e => e.name);
    return { success: true, dirs };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { success: true, dirs: [] };
    }
    console.error('Failed to list subdirectories:', err);
    return { success: false, error: err.message };
  }
});

// Backup operations

/**
 * Recursively collect all files from a directory
 * Returns array of { absolutePath, relativePath, size }
 */
async function collectFiles(baseDir, subDir = '') {
  const results = [];
  const dirPath = subDir ? path.join(baseDir, subDir) : baseDir;

  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const relPath = subDir ? path.join(subDir, entry.name) : entry.name;
      const absPath = path.join(dirPath, entry.name);

      if (entry.isFile()) {
        const stat = await fs.stat(absPath);
        results.push({
          absolutePath: absPath,
          relativePath: relPath,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString()
        });
      } else if (entry.isDirectory()) {
        const subFiles = await collectFiles(baseDir, relPath);
        results.push(...subFiles);
      }
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn(`Failed to read directory ${dirPath}:`, err.message);
    }
  }

  return results;
}

// Create ZIP backup
ipcMain.handle('backup:create', async (event, outputPath) => {
  try {
    const selectedOutputPath = assertSelectedPath(outputPath, selectedWritePaths);

    // Collect all files to backup
    const dataFiles = await collectFiles(dataDir);
    const documentFiles = await collectFiles(docsDir);

    // Check master key exists
    let hasMasterKey = false;
    try {
      await fs.access(masterKeyFile);
      hasMasterKey = true;
    } catch {}

    // Build manifest
    const manifest = {
      version: '2.0.0',
      timestamp: new Date().toISOString(),
      dataFiles: dataFiles.map(f => ({ path: f.relativePath, size: f.size })),
      documentFiles: documentFiles.map(f => ({ path: f.relativePath, size: f.size })),
      hasMasterKey
    };

    // Create ZIP archive
    const output = fsSync.createWriteStream(selectedOutputPath);
    const archive = new ZipArchive({ zlib: { level: 1 } }); // Low compression - data is already encrypted (random bytes)

    const archivePromise = new Promise((resolve, reject) => {
      output.on('close', resolve);
      archive.on('error', reject);
      output.on('error', reject);
    });

    archive.pipe(output);

    // Add manifest
    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

    // Add master key
    if (hasMasterKey) {
      archive.file(masterKeyFile, { name: '.master.key' });
    }

    // Add data files
    for (const file of dataFiles) {
      archive.file(file.absolutePath, { name: `data/${file.relativePath}` });
    }

    // Add document files
    for (const file of documentFiles) {
      archive.file(file.absolutePath, { name: `documents/${file.relativePath}` });
    }

    await archive.finalize();
    await archivePromise;

    return { success: true, manifest };
  } catch (err) {
    console.error('Backup creation failed:', err);
    return { success: false, error: err.message };
  }
});

// Read backup ZIP and compare with disk state
ipcMain.handle('backup:reconcile', async (event, backupPath) => {
  try {
    const selectedBackupPath = assertSelectedPath(backupPath, selectedReadPaths);
    const zipEntries = await readZipEntries(selectedBackupPath);

    // Parse manifest from ZIP
    const manifestEntry = zipEntries.find(e => e.fileName === 'manifest.json');
    if (!manifestEntry) {
      return { success: false, error: 'Backup file is missing manifest.json' };
    }

    const manifestContent = await extractZipEntry(selectedBackupPath, 'manifest.json');
    const manifest = JSON.parse(manifestContent.toString('utf-8'));

    // Build reconciliation report
    const entries = [];

    // Check data files
    for (const backupFile of manifest.dataFiles) {
      const diskPath = safeJoin(dataDir, backupFile.path);
      const entry = await compareWithDisk(backupFile, diskPath, `data/${backupFile.path}`);
      entries.push(entry);
    }

    // Check document files
    for (const backupFile of manifest.documentFiles) {
      const diskPath = safeJoin(docsDir, backupFile.path);
      const entry = await compareWithDisk(backupFile, diskPath, `documents/${backupFile.path}`);
      entries.push(entry);
    }

    // Check for orphans on disk not in backup
    const backupDataPaths = new Set(manifest.dataFiles.map(f => f.path));
    const backupDocPaths = new Set(manifest.documentFiles.map(f => f.path));

    const diskDataFiles = await collectFiles(dataDir);
    const diskDocFiles = await collectFiles(docsDir);

    for (const diskFile of diskDataFiles) {
      if (!backupDataPaths.has(diskFile.relativePath)) {
        entries.push({
          path: `data/${diskFile.relativePath}`,
          sizeInBackup: 0,
          sizeOnDisk: diskFile.size,
          modifiedOnDisk: diskFile.modifiedAt,
          status: 'orphan'
        });
      }
    }

    for (const diskFile of diskDocFiles) {
      if (!backupDocPaths.has(diskFile.relativePath)) {
        entries.push({
          path: `documents/${diskFile.relativePath}`,
          sizeInBackup: 0,
          sizeOnDisk: diskFile.size,
          modifiedOnDisk: diskFile.modifiedAt,
          status: 'orphan'
        });
      }
    }

    const report = {
      manifest,
      entries,
      newFiles: entries.filter(e => e.status === 'new'),
      sameFiles: entries.filter(e => e.status === 'same'),
      conflicts: entries.filter(e => e.status === 'conflict'),
      orphansOnDisk: entries.filter(e => e.status === 'orphan')
    };

    return { success: true, report };
  } catch (err) {
    console.error('Reconciliation failed:', err);
    return { success: false, error: err.message };
  }
});

// Restore files from backup ZIP
ipcMain.handle('backup:restore', async (event, backupPath, filesToRestore) => {
  try {
    const selectedBackupPath = assertSelectedPath(backupPath, selectedReadPaths);
    const zipEntries = await readZipEntries(selectedBackupPath);
    let restoredCount = 0;
    const errors = [];

    // Determine which files to restore
    let entriesToRestore;
    if (filesToRestore === null) {
      // Restore everything except manifest
      entriesToRestore = zipEntries.filter(e =>
        e.fileName !== 'manifest.json' && !e.fileName.endsWith('/')
      );
    } else {
      entriesToRestore = zipEntries.filter(e => filesToRestore.includes(e.fileName));
    }

    for (const entry of entriesToRestore) {
      try {
        const content = await extractZipEntry(selectedBackupPath, entry.fileName);

        let targetPath;
        if (entry.fileName === '.master.key') {
          targetPath = masterKeyFile;
        } else if (entry.fileName.startsWith('data/')) {
          const relPath = entry.fileName.slice(5); // Remove 'data/' prefix
          targetPath = safeJoin(dataDir, relPath);
        } else if (entry.fileName.startsWith('documents/')) {
          const relPath = entry.fileName.slice(10); // Remove 'documents/' prefix
          targetPath = safeJoin(docsDir, relPath);
        } else {
          continue; // Skip unknown entries
        }

        await atomicWriteFile(targetPath, content);
        restoredCount++;
      } catch (err) {
        errors.push(`Failed to restore ${entry.fileName}: ${err.message}`);
      }
    }

    return { success: true, restoredCount, errors };
  } catch (err) {
    console.error('Restore failed:', err);
    return { success: false, error: err.message };
  }
});

// Import legacy .encrypted.json backup format
ipcMain.handle('backup:importLegacy', async (event, backupFilePath, masterKey) => {
  try {
    const crypto = require('crypto');
    const { subtle } = crypto.webcrypto;
    const selectedBackupPath = assertSelectedPath(backupFilePath, selectedReadPaths);
    const content = await fs.readFile(selectedBackupPath, 'utf-8');

    // Decode master key from base64
    const keyBytes = Buffer.from(masterKey, 'base64');

    // Parse the encrypted content: [salt(16) | iv(12) | ciphertext] in base64
    const rawData = Buffer.from(content, 'base64');
    const salt = rawData.slice(0, 16);
    const iv = rawData.slice(16, 28);
    const encrypted = rawData.slice(28);

    // Derive decryption key using PBKDF2 (matching crypto.ts: 10000 iterations)
    const keyMaterial = await subtle.importKey('raw', keyBytes, 'PBKDF2', false, ['deriveKey']);
    const aesKey = await subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 10000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    const decrypted = await subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, encrypted);
    const json = Buffer.from(decrypted).toString('utf-8');
    const backupData = JSON.parse(json);

    if (!backupData.data) {
      return { success: false, error: 'Invalid legacy backup format' };
    }

    // Write each key's data as encrypted JSON to data dir.
    // Format must match ElectronStorageService: JSON string containing
    // base64([salt(16) | iv(12) | AES-GCM ciphertext]).
    let totalRecords = 0;
    const keys = Object.keys(backupData.data);

    await fs.mkdir(dataDir, { recursive: true });

    for (const [key, items] of Object.entries(backupData.data)) {
      if (Array.isArray(items) && items.length > 0) {
        const jsonStr = JSON.stringify(items);

        // Generate fresh salt and IV for each file
        const newSalt = crypto.randomBytes(16);
        const newIv = crypto.randomBytes(12);

        const encKey = await subtle.importKey(
          'raw',
          keyBytes,
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt']
        );

        // Encrypt the data
        const encryptedData = await subtle.encrypt(
          { name: 'AES-GCM', iv: newIv },
          encKey,
          Buffer.from(jsonStr, 'utf-8')
        );

        // Combine: salt + iv + ciphertext -> base64
        const combined = Buffer.concat([newSalt, newIv, Buffer.from(encryptedData)]);
        const outputPath = safeJoin(dataDir, `${key}.encrypted.json`);
        await atomicWriteFile(outputPath, JSON.stringify(combined.toString('base64')), 'utf-8');

        totalRecords += items.length;
      }
    }

    return { success: true, records: totalRecords, keys };
  } catch (err) {
    console.error('Legacy import failed:', err);
    return { success: false, error: err.message };
  }
});

// List auto-backups with metadata
ipcMain.handle('backup:listAutoBackups', async () => {
  try {
    const autoBackupDir = path.join(hubDir, 'backups', 'auto');

    try {
      await fs.access(autoBackupDir);
    } catch {
      return { success: true, backups: [] };
    }

    const entries = await fs.readdir(autoBackupDir, { withFileTypes: true });
    const backups = [];

    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.phub')) {
        const fullPath = path.join(autoBackupDir, entry.name);
        rememberSelectedPath(fullPath, selectedReadPaths);
        const stat = await fs.stat(fullPath);
        backups.push({
          filename: entry.name,
          path: fullPath,
          size: stat.size,
          createdAt: stat.mtime.toISOString()
        });
      }
    }

    // Sort newest first
    backups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { success: true, backups };
  } catch (err) {
    console.error('Failed to list auto-backups:', err);
    return { success: false, error: err.message };
  }
});

// Auto-backup: Create backup in auto-backup directory
ipcMain.handle('backup:createAutoBackup', async () => {
  try {
    const autoBackupDir = path.join(hubDir, 'backups', 'auto');
    await fs.mkdir(autoBackupDir, { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `auto-${timestamp}.phub`;
    const outputPath = path.join(autoBackupDir, filename);

    const dataFiles = await collectFiles(dataDir);
    const documentFiles = await collectFiles(docsDir);

    let hasMasterKey = false;
    try {
      await fs.access(masterKeyFile);
      hasMasterKey = true;
    } catch {}

    const manifest = {
      version: '2.0.0',
      timestamp: new Date().toISOString(),
      dataFiles: dataFiles.map(f => ({ path: f.relativePath, size: f.size })),
      documentFiles: documentFiles.map(f => ({ path: f.relativePath, size: f.size })),
      hasMasterKey
    };

    // Write to a .partial file and rename when complete. The backup takes several
    // seconds to write; listAutoBackups only shows *.phub, so a half-written
    // archive is never listed (or offered for restore) with a truncated size.
    const partialPath = `${outputPath}.partial`;
    const output = fsSync.createWriteStream(partialPath);
    const archive = new ZipArchive({ zlib: { level: 1 } });

    const archivePromise = new Promise((resolve, reject) => {
      output.on('close', resolve);
      archive.on('error', reject);
      output.on('error', reject);
    });

    try {
      archive.pipe(output);
      archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

      if (hasMasterKey) {
        archive.file(masterKeyFile, { name: '.master.key' });
      }

      for (const file of dataFiles) {
        archive.file(file.absolutePath, { name: `data/${file.relativePath}` });
      }

      for (const file of documentFiles) {
        archive.file(file.absolutePath, { name: `documents/${file.relativePath}` });
      }

      await archive.finalize();
      await archivePromise;
      await fs.rename(partialPath, outputPath);
    } catch (err) {
      await fs.unlink(partialPath).catch(() => {});
      throw err;
    }

    rememberSelectedPath(outputPath, selectedReadPaths);
    return { success: true, manifest, path: outputPath };
  } catch (err) {
    console.error('Auto-backup failed:', err);
    return { success: false, error: err.message };
  }
});

// Prune old auto-backups, keeping only the most recent N
ipcMain.handle('backup:pruneAutoBackups', async (event, keep) => {
  try {
    const autoBackupDir = path.join(hubDir, 'backups', 'auto');

    try {
      await fs.access(autoBackupDir);
    } catch {
      return { success: true, deleted: 0 };
    }

    const entries = await fs.readdir(autoBackupDir, { withFileTypes: true });
    const backupFiles = entries
      .filter(e => e.isFile() && e.name.endsWith('.phub'))
      .map(e => e.name);

    // `keep` = newest backups always kept; older ones thinned to daily/weekly
    const toDelete = selectBackupsToDelete(backupFiles, { recent: keep });
    for (const file of toDelete) {
      await fs.unlink(path.join(autoBackupDir, file));
    }

    return { success: true, deleted: toDelete.length };
  } catch (err) {
    console.error('Auto-backup prune failed:', err);
    return { success: false, error: err.message };
  }
});

// Helper: Compare a backup file entry with its disk counterpart
// Note: This is now only used for display purposes, not for determining what to restore
// Restore always replaces ALL files (full backup/restore model)
async function compareWithDisk(backupFile, diskPath, zipPath) {
  try {
    const stat = await fs.stat(diskPath);
    const sizeOnDisk = stat.size;
    const modifiedOnDisk = stat.mtime.toISOString();

    if (sizeOnDisk === backupFile.size) {
      return {
        path: zipPath,
        sizeInBackup: backupFile.size,
        sizeOnDisk,
        modifiedOnDisk,
        status: 'same'
      };
    } else {
      return {
        path: zipPath,
        sizeInBackup: backupFile.size,
        sizeOnDisk,
        modifiedOnDisk,
        status: 'conflict'
      };
    }
  } catch (err) {
    if (err.code === 'ENOENT') {
      return {
        path: zipPath,
        sizeInBackup: backupFile.size,
        sizeOnDisk: null,
        modifiedOnDisk: null,
        status: 'new'
      };
    }
    throw err;
  }
}

// Helper: Read all entries from a ZIP file
function readZipEntries(zipPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);

      const entries = [];
      zipfile.readEntry();

      zipfile.on('entry', (entry) => {
        entries.push({
          fileName: entry.fileName,
          uncompressedSize: entry.uncompressedSize
        });
        zipfile.readEntry();
      });

      zipfile.on('end', () => resolve(entries));
      zipfile.on('error', reject);
    });
  });
}

// Helper: Extract a single entry from a ZIP file
function extractZipEntry(zipPath, entryName) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);

      zipfile.readEntry();

      zipfile.on('entry', (entry) => {
        if (entry.fileName === entryName) {
          zipfile.openReadStream(entry, (err, readStream) => {
            if (err) return reject(err);

            const chunks = [];
            readStream.on('data', (chunk) => chunks.push(chunk));
            readStream.on('end', () => {
              zipfile.close();
              resolve(Buffer.concat(chunks));
            });
            readStream.on('error', reject);
          });
        } else {
          zipfile.readEntry();
        }
      });

      zipfile.on('end', () => reject(new Error(`Entry not found: ${entryName}`)));
      zipfile.on('error', reject);
    });
  });
}
