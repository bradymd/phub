import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeNext, formatNextAppointment, relativeDay, summariseBooked } from './appointments';

describe('summariseBooked', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('counts records dated today or later and picks the earliest', () => {
    const s = summariseBooked([
      { date: '2026-12-01', id: 'past' },
      { date: '2027-03-10', id: 'march' },
      { date: '2027-01-04', time: '14:00', id: 'jan-pm' },
      { date: '2027-01-04', time: '09:30', id: 'jan-am' },
      { date: '2026-12-29', id: 'today-untimed' },
      { date: '2026-12-29', time: '16:00', id: 'today-timed' },
    ]);
    expect(s.count).toBe(5);
    expect(s.next?.id).toBe('today-timed');
    expect(s.nextIsSoon).toBe(true);
  });

  it('is not soon when the next appointment is more than 7 days away', () => {
    expect(summariseBooked([{ date: '2027-01-05' }]).nextIsSoon).toBe(true);  // 7 days
    expect(summariseBooked([{ date: '2027-01-06' }]).nextIsSoon).toBe(false); // 8 days
  });

  it('handles no booked appointments', () => {
    expect(summariseBooked([{ date: '2026-01-01' }, {}])).toEqual({ count: 0, next: null, nextIsSoon: false });
  });

  it('formats the next appointment date', () => {
    expect(formatNextAppointment('2026-12-31')).toBe('Thu 31 Dec');
    expect(formatNextAppointment('2027-01-06', '09:30')).toBe('Wed 6 Jan 2027 09:30');
  });

  it('spells out the 7-day highlight', () => {
    expect(relativeDay('2026-12-29')).toBe('today');
    expect(relativeDay('2026-12-30')).toBe('tomorrow');
    expect(relativeDay('2027-01-02')).toBe('in 4 days');
    expect(describeNext({ date: '2027-01-02', time: '09:30' }, true)).toBe('next Sat 2 Jan 2027 09:30 (in 4 days)');
    expect(describeNext({ date: '2027-03-10' }, false)).toBe('next Wed 10 Mar 2027');
  });
});
