import { useEffect, useState } from 'react';
import { HelpCircle, X, Lightbulb, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function HelpDrawer({ sectionKey }) {
  const { selectedFirmId } = useAuth();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !sectionKey) return;
    setLoading(true);
    apiRequest(`/help/${encodeURIComponent(sectionKey)}`)
      .then((res) => setTopic(res.data))
      .catch(() => setTopic(null))
      .finally(() => setLoading(false));
  }, [open, sectionKey, selectedFirmId]);

  const tips = Array.isArray(topic?.tips_json)
    ? topic.tips_json
    : typeof topic?.tips_json === 'string'
      ? (() => {
          try {
            return JSON.parse(topic.tips_json);
          } catch {
            return [];
          }
        })()
      : [];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Contextual Help (Database-Driven)"
        aria-label={`Help for ${sectionKey}`}
        className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-indigo-200 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-800 transition-colors"
      >
        <HelpCircle className="w-4 h-4" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Contextual Help</p>
                  <h3 className="text-sm font-semibold text-slate-900">{topic?.title || 'Module Guide'}</h3>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-20 bg-slate-100 rounded" />
                  <div className="h-16 bg-slate-100 rounded" />
                </div>
              ) : topic ? (
                <>
                  <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-4">
                    <p className="text-sm font-medium text-indigo-950">{topic.summary}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                      How It Works
                    </h4>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {topic.content_markdown}
                    </p>
                  </div>
                  {tips.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-amber-800 text-xs font-semibold uppercase tracking-wider">
                        <Lightbulb className="w-4 h-4" /> Quick Tips
                      </div>
                      <ul className="list-disc pl-5 space-y-1.5 text-sm text-amber-950">
                        {tips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Loaded live from MySQL (`help_topics`)
                    </span>
                    <span>Section: {sectionKey}</span>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500">Unable to load help content.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
