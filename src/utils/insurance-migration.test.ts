import { describe, expect, it } from 'vitest';
import { insuranceProviderToPlan } from './insurance-migration';

describe('insuranceProviderToPlan', () => {
  it('keeps every detail of an insurance provider', () => {
    const doc = { filename: 'policy.pdf', encryptedPath: 'doc_1.pdf.encrypted' } as any;
    const plan = insuranceProviderToPlan({
      id: '42', type: 'insurance', name: 'AXA Health', phone: '0800 123', email: 'help@axa.example',
      policyNumber: 'POL-1', membershipNumber: 'MEM-9', groupNumber: 'G7',
      coverageDetails: 'Outpatient limit £1000', renewalDate: '2027-03-01', notes: 'Via wife\'s employer',
      documents: [doc],
    });
    expect(plan).toMatchObject({
      id: 'provider-42', provider: 'AXA Health', kind: 'Medical insurance', membershipNumber: 'MEM-9',
      phone: '0800 123', website: 'help@axa.example', amount: 0, documents: [doc],
    });
    expect(plan.notes.split('\n')).toEqual([
      'Policy number: POL-1', 'Group number: G7', 'Cover: Outpatient limit £1000',
      'Renewal date: 2027-03-01', "Via wife's employer",
    ]);
  });

  it('uses the policy number when there is no membership number', () => {
    expect(insuranceProviderToPlan({ id: '1', type: 'insurance', name: 'X', policyNumber: 'P1' }).membershipNumber).toBe('P1');
  });
});
