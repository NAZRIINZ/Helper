import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const VARIANTS = {
  error: {
    box: 'border-red-200 bg-red-50 text-red-800',
    icon: AlertCircle,
  },
  warning: {
    box: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: AlertTriangle,
  },
  success: {
    box: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: CheckCircle2,
  },
  info: {
    box: 'border-blue-200 bg-blue-50 text-blue-800',
    icon: Info,
  },
};

export default function AlertBanner({ variant = 'info', title, message, details = [], onClose }) {
  if (!message && !title) return null;
  const cfg = VARIANTS[variant] || VARIANTS.info;
  const Icon = cfg.icon;

  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${cfg.box}`} role="alert">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            {title && <p className="font-semibold">{title}</p>}
            {message && <p className={title ? 'mt-0.5 text-xs' : ''}>{message}</p>}
            {details.length > 0 && (
              <ul className="mt-1.5 list-disc pl-4 text-xs">
                {details.map((d, idx) => (
                  <li key={idx}>
                    {d.path ? `${d.path}: ` : ''}
                    {d.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss alert"
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
