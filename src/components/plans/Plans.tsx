import { useRef, useState } from 'react';
import { X, Plus, Edit2, Trash, CreditCard, FileText, Upload } from 'lucide-react';
import { useDocumentService } from '../../contexts/StorageContext';
import { DocumentCategory, DocumentReference } from '../../services/document-service';
import { formatDateUK } from '../../utils/dates';
import { Plan, isPlanActive, paidByYou, planYearlyCost, todayISO } from '../../utils/plans';

/**
 * Shared UI for plans (dental plans, private GP plans, medical insurance):
 * an always-visible section listing them, and a dialog to add/edit one.
 */

type Accent = 'teal' | 'rose';

const ACCENTS: Record<Accent, { icon: string; button: string; border: string; ring: string }> = {
  teal: { icon: 'text-teal-600', button: 'bg-teal-600 hover:bg-teal-700', border: 'border-teal-100', ring: 'focus:ring-teal-500 focus:border-teal-500' },
  rose: { icon: 'text-rose-600', button: 'bg-rose-600 hover:bg-rose-700', border: 'border-rose-100', ring: 'focus:ring-rose-500 focus:border-rose-500' },
};

const formatGBP = (amount: number) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(amount);

function describeCost(plan: Plan): string {
  if (!(plan.amount > 0)) return paidByYou(plan) ? 'no cost entered' : `paid by ${plan.paidBy}`;
  const cost = plan.frequency === 'annual'
    ? `${formatGBP(plan.amount)} a year`
    : `${formatGBP(plan.amount)} a month (${formatGBP(planYearlyCost(plan))} a year)`;
  return paidByYou(plan) ? cost : `${cost}, paid by ${plan.paidBy}`;
}

const emptyPlan: Omit<Plan, 'id'> = {
  memberName: '',
  provider: '',
  kind: '',
  membershipNumber: '',
  amount: 0,
  frequency: 'monthly',
  paidBy: '',
  startDate: '',
  endDate: '',
  phone: '',
  website: '',
  notes: '',
};

interface PlanDialogProps {
  /** The plan to edit, or null to add a new one. */
  plan: Plan | null;
  /** Suggestions for "who is covered". */
  members: string[];
  /** Suggestions for the plan type, e.g. ["Medical insurance", "Private GP plan"]. */
  kinds?: string[];
  noun: string; // e.g. "dental plan", "plan"
  accent: Accent;
  /** Document folder for this panel's plan documents. */
  category: DocumentCategory;
  onSave: (plan: Plan, isNew: boolean) => Promise<void>;
  onViewDocument: (doc: DocumentReference) => void;
  onClose: () => void;
}

/** Add/edit one plan. Render at the panel root (it is a fixed modal). */
export function PlanDialog({ plan: initial, members, kinds, noun, accent, category, onSave, onViewDocument, onClose }: PlanDialogProps) {
  const documentService = useDocumentService();
  const [plan, setPlan] = useState<Omit<Plan, 'id'> & { id?: string }>(initial ? { ...emptyPlan, ...initial } : { ...emptyPlan });
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  // Files uploaded while this dialog is open: deleted again if the dialog is cancelled.
  const uploadedHere = useRef<DocumentReference[]>([]);
  const docs = plan.documents || [];
  const set = (changes: Partial<Plan>) => setPlan(prev => ({ ...prev, ...changes }));
  const a = ACCENTS[accent];
  const field = `w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 ${a.ring}`;

  const uploadFile = (file: File) => {
    setError('');
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const doc = await documentService.saveDocument(category, file.name, reader.result as string, new Date().toISOString());
        uploadedHere.current.push(doc);
        setPlan(prev => ({ ...prev, documents: [...(prev.documents || []), doc] }));
      } catch (err) {
        setError(`Failed to add ${file.name}: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => { setError(`Failed to read ${file.name}`); setUploading(false); };
    reader.readAsDataURL(file);
  };

  // Existing documents are only deleted on Save, so Cancel can undo a removal.
  const removeDoc = async (doc: DocumentReference) => {
    setPlan(prev => ({ ...prev, documents: (prev.documents || []).filter(d => d.encryptedPath !== doc.encryptedPath) }));
    if (uploadedHere.current.some(d => d.encryptedPath === doc.encryptedPath)) {
      uploadedHere.current = uploadedHere.current.filter(d => d.encryptedPath !== doc.encryptedPath);
      await documentService.deleteDocument(category, doc).catch(() => {});
    }
  };

  const cancel = async () => {
    if (uploadedHere.current.length > 0) {
      await documentService.deleteDocuments(category, uploadedHere.current).catch(() => {});
    }
    onClose();
  };

  const save = async () => {
    if (!plan.memberName.trim() && !plan.provider.trim()) {
      setError('Enter who is covered or the provider');
      return;
    }
    if (plan.amount > 0 && !plan.startDate) {
      setError('Enter the start date (first payment) so the cost can be worked out');
      return;
    }
    if (plan.endDate && plan.startDate && plan.endDate < plan.startDate) {
      setError('End date must be after the start date');
      return;
    }
    await onSave({ ...plan, id: plan.id || crypto.randomUUID() } as Plan, !plan.id);
    const kept = new Set(docs.map(d => d.encryptedPath));
    const removed = (initial?.documents || []).filter(d => !kept.has(d.encryptedPath));
    if (removed.length > 0) {
      await documentService.deleteDocuments(category, removed).catch(() => {});
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <CreditCard className={`w-5 h-5 ${a.icon}`} />
            {initial ? `Edit ${noun}` : `Add ${noun}`}
          </h2>
          <button onClick={cancel} className="p-2 hover:bg-gray-100 rounded-lg" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Who is covered</label>
              <input list="plan-members" value={plan.memberName} onChange={e => set({ memberName: e.target.value })} className={field} />
              <datalist id="plan-members">{members.map(m => <option key={m} value={m} />)}</datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Provider</label>
              <input value={plan.provider} onChange={e => set({ provider: e.target.value })} placeholder="e.g. AXA, Denplan" className={field} />
            </div>
            {kinds && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                <input list="plan-kinds" value={plan.kind || ''} onChange={e => set({ kind: e.target.value })} className={field} />
                <datalist id="plan-kinds">{kinds.map(k => <option key={k} value={k} />)}</datalist>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Membership / policy number</label>
              <input value={plan.membershipNumber || ''} onChange={e => set({ membershipNumber: e.target.value })} className={field} />
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-gray-700 mb-2">Cost</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount (£)</label>
                <input
                  type="number" min="0" step="0.01"
                  value={plan.amount === 0 ? '' : plan.amount}
                  onChange={e => set({ amount: e.target.value === '' ? 0 : parseFloat(e.target.value) })}
                  className={field}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Paid</label>
                <select value={plan.frequency} onChange={e => set({ frequency: e.target.value as Plan['frequency'] })} className={field}>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annually</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Paid by</label>
                <input value={plan.paidBy || ''} onChange={e => set({ paidBy: e.target.value })} placeholder="Leave empty if you pay" className={field} />
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-1">Only plans you pay for count towards what you've spent.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start date (first payment)</label>
              <input type="date" value={plan.startDate} onChange={e => set({ startDate: e.target.value })} className={field} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End date (if ending or cancelled)</label>
              <input type="date" value={plan.endDate || ''} onChange={e => set({ endDate: e.target.value })} className={field} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input type="tel" value={plan.phone || ''} onChange={e => set({ phone: e.target.value })} className={field} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Website / email</label>
              <input value={plan.website || ''} onChange={e => set({ website: e.target.value })} className={field} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes / contact details</label>
            <textarea value={plan.notes || ''} onChange={e => set({ notes: e.target.value })} rows={3} className={field} />
          </div>

          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Documents (policy, membership card, terms)</p>
            {docs.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {docs.map(doc => (
                  <span key={doc.encryptedPath} className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 rounded-lg">
                    <button type="button" onClick={() => onViewDocument(doc)} className="flex items-center gap-2 pl-3 py-1.5 hover:underline text-sm">
                      <FileText className="w-3 h-3" />
                      {doc.filename}
                    </button>
                    <button type="button" onClick={() => removeDoc(doc)} className="px-2 py-1.5 hover:text-red-600" title="Remove document">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <label className={`inline-flex items-center gap-2 px-3 py-2 border-2 border-dashed border-gray-300 rounded-lg text-sm text-gray-600 cursor-pointer hover:bg-gray-50 ${uploading ? 'opacity-50 pointer-events-none' : ''}`}>
              <Upload className="w-4 h-4" />
              {uploading ? 'Adding…' : 'Add document'}
              <input
                type="file"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f); e.target.value = ''; }}
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 p-5 border-t">
          <button onClick={cancel} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={save} disabled={uploading} className={`px-4 py-2 text-white rounded-lg disabled:opacity-50 ${a.button}`}>Save</button>
        </div>
      </div>
    </div>
  );
}

interface PlansSectionProps {
  title: string;
  emptyText: string;
  plans: Plan[];
  accent: Accent;
  onAdd: () => void;
  onEdit: (plan: Plan) => void;
  onDelete: (plan: Plan) => void;
  onViewDocument: (doc: DocumentReference) => void;
}

/** Always-visible list of plans, each with Edit/Delete. */
export function PlansSection({ title, emptyText, plans, accent, onAdd, onEdit, onDelete, onViewDocument }: PlansSectionProps) {
  const today = todayISO();
  const a = ACCENTS[accent];
  const sorted = [...plans].sort((x, y) =>
    Number(isPlanActive(y, today)) - Number(isPlanActive(x, today)) ||
    (x.memberName || x.provider).localeCompare(y.memberName || y.provider)
  );

  return (
    <div className={`mb-6 bg-white rounded-xl border ${a.border} p-4`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2">
          <CreditCard className={`w-4 h-4 ${a.icon}`} />
          {title}
        </h3>
        <button onClick={onAdd} className={`flex items-center gap-1 px-3 py-1.5 text-sm text-white rounded-lg ${a.button}`}>
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {sorted.length === 0 ? (
        <p className="text-sm text-gray-500">{emptyText}</p>
      ) : (
        <div className="divide-y divide-gray-100">
          {sorted.map(plan => {
            const active = isPlanActive(plan, today);
            const endsSoon = active && plan.endDate && plan.endDate.slice(0, 7) === today.slice(0, 7);
            return (
              <div key={plan.id} className={`flex items-start justify-between py-3 gap-3 ${active ? '' : 'text-gray-400'}`}>
                <div className="text-sm space-y-0.5">
                  <p>
                    <span className={`font-medium ${active ? 'text-gray-900' : ''}`}>{plan.provider || plan.kind || 'Plan'}</span>
                    {plan.kind && plan.provider && <span className="text-gray-500"> · {plan.kind}</span>}
                    {plan.memberName && <span> — {plan.memberName}</span>}
                    {!active && <span> ({plan.startDate > today ? 'not started' : 'ended'})</span>}
                    {endsSoon && <span className="ml-2 px-1.5 py-0.5 rounded text-xs bg-orange-100 text-orange-700">ends {formatDateUK(plan.endDate!)}</span>}
                  </p>
                  <p className={active ? 'text-gray-700' : ''}>{describeCost(plan)}</p>
                  {(plan.membershipNumber || plan.phone || plan.website) && (
                    <p className="text-gray-500">
                      {[plan.membershipNumber && `No. ${plan.membershipNumber}`, plan.phone && `Tel ${plan.phone}`, plan.website]
                        .filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {(plan.startDate || plan.endDate) && (
                    <p className="text-gray-500 text-xs">
                      {plan.startDate && `From ${formatDateUK(plan.startDate)}`}{plan.endDate && ` to ${formatDateUK(plan.endDate)}`}
                    </p>
                  )}
                  {plan.notes && <p className="text-gray-500 text-xs whitespace-pre-line">{plan.notes}</p>}
                  {plan.documents && plan.documents.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {plan.documents.map(doc => (
                        <button
                          key={doc.encryptedPath}
                          onClick={() => onViewDocument(doc)}
                          className="flex items-center gap-2 px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-xs"
                        >
                          <FileText className="w-3 h-3" />
                          {doc.filename}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button onClick={() => onEdit(plan)} className="flex items-center gap-1 px-2.5 py-1 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700">
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button onClick={() => onDelete(plan)} className="flex items-center gap-1 px-2.5 py-1 text-sm border border-gray-300 rounded-lg hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-gray-700">
                    <Trash className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
