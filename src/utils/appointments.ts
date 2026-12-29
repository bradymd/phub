import { isPastDate, isDueSoon, daysUntilDate } from './dates';

/** Appointments this close (in days, today included) are highlighted. */
export const APPOINTMENT_SOON_DAYS = 7;

interface Dated {
  date?: string;
  time?: string;
}

export interface BookedSummary<T> {
  /** Records dated today or later. */
  count: number;
  /** The earliest booked record (by date, then time; untimed after timed). */
  next: T | null;
  /** The next appointment is within APPOINTMENT_SOON_DAYS. */
  nextIsSoon: boolean;
}

export function summariseBooked<T extends Dated>(records: T[]): BookedSummary<T> {
  const booked = records
    .filter(r => r.date && !isPastDate(r.date))
    .sort((a, b) =>
      a.date!.localeCompare(b.date!) ||
      (a.time ? (b.time ? a.time.localeCompare(b.time) : -1) : (b.time ? 1 : 0))
    );
  const next = booked[0] ?? null;
  return {
    count: booked.length,
    next,
    nextIsSoon: next ? isDueSoon(next.date!, APPOINTMENT_SOON_DAYS) : false,
  };
}

/** e.g. "Tue 6 Jan", or "Tue 6 Jan 2027" when not in the current year; adds time if given. */
export function formatNextAppointment(date: string, time?: string): string {
  const d = new Date(date + 'T00:00:00');
  if (isNaN(d.getTime())) return date;
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  const month = d.toLocaleDateString('en-GB', { month: 'short' });
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${weekday} ${d.getDate()} ${month}${year}${time ? ` ${time}` : ''}`;
}

/** "today", "tomorrow" or "in N days" — used to spell out the 7-day highlight. */
export function relativeDay(date: string): string {
  const days = daysUntilDate(date);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

/** e.g. "next Tue 6 Jan 09:30 (in 3 days)" — the relative part only within 7 days. */
export function describeNext(next: Dated, isSoon: boolean): string {
  const when = formatNextAppointment(next.date!, next.time);
  return `next ${when}${isSoon ? ` (${relativeDay(next.date!)})` : ''}`;
}
