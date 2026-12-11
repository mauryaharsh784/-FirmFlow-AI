import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, Star } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { ConfirmDialog, Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';

export function ContactsPage() {
  const { user, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const { options } = useDropdowns(['contact_status', 'department']);
  const canDelete = user?.role !== 'team_user';
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    customer_id: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    job_title: '',
    department: '',
    department_option_id: '',
    status_option_id: '',
    is_primary: false,
  });

  const load = async () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, custRes] = await Promise.all([
        apiRequest(`/contacts?search=${encodeURIComponent(search)}&page=${page}&limit=10`),
        apiRequest('/customers?limit=100'),
      ]);
      setRows(res.data || []);
      setMeta(res.meta);
      setCustomers(custRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search, selectedFirmId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      customer_id: customers[0]?.id || '',
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      job_title: '',
      department: '',
      department_option_id: options.department?.[0]?.id || '',
      status_option_id: options.contact_status?.[0]?.id || '',
      is_primary: false,
    });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      customer_id: c.customer_id || '',
      first_name: c.first_name,
      last_name: c.last_name,
      email: c.email || '',
      phone: c.phone || '',
      job_title: c.job_title || '',
      department: c.department || '',
      department_option_id: c.department_option_id || '',
      status_option_id: c.status_option_id || '',
      is_primary: Boolean(c.is_primary),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/contacts/${editing.id}`, { method: 'PUT', body: form });
        addToast('Contact updated');
      } else {
        await apiRequest('/contacts', { method: 'POST', body: form });
        addToast('Contact created');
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
      await apiRequest(`/contacts/${confirmDel.id}`, { method: 'DELETE' });
      addToast('Contact deleted');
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
        <PageHeader title="Contacts" sectionKey="contacts" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Contacts Directory"
        subtitle="Manage individual stakeholders associated with firm customers."
        sectionKey="contacts"
        actions={
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            <Plus className="w-4 h-4" /> Add Contact
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search contacts by name, email, or customer..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No contacts found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Contact</th>
                  <th className="px-5 py-3 text-left">Customer Account</th>
                  <th className="px-5 py-3 text-left">Role / Dept</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((ct) => (
                  <tr key={ct.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        {ct.first_name} {ct.last_name}
                        {Boolean(ct.is_primary) && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" title="Primary Contact" />}
                      </div>
                      <p className="text-xs text-slate-400">{ct.email || '—'} {ct.phone ? `· ${ct.phone}` : ''}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 font-medium">{ct.customer_name || 'Unlinked'}</td>
                    <td className="px-5 py-3.5 text-slate-600">{ct.job_title || '—'} {(ct.department_label || ct.department) ? `(${ct.department_label || ct.department})` : ''}</td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: ct.status_color || '#64748b' }}>
                        {ct.status_label || 'Active'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1">
                        <button onClick={() => openEdit(ct)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button onClick={() => setConfirmDel(ct)} className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Contact' : 'New Contact'}>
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Account</label>
              <select value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">None</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Job Title</label>
              <input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Department (DB Dropdown)</label>
              <select
                value={form.department_option_id}
                onChange={(e) => {
                  const opt = (options.department || []).find((o) => String(o.id) === e.target.value);
                  setForm({ ...form, department_option_id: e.target.value, department: opt ? opt.option_label : form.department });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="">Select Department</option>
                {(options.department || []).map((o) => (
                  <option key={o.id} value={o.id}>{o.option_label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status (DB Dropdown)</label>
              <select value={form.status_option_id} onChange={(e) => setForm({ ...form, status_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select Status</option>
                {(options.contact_status || []).map((o) => (
                  <option key={o.id} value={o.id}>{o.option_label}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center gap-2">
              <input type="checkbox" id="primary_ct" checked={form.is_primary} onChange={(e) => setForm({ ...form, is_primary: e.target.checked })} />
              <label htmlFor="primary_ct" className="text-sm text-slate-700">Primary Contact for Customer</label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Contact'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Contact"
        message={`Delete "${confirmDel?.first_name} ${confirmDel?.last_name}"?`}
      />
    </div>
  );
}
