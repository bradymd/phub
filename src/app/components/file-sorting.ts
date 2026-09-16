export interface SortableStoredFile {
  name: string;
  uploadDate: string;
}

export type FileSortKey = 'date' | 'name';
export type SortDirection = 'asc' | 'desc';

function parseStoredDate(value: string, locale: string): number {
  const parts = value.trim().split(/[/.\-]/).map(part => part.trim());
  if (parts.length === 3 && parts.every(part => /^\d+$/.test(part))) {
    const sampleParts = new Intl.DateTimeFormat(locale).formatToParts(new Date(2001, 10, 22));
    const order = sampleParts
      .filter(part => part.type === 'day' || part.type === 'month' || part.type === 'year')
      .map(part => part.type);
    if (order.length === 3) {
      const values = Object.fromEntries(order.map((part, index) => [part, Number(parts[index])])) as Record<string, number>;
      let year = values.year;
      if (year < 100) year += year >= 50 ? 1900 : 2000;

      const date = new Date(Date.UTC(year, values.month - 1, values.day));
      if (date.getUTCFullYear() === year && date.getUTCMonth() === values.month - 1 && date.getUTCDate() === values.day) {
        return date.getTime();
      }
    }
  }

  return new Date(value).getTime();
}

export function sortStoredFiles<T extends SortableStoredFile>(
  files: T[],
  sortBy: FileSortKey,
  direction: SortDirection,
  locale = Intl.DateTimeFormat().resolvedOptions().locale,
): T[] {
  return [...files].sort((a, b) => {
    if (sortBy === 'name') {
      const comparison = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      return direction === 'asc' ? comparison : -comparison;
    }

    const dateA = parseStoredDate(a.uploadDate, locale);
    const dateB = parseStoredDate(b.uploadDate, locale);
    const validA = Number.isFinite(dateA);
    const validB = Number.isFinite(dateB);

    if (validA !== validB) return validA ? -1 : 1;
    if (!validA) return 0;

    const comparison = dateA - dateB;
    return direction === 'asc' ? comparison : -comparison;
  });
}
