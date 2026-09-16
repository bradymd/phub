export interface DatedMedicalRecord {
  date: string;
}

function parseRecordDate(value: string): number {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  if (!Number.isFinite(date.getTime())) return Number.NaN;
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function sortMedicalRecords<T extends DatedMedicalRecord>(records: T[], now = new Date()): T[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  return [...records].sort((a, b) => {
    const dateA = parseRecordDate(a.date);
    const dateB = parseRecordDate(b.date);
    const validA = Number.isFinite(dateA);
    const validB = Number.isFinite(dateB);
    if (validA !== validB) return validA ? -1 : 1;
    if (!validA) return 0;

    const futureA = dateA >= today.getTime();
    const futureB = dateB >= today.getTime();
    if (futureA !== futureB) return futureA ? -1 : 1;
    return futureA ? dateA - dateB : dateB - dateA;
  });
}
