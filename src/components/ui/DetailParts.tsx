import type { ReactNode } from 'react';
import { FileText, type LucideIcon } from 'lucide-react';
import { daysUntilDate, formatDateUK } from '../../utils/dates';

/**
 * Building blocks for read-only "details" views: a card with a heading,
 * labelled fields (small grey caption above a clearly darker value), and
 * due-date tiles that say how long is left. First used by the Vehicles
 * details window; other panels can adopt them one at a time.
 */

export function DetailCard({ title, icon: Icon, iconClass = 'text-gray-500', children, footer }: {
  title: string;
  icon?: LucideIcon;
  iconClass?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-2">
        {Icon && <Icon className={`w-4 h-4 ${iconClass}`} />}
        {title}
      </h4>
      {children}
      {footer && <div className="mt-4 pt-3 border-t border-gray-100">{footer}</div>}
    </section>
  );
}

/** Two-column grid of DetailFields. */
export function DetailGrid({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</dl>;
}

/** A labelled value. Renders nothing when the value is empty. */
export function DetailField({ label, value, wide = false, mono = false, className = '' }: {
  label: string;
  value?: ReactNode;
  wide?: boolean;
  mono?: boolean;
  className?: string;
}) {
  if (value === undefined || value === null || value === '' || value === false) return null;
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className={`text-sm font-medium text-gray-900 ${mono ? 'font-mono tracking-wide' : ''} ${className}`}>{value}</dd>
    </div>
  );
}

type DueState = 'none' | 'ok' | 'soon' | 'overdue';

/** Days-left wording and colour for a due date (30 days = "soon", as elsewhere in the app). */
export function describeDue(date: string | undefined, lateStyle: 'expired' | 'overdue' = 'expired'): { state: DueState; text: string } {
  if (!date) return { state: 'none', text: 'Not set' };
  const days = daysUntilDate(date);
  if (days < 0) {
    const late = -days;
    const text = lateStyle === 'overdue'
      ? `Overdue by ${late} day${late === 1 ? '' : 's'}`
      : `Expired ${late === 1 ? 'yesterday' : `${late} days ago`}`;
    return { state: 'overdue', text };
  }
  if (days === 0) return { state: 'soon', text: 'Due today' };
  if (days === 1) return { state: 'soon', text: 'Due tomorrow' };
  if (days <= 30) return { state: 'soon', text: `Due in ${days} days` };
  return { state: 'ok', text: `In ${days} days` };
}

const DUE_STYLES: Record<DueState, { tile: string; status: string }> = {
  none:    { tile: 'bg-gray-50 border-gray-200',      status: 'text-gray-400' },
  ok:      { tile: 'bg-emerald-50 border-emerald-200', status: 'text-emerald-700' },
  soon:    { tile: 'bg-orange-50 border-orange-300',   status: 'text-orange-700 font-semibold' },
  overdue: { tile: 'bg-red-50 border-red-300',         status: 'text-red-700 font-semibold' },
};

/** A tile for one due date: label, the date, and how long is left. */
export function DueTile({ label, date, icon: Icon, lateStyle }: {
  label: string;
  date?: string;
  icon?: LucideIcon;
  /** "expired" (MOT, tax, insurance) or "overdue" (service). */
  lateStyle?: 'expired' | 'overdue';
}) {
  const { state, text } = describeDue(date, lateStyle);
  const s = DUE_STYLES[state];
  return (
    <div className={`rounded-xl border p-3 ${s.tile}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {label}
      </p>
      <p className="text-lg font-semibold text-gray-900 mt-1">{date ? formatDateUK(date) : '—'}</p>
      <p className={`text-sm ${s.status}`}>{text}</p>
    </div>
  );
}

/** Standard document chip (see STYLE_CONVENTIONS): coloured, clickable, shows the filename. */
export function DocChips({ docs, onOpen, tone = 'blue' }: {
  docs: { filename: string }[];
  onOpen: (index: number) => void;
  tone?: 'blue' | 'purple' | 'orange' | 'green';
}) {
  const tones = {
    blue: 'bg-blue-100 text-blue-700 hover:bg-blue-200',
    purple: 'bg-purple-100 text-purple-700 hover:bg-purple-200',
    orange: 'bg-orange-100 text-orange-700 hover:bg-orange-200',
    green: 'bg-green-100 text-green-700 hover:bg-green-200',
  };
  if (docs.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {docs.map((doc, i) => (
        <button key={i} onClick={() => onOpen(i)} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs ${tones[tone]}`}>
          <FileText className="w-3 h-3" />
          {doc.filename}
        </button>
      ))}
    </div>
  );
}
