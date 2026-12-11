export function formatCurrency(amount, currencyCode = 'USD') {
  const num = Number(amount) || 0;
  try {
    const locale =
      currencyCode === 'INR'
        ? 'en-IN'
        : currencyCode === 'GBP'
          ? 'en-GB'
          : currencyCode === 'EUR'
            ? 'de-DE'
            : currencyCode === 'AED'
              ? 'en-AE'
              : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode || 'USD',
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currencyCode} ${num.toFixed(2)}`;
  }
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ROLE_META = {
  super_app_admin: { label: 'Super App Admin', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  firm_admin: { label: 'Firm Admin', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  manager: { label: 'Manager', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  team_user: { label: 'Team User', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};
