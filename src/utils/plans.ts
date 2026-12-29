import type { DocumentReference } from '../services/document-service';

/**
 * Plans (dental plans, private GP plans, medical insurance) and spend calculations.
 *
 * A plan is a regular payment (monthly or annual) covering a family member.
 * Plans paid by someone else (paidBy set) are listed but never counted as spend.
 * Payments are assumed to fall on the start date's day each month/year,
 * from the start date until the end date (if the plan was cancelled).
 * Spend only counts what has already happened: visits dated today or
 * earlier and plan payments due today or earlier.
 */

export interface Plan {
  id: string;
  memberName: string;          // who is covered
  provider: string;            // e.g. Denplan, AXA
  kind?: string;               // e.g. "Medical insurance", "Private GP plan"
  membershipNumber?: string;
  amount: number;              // 0 if unknown / not paid by you
  frequency: 'monthly' | 'annual';
  paidBy?: string;             // empty = you; otherwise who pays (not counted as your spend)
  startDate: string;           // YYYY-MM-DD, first payment
  endDate?: string;            // YYYY-MM-DD, no payments after this
  phone?: string;
  website?: string;
  notes?: string;
  documents?: DocumentReference[];
}

/** @deprecated name kept for existing dental code */
export type DentalPlan = Plan;

/** Plan costs count towards your spend only if you pay for them. */
export const paidByYou = (plan: Plan) => !plan.paidBy?.trim();

interface CostedVisit {
  date: string;
  cost?: number;
}

export interface DentalSpend {
  year: number;
  yearVisits: number;
  yearPlans: number;
  allTimeVisits: number;
  allTimePlans: number;
  /** Earliest visit or plan start that counts towards all-time spend. */
  since: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Add months to a YYYY-MM-DD date, clamping to the month's last day (31 Jan + 1 → 28/29 Feb). */
function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const total = (y * 12 + (m - 1)) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12; // 0-based
  const lastDay = new Date(ny, nm + 1, 0).getDate();
  return `${ny}-${pad(nm + 1)}-${pad(Math.min(d, lastDay))}`;
}

/** Payment dates from the start date up to and including `upTo` (and the end date, if set). */
export function planPaymentDates(plan: Plan, upTo: string): string[] {
  if (!plan.startDate || !(plan.amount > 0)) return [];
  const limit = plan.endDate && plan.endDate < upTo ? plan.endDate : upTo;
  const step = plan.frequency === 'annual' ? 12 : 1;
  const dates: string[] = [];
  for (let i = 0; ; i++) {
    const date = addMonths(plan.startDate, i * step);
    if (date > limit) break;
    dates.push(date);
  }
  return dates;
}

/** What a plan costs per year, for display. */
export function planYearlyCost(plan: Plan): number {
  return plan.frequency === 'annual' ? plan.amount : plan.amount * 12;
}

export function isPlanActive(plan: Plan, today: string): boolean {
  return (!plan.startDate || plan.startDate <= today) && (!plan.endDate || plan.endDate >= today);
}

export function summariseSpend(visits: CostedVisit[], plans: Plan[], today: string): DentalSpend {
  const year = Number(today.slice(0, 4));
  const yearStart = `${year}-01-01`;

  const pastVisits = visits.filter(v => v.date && v.date <= today);
  const allTimeVisits = pastVisits.reduce((sum, v) => sum + (v.cost || 0), 0);
  const yearVisits = pastVisits
    .filter(v => v.date >= yearStart)
    .reduce((sum, v) => sum + (v.cost || 0), 0);

  let allTimePlans = 0;
  let yearPlans = 0;
  const starts: string[] = pastVisits.map(v => v.date);
  for (const plan of plans.filter(paidByYou)) {
    const payments = planPaymentDates(plan, today);
    if (payments.length > 0) starts.push(payments[0]);
    allTimePlans += payments.length * plan.amount;
    yearPlans += payments.filter(d => d >= yearStart).length * plan.amount;
  }

  return {
    year,
    yearVisits,
    yearPlans,
    allTimeVisits,
    allTimePlans,
    since: starts.length > 0 ? starts.sort()[0] : null,
  };
}

/** Today as YYYY-MM-DD in local time. */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
