import { useEffect, useState } from 'react';
import {
  Bot,
  Play,
  CheckCircle2,
  XCircle,
  Copy,
  Save,
  AlertTriangle,
  Clock,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader } from '../components/PageHeader';
import { ErrorBanner, LoadingBlock } from '../components/StateBlocks';
import { formatDateTime } from '../utils/formatters';

export function AiAgentsPage() {
  const { user, selectedFirmId } = useAuth();
  const { addToast } = useToast();

  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [executions, setExecutions] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [leads, setLeads] = useState([]);
  const [deals, setDeals] = useState([]);
  const [params, setParams] = useState({});
  const [simulateFailover, setSimulateFailover] = useState(false);

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [latestRun, setLatestRun] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [agRes, exRes, drRes] = await Promise.all([
        apiRequest('/ai/agents'),
        apiRequest('/ai/agents/executions'),
        apiRequest('/ai/drafts'),
      ]);
      const list = agRes.data || [];
      setAgents(list);
      setExecutions(exRes.data || []);
      setDrafts(drRes.data || []);
      if (list.length && (!selectedAgent || !list.some((a) => a.agent_key === selectedAgent.agent_key))) {
        setSelectedAgent(list[0]);
      }

      if (user?.role !== 'super_app_admin' || selectedFirmId) {
        const [lRes, dRes] = await Promise.all([
          apiRequest('/leads?is_converted=false&limit=50'),
          apiRequest('/deals?status=open&limit=50'),
        ]);
        setLeads(lRes.data || []);
        setDeals(dRes.data || []);
      } else {
        setLeads([]);
        setDeals([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [selectedFirmId]);

  const handleRunAgent = async (e) => {
    e.preventDefault();
    if (!selectedAgent) return;
    setRunning(true);
    setError('');
    try {
      const res = await apiRequest(`/ai/agents/${encodeURIComponent(selectedAgent.agent_key)}/run`, {
        method: 'POST',
        body: { params, simulatePrimaryFailure: simulateFailover },
      });
      setLatestRun(res.data);
      addToast(`${selectedAgent.name} completed`);
      load();
    } catch (err) {
      setError(err.message);
      addToast(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleApproveTasks = async (logId) => {
    try {
      const res = await apiRequest(`/ai/agents/executions/${logId}/approve-tasks`, { method: 'POST' });
      addToast(`Created ${res.data.createdTaskIds.length} tasks in MySQL!`);
      if (latestRun?.execution?.id === logId) {
        setLatestRun({
          ...latestRun,
          execution: { ...latestRun.execution, approval_status: 'approved' },
        });
      }
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRejectTasks = async (logId) => {
    try {
      await apiRequest(`/ai/agents/executions/${logId}/reject-tasks`, { method: 'POST' });
      addToast('Task proposal rejected', 'info');
      if (latestRun?.execution?.id === logId) {
        setLatestRun({
          ...latestRun,
          execution: { ...latestRun.execution, approval_status: 'rejected' },
        });
      }
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSaveDraft = async () => {
    if (!latestRun?.result?.text) return;
    const raw = latestRun.result.text;
    const lines = raw.split('\n');
    const subjectLine = lines.find((l) => l.toLowerCase().startsWith('subject:'));
    const subject = subjectLine ? subjectLine.replace(/^subject:\s*/i, '').trim() : 'FirmFlow AI Outreach Draft';
    try {
      await apiRequest('/ai/drafts', {
        method: 'POST',
        body: {
          subject,
          body: raw,
          agent_id: selectedAgent?.id || null,
          is_sandbox: Boolean(latestRun.result.isSandbox),
        },
      });
      addToast('Email draft saved to MySQL');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const copyOutput = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast('Copied to clipboard');
    } catch {
      addToast('Copy failed', 'error');
    }
  };

  const inputFields = selectedAgent
    ? Array.isArray(selectedAgent.input_schema_json)
      ? selectedAgent.input_schema_json
      : (() => {
          try {
            return JSON.parse(selectedAgent.input_schema_json || '[]');
          } catch {
            return [];
          }
        })()
    : [];

  const supportedRoles = selectedAgent
    ? Array.isArray(selectedAgent.supported_roles_json)
      ? selectedAgent.supported_roles_json
      : (() => {
          try {
            return JSON.parse(selectedAgent.supported_roles_json || '[]');
          } catch {
            return [selectedAgent.target_role];
          }
        })()
    : [];

  return (
    <div>
      <PageHeader
        title="CRM AI Agents Studio"
        subtitle="Role-scoped LLM agents powered by live MySQL CRM data, configured API keys, and automatic failover."
        sectionKey="ai_agents"
        actions={
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          {/* Agent Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {agents.map((ag) => {
              const roles = Array.isArray(ag.supported_roles_json)
                ? ag.supported_roles_json
                : (() => {
                    try {
                      return JSON.parse(ag.supported_roles_json || '[]');
                    } catch {
                      return [ag.target_role];
                    }
                  })();
              const active = selectedAgent?.agent_key === ag.agent_key;
              return (
                <button
                  key={ag.agent_key}
                  type="button"
                  onClick={() => {
                    setSelectedAgent(ag);
                    setParams({});
                    setLatestRun(null);
                  }}
                  className={`text-left p-4 rounded-2xl border transition ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <Bot className={`w-5 h-5 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {ag.task_type}
                    </span>
                  </div>
                  <h3 className="font-semibold text-sm text-slate-900">{ag.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{ag.description}</p>
                  <div className="flex flex-wrap gap-1 mt-2.5">
                    {roles.map((r) => (
                      <span key={r} className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                        {r}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Agent Runner & Output */}
          {selectedAgent && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <form onSubmit={handleRunAgent} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <h2 className="text-base font-bold text-slate-900">{selectedAgent.name}</h2>
                  </div>
                  <p className="text-xs text-slate-600">{selectedAgent.automated_task_desc || selectedAgent.description}</p>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Authorized Roles: <strong>{supportedRoles.join(', ')}</strong>
                  </p>
                </div>

                {inputFields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">{field.label}</label>
                    {field.type === 'select' ? (
                      <select
                        value={params[field.key] || field.options?.[0] || ''}
                        onChange={(e) => setParams({ ...params, [field.key]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      >
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : field.type === 'lead_select' ? (
                      <select
                        value={params[field.key] || ''}
                        onChange={(e) => setParams({ ...params, [field.key]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      >
                        <option value="">All Active Unconverted Leads</option>
                        {leads.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.first_name} {l.last_name} ({l.company_name || 'Individual'})
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'deal_select' ? (
                      <select
                        value={params[field.key] || ''}
                        onChange={(e) => setParams({ ...params, [field.key]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      >
                        <option value="">All Open Pipeline Deals</option>
                        {deals.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title} ({d.stage_name})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={params[field.key] || ''}
                        onChange={(e) => setParams({ ...params, [field.key]: e.target.value })}
                        placeholder={field.placeholder || ''}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    )}
                  </div>
                ))}

                <label className="flex items-center gap-2 text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-xl p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateFailover}
                    onChange={(e) => setSimulateFailover(e.target.checked)}
                  />
                  <span>Simulate primary key 429 rate-limit to test automatic failover &amp; MySQL logging</span>
                </label>

                <button
                  type="submit"
                  disabled={running}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Play className="w-4 h-4" />
                  {running ? 'Running Agent...' : `Run ${selectedAgent.name}`}
                </button>
              </form>

              <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-4">
                  <h3 className="text-base font-semibold text-slate-900">Agent Execution Output</h3>
                  {latestRun && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${latestRun.result.isSandbox ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {latestRun.result.isSandbox ? 'Local Sandbox Mode' : 'Live LLM Output'}
                      </span>
                      <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {latestRun.result.providerUsed} / {latestRun.result.modelUsed}
                      </span>
                      {latestRun.result.failoverOccurred && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800">
                          <AlertTriangle className="w-3 h-3" /> Failover Used
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!latestRun ? (
                  <div className="flex-1 flex items-center justify-center text-center py-12 text-sm text-slate-400">
                    Configure optional parameters and click <strong>Run {selectedAgent.name}</strong> to analyze authorized MySQL CRM data.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {latestRun.result.imageUrl && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                        <img src={latestRun.result.imageUrl} alt="AI Generated Marketing Visual" className="w-full rounded-lg" />
                      </div>
                    )}

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                      {latestRun.result.text}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                      <span>
                        Tokens: <strong>{latestRun.result.totalTokens}</strong> ({latestRun.result.promptTokens} prompt / {latestRun.result.completionTokens} completion) · Latency: {latestRun.execution?.latency_ms}ms
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => copyOutput(latestRun.result.text)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                        {selectedAgent.agent_key === 'email_drafting_agent' && (
                          <button
                            onClick={handleSaveDraft}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                          >
                            <Save className="w-3.5 h-3.5" /> Save Draft to MySQL
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Human Approval Gate for Task Automation Agent */}
                    {selectedAgent.agent_key === 'task_automation_agent' &&
                      latestRun.execution?.approval_status === 'pending_approval' && (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-indigo-950">Human Approval Required</p>
                            <p className="text-xs text-indigo-700">
                              Review the {latestRun.suggestedTasks?.length || 0} proposed tasks above before persisting them to the MySQL `tasks` table.
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleRejectTasks(latestRun.execution.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-700 text-xs font-semibold hover:bg-red-50"
                            >
                              <XCircle className="w-4 h-4" /> Reject
                            </button>
                            <button
                              onClick={() => handleApproveTasks(latestRun.execution.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-4 h-4" /> Approve &amp; Create Tasks
                            </button>
                          </div>
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Saved Drafts & Execution History */}
          {drafts.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-3">Saved AI Email Drafts</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {drafts.map((dr) => (
                  <div key={dr.id} className="rounded-xl border border-slate-200 p-4 text-sm">
                    <div className="flex items-center justify-between mb-1">
                      <strong className="text-slate-900">{dr.subject}</strong>
                      <span className="text-[11px] text-slate-400">{formatDateTime(dr.created_at)}</span>
                    </div>
                    <p className="text-xs text-slate-600 whitespace-pre-line line-clamp-4">{dr.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" /> AI Agent Execution History
              </h3>
              <span className="text-xs text-slate-400">Persisted in MySQL (`ai_execution_logs`)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-5 py-3 text-left">Timestamp</th>
                    <th className="px-5 py-3 text-left">Agent</th>
                    <th className="px-5 py-3 text-left">Provider / Model</th>
                    <th className="px-5 py-3 text-right">Tokens</th>
                    <th className="px-5 py-3 text-left">Mode &amp; Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {executions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-slate-400">No agent runs recorded yet.</td>
                    </tr>
                  ) : (
                    executions.map((ex) => (
                      <tr key={ex.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 text-xs text-slate-500">{formatDateTime(ex.created_at)}</td>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {ex.agent_name || ex.task_type}
                          <span className="block text-xs text-slate-400">{ex.actor_name}</span>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs">{ex.provider_used || '—'} / {ex.model_used || '—'}</td>
                        <td className="px-5 py-3 text-right">{ex.total_tokens || 0}</td>
                        <td className="px-5 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${ex.is_sandbox ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'}`}>
                              {ex.is_sandbox ? 'Sandbox' : 'Live'}
                            </span>
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${ex.status === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                              {ex.status}
                            </span>
                            {Boolean(ex.failover_occurred) && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                                Failover
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
