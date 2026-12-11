import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { ConfirmDialog, Modal, Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';
import { formatDate } from '../utils/formatters';

export function TasksPage() {
  const { user, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const { options } = useDropdowns(['task_priority', 'task_status', 'task_type', 'task_entity_type']);
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [owners, setOwners] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    entity_type: 'general',
    priority_option_id: '',
    status_option_id: '',
    type_option_id: '',
    due_date: '',
    assigned_to: user?.id || '',
  });

  const load = async () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, uRes] = await Promise.all([
        apiRequest(`/tasks?search=${encodeURIComponent(search)}&status_option_id=${statusFilter}&priority_option_id=${priorityFilter}&page=${page}&limit=10`),
        apiRequest('/users?limit=100'),
      ]);
      setRows(res.data || []);
      setMeta(res.meta);
      setOwners(uRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search, statusFilter, priorityFilter, selectedFirmId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      entity_type: 'general',
      priority_option_id: options.task_priority?.[2]?.id || options.task_priority?.[0]?.id || '',
      status_option_id: options.task_status?.[0]?.id || '',
      type_option_id: options.task_type?.[0]?.id || '',
      due_date: '',
      assigned_to: user?.id || '',
    });
    setModalOpen(true);
  };

  const openEdit = (t) => {
    setEditing(t);
    setForm({
      title: t.title,
      description: t.description || '',
      entity_type: t.entity_type || 'general',
      priority_option_id: t.priority_option_id || '',
      status_option_id: t.status_option_id || '',
      type_option_id: t.type_option_id || '',
      due_date: t.due_date ? String(t.due_date).slice(0, 10) : '',
      assigned_to: t.assigned_to || user?.id || '',
    });
    setModalOpen(true);
  };

  const markCompleted = async (t) => {
    const completedOpt = (options.task_status || []).find((o) => o.option_value === 'completed');
    if (!completedOpt) return;
    try {
      await apiRequest(`/tasks/${t.id}`, {
        method: 'PUT',
        body: { title: t.title, status_option_id: completedOpt.id },
      });
      addToast('Task marked completed');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/tasks/${editing.id}`, { method: 'PUT', body: form });
        addToast('Task updated');
      } else {
        await apiRequest('/tasks', { method: 'POST', body: form });
        addToast('Task created');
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
      await apiRequest(`/tasks/${confirmDel.id}`, { method: 'DELETE' });
      addToast('Task deleted');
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
        <PageHeader title="Tasks" sectionKey="tasks" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Task Management"
        subtitle="Track calls, demos, proposals, and follow-up activities with DB-driven priorities and statuses."
        sectionKey="tasks"
        actions={
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            <Plus className="w-4 h-4" /> New Task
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
            placeholder="Search tasks..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Statuses</option>
          {(options.task_status || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
        </select>
        <select value={priorityFilter} onChange={(e) => { setPage(1); setPriorityFilter(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Priorities</option>
          {(options.task_priority || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No tasks found" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Task</th>
                  <th className="px-5 py-3 text-left">Type</th>
                  <th className="px-5 py-3 text-left">Priority</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Assignee / Due</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{t.title}</p>
                      <p className="text-xs text-slate-400 truncate max-w-xs">{t.description || '—'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{t.type_label || '—'}</td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: t.priority_color || '#64748b' }}>
                        {t.priority_label || 'Medium'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: t.status_color || '#3b82f6' }}>
                        {t.status_label || 'Pending'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-700">{t.assignee_name || 'Unassigned'}</p>
                      <p className="text-xs text-slate-400">Due {formatDate(t.due_date)}</p>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1">
                        {t.status_value !== 'completed' && (
                          <button onClick={() => markCompleted(t)} title="Mark Completed" className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50">
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button onClick={() => openEdit(t)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => setConfirmDel(t)} className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
                          <Trash2 className="w-4 h-4" />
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Task' : 'New Task'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Task Title *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Type (DB Dropdown)</label>
              <select value={form.type_option_id} onChange={(e) => setForm({ ...form, type_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select</option>
                {(options.task_type || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Priority (DB Dropdown)</label>
              <select value={form.priority_option_id} onChange={(e) => setForm({ ...form, priority_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select</option>
                {(options.task_priority || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status (DB Dropdown)</label>
              <select value={form.status_option_id} onChange={(e) => setForm({ ...form, status_option_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Select</option>
                {(options.task_status || []).map((o) => <option key={o.id} value={o.id}>{o.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Assignee</label>
              <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {owners.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Related Entity (DB Dropdown)</label>
              <select value={form.entity_type} onChange={(e) => setForm({ ...form, entity_type: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {(options.task_entity_type || []).map((o) => <option key={o.id} value={o.option_value}>{o.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Task'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Task"
        message={`Delete task "${confirmDel?.title}"?`}
      />
    </div>
  );
}
