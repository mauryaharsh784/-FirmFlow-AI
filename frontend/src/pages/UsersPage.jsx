import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { ConfirmDialog, Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock } from '../components/StateBlocks';
import { ROLE_META, formatDateTime } from '../utils/formatters';

export function UsersPage() {
  const { user, firms, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const { options: dd } = useDropdowns(['system_role']);
  const canManage = user?.role === 'super_app_admin' || user?.role === 'firm_admin';

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'team_user',
    firm_id: selectedFirmId || user?.firmId || '',
    job_title: '',
    phone: '',
    is_active: true,
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(
        `/users?search=${encodeURIComponent(search)}&role=${encodeURIComponent(roleFilter)}&page=${page}&limit=10`
      );
      setRows(res.data || []);
      setMeta(res.meta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search, roleFilter, selectedFirmId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      full_name: '',
      email: '',
      password: '',
      role: 'team_user',
      firm_id: selectedFirmId || user?.firmId || (firms[0]?.id ?? ''),
      job_title: '',
      phone: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      full_name: u.full_name,
      email: u.email,
      password: '',
      role: u.role,
      firm_id: u.firm_id || '',
      job_title: u.job_title || '',
      phone: u.phone || '',
      is_active: Boolean(u.is_active),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, firm_id: form.role === 'super_app_admin' ? null : Number(form.firm_id) || null };
      if (editing) {
        if (!payload.password) delete payload.password;
        await apiRequest(`/users/${editing.id}`, { method: 'PUT', body: payload });
        addToast('User updated');
      } else {
        await apiRequest('/users', { method: 'POST', body: payload });
        addToast('User created');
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
      await apiRequest(`/users/${confirmDel.id}`, { method: 'DELETE' });
      addToast('User removed');
      setConfirmDel(null);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const allRoles = dd.system_role || [];
  const availableRoles = allRoles.filter(
    (r) => user?.role === 'super_app_admin' || r.option_value !== 'super_app_admin'
  );

  return (
    <div>
      <PageHeader
        title="Users & Role Governance"
        subtitle="Manage team access across the four-tier FirmFlow AI RBAC model."
        sectionKey="users"
        actions={
          canManage && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Add User
            </button>
          )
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
            placeholder="Search users by name, email, or title..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
        >
          <option value="">All Roles</option>
          {allRoles.map((r) => (
            <option key={r.id} value={r.option_value}>{r.option_label}</option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No users found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">User</th>
                  <th className="px-5 py-3 text-left">Role</th>
                  <th className="px-5 py-3 text-left">Firm</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Last Login</th>
                  {canManage && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((u) => {
                  const rMeta = ROLE_META[u.role] || { label: u.role, badge: 'bg-slate-100 text-slate-700' };
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="text-xs text-slate-400">{u.email} · {u.job_title || 'Member'}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${rMeta.badge}`}>{rMeta.label}</span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{u.firm_name || 'Platform'}</td>
                      <td className="px-5 py-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTime(u.last_login_at)}</td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex gap-1">
                            <button onClick={() => openEdit(u)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                              <Edit2 className="w-4 h-4" />
                            </button>
                            {u.id !== user.id && (
                              <button onClick={() => setConfirmDel(u)} className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit User' : 'Create User'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email *</label>
              <input type="email" required disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{editing ? 'New Password (optional)' : 'Password *'}</label>
              <input type="password" required={!editing} minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Role *</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {availableRoles.map((r) => (
                  <option key={r.id} value={r.option_value}>{r.option_label}</option>
                ))}
              </select>
            </div>
            {user?.role === 'super_app_admin' && form.role !== 'super_app_admin' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Assign Firm *</label>
                <select required value={form.firm_id} onChange={(e) => setForm({ ...form, firm_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                  <option value="">Select Firm</option>
                  {firms.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Job Title</label>
              <input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            {editing && (
              <div className="flex items-center gap-2 pt-5">
                <input type="checkbox" id="user_active" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                <label htmlFor="user_active" className="text-sm text-slate-700">Account Active</label>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save User'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete User"
        message={`Remove "${confirmDel?.full_name}" from this workspace? Historical logs remain preserved.`}
      />
    </div>
  );
}
