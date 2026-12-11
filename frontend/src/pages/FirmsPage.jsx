import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Power, ArrowRight } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock } from '../components/StateBlocks';

export function FirmsPage() {
  const { switchFirmContext, setFirms: setGlobalFirms } = useAuth();
  const { addToast } = useToast();
  const { options: dd } = useDropdowns(['firm_plan_tier']);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [countries, setCountries] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    country_code: 'IN',
    base_currency_code: 'INR',
    industry: '',
    email: '',
    phone: '',
    address: '',
    plan_tier: 'growth',
    max_users: 25,
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [fRes, cRes, curRes] = await Promise.all([
        apiRequest(`/firms?search=${encodeURIComponent(search)}&page=${page}&limit=10`),
        apiRequest('/currencies/countries'),
        apiRequest('/currencies/currencies'),
      ]);
      setRows(fRes.data || []);
      setMeta(fRes.meta);
      setCountries(cRes.data || []);
      setCurrencies(curRes.data || []);
      if (page === 1 && !search) setGlobalFirms(fRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      slug: '',
      country_code: 'IN',
      base_currency_code: 'INR',
      industry: '',
      email: '',
      phone: '',
      address: '',
      plan_tier: 'growth',
      max_users: 25,
    });
    setModalOpen(true);
  };

  const openEdit = (firm) => {
    setEditing(firm);
    setForm({
      name: firm.name,
      slug: firm.slug,
      country_code: firm.country_code,
      base_currency_code: firm.base_currency_code,
      industry: firm.industry || '',
      email: firm.email || '',
      phone: firm.phone || '',
      address: firm.address || '',
      plan_tier: firm.plan_tier,
      max_users: firm.max_users,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/firms/${editing.id}`, { method: 'PUT', body: form });
        addToast('Firm updated');
      } else {
        await apiRequest('/firms', { method: 'POST', body: form });
        addToast('New firm workspace created with default pipeline');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (firm) => {
    try {
      await apiRequest(`/firms/${firm.id}/toggle-active`, { method: 'PATCH' });
      addToast(`Firm ${firm.is_active ? 'deactivated' : 'activated'}`);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Firm Management"
        subtitle="Onboard and govern isolated tenant workspaces (Super App Admin only)."
        sectionKey="firms"
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" /> New Firm
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search firms by name, slug, or industry..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No firms found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Firm</th>
                  <th className="px-5 py-3 text-left">Country / Currency</th>
                  <th className="px-5 py-3 text-left">Plan</th>
                  <th className="px-5 py-3 text-right">Users</th>
                  <th className="px-5 py-3 text-right">Customers / Deals</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{f.name}</p>
                      <p className="text-xs text-slate-400">{f.slug} · {f.industry || 'General'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {f.country_name || f.country_code} · <strong>{f.base_currency_code}</strong>
                    </td>
                    <td className="px-5 py-3.5 capitalize">{f.plan_tier}</td>
                    <td className="px-5 py-3.5 text-right">{f.user_count} / {f.max_users}</td>
                    <td className="px-5 py-3.5 text-right">{f.customer_count} / {f.deal_count}</td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${f.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {f.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => switchFirmContext(f.id)}
                          title="Scope to this firm"
                          className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(f)}
                          title="Edit firm"
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleActive(f)}
                          title={f.is_active ? 'Deactivate' : 'Activate'}
                          className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                        >
                          <Power className="w-4 h-4" />
                        </button>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Firm' : 'Create Tenant Firm'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Firm Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    name: e.target.value,
                    slug: editing ? form.slug : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tenant Slug *</label>
              <input
                required
                disabled={Boolean(editing)}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Industry</label>
              <input
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Country *</label>
              <select
                value={form.country_code}
                onChange={(e) => setForm({ ...form, country_code: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Base Currency *</label>
              <select
                value={form.base_currency_code}
                onChange={(e) => setForm({ ...form, base_currency_code: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} ({c.symbol}) - {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Plan Tier</label>
              <select
                value={form.plan_tier}
                onChange={(e) => setForm({ ...form, plan_tier: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(dd.firm_plan_tier || []).map((opt) => (
                  <option key={opt.id} value={opt.option_value}>{opt.option_label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Max Users</label>
              <input
                type="number"
                min="1"
                value={form.max_users}
                onChange={(e) => setForm({ ...form, max_users: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Firm'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
