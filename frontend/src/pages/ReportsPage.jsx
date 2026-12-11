import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';
import { formatCurrency } from '../utils/formatters';

export function ReportsPage() {
  const { user, selectedFirmId } = useAuth();
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    apiRequest('/reports/overview')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [selectedFirmId]);

  if (needsFirmSelection) {
    return (
      <div>
        <PageHeader title="Reports & Multi-Currency Analytics" sectionKey="reports" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  const baseCurr = data.firm?.base_currency_code || 'USD';

  return (
    <div>
      <PageHeader
        title="Reports & Multi-Currency Analytics"
        subtitle={`Normalized revenue reporting in ${baseCurr}. Seeded FX rates are labeled as Demonstration Rates.`}
        sectionKey="reports"
        actions={
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
            Demonstration FX Rates Active
          </span>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Pipeline Valuation by Stage ({baseCurr})</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dealsByStage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="stageName" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatCurrency(val, baseCurr)} />
                <Bar dataKey="baseAmountTotal" fill="#4f46e5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Lead Qualification Funnel</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.leadsFunnel} dataKey="count" nameKey="statusName" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {data.leadsFunnel.map((entry, idx) => (
                    <Cell key={idx} fill={entry.colorHex || '#6366f1'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Transaction Currency Exposure vs Converted {baseCurr}</h2>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left">Currency</th>
                <th className="px-5 py-3 text-right">Deals</th>
                <th className="px-5 py-3 text-right">Original Total</th>
                <th className="px-5 py-3 text-right">Converted ({baseCurr})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.dealsByCurrency.map((row) => (
                <tr key={row.currencyCode}>
                  <td className="px-5 py-3 font-semibold">{row.currencyCode} ({row.symbol})</td>
                  <td className="px-5 py-3 text-right">{row.dealCount}</td>
                  <td className="px-5 py-3 text-right">{formatCurrency(row.rawAmountTotal, row.currencyCode)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-indigo-700">{formatCurrency(row.convertedBaseTotal, baseCurr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Team Revenue Leaderboard ({baseCurr})</h2>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left">Team Member</th>
                <th className="px-5 py-3 text-right">Deals</th>
                <th className="px-5 py-3 text-right">Open Pipeline</th>
                <th className="px-5 py-3 text-right">Won Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.repPerformance.map((rep) => (
                <tr key={rep.id}>
                  <td className="px-5 py-3 font-medium text-slate-900">{rep.repName}</td>
                  <td className="px-5 py-3 text-right">{rep.dealCount}</td>
                  <td className="px-5 py-3 text-right text-slate-700">{formatCurrency(rep.openPipelineBase, baseCurr)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-emerald-700">{formatCurrency(rep.wonRevenueBase, baseCurr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
