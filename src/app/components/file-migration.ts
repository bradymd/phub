import type { DocumentReference } from '../../services/document-service';

export interface LegacyFileRecord {
  id: string;
  name: string;
  uploadDate: string;
  fileData?: string;
  thumbnail?: string;
  documentRef?: DocumentReference;
}

async function migrationDocumentId(fileId: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fileId));
  const encodedId = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return `legacy_file_${encodedId}`;
}

export async function migrateLegacyFiles<T extends LegacyFileRecord>(
  files: T[],
  saveDocument: (file: T, stableId: string) => Promise<DocumentReference>,
  verifyDocument: (file: T, ref: DocumentReference) => Promise<void>,
  saveMetadata: (files: T[]) => Promise<void>,
  onProgress?: (completed: number, total: number) => void,
): Promise<T[]> {
  const total = files.filter(file => !!file.fileData).length;
  let completed = 0;
  let changed = false;
  const migrated: T[] = [];

  for (const file of files) {
    if (!file.fileData) {
      migrated.push(file);
      continue;
    }

    const documentRef = file.documentRef || await saveDocument(file, await migrationDocumentId(file.id));
    await verifyDocument(file, documentRef);
    const { fileData: _fileData, thumbnail: _thumbnail, ...metadata } = file;
    migrated.push({ ...metadata, documentRef } as T);
    changed = true;
    onProgress?.(++completed, total);
  }

  if (changed) await saveMetadata(migrated);
  return migrated;
}
