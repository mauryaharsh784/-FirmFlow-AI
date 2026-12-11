import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Users,
  Briefcase,
  Sparkles,
  BadgeDollarSign,
  CheckSquare,
  TrendingUp,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { ErrorBanner, LoadingBlock } from '../components/StateBlocks';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

function KpiCard({ title, value, subtitle, icon: Icon, accent = 'bg-indigo-50 text-indigo-600' }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">{value}</p>
          {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { selectedFirmId, switchFirmContext } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    apiRequest('/dashboard/summary')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [selectedFirmId]);

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  if (data.mode === 'platform') {
    const k = data.kpis;
    return (
      <div>
        <PageHeader
          title="Platform Governance Dashboard"
          subtitle="Super App Admin overview across all multi-tenant firms."
          sectionKey="dashboard"
          actions={
            <Link
              to="/firms"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              Manage Firms
            </Link>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <KpiCard title="Active Firms" value={`${k.activeFirms} / ${k.totalFirms}`} subtitle="Multi-tenant workspaces" icon={Building2} />
          <KpiCard title="Total Users" value={k.totalUsers} subtitle="Across 4 RBAC tiers" icon={Users} accent="bg-purple-50 text-purple-600" />
          <KpiCard title="Platform Customers" value={k.totalCustomers} subtitle={`${k.totalLeads} total leads`} icon={Briefcase} accent="bg-sky-50 text-sky-600" />
          <KpiCard title="Platform Deals" value={k.totalDeals} subtitle={`${k.openDeals} open · ${k.wonDeals} won`} icon={BadgeDollarSign} accent="bg-emerald-50 text-emerald-600" />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-6">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Firm Workspaces & Base Currency Summaries</h2>
            <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              Each firm aggregates in its own base currency
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Firm</th>
                  <th className="px-5 py-3 text-left">Country / Currency</th>
                  <th className="px-5 py-3 text-right">Users</th>
                  <th className="px-5 py-3 text-right">Customers</th>
                  <th className="px-5 py-3 text-right">Open Pipeline</th>
                  <th className="px-5 py-3 text-right">Won Revenue</th>
                  <th className="px-5 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.firmsBreakdown.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{f.name}</td>
                    <td className="px-5 py-3.5 text-slate-600">{f.country_code} · {f.base_currency_code}</td>
                    <td className="px-5 py-3.5 text-right">{f.users_count}</td>
                    <td className="px-5 py-3.5 text-right">{f.customers_count}</td>
                    <td className="px-5 py-3.5 text-right font-medium text-indigo-700">
                      {formatCurrency(f.open_pipeline_base, f.base_currency_code)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-emerald-700">
                      {formatCurrency(f.won_revenue_base, f.base_currency_code)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => switchFirmContext(f.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        Enter Firm <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Recent Platform Activity</h2>
          <div className="space-y-3">
            {data.recentActivity.map((log) => (
              <div key={log.id} className="flex items-start justify-between text-sm border-b border-slate-100 pb-2.5 last:border-0">
                <div>
                  <p className="text-slate-800 font-medium">{log.description}</p>
                  <p className="text-xs text-slate-400">
                    {log.actor_name || 'System'} · {log.firm_name || 'Platform'} · {log.action}
                  </p>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{formatDateTime(log.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const k = data.kpis;
  const baseCurr = data.firm?.base_currency_code || 'USD';

  return (
    <div>
      <PageHeader
        title={`${data.firm?.name || 'Firm'} Dashboard`}
        subtitle={`All monetary KPIs converted to firm base currency (${baseCurr}) using configured rates.`}
        sectionKey="dashboard"
        actions={
          <Link
            to="/pipeline"
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            Open Pipeline Board
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard
          title={`Open Pipeline (${baseCurr})`}
          value={formatCurrency(k.openPipelineValue, baseCurr)}
          subtitle={`${k.openDeals} active deals`}
          icon={TrendingUp}
        />
        <KpiCard
          title={`Won Revenue (${baseCurr})`}
          value={formatCurrency(k.wonRevenueValue, baseCurr)}
          subtitle={`${k.wonDeals} closed-won deals`}
          icon={BadgeDollarSign}
          accent="bg-emerald-50 text-emerald-600"
        />
        <KpiCard
          title="Active Leads"
          value={k.activeLeads}
          subtitle={`${k.convertedLeads} converted · ${k.totalCustomers} customers`}
          icon={Sparkles}
          accent="bg-sky-50 text-sky-600"
        />
        <KpiCard
          title="Open Tasks"
          value={k.openTasks}
          subtitle={`${k.overdueTasks} overdue`}
          icon={CheckSquare}
          accent="bg-amber-50 text-amber-600"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Pipeline Value by Stage ({baseCurr})</h2>
            <span className="text-xs text-slate-400">Converted base currency</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.pipelineByStage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatCurrency(v, baseCurr)} />
                <Bar dataKey="totalBaseAmount" radius={[8, 8, 0, 0]} fill="#4f46e5" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Leads by Source</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.leadsBySource} dataKey="count" nameKey="sourceName" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {data.leadsBySource.map((entry, idx) => (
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
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Upcoming Tasks</h2>
            <Link to="/tasks" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">View all</Link>
          </div>
          <div className="space-y-3">
            {data.upcomingTasks.length === 0 ? (
              <p className="text-sm text-slate-400">No pending tasks.</p>
            ) : (
              data.upcomingTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{t.title}</p>
                    <p className="text-xs text-slate-400">
                      {t.assignee_name || 'Unassigned'} · Due {formatDate(t.due_date)}
                    </p>
                  </div>
                  <span
                    className="text-xs font-semibold px-2 py-0.5 rounded-full text-white"
                    style={{ backgroundColor: t.priority_color || '#64748b' }}
                  >
                    {t.priority_label || 'Normal'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
            <Link to="/activity-logs" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">Audit trail</Link>
          </div>
          <div className="space-y-3">
            {data.recentActivity.map((log) => (
              <div key={log.id} className="flex items-start justify-between text-sm border-b border-slate-100 pb-2.5 last:border-0">
                <div>
                  <p className="text-slate-800 font-medium">{log.description}</p>
                  <p className="text-xs text-slate-400">{log.actor_name || 'System'} · {log.action}</p>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{formatDateTime(log.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
