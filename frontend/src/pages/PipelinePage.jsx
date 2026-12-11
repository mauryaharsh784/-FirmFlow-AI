import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GripVertical, ArrowRight } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader } from '../components/PageHeader';
import { ErrorBanner, LoadingBlock, SuperAdminSelectFirmBanner } from '../components/StateBlocks';
import { formatCurrency, formatDate } from '../utils/formatters';

export function PipelinePage() {
  const { user, activeFirm, selectedFirmId } = useAuth();
  const { addToast } = useToast();
  const needsFirmSelection = user?.role === 'super_app_admin' && !selectedFirmId;

  const [stages, setStages] = useState([]);
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dragDealId, setDragDealId] = useState(null);

  const load = async () => {
    if (needsFirmSelection) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [stRes, dRes] = await Promise.all([
        apiRequest('/pipeline-stages'),
        apiRequest('/deals?limit=100'),
      ]);
      setStages(stRes.data || []);
      setDeals(dRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [selectedFirmId]);

  const moveDeal = async (dealId, targetStageId) => {
    try {
      await apiRequest(`/deals/${dealId}/stage`, {
        method: 'PATCH',
        body: { stage_id: Number(targetStageId) },
      });
      addToast('Deal stage updated');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (needsFirmSelection) {
    return (
      <div>
        <PageHeader title="Visual Sales Pipeline" sectionKey="pipeline" />
        <SuperAdminSelectFirmBanner />
      </div>
    );
  }

  const baseCurr = activeFirm?.base_currency_code || 'USD';

  return (
    <div>
      <PageHeader
        title="Visual Sales Pipeline"
        subtitle={`Drag cards or use stage selector. Stage totals aggregate in ${baseCurr} base currency.`}
        sectionKey="pipeline"
        actions={
          <Link
            to="/deals"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            Manage Deals <ArrowRight className="w-4 h-4" />
          </Link>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin">
          {stages.map((stage) => {
            const stageDeals = deals.filter((d) => d.stage_id === stage.id);
            const stageBaseTotal = stageDeals.reduce((acc, d) => acc + Number(d.base_amount || 0), 0);

            return (
              <div
                key={stage.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragDealId) {
                    moveDeal(dragDealId, stage.id);
                    setDragDealId(null);
                  }
                }}
                className="w-72 shrink-0 bg-slate-100/90 rounded-2xl border border-slate-200 flex flex-col max-h-[75vh]"
              >
                <div className="p-4 border-b border-slate-200 bg-white rounded-t-2xl">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: stage.color_hex }} />
                      <h3 className="font-semibold text-sm text-slate-900">{stage.name}</h3>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {stageDeals.length}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-indigo-700">
                    {formatCurrency(stageBaseTotal, baseCurr)}
                  </p>
                </div>

                <div className="p-3 space-y-3 overflow-y-auto flex-1 scrollbar-thin">
                  {stageDeals.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400 border border-dashed border-slate-300 rounded-xl">
                      Drop deal here
                    </div>
                  ) : (
                    stageDeals.map((d) => (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={() => setDragDealId(d.id)}
                        className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs hover:shadow-md transition cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <h4 className="font-semibold text-sm text-slate-900 leading-snug">{d.title}</h4>
                          <GripVertical className="w-4 h-4 text-slate-300 shrink-0" />
                        </div>
                        <p className="text-xs text-slate-500 mb-2">{d.customer_name}</p>
                        <div className="flex items-baseline justify-between mb-2.5">
                          <span className="text-sm font-bold text-slate-900">
                            {formatCurrency(d.amount, d.currency_code)}
                          </span>
                          {d.currency_code !== baseCurr && (
                            <span className="text-[11px] font-medium text-indigo-600">
                              ≈ {formatCurrency(d.base_amount, baseCurr)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                          <span>{d.owner_name || 'Unassigned'}</span>
                          <span>{formatDate(d.expected_close_date)}</span>
                        </div>
                        <select
                          aria-label={`Move ${d.title} to stage`}
                          value={d.stage_id}
                          onChange={(e) => moveDeal(d.id, e.target.value)}
                          className="w-full text-xs rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700"
                        >
                          {stages.map((st) => (
                            <option key={st.id} value={st.id}>{st.name}</option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
