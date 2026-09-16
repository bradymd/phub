import { describe, expect, it } from 'vitest';
import { sortStoredFiles } from './file-sorting';

const files = [
  { id: 'b', name: 'beta.txt', uploadDate: '2025-02-01T10:00:00.000Z' },
  { id: 'legacy', name: 'Legacy.pdf', uploadDate: 'yesterday afternoon' },
  { id: 'a', name: 'Alpha.pdf', uploadDate: '2025-01-01T10:00:00.000Z' },
];

describe('sortStoredFiles', () => {
  it('sorts names alphabetically in either direction without mutating the input', () => {
    expect(sortStoredFiles(files, 'name', 'asc').map(file => file.id)).toEqual(['a', 'b', 'legacy']);
    expect(sortStoredFiles(files, 'name', 'desc').map(file => file.id)).toEqual(['legacy', 'b', 'a']);
    expect(files.map(file => file.id)).toEqual(['b', 'legacy', 'a']);
  });

  it('sorts valid dates in either direction and keeps invalid legacy dates last', () => {
    expect(sortStoredFiles(files, 'date', 'asc').map(file => file.id)).toEqual(['a', 'b', 'legacy']);
    expect(sortStoredFiles(files, 'date', 'desc').map(file => file.id)).toEqual(['b', 'a', 'legacy']);
  });

  it('parses legacy localized date-only values using the system date order', () => {
    const legacyFiles = [
      { id: 'later', name: 'Later', uploadDate: '15/02/2024' },
      { id: 'earlier', name: 'Earlier', uploadDate: '03/11/2023' },
      { id: 'middle', name: 'Middle', uploadDate: '09/01/2024' },
    ];

    expect(sortStoredFiles(legacyFiles, 'date', 'asc', 'en-GB').map(file => file.id)).toEqual([
      'earlier', 'middle', 'later',
    ]);
    expect(sortStoredFiles(legacyFiles, 'date', 'desc', 'en-GB').map(file => file.id)).toEqual([
      'later', 'middle', 'earlier',
    ]);
  });
});
