const STATUS_STYLES = {
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAYMENT_COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CAPTURED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SETTLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  PAYMENT_PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  OFFERED: 'bg-amber-50 text-amber-700 border-amber-200',
  PROCESSING: 'bg-amber-50 text-amber-700 border-amber-200',
  REFUND_REQUESTED: 'bg-amber-50 text-amber-700 border-amber-200',

  ASSIGNED: 'bg-blue-50 text-blue-700 border-blue-200',
  ACCEPTED: 'bg-blue-50 text-blue-700 border-blue-200',
  ON_THE_WAY: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  IN_PROGRESS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  AUTHORIZED: 'bg-blue-50 text-blue-700 border-blue-200',

  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-red-50 text-red-700 border-red-200',
  SUSPENDED: 'bg-red-50 text-red-700 border-red-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  DISPUTED: 'bg-red-50 text-red-700 border-red-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
  REFUNDED: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function StatusBadge({ status, label }) {
  const normalized = String(status || '').toUpperCase();
  const style = STATUS_STYLES[normalized] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = label || String(status || 'UNKNOWN').replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {text}
    </span>
  );
}
