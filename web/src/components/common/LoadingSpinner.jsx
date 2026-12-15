import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', fullHeight = false }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 text-sm text-slate-500 ${
        fullHeight ? 'min-h-[50vh]' : 'py-10'
      }`}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
      <span>{label}</span>
    </div>
  );
}
