import type { DocumentReference } from '../services/document-service';
import type { Plan } from './plans';

/** The fields of a Health "insurance" provider that carry over to a plan. */
export interface InsuranceProvider {
  id: string;
  type: string;
  name: string;
  role?: string;
  practiceName?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  policyNumber?: string;
  membershipNumber?: string;
  groupNumber?: string;
  coverageDetails?: string;
  renewalDate?: string;
  notes?: string;
  documents?: DocumentReference[];
}

/** Stable id so re-running the move never creates a duplicate plan. */
export const planIdForProvider = (providerId: string) => `provider-${providerId}`;

/**
 * Convert a Health insurance provider into a plan, keeping every detail.
 * Cost, dates and who is covered weren't recorded for providers, so they're left blank.
 */
export function insuranceProviderToPlan(p: InsuranceProvider): Plan {
  const number = p.membershipNumber || p.policyNumber || '';
  const extra: string[] = [];
  if (p.policyNumber && p.membershipNumber && p.policyNumber !== p.membershipNumber) extra.push(`Policy number: ${p.policyNumber}`);
  if (p.groupNumber) extra.push(`Group number: ${p.groupNumber}`);
  if (p.role) extra.push(`Role: ${p.role}`);
  if (p.practiceName) extra.push(`Organisation: ${p.practiceName}`);
  if (p.address) extra.push(`Address: ${p.address}`);
  if (p.email && p.website) extra.push(`Email: ${p.email}`);
  if (p.coverageDetails) extra.push(`Cover: ${p.coverageDetails}`);
  if (p.renewalDate) extra.push(`Renewal date: ${p.renewalDate}`);
  if (p.notes) extra.push(p.notes);

  return {
    id: planIdForProvider(p.id),
    memberName: '',
    provider: p.name,
    kind: 'Medical insurance',
    membershipNumber: number,
    amount: 0,
    frequency: 'monthly',
    paidBy: '',
    startDate: '',
    endDate: '',
    phone: p.phone || '',
    website: p.website || p.email || '',
    notes: extra.join('\n'),
    documents: p.documents || [],
  };
}
