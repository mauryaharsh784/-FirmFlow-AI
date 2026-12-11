import { AlertTriangle, Inbox } from 'lucide-react';

export function LoadingBlock({ label = 'Loading FirmFlow AI data...' }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
      <div className="inline-block w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-3" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

export function EmptyState({ title = 'No records found', description = 'Try adjusting your search or create a new entry.', action }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
        <Inbox className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-4 mb-4">
      <div className="flex items-center gap-2.5 text-red-800 text-sm">
        <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function SuperAdminSelectFirmBanner() {
  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-8 text-center">
      <h3 className="text-base font-semibold text-indigo-950">Select a Firm Context</h3>
      <p className="text-sm text-indigo-700 mt-1 max-w-lg mx-auto">
        You are currently in <strong>Platform Overview</strong> mode. Use the <strong>Firm Context Switcher</strong> in the top navigation bar to inspect or manage CRM records for a specific firm.
      </p>
    </div>
  );
}
