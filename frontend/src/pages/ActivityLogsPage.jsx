import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingBlock } from '../components/StateBlocks';
import { formatDateTime } from '../utils/formatters';

export function ActivityLogsPage() {
  const { selectedFirmId } = useAuth();
  const { options: dd } = useDropdowns(['audit_entity_type']);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(
        `/activity-logs?search=${encodeURIComponent(search)}&entity_type=${encodeURIComponent(entityType)}&page=${page}&limit=15`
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
  }, [page, search, entityType, selectedFirmId]);

  return (
    <div>
      <PageHeader
        title="Activity & Audit Logs"
        subtitle="Immutable chronological audit trail isolated by tenant."
        sectionKey="activity_logs"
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
            placeholder="Search action descriptions or actor..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select value={entityType} onChange={(e) => { setPage(1); setEntityType(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Entities</option>
          {(dd.audit_entity_type || []).map((o) => (
            <option key={o.id} value={o.option_value}>{o.option_label}</option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title="No activity logs yet" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Timestamp</th>
                  <th className="px-5 py-3 text-left">Actor</th>
                  <th className="px-5 py-3 text-left">Action</th>
                  <th className="px-5 py-3 text-left">Entity</th>
                  <th className="px-5 py-3 text-left">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                    <td className="px-5 py-3">
                      <span className="font-medium text-slate-800">{log.actor_name || 'System'}</span>
                      <span className="text-xs text-slate-400 block">{log.user_role || 'system'}</span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-indigo-700">{log.action}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">{log.entity_type} #{log.entity_id || '—'}</td>
                    <td className="px-5 py-3 text-slate-700">{log.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
