import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, ArrowRightCircle, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { ConfirmDialog, Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';
import { formatCurrency } from '../utils/formatters';

export function LeadsPage() {
  const { user, activeFirm, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const { options } = useDropdowns(['lead_source', 'lead_status', 'lead_priority']);
  const canDelete = user?.role !== 'team_user';
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [countries, setCountries] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [stages, setStages] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [convertedFilter, setConvertedFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [convertTarget, setConvertTarget] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    company_name: '',
    email: '',
    phone: '',
    country_code: 'IN',
    currency_code: 'INR',
    estimated_value: 0,
    source_option_id: '',
    status_option_id: '',
    priority_option_id: '',
    notes: '',
  });

  const [convForm, setConvForm] = useState({
    create_deal: true,
    deal_title: '',
    deal_amount: 0,
    deal_currency_code: 'USD',
    stage_id: '',
  });

  const load = async () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, cRes, curRes, stRes] = await Promise.all([
        apiRequest(
          `/leads?search=${encodeURIComponent(search)}&status_option_id=${statusFilter}&is_converted=${convertedFilter}&page=${page}&limit=10`
        ),
        apiRequest('/currencies/countries'),
        apiRequest('/currencies/currencies'),
        apiRequest('/pipeline-stages'),
      ]);
      setRows(res.data || []);
      setMeta(res.meta);
      setCountries(cRes.data || []);
      setCurrencies(curRes.data || []);
      setStages(stRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search, statusFilter, convertedFilter, selectedFirmId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      first_name: '',
      last_name: '',
      company_name: '',
      email: '',
      phone: '',
      country_code: activeFirm?.country_code || 'IN',
      currency_code: activeFirm?.base_currency_code || 'USD',
      estimated_value: 0,
      source_option_id: options.lead_source?.[0]?.id || '',
      status_option_id: options.lead_status?.[0]?.id || '',
      priority_option_id: options.lead_priority?.[1]?.id || options.lead_priority?.[0]?.id || '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (l) => {
    setEditing(l);
    setForm({
      first_name: l.first_name,
      last_name: l.last_name,
      company_name: l.company_name || '',
      email: l.email || '',
      phone: l.phone || '',
      country_code: l.country_code,
      currency_code: l.currency_code,
      estimated_value: l.estimated_value || 0,
      source_option_id: l.source_option_id || '',
      status_option_id: l.status_option_id || '',
      priority_option_id: l.priority_option_id || '',
      notes: l.notes || '',
    });
    setModalOpen(true);
  };

  const openConvert = (l) => {
    setConvertTarget(l);
    setConvForm({
      create_deal: true,
      deal_title: `${l.company_name || `${l.first_name} ${l.last_name}`} Opportunity`,
      deal_amount: l.estimated_value || 0,
      deal_currency_code: l.currency_code || activeFirm?.base_currency_code || 'USD',
      stage_id: stages.find((s) => !s.is_won && !s.is_lost)?.id || stages[0]?.id || '',
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/leads/${editing.id}`, { method: 'PUT', body: form });
        addToast('Lead updated');
      } else {
        await apiRequest('/leads', { method: 'POST', body: form });
        addToast('Lead created');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (e) => {
    e.preventDefault();
    if (!convertTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/leads/${convertTarget.id}/convert`, {
        method: 'POST',
        body: convForm,
      });
      addToast('Lead atomically converted into Customer, Contact, and Deal!');
      setConvertTarget(null);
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
      await apiRequest(`/leads/${confirmDel.id}`, { method: 'DELETE' });
      addToast('Lead deleted');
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
        <PageHeader title="Leads & Conversion" sectionKey="leads" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  const baseCurr = activeFirm?.base_currency_code || 'USD';

  return (
    <div>
      <PageHeader
        title="Leads & Lead Conversion"
        subtitle="Qualify prospects and convert them into Customers, Contacts, and Pipeline Deals in one transaction."
        sectionKey="leads"
        actions={
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            <Plus className="w-4 h-4" /> Add Lead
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
            placeholder="Search leads by name, company, or email..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Statuses</option>
          {(options.lead_status || []).map((o) => (
            <option key={o.id} value={o.id}>{o.option_label}</option>
          ))}
        </select>
        <select value={convertedFilter} onChange={(e) => { setPage(1); setConvertedFilter(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Leads</option>
          <option value="false">Active (Unconverted)</option>
          <option value="true">Converted</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No leads found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Lead / Company</th>
                  <th className="px-5 py-3 text-left">Source / Priority</th>
                  <th className="px-5 py-3 text-right">Est. Value</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{l.first_name} {l.last_name}</p>
                      <p className="text-xs text-slate-400">{l.company_name || '—'} · {l.country_code} · {l.email || '—'}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-slate-700">{l.source_label || '—'}</span>
                      <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold text-white" style={{ backgroundColor: l.priority_color || '#64748b' }}>
                        {l.priority_label || 'Medium'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <p className="font-semibold text-slate-800">{formatCurrency(l.estimated_value, l.currency_code)}</p>
                      {l.currency_code !== baseCurr && (
                        <p className="text-xs text-slate-400">≈ {formatCurrency(l.base_estimated_value, baseCurr)}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {l.is_converted ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Converted
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: l.status_color || '#3b82f6' }}>
                          {l.status_label || 'New'}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!l.is_converted && (
                          <button
                            onClick={() => openConvert(l)}
                            title="Convert Lead"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" /> Convert
                          </button>
                        )}
                        <button onClick={() => openEdit(l)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button onClick={() => setConfirmDel(l)} className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Lead' : 'New Lead'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">First Name *</label>
              <input required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Last Name *</label>
              <input required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name</label>
              <input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Country *</label>
              <select value={form.country_code} onChange={(e) => setForm({ ...form, country_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Currency *</label>
              <select value={form.currency_code} onChange={(e) => setForm({ ...form, currency_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {currencies.map((c) => <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Estimated Value</label>
              <input type="number" min="0" step="0.01" value={form.estimated_value} onChange={(e) => setForm({ ...form, estimated_value: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Source (DB Dropdown)</label>
              <select value={form.source_option_id} onChange={(e) => setForm({ ...form, source_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select</option>
                {(options.lead_source || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status (DB Dropdown)</label>
              <select value={form.status_option_id} onChange={(e) => setForm({ ...form, status_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select</option>
                {(options.lead_status || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Priority (DB Dropdown)</label>
              <select value={form.priority_option_id} onChange={(e) => setForm({ ...form, priority_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select</option>
                {(options.lead_priority || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Lead Conversion Modal */}
      <Modal open={Boolean(convertTarget)} onClose={() => setConvertTarget(null)} title="Convert Lead to Customer, Contact & Deal">
        {convertTarget && (
          <form onSubmit={handleConvert} className="space-y-4">
            <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-4 text-sm text-indigo-950">
              Converting <strong>{convertTarget.first_name} {convertTarget.last_name}</strong> ({convertTarget.company_name || 'Individual'}) will atomically create a Customer and Contact record in MySQL.
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="create_deal_chk"
                checked={convForm.create_deal}
                onChange={(e) => setConvForm({ ...convForm, create_deal: e.target.checked })}
              />
              <label htmlFor="create_deal_chk" className="text-sm font-medium text-slate-800">
                Also create an active Pipeline Deal
              </label>
            </div>
            {convForm.create_deal && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Deal Title *</label>
                  <input required value={convForm.deal_title} onChange={(e) => setConvForm({ ...convForm, deal_title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Deal Amount</label>
                  <input type="number" min="0" step="0.01" value={convForm.deal_amount} onChange={(e) => setConvForm({ ...convForm, deal_amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Currency</label>
                  <select value={convForm.deal_currency_code} onChange={(e) => setConvForm({ ...convForm, deal_currency_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    {currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Initial Pipeline Stage</label>
                  <select value={convForm.stage_id} onChange={(e) => setConvForm({ ...convForm, stage_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    {stages.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.probability_pct}%)</option>)}
                  </select>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-3">
              <button type="button" onClick={() => setConvertTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60">
                {saving ? 'Converting...' : 'Confirm Conversion'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Lead"
        message={`Delete lead "${confirmDel?.first_name} ${confirmDel?.last_name}"?`}
      />
    </div>
  );
}
