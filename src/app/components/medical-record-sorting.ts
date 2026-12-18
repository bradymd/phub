export interface DatedMedicalRecord {
  date: string;
  time?: string;
}

function parseRecordDate(value: string): number {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  if (!Number.isFinite(date.getTime())) return Number.NaN;
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Minutes since midnight for "HH:MM", or null when no usable time is recorded. */
function parseRecordTime(value?: string): number | null {
  const match = value?.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Upcoming appointments first (soonest at top), then past records (most recent first).
 * Same-day records are ordered by time in the same direction; records without a time
 * go after timed records on that day.
 */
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
    if (dateA !== dateB) return futureA ? dateA - dateB : dateB - dateA;

    const timeA = parseRecordTime(a.time);
    const timeB = parseRecordTime(b.time);
    if (timeA === null || timeB === null) {
      if (timeA === timeB) return 0;
      return timeA === null ? 1 : -1;
    }
    return futureA ? timeA - timeB : timeB - timeA;
  });
}
