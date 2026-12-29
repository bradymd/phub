import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clearDecryptedTempDirs,
  assertSelectedPath,
  atomicWriteFile,
  rememberSelectedPath,
  safeJoin,
} from './ipc-utils.cjs';

describe('Electron IPC utilities', () => {
  it('keeps joined paths inside the trusted base directory', () => {
    const base = path.join(tmpdir(), 'personal-hub-base');

    expect(safeJoin(base, 'data/file.encrypted.json')).toBe(
      path.join(base, 'data/file.encrypted.json')
    );
    expect(() => safeJoin(base, '../outside')).toThrow(/escapes allowed directory/);
    expect(() => safeJoin(base, '/etc/passwd')).toThrow(/escapes allowed directory/);
  });

  it('grants access only to paths selected in the current session', () => {
    const grants = new Set();
    const selected = path.join(tmpdir(), 'backup.phub');

    rememberSelectedPath(selected, grants);

    expect(assertSelectedPath(selected, grants)).toBe(path.resolve(selected));
    expect(() => assertSelectedPath(path.join(tmpdir(), 'other.phub'), grants)).toThrow(
      /not selected/
    );
  });

  it('writes files through a temporary file and leaves no temp sibling behind', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'phub-atomic-'));
    const target = path.join(dir, 'contacts.encrypted.json');

    await atomicWriteFile(target, 'first', 'utf-8');
    await atomicWriteFile(target, 'second', 'utf-8');

    await expect(readFile(target, 'utf-8')).resolves.toBe('second');
    const files = await readdir(dir);
    expect(files).toEqual(['contacts.encrypted.json']);
  });

  it('writes binary file bytes without text encoding changes', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'phub-binary-'));
    const target = path.join(dir, 'photo.jpg');
    const original = Buffer.from([0, 1, 127, 128, 255]);

    await atomicWriteFile(target, original);

    await expect(readFile(target)).resolves.toEqual(original);
  });

  it('clears decrypted temp copies but leaves encrypted data alone', async () => {
    const hub = await mkdtemp(path.join(tmpdir(), 'personal-hub-temp-'));
    for (const dir of ['temp', '.temp', 'data', 'documents/medical']) {
      await mkdir(path.join(hub, dir), { recursive: true });
    }
    await writeFile(path.join(hub, 'temp', 'Hire Agreement.pdf'), 'plain');
    await writeFile(path.join(hub, '.temp', 'driving.pdf'), 'plain');
    await writeFile(path.join(hub, 'data', 'medical_history.encrypted.json'), 'enc');
    await writeFile(path.join(hub, 'documents/medical', 'doc_1.pdf.encrypted'), 'enc');

    clearDecryptedTempDirs(hub);
    clearDecryptedTempDirs(hub); // safe when already gone

    expect((await readdir(hub)).sort()).toEqual(['data', 'documents']);
    expect(await readdir(path.join(hub, 'data'))).toEqual(['medical_history.encrypted.json']);
    expect(await readdir(path.join(hub, 'documents/medical'))).toEqual(['doc_1.pdf.encrypted']);
  });
});
