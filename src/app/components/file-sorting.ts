export interface SortableStoredFile {
  name: string;
  uploadDate: string;
}

export type FileSortKey = 'date' | 'name';
export type SortDirection = 'asc' | 'desc';

export function sortStoredFiles<T extends SortableStoredFile>(
  files: T[],
  sortBy: FileSortKey,
  direction: SortDirection,
): T[] {
  return [...files].sort((a, b) => {
    if (sortBy === 'name') {
      const comparison = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      return direction === 'asc' ? comparison : -comparison;
    }

    const dateA = new Date(a.uploadDate).getTime();
    const dateB = new Date(b.uploadDate).getTime();
    const validA = Number.isFinite(dateA);
    const validB = Number.isFinite(dateB);

    if (validA !== validB) return validA ? -1 : 1;
    if (!validA) return 0;

    const comparison = dateA - dateB;
    return direction === 'asc' ? comparison : -comparison;
  });
}
