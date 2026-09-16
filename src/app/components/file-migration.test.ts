import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { migrateLegacyFiles } from './file-migration';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
});

const legacyFile = {
  id: 'file-1',
  name: 'receipt.pdf',
  uploadDate: '2024-03-12T10:00:00.000Z',
  fileData: 'data:application/pdf;base64,Zm9v',
  thumbnail: 'data:image/jpeg;base64,YmFy',
  size: 3,
};

function documentRef(id: string) {
  return {
    id,
    filename: 'receipt.pdf',
    mimeType: 'application/pdf',
    uploadDate: legacyFile.uploadDate,
    encryptedPath: `${id}.pdf.encrypted`,
    size: 3,
  };
}

describe('migrateLegacyFiles', () => {
  it('writes file contents first, then replaces embedded data with a document reference', async () => {
    const events: string[] = [];
    const saveDocument = vi.fn(async (_file, stableId: string) => {
      events.push('document');
      return documentRef(stableId);
    });
    const verifyDocument = vi.fn(async () => { events.push('verify'); });
    const saveMetadata = vi.fn(async () => { events.push('metadata'); });
    const progress: Array<[number, number]> = [];

    const result = await migrateLegacyFiles(
      [legacyFile], saveDocument, verifyDocument, saveMetadata,
      (completed, total) => progress.push([completed, total]),
    );

    expect(events).toEqual(['document', 'verify', 'metadata']);
    expect(saveDocument.mock.calls[0][1]).toMatch(/^legacy_file_[0-9a-f]+$/);
    expect(result[0]).not.toHaveProperty('fileData');
    expect(result[0]).not.toHaveProperty('thumbnail');
    expect(result[0].documentRef?.filename).toBe('receipt.pdf');
    expect(saveMetadata).toHaveBeenCalledWith(result);
    expect(progress).toEqual([[1, 1]]);
  });

  it('keeps the original metadata untouched if writing a document fails', async () => {
    const saveMetadata = vi.fn();

    await expect(migrateLegacyFiles(
      [legacyFile],
      async () => { throw new Error('disk full'); },
      vi.fn(),
      saveMetadata,
    )).rejects.toThrow('disk full');

    expect(saveMetadata).not.toHaveBeenCalled();
    expect(legacyFile.fileData).toBe('data:application/pdf;base64,Zm9v');
  });

  it('reuses a stable document id when retrying after a metadata write failure', async () => {
    const saveDocument = vi.fn(async (_file, stableId: string) => documentRef(stableId));
    const verifyDocument = vi.fn();
    const saveMetadata = vi.fn()
      .mockRejectedValueOnce(new Error('metadata write failed'))
      .mockResolvedValueOnce(undefined);

    await expect(migrateLegacyFiles([legacyFile], saveDocument, verifyDocument, saveMetadata)).rejects.toThrow('metadata write failed');
    const migrated = await migrateLegacyFiles([legacyFile], saveDocument, verifyDocument, saveMetadata);

    expect(saveDocument.mock.calls[0][1]).toBe(saveDocument.mock.calls[1][1]);
    expect(migrated[0].documentRef?.encryptedPath).toBe(`${saveDocument.mock.calls[1][1]}.pdf.encrypted`);
  });

  it('does not rewrite metadata when there are no embedded files', async () => {
    const saveMetadata = vi.fn();
    const files = [{ ...legacyFile, fileData: undefined, thumbnail: undefined, documentRef: documentRef('existing') }];

    await expect(migrateLegacyFiles(files, vi.fn(), vi.fn(), saveMetadata)).resolves.toEqual(files);
    expect(saveMetadata).not.toHaveBeenCalled();
  });

  it('does not remove embedded data when the new encrypted copy fails verification', async () => {
    const saveMetadata = vi.fn();

    await expect(migrateLegacyFiles(
      [legacyFile],
      async (_file, stableId) => documentRef(stableId),
      async () => { throw new Error('verification failed'); },
      saveMetadata,
    )).rejects.toThrow('verification failed');

    expect(saveMetadata).not.toHaveBeenCalled();
    expect(legacyFile.fileData).toBe('data:application/pdf;base64,Zm9v');
  });
});
