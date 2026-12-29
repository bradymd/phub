import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeDue } from './DetailParts';

describe('describeDue', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-29T10:00:00')); });
  afterEach(() => vi.useRealTimers());

  it('describes each state in words', () => {
    expect(describeDue(undefined)).toEqual({ state: 'none', text: 'Not set' });
    expect(describeDue('2026-12-26')).toEqual({ state: 'overdue', text: 'Expired 3 days ago' });
    expect(describeDue('2026-12-28')).toEqual({ state: 'overdue', text: 'Expired yesterday' });
    expect(describeDue('2026-12-28', 'overdue')).toEqual({ state: 'overdue', text: 'Overdue by 1 day' });
    expect(describeDue('2026-12-19', 'overdue')).toEqual({ state: 'overdue', text: 'Overdue by 10 days' });
    expect(describeDue('2026-12-29')).toEqual({ state: 'soon', text: 'Due today' });
    expect(describeDue('2026-12-30')).toEqual({ state: 'soon', text: 'Due tomorrow' });
    expect(describeDue('2027-01-28')).toEqual({ state: 'soon', text: 'Due in 30 days' });
    expect(describeDue('2027-01-29')).toEqual({ state: 'ok', text: 'In 31 days' });
  });
});
