import { describe, expect, it } from 'vitest';
import { DentalPlan, planPaymentDates, planYearlyCost, summariseSpend } from './plans';

const plan = (p: Partial<DentalPlan>): DentalPlan => ({
  id: 'p', memberName: 'A', provider: 'Denplan', amount: 20, frequency: 'monthly', startDate: '2026-01-15', ...p,
});

describe('plans', () => {
  it('lists monthly payments up to today', () => {
    expect(planPaymentDates(plan({}), '2026-04-14')).toEqual(['2026-01-15', '2026-02-15', '2026-03-15']);
  });

  it('clamps to the end of short months', () => {
    expect(planPaymentDates(plan({ startDate: '2026-01-31' }), '2026-03-31'))
      .toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
  });

  it('stops at the end date', () => {
    expect(planPaymentDates(plan({ endDate: '2026-02-20' }), '2026-12-31')).toEqual(['2026-01-15', '2026-02-15']);
  });

  it('lists annual payments on each anniversary', () => {
    expect(planPaymentDates(plan({ frequency: 'annual', amount: 240, startDate: '2024-06-01' }), '2026-12-29'))
      .toEqual(['2024-06-01', '2025-06-01', '2026-06-01']);
  });

  it('gives the yearly cost', () => {
    expect(planYearlyCost(plan({ amount: 20 }))).toBe(240);
    expect(planYearlyCost(plan({ frequency: 'annual', amount: 250 }))).toBe(250);
  });

  it('summarises this year and all time, ignoring future visits and payments', () => {
    const visits = [
      { date: '2025-05-01', cost: 60 },
      { date: '2026-03-01', cost: 45 },
      { date: '2027-01-10', cost: 80 }, // booked, not spent yet
    ];
    const plans = [
      plan({ startDate: '2025-11-15', amount: 20 }),                       // Nov, Dec 2025 + Jan-Dec 2026
      plan({ id: 'q', frequency: 'annual', amount: 100, startDate: '2026-07-01' }),
    ];
    expect(summariseSpend(visits, plans, '2026-12-29')).toEqual({
      year: 2026,
      yearVisits: 45,
      yearPlans: 12 * 20 + 100,
      allTimeVisits: 105,
      allTimePlans: 14 * 20 + 100,
      since: '2025-05-01',
    });
  });

  it('lists but never counts plans someone else pays for', () => {
    const wifes = plan({ id: 'w', provider: 'AXA', amount: 90, paidBy: 'Wife', startDate: '2026-01-01' });
    const mine = plan({ id: 'm', amount: 20, startDate: '2026-12-01' });
    const s = summariseSpend([], [wifes, mine], '2026-12-29');
    expect(s.yearPlans).toBe(20);
    expect(s.since).toBe('2026-12-01');
  });
});
