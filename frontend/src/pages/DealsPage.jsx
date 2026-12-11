import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { ConfirmDialog, Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';
import { formatCurrency, formatDate } from '../utils/formatters';

export function DealsPage() {
  const { user, activeFirm, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const { options } = useDropdowns(['deal_lost_reason', 'deal_status']);
  const canDelete = user?.role !== 'team_user';
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [stages, setStages] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    customer_id: '',
    stage_id: '',
    amount: 0,
    currency_code: 'USD',
    expected_close_date: '',
    lost_reason_option_id: '',
    notes: '',
  });

  const load = async () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, custRes, stRes, curRes] = await Promise.all([
        apiRequest(`/deals?search=${encodeURIComponent(search)}&status=${statusFilter}&page=${page}&limit=10`),
        apiRequest('/customers?limit=100'),
        apiRequest('/pipeline-stages'),
        apiRequest('/currencies/currencies'),
      ]);
      setRows(res.data || []);
      setMeta(res.meta);
      setCustomers(custRes.data || []);
      setStages(stRes.data || []);
      setCurrencies(curRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search, statusFilter, selectedFirmId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      customer_id: customers[0]?.id || '',
      stage_id: stages[0]?.id || '',
      amount: 10000,
      currency_code: activeFirm?.base_currency_code || 'USD',
      expected_close_date: '',
      lost_reason_option_id: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d) => {
    setEditing(d);
    setForm({
      title: d.title,
      customer_id: d.customer_id,
      stage_id: d.stage_id,
      amount: d.amount,
      currency_code: d.currency_code,
      expected_close_date: d.expected_close_date ? String(d.expected_close_date).slice(0, 10) : '',
      lost_reason_option_id: d.lost_reason_option_id || '',
      notes: d.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/deals/${editing.id}`, { method: 'PUT', body: form });
        addToast('Deal updated with latest FX conversion');
      } else {
        await apiRequest('/deals', { method: 'POST', body: form });
        addToast('Deal created');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDel) return;
    setSaving(true);
    try {
      await apiRequest(`/deals/${confirmDel.id}`, { method: 'DELETE' });
      addToast('Deal deleted');
      setConfirmDel(null);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (needsFirmSelection) {
    return (
      <div>
        <PageHeader title="Deals" sectionKey="deals" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  const baseCurr = activeFirm?.base_currency_code || 'USD';
  const selectedStage = stages.find((s) => Number(s.id) === Number(form.stage_id));

  return (
    <div>
      <PageHeader
        title="Deals Management"
        subtitle={`Track transaction currency amounts alongside converted ${baseCurr} base currency values.`}
        sectionKey="deals"
        actions={
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            <Plus className="w-4 h-4" /> New Deal
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search deals by title or customer..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Deal Statuses</option>
          {(options.deal_status || []).map((o) => (
            <option key={o.id} value={o.option_value}>{o.option_label}</option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No deals found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Deal / Customer</th>
                  <th className="px-5 py-3 text-left">Stage</th>
                  <th className="px-5 py-3 text-right">Transaction Amount</th>
                  <th className="px-5 py-3 text-right">Converted ({baseCurr})</th>
                  <th className="px-5 py-3 text-left">Close Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{d.title}</p>
                      <p className="text-xs text-slate-400">{d.customer_name} · {d.owner_name || 'Unassigned'}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: d.stage_color || '#4f46e5' }}>
                        {d.stage_name} ({d.probability_pct}%)
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-medium text-slate-800">
                      {formatCurrency(d.amount, d.currency_code)}
                      <span className="text-[11px] text-slate-400 block">Rate: {d.exchange_rate_used}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-indigo-700">
                      {formatCurrency(d.base_amount, d.base_currency_code || baseCurr)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{formatDate(d.expected_close_date)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1">
                        <button onClick={() => openEdit(d)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button onClick={() => setConfirmDel(d)} className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Deal' : 'New Deal'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Deal Title *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer *</label>
              <select required value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select Customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Pipeline Stage *</label>
              <select required value={form.stage_id} onChange={(e) => setForm({ ...form, stage_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.probability_pct}%)</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Deal Amount *</label>
              <input type="number" min="0" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Transaction Currency *</label>
              <select value={form.currency_code} onChange={(e) => setForm({ ...form, currency_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {currencies.map((c) => <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Close Date</label>
              <input type="date" value={form.expected_close_date} onChange={(e) => setForm({ ...form, expected_close_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            {selectedStage?.is_lost === 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Lost Reason (DB Dropdown)</label>
                <select value={form.lost_reason_option_id} onChange={(e) => setForm({ ...form, lost_reason_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                  <option value="">Select Reason</option>
                  {(options.deal_lost_reason || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
                </select>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Deal'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Deal"
        message={`Delete deal "${confirmDel?.title}"?`}
      />
    </div>
  );
}
