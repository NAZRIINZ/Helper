const BASE_SELECT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors duration-150 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

export default function Select({ hasError = false, className = '', children, ...props }) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={`${BASE_SELECT_CLASS} ${
        hasError ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
