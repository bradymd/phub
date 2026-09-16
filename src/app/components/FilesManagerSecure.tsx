import { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash, FolderPlus, Upload, FileText, Image as ImageIcon, Key, Edit, Search, File, AlertTriangle, HardDrive, ArrowUp, ArrowDown, Download } from 'lucide-react';
import { useDocumentService, useStorage } from '../../contexts/StorageContext';
import { PanelBanner, PanelFrame } from '../../components/ui/PanelParts';
import { PdfJsViewer } from './PdfJsViewer';
import { formatDateTime } from '../../utils/locale';
import { dataUrlToText } from '../../utils/blob';
import { sortStoredFiles } from './file-sorting';
import { migrateLegacyFiles } from './file-migration';
import type { DocumentReference, DocumentService } from '../../services/document-service';

interface StoredFile {
  id: string;
  name: string;
  description: string;
  category: string;
  uploadDate: string;
  size: number;
  fileType: string;
  fileData?: string;
  thumbnail?: string;
  documentRef?: DocumentReference;
}

interface Category {
  id: string;
  name: string;
  color: string;
}

interface FilesManagerSecureProps {
  onClose: () => void;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const STORAGE_WARNING_THRESHOLD = 500 * 1024 * 1024; // 500MB

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'misc', name: 'Misc', color: 'gray' },
  { id: 'receipts', name: 'Receipts', color: 'green' },
  { id: 'photos', name: 'Photos', color: 'purple' },
];

const CATEGORY_COLORS: Record<string, string> = {
  gray: 'bg-gray-100 text-gray-700 border-gray-300',
  green: 'bg-green-100 text-green-700 border-green-300',
  purple: 'bg-purple-100 text-purple-700 border-purple-300',
  blue: 'bg-blue-100 text-blue-700 border-blue-300',
  red: 'bg-red-100 text-red-700 border-red-300',
  yellow: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  pink: 'bg-pink-100 text-pink-700 border-pink-300',
  indigo: 'bg-indigo-100 text-indigo-700 border-indigo-300',
};

export function FilesManagerSecure({ onClose }: FilesManagerSecureProps) {
  const storage = useStorage();
  const documentService = useDocumentService();
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [storedBytes, setStoredBytes] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingFile, setEditingFile] = useState<StoredFile | null>(null);
  const [viewingFile, setViewingFile] = useState<StoredFile | null>(null);
  const [viewingFileData, setViewingFileData] = useState<string | null>(null);
  const [viewingFileText, setViewingFileText] = useState<string | null>(null);
  const [isLoadingViewedFile, setIsLoadingViewedFile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [migrationProgress, setMigrationProgress] = useState<{ completed: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // New file form
  const [newFileName, setNewFileName] = useState('');
  const [newFileDescription, setNewFileDescription] = useState('');
  const [newFileCategory, setNewFileCategory] = useState('misc');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const thumbnailCache = useRef(new Map<string, Promise<string | undefined>>());

  // New category form
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState('blue');

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (showAddForm || editingFile) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [showAddForm, editingFile]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError('');
      const storedFiles = await storage.get<StoredFile>('user_files');
      const filesToMigrate = storedFiles.filter(file => !!file.fileData).length;
      setMigrationProgress(filesToMigrate > 0 ? { completed: 0, total: filesToMigrate } : null);
      const filesData = await migrateLegacyFiles(
        storedFiles,
        (file, stableId) => documentService.saveDocument('files', file.name, file.fileData!, file.uploadDate, stableId),
        async (file, ref) => {
          const restoredData = await documentService.loadDocument('files', ref);
          if (restoredData !== file.fileData) throw new Error(`Verification failed for ${file.name}`);
        },
        migratedFiles => storage.save('user_files', migratedFiles),
        (completed, total) => setMigrationProgress({ completed, total }),
      );
      setMigrationProgress(null);
      setFiles(filesData);
      try {
        setStoredBytes(await documentService.getCategoryStorageBytes('files'));
      } catch (err) {
        setStoredBytes(null);
        console.warn('Could not determine My Files disk usage:', err);
      }

      // Load categories
      const categoriesData = await storage.get<Category>('file_categories');
      if (categoriesData.length > 0) {
        setCategories(categoriesData);
      } else {
        // Save default categories
        for (const cat of DEFAULT_CATEGORIES) {
          await storage.add('file_categories', cat);
        }
      }
    } catch (err) {
      setMigrationProgress(null);
      setError(`Failed to load files: ${err instanceof Error ? err.message : 'Unknown error'}`);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const getTotalStorage = (): number => {
    return files.reduce((total, file) => total + file.size, 0);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const addFile = async () => {
    if (!selectedFile) {
      setError('Please select a file');
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError(`File too large. Maximum size is ${formatFileSize(MAX_FILE_SIZE)}`);
      return;
    }

    try {
      setError('');
      setNotice('');
      setIsLoading(true);

      const fileData = await readFileAsBase64(selectedFile);
      const uploadDate = new Date().toISOString();
      const documentRef = await documentService.saveDocument('files', selectedFile.name, fileData, uploadDate);

      const newFile: StoredFile = {
        id: Date.now().toString(),
        name: newFileName || selectedFile.name,
        description: newFileDescription,
        category: newFileCategory,
        uploadDate,
        size: selectedFile.size,
        fileType: selectedFile.type,
        documentRef
      };

      try {
        await storage.add('user_files', newFile);
      } catch (err) {
        await documentService.deleteDocument('files', documentRef);
        throw err;
      }
      await loadData();

      // Reset form
      setNewFileName('');
      setNewFileDescription('');
      setSelectedFile(null);
      setShowAddForm(false);
    } catch (err) {
      setError('Failed to add file');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const updateFile = async () => {
    if (!editingFile) return;

    try {
      setError('');
      await storage.update('user_files', editingFile.id, editingFile);
      await loadData();
      setEditingFile(null);
      setShowEditForm(false);
    } catch (err) {
      setError('Failed to update file');
      console.error(err);
    }
  };

  const deleteFile = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this file?')) return;

    try {
      setError('');
      const file = files.find(item => item.id === id);
      await storage.delete('user_files', id);
      setFiles(current => current.filter(item => item.id !== id));
      if (file?.documentRef) {
        try {
          await documentService.deleteDocument('files', file.documentRef);
        } catch (err) {
          console.error('Failed to remove encrypted file after deleting its metadata:', err);
          await loadData();
          setError('The file was removed from My Files, but its encrypted copy could not be deleted. Check Data Integrity in Backup & Restore.');
          return;
        }
      }
      await loadData();
    } catch (err) {
      setError('Failed to delete file');
      console.error(err);
    }
  };

  const openFile = async (file: StoredFile) => {
    setViewingFile(file);
    setViewingFileData(null);
    setViewingFileText(null);
    const isText = file.fileType === 'text/plain' || /\.txt$/i.test(file.name);
    const isPreviewable = file.fileType.startsWith('image/') || file.fileType === 'application/pdf' || isText;
    if (!isPreviewable) {
      setIsLoadingViewedFile(false);
      return;
    }

    setIsLoadingViewedFile(true);
    try {
      const data = file.documentRef
        ? await documentService.loadDocument('files', file.documentRef)
        : file.fileData;
      if (!data) throw new Error('This file has no stored content');
      setViewingFileData(data);
      if (isText) setViewingFileText(dataUrlToText(data));
    } catch (err) {
      setError(`Could not open ${file.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
      setViewingFile(null);
      setViewingFileText(null);
    } finally {
      setIsLoadingViewedFile(false);
    }
  };

  const downloadFile = async (file: StoredFile) => {
    try {
      setError('');
      setNotice('');
      const dataUrl = file.documentRef
        ? await documentService.loadDocument('files', file.documentRef)
        : file.fileData;
      if (!dataUrl) throw new Error('This file has no stored content');

      const [header, base64] = dataUrl.split(',', 2);
      if (!base64) throw new Error('The stored file has an invalid data format');
      const mimeType = header.match(/^data:([^;]+)/)?.[1] || file.fileType || 'application/octet-stream';
      const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
      const downloadName = file.name.replace(/[\\/]/g, '_') || 'download';
      const downloadInBrowser = () => {
        const blob = new Blob([bytes], { type: mimeType });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = downloadName;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      };

      if (window.electronAPI?.dialog.save && window.electronAPI.fs.writeSelectedBinaryFile) {
        const extension = downloadName.includes('.') ? downloadName.split('.').pop() : undefined;
        const dialogResult = await window.electronAPI.dialog.save({
          defaultPath: downloadName,
          filters: extension ? [{ name: `${extension.toUpperCase()} file`, extensions: [extension] }] : undefined,
        });
        if (!dialogResult.filePath) {
          if (dialogResult.error) throw new Error(dialogResult.error);
          return;
        }
        try {
          const result = await window.electronAPI.fs.writeSelectedBinaryFile(dialogResult.filePath, bytes);
          if (!result.success) throw new Error(result.error || 'Failed to save file');
        } catch (err) {
          if (String(err).includes('No handler registered')) {
            throw new Error('Please close and restart PersonalHub to finish downloading this file');
          }
          throw err;
        }
      } else {
        downloadInBrowser();
      }
      setNotice(`Downloaded ${file.name}`);
    } catch (err) {
      setError(`Could not download ${file.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const addCategory = async () => {
    if (!newCategoryName.trim()) {
      setError('Please enter a category name');
      return;
    }

    try {
      setError('');
      const newCat: Category = {
        id: newCategoryName.toLowerCase().replace(/\s+/g, '-'),
        name: newCategoryName,
        color: newCategoryColor
      };

      await storage.add('file_categories', newCat);
      setCategories([...categories, newCat]);
      setNewCategoryName('');
      setShowAddCategory(false);
    } catch (err) {
      setError('Failed to add category');
      console.error(err);
    }
  };

  const deleteCategory = async (catId: string) => {
    // Check if category has files
    const filesInCategory = files.filter(f => f.category === catId);
    if (filesInCategory.length > 0) {
      setError(`Cannot delete category with ${filesInCategory.length} files. Move or delete files first.`);
      return;
    }

    if (!window.confirm('Are you sure you want to delete this category?')) return;

    try {
      setError('');
      await storage.delete('file_categories', catId);
      setCategories(categories.filter(c => c.id !== catId));
      if (selectedCategory === catId) {
        setSelectedCategory(null);
      }
    } catch (err) {
      setError('Failed to delete category');
      console.error(err);
    }
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) {
      return <div className="p-2 rounded-lg bg-purple-100"><ImageIcon className="w-6 h-6 text-purple-700" /></div>;
    }
    if (fileType === 'application/pdf') {
      return <div className="p-2 rounded-lg bg-red-100"><FileText className="w-6 h-6 text-red-700" /></div>;
    }
    if (fileType.startsWith('text/') || ['application/json', 'application/xml'].includes(fileType)) {
      return <div className="p-2 rounded-lg bg-blue-100"><FileText className="w-6 h-6 text-blue-700" /></div>;
    }
    return <div className="p-2 rounded-lg bg-slate-200"><File className="w-6 h-6 text-slate-700" /></div>;
  };

  const formatUploadDate = (uploadDate: string): string => {
    const parsedDate = new Date(uploadDate);
    return Number.isNaN(parsedDate.getTime()) ? uploadDate : formatDateTime(parsedDate);
  };

  const getFileCardTone = (fileType: string): string => {
    if (fileType.startsWith('image/')) return 'bg-gradient-to-br from-purple-200 to-purple-50 border-purple-300';
    if (fileType === 'application/pdf') return 'bg-gradient-to-br from-red-200 to-red-50 border-red-300';
    if (fileType.startsWith('text/') || ['application/json', 'application/xml'].includes(fileType)) {
      return 'bg-gradient-to-br from-blue-200 to-blue-50 border-blue-300';
    }
    return 'bg-gradient-to-br from-slate-200 to-slate-50 border-slate-300';
  };

  const matchingFiles = files.filter(file => {
    const matchesCategory = !selectedCategory || file.category === selectedCategory;
    const matchesSearch = !searchQuery ||
      file.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      file.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });
  const filteredFiles = sortStoredFiles(matchingFiles, sortBy, sortDirection);

  const totalStorage = getTotalStorage();
  const measuredStorage = storedBytes ?? totalStorage;
  const storageWarning = measuredStorage > STORAGE_WARNING_THRESHOLD;

  if (isLoading && files.length === 0) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-2xl p-8 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600">
            {migrationProgress
              ? `Moving your files to secure storage... ${migrationProgress.completed} of ${migrationProgress.total}`
              : 'Loading your files...'}
          </p>
        </div>
      </div>
    );
  }

  // File viewer modal
  if (viewingFile) {
    const isText = viewingFile.fileType === 'text/plain' || /\.txt$/i.test(viewingFile.name);
    const isImage = !isText && viewingFile.fileType.startsWith('image/');
    const isPdf = !isText && viewingFile.fileType === 'application/pdf';

    return (
      <div className="fixed inset-0 bg-black/90 flex flex-col z-50">
        <div className="flex items-center justify-between p-4 bg-black/50">
          <div className="text-white">
            <h3 className="font-medium">{viewingFile.name}</h3>
            <p className="text-sm text-gray-400">{viewingFile.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void downloadFile(viewingFile)}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              title="Download original file"
              aria-label={`Download ${viewingFile.name}`}
            >
              <Download className="w-5 h-5 text-white" />
            </button>
            <button
              onClick={() => { setViewingFile(null); setViewingFileData(null); setViewingFileText(null); }}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              title="Close"
            >
              <X className="w-6 h-6 text-white" />
            </button>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
          {isLoadingViewedFile && <p className="text-white">Loading file...</p>}
          {isImage && viewingFileData && (
            <img
              src={viewingFileData}
              alt={viewingFile.name}
              className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
            />
          )}
          {isPdf && viewingFileData && (
            <div className="w-full h-full">
              <PdfJsViewer src={viewingFileData} title={viewingFile.name} />
            </div>
          )}
          {isText && viewingFileText !== null && (
            <pre className="w-full h-full max-w-5xl overflow-auto whitespace-pre-wrap break-words rounded border border-gray-300 bg-white p-5 font-mono text-sm leading-6 text-gray-900">
              {viewingFileText}
            </pre>
          )}
          {!isImage && !isPdf && !isText && (
            <div className="text-center text-white">
              <File className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p>Preview not available for this file type</p>
              <p className="text-sm text-gray-400 mt-2">{viewingFile.fileType}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <PanelFrame>
        {/* Header */}
        <PanelBanner
          title="My Files"
          subtitle="Organize your files in custom categories"
          icon={FolderPlus}
          gradient="from-purple-500 to-purple-700"
          onClose={onClose}
        />

        {/* Storage indicator */}
        <div className="px-6 py-2 border-b border-gray-200 bg-gray-50 flex items-center gap-2 text-sm">
          <HardDrive className={`w-4 h-4 ${storageWarning ? 'text-amber-600' : 'text-gray-500'}`} />
          <span className={storageWarning ? 'text-amber-600' : 'text-gray-500'}>
            {formatFileSize(measuredStorage)} {storedBytes === null ? 'original file sizes' : 'stored on disk'}
          </span>
          {storageWarning && (
            <span className="flex items-center gap-1 text-amber-600">
              <AlertTriangle className="w-4 h-4" />
              Storage getting large
            </span>
          )}
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="mx-6 mt-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-800 text-sm">
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {/* Categories bar */}
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                selectedCategory === null
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              All ({files.length})
            </button>
            {categories.map(cat => {
              const count = files.filter(f => f.category === cat.id).length;
              return (
                <div
                  key={cat.id}
                  className={`flex items-center text-sm font-medium transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-purple-600 text-white rounded-lg'
                      : `${CATEGORY_COLORS[cat.color]} border rounded-lg`
                  }`}
                >
                  <button
                    onClick={() => setSelectedCategory(cat.id)}
                    className="px-3 py-1.5 flex items-center gap-2"
                  >
                    {cat.name} ({count})
                  </button>
                  {count === 0 && selectedCategory !== cat.id && (
                    <button
                      onClick={() => deleteCategory(cat.id)}
                      className="pr-2 hover:text-red-600"
                      title="Delete empty category"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              onClick={() => setShowAddCategory(true)}
              className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Category
            </button>
            <label className="ml-auto flex items-center gap-2 text-sm text-gray-600">
              <span>Sort</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'name')}
                className="px-2 py-1.5 border border-gray-200 rounded-lg bg-white text-gray-700"
                aria-label="Sort files by"
              >
                <option value="date">Date</option>
                <option value="name">Name</option>
              </select>
              <button
                onClick={() => setSortDirection(current => current === 'asc' ? 'desc' : 'asc')}
                className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
                title={sortDirection === 'asc' ? 'Sort descending' : 'Sort ascending'}
                aria-label={sortDirection === 'asc' ? 'Sort descending' : 'Sort ascending'}
              >
                {sortDirection === 'asc' ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
              </button>
            </label>
          </div>

          {/* Add category form */}
          {showAddCategory && (
            <div className="mb-4 p-4 bg-blue-50 rounded-xl border border-blue-200">
              <h3 className="text-sm font-medium text-gray-700 mb-3">New Category</h3>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Category name..."
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
                <select
                  value={newCategoryColor}
                  onChange={(e) => setNewCategoryColor(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  {Object.keys(CATEGORY_COLORS).map(color => (
                    <option key={color} value={color}>{color}</option>
                  ))}
                </select>
                <button
                  onClick={addCategory}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
                >
                  Add
                </button>
                <button
                  onClick={() => setShowAddCategory(false)}
                  className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm hover:bg-gray-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg"
            />
          </div>

          {/* Add file form */}
          {showAddForm ? (
            <div className="mb-6 p-4 bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl border-2 border-purple-200">
              <h3 className="mb-3 font-medium">Upload New File</h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm text-gray-600 mb-1">File (max {formatFileSize(MAX_FILE_SIZE)})</label>
                  <input
                    type="file"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setSelectedFile(file);
                        if (!newFileName) setNewFileName(file.name);
                      }
                    }}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                  />
                  {selectedFile && selectedFile.size > MAX_FILE_SIZE && (
                    <p className="text-red-600 text-sm mt-1">
                      File too large ({formatFileSize(selectedFile.size)})
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Name</label>
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="File name..."
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Description</label>
                  <textarea
                    value={newFileDescription}
                    onChange={(e) => setNewFileDescription(e.target.value)}
                    placeholder="Brief description..."
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                    rows={2}
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Category</label>
                  <select
                    value={newFileCategory}
                    onChange={(e) => setNewFileCategory(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={addFile}
                    disabled={!selectedFile || selectedFile.size > MAX_FILE_SIZE}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Upload File
                  </button>
                  <button
                    onClick={() => {
                      setShowAddForm(false);
                      setSelectedFile(null);
                      setNewFileName('');
                      setNewFileDescription('');
                    }}
                    className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          ) : showEditForm && editingFile ? (
            <div className="mb-6 p-4 bg-gradient-to-br from-green-50 to-blue-50 rounded-xl border-2 border-green-200">
              <h3 className="mb-3 font-medium flex items-center gap-2">
                <Edit className="w-5 h-5 text-green-600" />
                Edit File
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Name</label>
                  <input
                    type="text"
                    value={editingFile.name}
                    onChange={(e) => setEditingFile({ ...editingFile, name: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Description</label>
                  <textarea
                    value={editingFile.description}
                    onChange={(e) => setEditingFile({ ...editingFile, description: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                    rows={2}
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Category</label>
                  <select
                    value={editingFile.category}
                    onChange={(e) => setEditingFile({ ...editingFile, category: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={updateFile}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                    >
                      Save Changes
                    </button>
                    <button
                      onClick={() => {
                        setShowEditForm(false);
                        setEditingFile(null);
                      }}
                      className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                  <button
                    onClick={() => {
                      deleteFile(editingFile.id);
                      setShowEditForm(false);
                      setEditingFile(null);
                    }}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2"
                  >
                    <Trash className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAddForm(true)}
              className="w-full mb-6 p-4 border-2 border-dashed border-gray-300 rounded-xl hover:border-purple-400 hover:bg-purple-50 transition-all flex items-center justify-center gap-2 text-gray-600 hover:text-purple-600"
            >
              <Upload className="w-5 h-5" />
              Upload New File
            </button>
          )}

          {/* Files grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
            {error ? null : filteredFiles.length === 0 ? (
              <div className="col-span-full text-center py-12 text-gray-400">
                <FolderPlus className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>{selectedCategory ? 'No files in this category' : 'No files yet'}</p>
                <p className="text-sm mt-1">Upload files to get started</p>
              </div>
            ) : (
              filteredFiles.map((file) => {
                const category = categories.find(c => c.id === file.category);
                const isImage = file.fileType.startsWith('image/');

                return (
                  <div
                    key={file.id}
                    className={`group relative rounded-lg overflow-hidden aspect-[4/3] border shadow-sm cursor-pointer hover:-translate-y-0.5 hover:shadow-md hover:ring-2 hover:ring-purple-400 focus-within:ring-2 focus-within:ring-purple-500 transition-all ${getFileCardTone(file.fileType)}`}
                    onClick={() => openFile(file)}
                  >
                    {/* Thumbnail or icon */}
                    <FileThumbnail
                      file={file}
                      documentService={documentService}
                      cache={thumbnailCache.current}
                      fallback={getFileIcon(file.fileType)}
                      onThumbnailReady={documentRef => {
                        const updatedFile = { ...file, documentRef };
                        setFiles(current => current.map(item => item.id === file.id ? updatedFile : item));
                        void storage.update('user_files', file.id, updatedFile).catch(error => {
                          console.warn(`Could not save PDF preview reference for ${file.name}:`, error);
                        });
                      }}
                    />

                    {/* Persistent file caption */}
                    <div className="absolute bottom-0 left-0 right-0 p-2 bg-white/90 border-t border-gray-200 transition-opacity group-hover:opacity-0">
                      <p className="text-gray-800 text-xs font-medium truncate" title={file.name}>{file.name}</p>
                      <p className="text-gray-500 text-[11px] truncate" title={`${formatFileSize(file.size)} • ${formatUploadDate(file.uploadDate)}`}>
                        {formatFileSize(file.size)} • {formatUploadDate(file.uploadDate)}
                      </p>
                    </div>

                    {/* Overlay */}
                    <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="absolute bottom-0 left-0 right-0 p-2">
                        <p className="text-white text-sm font-medium truncate">{file.name}</p>
                        {file.description && (
                          <p className="text-white/80 text-xs truncate">{file.description}</p>
                        )}
                        <div className="flex items-center gap-2 mt-1">
                          {category && (
                            <span className={`text-xs px-2 py-0.5 rounded ${CATEGORY_COLORS[category.color]}`}>
                              {category.name}
                            </span>
                          )}
                          <span className="text-white/60 text-xs">{formatFileSize(file.size)}</span>
                        </div>
                      </div>
                      <div className="absolute top-1 right-1 flex gap-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); setEditingFile(file); setShowEditForm(true); }}
                          className="p-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); void downloadFile(file); }}
                          className="p-1.5 bg-gray-700 text-white rounded-md hover:bg-gray-800 transition-colors"
                          title="Download original file"
                          aria-label={`Download ${file.name}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteFile(file.id); }}
                          className="p-1.5 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
                        >
                          <Trash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Category badge (always visible) */}
                    {category && (
                      <div className="absolute top-2 left-2">
                        <span className={`text-xs px-2 py-0.5 rounded ${CATEGORY_COLORS[category.color]}`}>
                          {category.name}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
    </PanelFrame>
  );
}

interface FileThumbnailProps {
  file: StoredFile;
  documentService: DocumentService;
  cache: Map<string, Promise<string | undefined>>;
  fallback: React.ReactNode;
  onThumbnailReady: (documentRef: DocumentReference) => void;
}

function FileThumbnail({ file, documentService, cache, fallback, onThumbnailReady }: FileThumbnailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [thumbnail, setThumbnail] = useState<string | undefined>(file.thumbnail);

  useEffect(() => {
    setThumbnail(file.thumbnail);
    if (file.thumbnail) return;
    if (!file.documentRef?.thumbnailPath && file.documentRef?.mimeType !== 'application/pdf') return;

    let active = true;
    const loadThumbnail = async () => {
      let thumbnailPath = file.documentRef?.thumbnailPath;
      if (!thumbnailPath && file.documentRef?.mimeType === 'application/pdf') {
        try {
          const updatedRef = await documentService.regenerateThumbnail('files', file.documentRef);
          thumbnailPath = updatedRef.thumbnailPath;
          onThumbnailReady(updatedRef);
        } catch (error) {
          console.warn(`Could not create PDF preview for ${file.name}:`, error);
        }
      }
      if (!thumbnailPath) return;
      let request = cache.get(file.id);
      if (!request) {
        request = documentService.loadThumbnail('files', thumbnailPath);
        cache.set(file.id, request);
        if (cache.size > 100) {
          const oldestId = cache.keys().next().value;
          if (oldestId && oldestId !== file.id) cache.delete(oldestId);
        }
      }
      void request.then(value => {
        if (active) setThumbnail(value);
      });
    };

    const target = containerRef.current;
    if (!target || !('IntersectionObserver' in window)) {
      loadThumbnail();
      return () => { active = false; };
    }

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        loadThumbnail();
      }
    }, { rootMargin: '200px' });
    observer.observe(target);

    return () => {
      active = false;
      observer.disconnect();
    };
  }, [cache, documentService, file.documentRef, file.id, file.thumbnail, onThumbnailReady]);

  return (
    <div ref={containerRef} className="w-full h-full flex items-center justify-center bg-white/50">
      {thumbnail ? (
        <img src={thumbnail} alt={file.name} loading="lazy" className="w-full h-full object-cover" />
      ) : fallback}
    </div>
  );
}
