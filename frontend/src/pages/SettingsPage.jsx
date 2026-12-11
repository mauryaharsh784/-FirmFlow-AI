import { useEffect, useState } from 'react';
import {
  Coins,
  ListChecks,
  HelpCircle,
  Kanban,
  KeyRound,
  Plus,
  Edit2,
  Power,
  Trash2,
  ArrowUp,
  ArrowDown,
  PlugZap,
  Star,
  ShieldAlert,
  FolderPlus,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDropdowns } from '../hooks/useDropdowns';
import { PageHeader } from '../components/PageHeader';
import { Modal } from '../components/Modal';
import { ErrorBanner, LoadingBlock } from '../components/StateBlocks';
import { formatDateTime } from '../utils/formatters';

export function SettingsPage() {
  const { user, activeFirm, selectedFirmId, refreshSession } = useAuth();
  const { addToast } = useToast();
  const { options: sysDropdowns } = useDropdowns(['ai_provider', 'ai_task_category']);
  const isAdmin = user?.role === 'super_app_admin' || user?.role === 'firm_admin';

  const [tab, setTab] = useState('api_keys');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Currency & FX state
  const [currencies, setCurrencies] = useState([]);
  const [rates, setRates] = useState([]);
  const [baseCurrency, setBaseCurrency] = useState(activeFirm?.base_currency_code || 'USD');
  const [fxForm, setFxForm] = useState({ from_currency: 'USD', to_currency: 'INR', rate: '84.00', is_demo_rate: false });

  // Dropdown state
  const [categories, setCategories] = useState([]);
  const [selectedCat, setSelectedCat] = useState('lead_source');
  const [ddOptions, setDdOptions] = useState([]);
  const [ddModal, setDdModal] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [ddEditing, setDdEditing] = useState(null);
  const [ddForm, setDdForm] = useState({ option_label: '', option_value: '', color_hex: '#4f46e5', sort_order: 10 });
  const [catForm, setCatForm] = useState({ category_key: '', label: '', description: '' });

  // Help topics state
  const [helpTopics, setHelpTopics] = useState([]);
  const [helpModal, setHelpModal] = useState(false);
  const [helpForm, setHelpForm] = useState({ section_key: '', title: '', summary: '', content_markdown: '', tipsText: '' });

  // Pipeline stages state
  const [stages, setStages] = useState([]);
  const [stageForm, setStageForm] = useState({ name: '', probability_pct: 40, color_hex: '#4f46e5', sort_order: 5 });

  // AI Keys, Catalog, Routes & Failover state
  const [aiKeys, setAiKeys] = useState([]);
  const [aiCatalog, setAiCatalog] = useState([]);
  const [aiRoutes, setAiRoutes] = useState([]);
  const [failoverEvents, setFailoverEvents] = useState([]);
  const [keyModal, setKeyModal] = useState(false);
  const [editingKey, setEditingKey] = useState(null);
  const [testingKeyId, setTestingKeyId] = useState(null);
  const [keyForm, setKeyForm] = useState({
    provider: 'google_gemini',
    key_label: '',
    api_key: '',
    model_default: '',
    base_url: '',
    priority_order: 1,
    monthly_token_limit: 1000000,
    is_primary: false,
  });

  const [routeModal, setRouteModal] = useState(false);
  const [routeForm, setRouteForm] = useState({
    task_type: 'text_generation',
    primary_provider: 'local_sandbox',
    primary_model: 'firmflow-sandbox-llm-v1',
    primary_key_id: '',
    fallback_provider: 'google_gemini',
    fallback_model: 'gemini-2.5-flash',
    backup_key_id: '',
  });

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [curRes, rateRes, catRes, ddRes, helpRes, catalogRes, routeRes, failRes] = await Promise.all([
        apiRequest('/currencies/currencies'),
        apiRequest('/currencies/rates'),
        apiRequest('/dropdowns/categories'),
        apiRequest(`/dropdowns?category=${encodeURIComponent(selectedCat)}&includeInactive=true`),
        apiRequest('/help'),
        apiRequest('/ai/catalog'),
        apiRequest('/ai/routes'),
        apiRequest('/ai/failover-events'),
      ]);
      setCurrencies(curRes.data || []);
      setRates(rateRes.data || []);
      setCategories(catRes.data || []);
      setDdOptions(ddRes.data || []);
      setHelpTopics(helpRes.data || []);
      setAiCatalog(catalogRes.data || []);
      setAiRoutes(routeRes.data || []);
      setFailoverEvents(failRes.data || []);
      setBaseCurrency(activeFirm?.base_currency_code || 'USD');

      if (activeFirm?.id) {
        const stRes = await apiRequest('/pipeline-stages?includeInactive=true');
        setStages(stRes.data || []);
      } else {
        setStages([]);
      }

      if (isAdmin) {
        const keyRes = await apiRequest('/ai/keys');
        setAiKeys(keyRes.data || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [selectedFirmId, selectedCat]);

  const updateFirmBaseCurrency = async () => {
    try {
      await apiRequest('/currencies/firm-base-currency', {
        method: 'PUT',
        body: { base_currency_code: baseCurrency },
      });
      addToast(`Firm base currency updated to ${baseCurrency}`);
      await refreshSession();
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveFxRate = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/currencies/rates', { method: 'POST', body: fxForm });
      addToast('Exchange rate saved');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const createCategory = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/dropdowns/categories', { method: 'POST', body: catForm });
      addToast(`Category "${res.data.label}" created`);
      setCatModal(false);
      setCatForm({ category_key: '', label: '', description: '' });
      setSelectedCat(res.data.category_key);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveDropdownOption = async (e) => {
    e.preventDefault();
    try {
      if (ddEditing) {
        await apiRequest(`/dropdowns/options/${ddEditing.id}`, { method: 'PUT', body: ddForm });
        addToast('Dropdown option updated');
      } else {
        await apiRequest('/dropdowns/options', { method: 'POST', body: { ...ddForm, category_key: selectedCat } });
        addToast('Dropdown option added');
      }
      setDdModal(false);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleDropdown = async (opt) => {
    try {
      await apiRequest(`/dropdowns/options/${opt.id}/toggle`, { method: 'PATCH' });
      addToast(`Option "${opt.option_label}" ${opt.is_active ? 'deactivated' : 'activated'}`);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const moveDropdownOrder = async (idx, dir) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= ddOptions.length) return;
    const a = ddOptions[idx];
    const b = ddOptions[swapIdx];
    try {
      await apiRequest('/dropdowns/options/reorder', {
        method: 'POST',
        body: {
          items: [
            { id: a.id, sort_order: b.sort_order },
            { id: b.id, sort_order: a.sort_order },
          ],
        },
      });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveHelpTopic = async (e) => {
    e.preventDefault();
    try {
      const tips = helpForm.tipsText.split('\n').map((s) => s.trim()).filter(Boolean);
      await apiRequest(`/help/${encodeURIComponent(helpForm.section_key)}`, {
        method: 'PUT',
        body: { title: helpForm.title, summary: helpForm.summary, content_markdown: helpForm.content_markdown, tips_json: tips },
      });
      addToast('Contextual help updated in MySQL');
      setHelpModal(false);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const addStage = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/pipeline-stages', { method: 'POST', body: stageForm });
      addToast('Pipeline stage added');
      setStageForm({ name: '', probability_pct: 40, color_hex: '#4f46e5', sort_order: 5 });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const openAddKey = () => {
    setEditingKey(null);
    const defaultProv = sysDropdowns.ai_provider?.[0]?.option_value || 'google_gemini';
    const firstModel = aiCatalog.find((m) => m.provider === defaultProv)?.model_id || '';
    setKeyForm({
      provider: defaultProv,
      key_label: '',
      api_key: '',
      model_default: firstModel,
      base_url: '',
      priority_order: aiKeys.length + 1,
      monthly_token_limit: 1000000,
      is_primary: aiKeys.length === 0,
    });
    setKeyModal(true);
  };

  const openEditKey = (k) => {
    setEditingKey(k);
    setKeyForm({
      provider: k.provider,
      key_label: k.key_label,
      api_key: '',
      model_default: k.model_default || '',
      base_url: k.base_url || '',
      priority_order: k.priority_order,
      monthly_token_limit: k.monthly_token_limit || 1000000,
      is_primary: Boolean(k.is_primary),
    });
    setKeyModal(true);
  };

  const saveAiKey = async (e) => {
    e.preventDefault();
    try {
      if (editingKey) {
        await apiRequest(`/ai/keys/${editingKey.id}`, { method: 'PUT', body: keyForm });
        addToast('API key configuration updated');
      } else {
        await apiRequest('/ai/keys', { method: 'POST', body: keyForm });
        addToast('Encrypted & masked API key saved');
      }
      setKeyModal(false);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const setPrimaryKey = async (k) => {
    try {
      await apiRequest(`/ai/keys/${k.id}/primary`, { method: 'PATCH' });
      addToast(`"${k.key_label}" selected as primary key`);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const testKey = async (k) => {
    setTestingKeyId(k.id);
    try {
      const res = await apiRequest(`/ai/keys/${k.id}/test`, { method: 'POST' });
      addToast(`${k.key_label}: ${res.data.message}`, res.data.connected ? 'success' : 'error');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setTestingKeyId(null);
    }
  };

  const toggleAiKey = async (k) => {
    try {
      await apiRequest(`/ai/keys/${k.id}/toggle`, { method: 'PATCH' });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteAiKey = async (k) => {
    try {
      await apiRequest(`/ai/keys/${k.id}`, { method: 'DELETE' });
      addToast('API key removed');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const openEditRoute = (r) => {
    setRouteForm({
      task_type: r.task_type,
      primary_provider: r.primary_provider,
      primary_model: r.primary_model,
      primary_key_id: r.primary_key_id || '',
      fallback_provider: r.fallback_provider || 'local_sandbox',
      fallback_model: r.fallback_model || 'firmflow-sandbox-llm-v1',
      backup_key_id: r.backup_key_id || '',
    });
    setRouteModal(true);
  };

  const saveRoute = async (e) => {
    e.preventDefault();
    try {
      await apiRequest(`/ai/routes/${encodeURIComponent(routeForm.task_type)}`, {
        method: 'PUT',
        body: routeForm,
      });
      addToast(`Task routing updated for ${routeForm.task_type}`);
      setRouteModal(false);
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const selectedCatObj = categories.find((c) => c.category_key === selectedCat);
  const isCatLocked = Boolean(selectedCatObj?.is_system_locked);

  const modelsForTaskAndProvider = (taskType, provider) => {
    return aiCatalog.filter((m) => {
      if (m.provider !== provider) return false;
      const tasks = Array.isArray(m.supported_tasks_json)
        ? m.supported_tasks_json
        : JSON.parse(m.supported_tasks_json || '[]');
      return !taskType || tasks.includes(taskType);
    });
  };

  const tabs = [
    { id: 'api_keys', label: 'API Keys & AI Failover', icon: KeyRound },
    { id: 'dropdowns', label: 'Dropdown Management', icon: ListChecks },
    { id: 'currency', label: 'Currencies & FX', icon: Coins },
    { id: 'help', label: 'Contextual Help', icon: HelpCircle },
    { id: 'pipeline', label: 'Pipeline Stages', icon: Kanban },
  ];

  return (
    <div>
      <PageHeader
        title="Settings & Dynamic Configuration"
        subtitle="Configure encrypted LLM API keys, failover routing, database-driven dropdowns, FX rates, and contextual help."
        sectionKey="settings"
      />

      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
                tab === t.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAll} />}
      {loading ? (
        <LoadingBlock />
      ) : (
        <>
          {/* TAB 1: API KEYS, TASK ROUTING & FAILOVER (Prompt 7) */}
          {tab === 'api_keys' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">API Keys &amp; Backup Failover Vault</h3>
                    <p className="text-xs text-slate-500">Keys are encrypted at rest with AES-256-GCM and masked in all UI views.</p>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={openAddKey}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                    >
                      <Plus className="w-4 h-4" /> Add API Key
                    </button>
                  )}
                </div>

                {!isAdmin ? (
                  <p className="p-6 text-sm text-slate-500">Only Super App Admins and Firm Admins can manage API keys.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                        <tr>
                          <th className="px-4 py-3 text-left">Key Label &amp; Provider</th>
                          <th className="px-4 py-3 text-left">Masked Key</th>
                          <th className="px-4 py-3 text-left">Priority &amp; Role</th>
                          <th className="px-4 py-3 text-left">Token Usage / Limit</th>
                          <th className="px-4 py-3 text-left">Status &amp; Last Used</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {aiKeys.map((k) => {
                          const pct = Math.min(100, Math.round(((k.token_usage_total || 0) / Math.max(1, k.monthly_token_limit || 1)) * 100));
                          return (
                            <tr key={k.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                                  {k.key_label}
                                  {Boolean(k.is_primary) && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                                      <Star className="w-2.5 h-2.5 fill-indigo-600" /> Primary
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500">
                                  {k.provider} · {k.model_default || 'Default model'} · {k.firm_name || 'Global'}
                                </p>
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-700">{k.key_masked}</td>
                              <td className="px-4 py-3 text-xs">
                                Priority #{k.priority_order}
                                <span className="block text-slate-400">{k.is_active ? 'Active' : 'Inactive'}</span>
                              </td>
                              <td className="px-4 py-3 min-w-[160px]">
                                <div className="text-xs text-slate-700 mb-1">
                                  {(k.token_usage_total || 0).toLocaleString()} / {(k.monthly_token_limit || 0).toLocaleString()}
                                </div>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div className="h-full bg-indigo-600" style={{ width: `${pct}%` }} />
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <span className={`px-2 py-0.5 rounded-full font-semibold ${
                                  k.connection_status === 'connected'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : k.connection_status === 'rate_limited'
                                      ? 'bg-amber-100 text-amber-800'
                                      : k.connection_status === 'error'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-slate-100 text-slate-600'
                                }`}>
                                  {k.connection_status}
                                </span>
                                <span className="block text-slate-400 mt-1">
                                  Used: {formatDateTime(k.last_used_at)}
                                </span>
                                {k.last_error && (
                                  <span className="block text-red-600 truncate max-w-[180px]" title={k.last_error}>
                                    {k.last_error}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex gap-1">
                                  <button
                                    onClick={() => testKey(k)}
                                    disabled={testingKeyId === k.id}
                                    title="Test Connectivity"
                                    className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                                  >
                                    <PlugZap className="w-4 h-4" />
                                  </button>
                                  {!k.is_primary && (
                                    <button onClick={() => setPrimaryKey(k)} title="Set as Primary" className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50">
                                      <Star className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button onClick={() => openEditKey(k)} title="Edit" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => toggleAiKey(k)} title="Activate/Deactivate" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                                    <Power className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => deleteAiKey(k)} title="Remove" className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Task-Based Model Routing */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-base font-semibold text-slate-900">Task-Based Model Routing</h3>
                  <p className="text-xs text-slate-500">Assign task-compatible primary and fallback models per AI capability.</p>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-5 py-3 text-left">Task Category</th>
                      <th className="px-5 py-3 text-left">Primary Provider &amp; Model</th>
                      <th className="px-5 py-3 text-left">Authorized Backup / Failover</th>
                      {isAdmin && <th className="px-5 py-3 text-right">Configure</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {aiRoutes.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {r.task_label || r.task_type}
                          <span className="block font-mono text-[11px] text-slate-400">{r.task_type}</span>
                        </td>
                        <td className="px-5 py-3">
                          {r.primary_provider} / <strong>{r.primary_model}</strong>
                          {r.primary_key_label && <span className="block text-xs text-slate-400">Key: {r.primary_key_label}</span>}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {r.fallback_provider ? `${r.fallback_provider} / ${r.fallback_model}` : 'Auto next active key'}
                          {r.backup_key_label && <span className="block text-xs text-slate-400">Key: {r.backup_key_label}</span>}
                        </td>
                        {isAdmin && (
                          <td className="px-5 py-3 text-right">
                            <button onClick={() => openEditRoute(r)} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50">
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Failover Events Audit */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">Automatic Failover Events Log (`ai_failover_events`)</h3>
                  <span className="text-xs text-slate-400">Live &amp; Sandbox failover transitions</span>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-5 py-3 text-left">Timestamp</th>
                      <th className="px-5 py-3 text-left">Task</th>
                      <th className="px-5 py-3 text-left">Failover Transition</th>
                      <th className="px-5 py-3 text-left">Reason &amp; Backoff</th>
                      <th className="px-5 py-3 text-left">Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {failoverEvents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                          No failover events logged yet. Use the &quot;Simulate primary key 429&quot; toggle in AI Agents to demonstrate automatic failover.
                        </td>
                      </tr>
                    ) : (
                      failoverEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-5 py-3 text-xs text-slate-500">{formatDateTime(ev.created_at)}</td>
                          <td className="px-5 py-3 font-mono text-xs">{ev.task_type}</td>
                          <td className="px-5 py-3 text-xs">
                            <strong>{ev.from_provider}</strong> ({ev.from_model}) → <strong>{ev.to_provider}</strong> ({ev.to_model})
                          </td>
                          <td className="px-5 py-3 text-xs text-slate-700">{ev.reason} ({ev.backoff_ms}ms backoff)</td>
                          <td className="px-5 py-3">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${ev.is_sandbox ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'}`}>
                              {ev.is_sandbox ? 'Sandbox Demo' : 'Live Failover'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: DROPDOWN MANAGEMENT (Prompt 11) */}
          {tab === 'dropdowns' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-semibold text-slate-700">Category:</label>
                  <select value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    {categories.map((c) => (
                      <option key={c.category_key} value={c.category_key}>
                        {c.label} {c.is_system_locked ? '(System Protected)' : ''}
                      </option>
                    ))}
                  </select>
                  {isCatLocked && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      <ShieldAlert className="w-3.5 h-3.5" /> Protected RBAC / System Category
                    </span>
                  )}
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCatModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                    >
                      <FolderPlus className="w-4 h-4" /> New Category
                    </button>
                    {!isCatLocked && (
                      <button
                        onClick={() => {
                          setDdEditing(null);
                          setDdForm({ option_label: '', option_value: '', color_hex: '#4f46e5', sort_order: ddOptions.length + 1 });
                          setDdModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                      >
                        <Plus className="w-4 h-4" /> Add Option
                      </button>
                    )}
                  </div>
                )}
              </div>

              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Label</th>
                    <th className="px-4 py-2.5 text-left">Value Key</th>
                    <th className="px-4 py-2.5 text-left">Scope</th>
                    <th className="px-4 py-2.5 text-left">Order</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                    {isAdmin && <th className="px-4 py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ddOptions.map((opt, idx) => {
                    const editable = !isCatLocked && (user?.role === 'super_app_admin' || opt.firm_id === activeFirm?.id);
                    return (
                      <tr key={opt.id}>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-2 font-medium">
                            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: opt.color_hex }} />
                            {opt.option_label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">{opt.option_value}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{opt.firm_id ? 'Firm Specific' : 'Global Default'}</td>
                        <td className="px-4 py-3">{opt.sort_order}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${opt.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                            {opt.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-right">
                            {editable ? (
                              <div className="inline-flex gap-1">
                                <button onClick={() => moveDropdownOrder(idx, -1)} className="p-1 text-slate-500 hover:bg-slate-100 rounded"><ArrowUp className="w-3.5 h-3.5" /></button>
                                <button onClick={() => moveDropdownOrder(idx, 1)} className="p-1 text-slate-500 hover:bg-slate-100 rounded"><ArrowDown className="w-3.5 h-3.5" /></button>
                                <button
                                  onClick={() => {
                                    setDdEditing(opt);
                                    setDdForm({ option_label: opt.option_label, option_value: opt.option_value, color_hex: opt.color_hex, sort_order: opt.sort_order });
                                    setDdModal(true);
                                  }}
                                  className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => toggleDropdown(opt)} className="p-1 text-amber-600 hover:bg-amber-50 rounded" title="Activate/Deactivate">
                                  <Power className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">{isCatLocked ? 'Protected' : 'Global default'}</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: CURRENCY & FX */}
          {tab === 'currency' && (
            <div className="space-y-6">
              {activeFirm && isAdmin && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">Firm Base Currency ({activeFirm.name})</h3>
                    <p className="text-xs text-slate-500 mt-0.5">All KPIs, charts, and pipeline totals convert into this currency.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                      {currencies.map((c) => <option key={c.code} value={c.code}>{c.code} ({c.symbol}) - {c.name}</option>)}
                    </select>
                    <button onClick={updateFirmBaseCurrency} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                      Update Base Currency
                    </button>
                  </div>
                </div>
              )}

              {isAdmin && (
                <form onSubmit={saveFxRate} className="bg-white rounded-2xl border border-slate-200 p-6">
                  <h3 className="text-base font-semibold text-slate-900 mb-3">Configure Exchange Rate</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">From</label>
                      <select value={fxForm.from_currency} onChange={(e) => setFxForm({ ...fxForm, from_currency: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                        {currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">To</label>
                      <select value={fxForm.to_currency} onChange={(e) => setFxForm({ ...fxForm, to_currency: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                        {currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Rate</label>
                      <input type="number" step="0.000001" min="0.000001" required value={fxForm.rate} onChange={(e) => setFxForm({ ...fxForm, rate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                      Save FX Rate
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">Active Exchange Rates</h3>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                    Seeded values are Demonstration Rates
                  </span>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-5 py-3 text-left">Pair</th>
                      <th className="px-5 py-3 text-right">Rate</th>
                      <th className="px-5 py-3 text-left">Scope</th>
                      <th className="px-5 py-3 text-left">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rates.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3 font-semibold">{r.from_currency} → {r.to_currency}</td>
                        <td className="px-5 py-3 text-right font-mono">{r.rate}</td>
                        <td className="px-5 py-3 text-slate-600">{r.firm_name || 'Global Default'}</td>
                        <td className="px-5 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.is_demo_rate ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                            {r.is_demo_rate ? 'Demonstration Rate' : 'Custom Configured'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: CONTEXTUAL HELP */}
          {tab === 'help' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Database-Driven Help Topics (`?` Icon Content)</h3>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setHelpForm({ section_key: 'dashboard', title: '', summary: '', content_markdown: '', tipsText: '' });
                      setHelpModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add / Override Topic
                  </button>
                )}
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-3 text-left">Section Key</th>
                    <th className="px-5 py-3 text-left">Title &amp; Summary</th>
                    <th className="px-5 py-3 text-left">Scope</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Edit</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {helpTopics.map((h) => {
                    const tips = Array.isArray(h.tips_json) ? h.tips_json : (() => { try { return JSON.parse(h.tips_json || '[]'); } catch { return []; } })();
                    return (
                      <tr key={h.id}>
                        <td className="px-5 py-3 font-mono text-xs text-indigo-700">{h.section_key}</td>
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-900">{h.title}</p>
                          <p className="text-xs text-slate-500">{h.summary}</p>
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-500">{h.firm_id ? 'Firm Override' : 'Global Default'}</td>
                        {isAdmin && (
                          <td className="px-5 py-3 text-right">
                            <button
                              onClick={() => {
                                setHelpForm({
                                  section_key: h.section_key,
                                  title: h.title,
                                  summary: h.summary,
                                  content_markdown: h.content_markdown,
                                  tipsText: tips.join('\n'),
                                });
                                setHelpModal(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 5: PIPELINE STAGES */}
          {tab === 'pipeline' && (
            <div className="space-y-6">
              {!activeFirm ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  Select a firm context in the header to configure its pipeline stages.
                </div>
              ) : (
                <>
                  {isAdmin && (
                    <form onSubmit={addStage} className="bg-white rounded-2xl border border-slate-200 p-6 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Stage Name *</label>
                        <input required value={stageForm.name} onChange={(e) => setStageForm({ ...stageForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Probability %</label>
                        <input type="number" min="0" max="100" value={stageForm.probability_pct} onChange={(e) => setStageForm({ ...stageForm, probability_pct: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Color</label>
                        <input type="color" value={stageForm.color_hex} onChange={(e) => setStageForm({ ...stageForm, color_hex: e.target.value })} className="w-full h-9 rounded-xl border border-slate-300" />
                      </div>
                      <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Add Stage</button>
                    </form>
                  )}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                        <tr>
                          <th className="px-5 py-3 text-left">Order</th>
                          <th className="px-5 py-3 text-left">Stage Name</th>
                          <th className="px-5 py-3 text-right">Win Probability</th>
                          <th className="px-5 py-3 text-left">Outcome Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stages.map((s) => (
                          <tr key={s.id}>
                            <td className="px-5 py-3">{s.sort_order}</td>
                            <td className="px-5 py-3 font-semibold flex items-center gap-2">
                              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color_hex }} />
                              {s.name}
                            </td>
                            <td className="px-5 py-3 text-right">{s.probability_pct}%</td>
                            <td className="px-5 py-3 text-xs">{s.is_won ? 'Closed Won' : s.is_lost ? 'Closed Lost' : 'Open Pipeline'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* Add / Edit API Key Modal */}
      <Modal open={keyModal} onClose={() => setKeyModal(false)} title={editingKey ? 'Edit API Key Configuration' : 'Add LLM API Key'}>
        <form onSubmit={saveAiKey} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Provider (DB Catalog) *</label>
              <select
                disabled={Boolean(editingKey)}
                value={keyForm.provider}
                onChange={(e) => {
                  const prov = e.target.value;
                  const defMod = aiCatalog.find((m) => m.provider === prov)?.model_id || '';
                  setKeyForm({ ...keyForm, provider: prov, model_default: defMod });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
              >
                {(sysDropdowns.ai_provider || []).map((p) => (
                  <option key={p.id} value={p.option_value}>{p.option_label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Model (DB Catalog)</label>
              <select
                value={keyForm.model_default}
                onChange={(e) => setKeyForm({ ...keyForm, model_default: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="">Provider Default</option>
                {aiCatalog.filter((m) => m.provider === keyForm.provider).map((m) => (
                  <option key={m.id} value={m.model_id}>{m.display_name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Key Label *</label>
              <input required value={keyForm.key_label} onChange={(e) => setKeyForm({ ...keyForm, key_label: e.target.value })} placeholder="e.g. Production Gemini Primary" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {editingKey ? 'Replace Secret API Key (leave blank to keep existing)' : 'Secret API Key (Encrypted with AES-256-GCM) *'}
              </label>
              <input type="password" required={!editingKey} minLength={6} value={keyForm.api_key} onChange={(e) => setKeyForm({ ...keyForm, api_key: e.target.value })} placeholder="Paste secret API key..." className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            {keyForm.provider === 'custom' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Compatible Base URL *</label>
                <input required value={keyForm.base_url} onChange={(e) => setKeyForm({ ...keyForm, base_url: e.target.value })} placeholder="https://openrouter.ai/api/v1" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Backup Failover Priority</label>
              <input type="number" min="1" max="100" value={keyForm.priority_order} onChange={(e) => setKeyForm({ ...keyForm, priority_order: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Monthly Token Limit</label>
              <input type="number" min="1000" step="1000" value={keyForm.monthly_token_limit} onChange={(e) => setKeyForm({ ...keyForm, monthly_token_limit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            {!editingKey && (
              <div className="sm:col-span-2 flex items-center gap-2">
                <input type="checkbox" id="primary_key_chk" checked={keyForm.is_primary} onChange={(e) => setKeyForm({ ...keyForm, is_primary: e.target.checked })} />
                <label htmlFor="primary_key_chk" className="text-sm text-slate-700">Set as Primary Key</label>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setKeyModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white">Save Key</button>
          </div>
        </form>
      </Modal>

      {/* Task Route Modal */}
      <Modal open={routeModal} onClose={() => setRouteModal(false)} title={`Configure Routing: ${routeForm.task_type}`}>
        <form onSubmit={saveRoute} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Primary Provider</label>
              <select
                value={routeForm.primary_provider}
                onChange={(e) => {
                  const prov = e.target.value;
                  const compatible = modelsForTaskAndProvider(routeForm.task_type, prov);
                  setRouteForm({ ...routeForm, primary_provider: prov, primary_model: compatible[0]?.model_id || '' });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(sysDropdowns.ai_provider || []).map((p) => <option key={p.id} value={p.option_value}>{p.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Primary Model (Task-Compatible)</label>
              <select
                value={routeForm.primary_model}
                onChange={(e) => setRouteForm({ ...routeForm, primary_model: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {modelsForTaskAndProvider(routeForm.task_type, routeForm.primary_provider).map((m) => (
                  <option key={m.id} value={m.model_id}>{m.display_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fallback Provider</label>
              <select
                value={routeForm.fallback_provider}
                onChange={(e) => {
                  const prov = e.target.value;
                  const compatible = modelsForTaskAndProvider(routeForm.task_type, prov);
                  setRouteForm({ ...routeForm, fallback_provider: prov, fallback_model: compatible[0]?.model_id || '' });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(sysDropdowns.ai_provider || []).map((p) => <option key={p.id} value={p.option_value}>{p.option_label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fallback Model (Task-Compatible)</label>
              <select
                value={routeForm.fallback_model}
                onChange={(e) => setRouteForm({ ...routeForm, fallback_model: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {modelsForTaskAndProvider(routeForm.task_type, routeForm.fallback_provider).map((m) => (
                  <option key={m.id} value={m.model_id}>{m.display_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Primary Key Override</label>
              <select value={routeForm.primary_key_id} onChange={(e) => setRouteForm({ ...routeForm, primary_key_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Auto by Provider &amp; Priority</option>
                {aiKeys.map((k) => <option key={k.id} value={k.id}>{k.key_label} ({k.provider})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Backup Key Override</label>
              <select value={routeForm.backup_key_id} onChange={(e) => setRouteForm({ ...routeForm, backup_key_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="">Auto by Priority</option>
                {aiKeys.map((k) => <option key={k.id} value={k.id}>{k.key_label} ({k.provider})</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRouteModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white">Save Route</button>
          </div>
        </form>
      </Modal>

      {/* Dropdown Option Modal */}
      <Modal open={ddModal} onClose={() => setDdModal(false)} title={ddEditing ? 'Edit Dropdown Option' : 'Add Dropdown Option'}>
        <form onSubmit={saveDropdownOption} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Option Label *</label>
            <input required value={ddForm.option_label} onChange={(e) => setDdForm({ ...ddForm, option_label: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          {!ddEditing && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Option Key (auto if blank)</label>
              <input value={ddForm.option_value} onChange={(e) => setDdForm({ ...ddForm, option_value: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Color</label>
              <input type="color" value={ddForm.color_hex} onChange={(e) => setDdForm({ ...ddForm, color_hex: e.target.value })} className="w-full h-10 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Sort Order</label>
              <input type="number" value={ddForm.sort_order} onChange={(e) => setDdForm({ ...ddForm, sort_order: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDdModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white">Save</button>
          </div>
        </form>
      </Modal>

      {/* New Dropdown Category Modal */}
      <Modal open={catModal} onClose={() => setCatModal(false)} title="Create Dropdown Category">
        <form onSubmit={createCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Category Label *</label>
            <input
              required
              value={catForm.label}
              onChange={(e) =>
                setCatForm({
                  ...catForm,
                  label: e.target.value,
                  category_key: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, ''),
                })
              }
              placeholder="e.g. Region Tier"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Category Key (lowercase_underscore) *</label>
            <input required value={catForm.category_key} onChange={(e) => setCatForm({ ...catForm, category_key: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCatModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white">Create Category</button>
          </div>
        </form>
      </Modal>

      {/* Contextual Help Modal */}
      <Modal open={helpModal} onClose={() => setHelpModal(false)} title={`Edit Contextual Help (${helpForm.section_key})`}>
        <form onSubmit={saveHelpTopic} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Section Key *</label>
            <input required value={helpForm.section_key} onChange={(e) => setHelpForm({ ...helpForm, section_key: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Title *</label>
            <input required value={helpForm.title} onChange={(e) => setHelpForm({ ...helpForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Summary *</label>
            <input required value={helpForm.summary} onChange={(e) => setHelpForm({ ...helpForm, summary: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Detailed Guide *</label>
            <textarea rows={4} required value={helpForm.content_markdown} onChange={(e) => setHelpForm({ ...helpForm, content_markdown: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Quick Tips (one per line)</label>
            <textarea rows={3} value={helpForm.tipsText} onChange={(e) => setHelpForm({ ...helpForm, tipsText: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setHelpModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white">Save Help Content</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
