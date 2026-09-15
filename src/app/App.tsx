import { Suspense, useState, useEffect } from 'react';
import {
  Brain,
  LayoutDashboard,
  Download,
  Upload,
  HardDrive,
  Grid3x3,
  List,
  Lock,
  X,
  AlertCircle,
  Settings,
  Eye,
  EyeOff,
  Search,
  Palette,
} from 'lucide-react';
import { panels, getPanelGroups, getDefaultVisiblePanels } from '../config/panels';
import { SEASONAL_THEMES, type SeasonalThemeId } from '../config/seasonal-themes';
import { panelLoaders, PanelModalId } from './panel-loaders';
import { CategoryCard } from './components/CategoryCard';
import { CategoriesWithReminders } from './components/CategoriesWithReminders';
import MasterPasswordSetup from './components/MasterPasswordSetup';
import MasterPasswordUnlock from './components/MasterPasswordUnlock';
import { StorageProvider, useChangePassword } from '../contexts/StorageContext';
import { BackupManager } from './components/BackupManager';
import { PasswordChangeModal } from './components/PasswordChangeModal';
import { UpdateNotification } from './components/UpdateNotification';
import { IntegrityBanner } from './components/IntegrityBanner';

type ModalType = PanelModalId | null;

function PanelLoadingOverlay() {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-8 shadow-2xl">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent mx-auto"></div>
        <p className="mt-4 text-gray-600">Loading panel...</p>
      </div>
    </div>
  );
}

export default function App() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const [hasMasterPassword, setHasMasterPassword] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [showCategorySettings, setShowCategorySettings] = useState(false);
  const [appVersion, setAppVersion] = useState<string>('');
  const [panelSearch, setPanelSearch] = useState('');
  const [themeId, setThemeId] = useState<SeasonalThemeId>(() => {
    const saved = localStorage.getItem('seasonal_theme') as SeasonalThemeId | null;
    return saved && saved in SEASONAL_THEMES ? saved : 'winter';
  });
  const [hiddenCategories, setHiddenCategories] = useState<Set<string>>(() => {
    // Load hidden categories from localStorage
    const saved = localStorage.getItem('hidden_categories');
    if (saved) {
      // Existing user - use their saved preferences
      return new Set(JSON.parse(saved));
    }
    // New user - hide panels where defaultVisible is false
    const defaultHidden = panels
      .filter(p => !p.defaultVisible)
      .map(p => p.id);
    return new Set(defaultHidden);
  });

  // Check if user has already set up a master password
  useEffect(() => {
    const checkMasterPassword = async () => {
      const isElectron = typeof window !== 'undefined' && 'electronAPI' in window;

      if (isElectron) {
        // In Electron the wrapped .master.key file is the source of truth.
        // Remove any legacy SHA-256 hash that older versions wrote to localStorage —
        // it served no purpose here and was an offline brute-force oracle for the
        // master password.
        localStorage.removeItem('master_password_hash');
        try {
          const result = await (window as any).electronAPI.masterKey.exists();
          setHasMasterPassword(result.exists);
        } catch (err) {
          console.error('Error checking master key:', err);
          setHasMasterPassword(false);
        }
        return;
      }

      // Browser/dev fallback: verification hash lives in localStorage
      setHasMasterPassword(localStorage.getItem('master_password_hash') !== null);
    };

    checkMasterPassword();
  }, []);

  // Get app version from Electron
  useEffect(() => {
    if (typeof window !== 'undefined' && 'electronAPI' in window) {
      const api = (window as any).electronAPI;
      if (api?.updater?.getVersion) {
        api.updater.getVersion().then((result: { version: string }) => {
          setAppVersion(result.version);
        });
      }
    }
  }, []);

  // Listen for Help menu "Life Planning Guide" click
  useEffect(() => {
    if (typeof window !== 'undefined' && 'electronAPI' in window) {
      const api = (window as any).electronAPI;
      if (api?.menu?.onLifePlanningGuide) {
        api.menu.onLifePlanningGuide(() => {
          setActiveModal('ai');
        });
      }
      return () => {
        api?.menu?.removeAllListeners?.();
      };
    }
  }, []);

  const handleSetupComplete = (password: string) => {
    setMasterPassword(password);
    setIsUnlocked(true);
    setHasMasterPassword(true);
  };

  const handleUnlockSuccess = (password: string) => {
    setMasterPassword(password);
    setIsUnlocked(true);
  };

  // Toggle category visibility
  const toggleCategoryVisibility = (categoryId: string) => {
    setHiddenCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(categoryId)) {
        newSet.delete(categoryId);
      } else {
        newSet.add(categoryId);
      }
      // Save to localStorage
      localStorage.setItem('hidden_categories', JSON.stringify([...newSet]));
      return newSet;
    });
  };

  const isCategoryVisible = (categoryId: string) => !hiddenCategories.has(categoryId);

  // Export all data to a file
  const handleExportData = () => {
    try {
      // Get ALL data from localStorage
      const exportData: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          exportData[key] = localStorage.getItem(key) || '';
        }
      }

      // Add metadata
      const exportPackage = {
        exportDate: new Date().toISOString(),
        version: '1.0',
        data: exportData
      };

      // Create downloadable file
      const blob = new Blob([JSON.stringify(exportPackage, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `personal-hub-backup-${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);

      alert('✅ Data exported successfully! Save this file in a safe place.');
    } catch (err) {
      console.error('Export failed:', err);
      alert('❌ Export failed. Check console for details.');
    }
  };

  // Import data from a file
  const handleImportData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      try {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;

        const text = await file.text();
        const importPackage = JSON.parse(text);

        if (!importPackage.data) {
          alert('❌ Invalid backup file format');
          return;
        }

        // Confirm before overwriting
        const confirm = window.confirm(
          '⚠️ This will replace ALL current data with the imported data. Are you sure?\n\n' +
          `Backup from: ${importPackage.exportDate}\n` +
          `Version: ${importPackage.version}`
        );

        if (!confirm) return;

        // Preserve user preferences before clearing
        const hiddenCategoriesBackup = localStorage.getItem('hidden_categories');
        const panelUsageBackup = localStorage.getItem('panel_usage');

        // Clear existing data
        localStorage.clear();

        // Import all data
        Object.entries(importPackage.data).forEach(([key, value]) => {
          localStorage.setItem(key, value as string);
        });

        // Restore user preferences (these should persist across restores)
        if (hiddenCategoriesBackup) {
          localStorage.setItem('hidden_categories', hiddenCategoriesBackup);
        }
        if (panelUsageBackup) {
          localStorage.setItem('panel_usage', panelUsageBackup);
        }

        alert('✅ Data imported successfully! Refreshing app...');
        window.location.reload();
      } catch (err) {
        console.error('Import failed:', err);
        alert('❌ Import failed. Check console for details.');
      }
    };
    input.click();
  };

  // Update counts when modals close
  const handleModalClose = () => {
    // Don't try to parse encrypted data directly - it will give wrong counts
    // Encrypted data needs to be decrypted first, which happens inside each modal
    // For now, just show 0 until we implement proper count tracking
    // TODO: Have each modal report its count when it closes

    setActiveModal(null);
  };

  // Show setup screen if no master password exists
  if (!hasMasterPassword) {
    return <MasterPasswordSetup onSetupComplete={handleSetupComplete} />;
  }

  // Show unlock screen if password exists but not unlocked
  if (!isUnlocked) {
    return <MasterPasswordUnlock onUnlockSuccess={handleUnlockSuccess} />;
  }

  // Use panels from central registry, filtered by search
  const categories = panels.filter(panel => {
    if (!panelSearch.trim()) return true;
    const search = panelSearch.toLowerCase();
    return (
      panel.title.toLowerCase().includes(search) ||
      panel.description.toLowerCase().includes(search) ||
      panel.tags?.some(tag => tag.toLowerCase().includes(search))
    );
  });
  const ActivePanel = activeModal ? panelLoaders[activeModal] : null;
  const activeTheme = SEASONAL_THEMES[themeId];

  const changeTheme = (nextTheme: SeasonalThemeId) => {
    setThemeId(nextTheme);
    localStorage.setItem('seasonal_theme', nextTheme);
  };

  return (
    <StorageProvider masterPassword={masterPassword}>
      <div
        className={`min-h-screen ${activeTheme.appBackground}`}
        style={{
          '--seasonal-panel-backdrop': activeTheme.panelBackdrop,
          '--seasonal-panel-surface': activeTheme.panelSurface,
          '--seasonal-loading-accent': activeTheme.loadingAccent,
        } as React.CSSProperties}
      >
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between mb-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-3 bg-gradient-to-br from-slate-700 to-sky-700 text-white rounded-xl shadow-lg">
                <LayoutDashboard className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-gray-900">My Personal Hub</h1>
                <p className="text-gray-600">
                  Your secure space for life's important information
                  {appVersion && <span className="ml-2 text-gray-400 text-sm">v{appVersion}</span>}
                </p>
              </div>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 xl:w-auto xl:justify-end">
              <label className="flex shrink-0 items-center gap-2 px-3 py-2 bg-white text-gray-700 rounded-lg shadow-md border border-gray-200">
                <Palette className="w-4 h-4 text-gray-500" />
                <span className="sr-only">Seasonal theme</span>
                <select
                  value={themeId}
                  onChange={(e) => changeTheme(e.target.value as SeasonalThemeId)}
                  className="bg-transparent text-sm focus:outline-none"
                  title="Seasonal theme"
                >
                  <option value="winter">Winter</option>
                  <option value="spring">Spring</option>
                  <option value="summer">Summer</option>
                  <option value="autumn">Autumn</option>
                </select>
              </label>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-100'
                }`}
                title="Grid view"
              >
                <Grid3x3 className="w-5 h-5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'list'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-100'
                }`}
                title="List view"
              >
                <List className="w-5 h-5" />
              </button>
              <div className="w-px h-8 bg-gray-300 mx-2"></div>
              <button
                onClick={() => setShowCategorySettings(true)}
                className="flex shrink-0 items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg hover:bg-gray-100 transition-colors shadow-md border border-gray-200 whitespace-nowrap"
                title="Customize which panels are visible"
              >
                <Settings className="w-4 h-4" />
                Panel Settings
              </button>
              <button
                onClick={() => setShowPasswordChange(true)}
                className="flex shrink-0 items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg hover:bg-gray-100 transition-colors shadow-md border border-gray-200 whitespace-nowrap"
                title="Change master password"
              >
                <Lock className="w-4 h-4" />
                Change Password
              </button>
              <button
                onClick={() => setActiveModal('backup')}
                className="flex shrink-0 items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-colors shadow-md whitespace-nowrap"
                title="Backup & Restore your encrypted data"
              >
                <HardDrive className="w-4 h-4" />
                Backup & Restore
              </button>
            </div>
          </div>
        </div>

        {/* Integrity Warning Banner */}
        <IntegrityBanner onOpenBackup={() => setActiveModal('backup')} />

        {/* Panel Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search panels..."
              value={panelSearch}
              onChange={(e) => setPanelSearch(e.target.value)}
              className="w-full pl-12 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 bg-white shadow-sm"
            />
            {panelSearch && (
              <button
                onClick={() => setPanelSearch('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {panelSearch.trim() && (
            <div className="mt-3 text-sm text-gray-600 flex items-center gap-2">
              <span className="text-blue-600">ℹ️</span>
              <span>Searching all panels (including hidden ones)</span>
            </div>
          )}
        </div>

        {/* Categories Grid or List */}
        <CategoriesWithReminders
          categories={categories}
          viewMode={viewMode}
          isCategoryVisible={isCategoryVisible}
          onCategoryClick={(id) => setActiveModal(id as ModalType)}
          searchActive={panelSearch.trim().length > 0}
        />

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          <p>All data is encrypted with AES-256-GCM and stored locally. Nothing is sent to any server.</p>
          <p className="mt-2 text-green-700">Your data is automatically backed up. Open Backup & Restore to manage backups.</p>
        </div>
      </div>

      {ActivePanel && (
        <Suspense fallback={<PanelLoadingOverlay />}>
          <ActivePanel onClose={handleModalClose} />
        </Suspense>
      )}
      {showPasswordChange && (
        <PasswordChangeModal
          onClose={() => setShowPasswordChange(false)}
          currentPassword={masterPassword}
        />
      )}

      {/* Category Settings Modal */}
      {showCategorySettings && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999] p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl max-h-[80vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Settings className="w-6 h-6 text-blue-600" />
                Panel Visibility Settings
              </h2>
              <button
                onClick={() => setShowCategorySettings(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info */}
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800">
                Hide panels you don't need to declutter your dashboard. You can always show them again later.
              </p>
            </div>

            {/* Category List - Grouped (sorted alphabetically within each group) */}
            <div className="space-y-6">
              {getPanelGroups().map(({ group, label, panels: groupPanels }) => (
                <div key={group}>
                  <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
                    {label}
                  </h3>
                  <div className="space-y-2">
                    {[...groupPanels].sort((a, b) => a.title.localeCompare(b.title)).map((panel) => {
                      const Icon = panel.icon;
                      const isVisible = isCategoryVisible(panel.id);

                      return (
                        <button
                          key={panel.id}
                          onClick={() => toggleCategoryVisibility(panel.id)}
                          className={`w-full p-4 rounded-xl border-2 transition-all flex items-center justify-between ${
                            isVisible
                              ? 'border-blue-200 bg-blue-50 hover:bg-blue-100'
                              : 'border-gray-200 bg-gray-50 hover:bg-gray-100 opacity-60'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-lg ${isVisible ? 'bg-blue-100 text-blue-600' : 'bg-gray-200 text-gray-500'}`}>
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="text-left">
                              <div className="flex items-center gap-2">
                                <p className={`font-medium ${isVisible ? 'text-gray-900' : 'text-gray-500'}`}>
                                  {panel.title}
                                </p>
                                {!panel.defaultVisible && (
                                  <span className="text-xs px-1.5 py-0.5 bg-gray-200 text-gray-600 rounded">
                                    Optional
                                  </span>
                                )}
                                {panel.region !== 'global' && (
                                  <span className="text-xs px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded uppercase">
                                    {panel.region}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-gray-500">{panel.description}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {isVisible ? (
                              <>
                                <Eye className="w-5 h-5 text-blue-600" />
                                <span className="text-sm font-medium text-blue-600">Visible</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-5 h-5 text-gray-400" />
                                <span className="text-sm font-medium text-gray-500">Hidden</span>
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowCategorySettings(false)}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto-update notification */}
      <UpdateNotification />
    </div>
    </StorageProvider>
  );
}
