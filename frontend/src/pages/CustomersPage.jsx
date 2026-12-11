import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, Eye } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { ConfirmDialog, Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';
import { formatCurrency } from '../utils/formatters';

export function CustomersPage() {
  const { user, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const { options } = useDropdowns(['customer_industry', 'customer_status']);
  const canDelete = user?.role !== 'team_user';
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [countries, setCountries] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [owners, setOwners] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    industry_option_id: '',
    status_option_id: '',
    country_code: 'IN',
    currency_code: 'INR',
    annual_revenue: 0,
    website: '',
    email: '',
    phone: '',
    address: '',
    notes: '',
    owner_id: user?.id || '',
  });

  const load = async () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, cRes, curRes, uRes] = await Promise.all([
        apiRequest(`/customers?search=${encodeURIComponent(search)}&status_option_id=${statusFilter}&page=${page}&limit=10`),
        apiRequest('/currencies/countries'),
        apiRequest('/currencies/currencies'),
        apiRequest('/users?limit=100'),
      ]);
      setRows(res.data || []);
      setMeta(res.meta);
      setCountries(cRes.data || []);
      setCurrencies(curRes.data || []);
      setOwners(uRes.data || []);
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
      name: '',
      industry_option_id: options.customer_industry?.[0]?.id || '',
      status_option_id: options.customer_status?.[0]?.id || '',
      country_code: countries[0]?.code || 'IN',
      currency_code: currencies[0]?.code || 'USD',
      annual_revenue: 0,
      website: '',
      email: '',
      phone: '',
      address: '',
      notes: '',
      owner_id: user?.id || '',
    });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name,
      industry_option_id: c.industry_option_id || '',
      status_option_id: c.status_option_id || '',
      country_code: c.country_code,
      currency_code: c.currency_code,
      annual_revenue: c.annual_revenue || 0,
      website: c.website || '',
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      notes: c.notes || '',
      owner_id: c.owner_id || '',
    });
    setModalOpen(true);
  };

  const openDetail = async (id) => {
    try {
      const res = await apiRequest(`/customers/${id}`);
      setDetailData(res.data);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/customers/${editing.id}`, { method: 'PUT', body: form });
        addToast('Customer updated');
      } else {
        await apiRequest('/customers', { method: 'POST', body: form });
        addToast('Customer created');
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
      await apiRequest(`/customers/${confirmDel.id}`, { method: 'DELETE' });
      addToast('Customer deleted');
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
        <PageHeader title="Customers" sectionKey="customers" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Customer Accounts"
        subtitle="Manage B2B companies, countries, and linked contacts or deals."
        sectionKey="customers"
        actions={
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            <Plus className="w-4 h-4" /> Add Customer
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
            placeholder="Search customers by name, email, or phone..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
        >
          <option value="">All Statuses</option>
          {(options.customer_status || []).map((opt) => (
            <option key={opt.id} value={opt.id}>{opt.option_label}</option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No customers found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Customer</th>
                  <th className="px-5 py-3 text-left">Industry</th>
                  <th className="px-5 py-3 text-left">Country</th>
                  <th className="px-5 py-3 text-right">Annual Revenue</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Owner</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-400">{c.email || c.website || '—'} · {c.contacts_count} contacts · {c.deals_count} deals</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{c.industry_label || '—'}</td>
                    <td className="px-5 py-3.5 text-slate-600">{c.country_name || c.country_code}</td>
                    <td className="px-5 py-3.5 text-right font-medium text-slate-800">{formatCurrency(c.annual_revenue, c.currency_code)}</td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: c.status_color || '#64748b' }}>
                        {c.status_label || 'Active'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{c.owner_name || '—'}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1">
                        <button onClick={() => openDetail(c.id)} title="View 360° Account" className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button onClick={() => openEdit(c)} title="Edit" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button onClick={() => setConfirmDel(c)} title="Delete" className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Customer' : 'New Customer'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Industry (DB Dropdown)</label>
              <select value={form.industry_option_id} onChange={(e) => setForm({ ...form, industry_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select Industry</option>
                {(options.customer_industry || []).map((o) => (
                  <option key={o.id} value={o.id}>{o.option_label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status (DB Dropdown)</label>
              <select value={form.status_option_id} onChange={(e) => setForm({ ...form, status_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select Status</option>
                {(options.customer_status || []).map((o) => (
                  <option key={o.id} value={o.id}>{o.option_label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Country *</label>
              <select value={form.country_code} onChange={(e) => setForm({ ...form, country_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Currency *</label>
              <select value={form.currency_code} onChange={(e) => setForm({ ...form, currency_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Annual Revenue</label>
              <input type="number" min="0" step="0.01" value={form.annual_revenue} onChange={(e) => setForm({ ...form, annual_revenue: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Account Owner</label>
              <select value={form.owner_id} onChange={(e) => setForm({ ...form, owner_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>{o.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Website</label>
              <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detailData)} onClose={() => setDetailData(null)} title={detailData?.name || 'Customer Details'} maxWidth="max-w-2xl">
        {detailData && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><span className="text-slate-400 text-xs block">Country</span><strong>{detailData.country_name}</strong></div>
              <div><span className="text-slate-400 text-xs block">Annual Revenue</span><strong>{formatCurrency(detailData.annual_revenue, detailData.currency_code)}</strong></div>
              <div><span className="text-slate-400 text-xs block">Industry</span><strong>{detailData.industry_label || '—'}</strong></div>
              <div><span className="text-slate-400 text-xs block">Owner</span><strong>{detailData.owner_name || '—'}</strong></div>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Linked Contacts ({detailData.contacts?.length || 0})</h4>
              {detailData.contacts?.length ? (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {detailData.contacts.map((ct) => (
                    <li key={ct.id} className="px-4 py-2.5 flex justify-between">
                      <span><strong>{ct.first_name} {ct.last_name}</strong> · {ct.job_title || 'Contact'}</span>
                      <span className="text-slate-500">{ct.email}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-slate-400">No contacts linked yet.</p>}
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Linked Deals ({detailData.deals?.length || 0})</h4>
              {detailData.deals?.length ? (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {detailData.deals.map((d) => (
                    <li key={d.id} className="px-4 py-2.5 flex justify-between">
                      <span><strong>{d.title}</strong> · {d.stage_name}</span>
                      <span className="font-medium">{formatCurrency(d.amount, d.currency_code)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-slate-400">No deals linked yet.</p>}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Customer"
        message={`Delete "${confirmDel?.name}" and its linked deals?`}
      />
    </div>
  );
}
