import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEMO_ACCOUNTS = [
  { label: 'Super App Admin', email: 'superadmin@firmflow.ai', firm: 'Platform Governance', color: 'border-purple-200 bg-purple-50 text-purple-900' },
  { label: 'Firm Admin (India · INR)', email: 'admin@apexcloud.in', firm: 'ApexCloud Technologies', color: 'border-indigo-200 bg-indigo-50 text-indigo-900' },
  { label: 'Manager (USA · USD)', email: 'manager@northstar.us', firm: 'NorthStar Growth', color: 'border-sky-200 bg-sky-50 text-sky-900' },
  { label: 'Team User (Germany · EUR)', email: 'user@eurobridge.de', firm: 'EuroBridge Advisory', color: 'border-emerald-200 bg-emerald-50 text-emerald-900' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@apexcloud.in');
  const [password, setPassword] = useState('Demo@12345');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const logged = await login(email, password);
      addToast(`Welcome back, ${logged.fullName}`);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid md:grid-cols-2 bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-800/30">
        {/* Left Brand Panel */}
        <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 text-white p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
                <svg viewBox="0 0 24 24" className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" />
                  <circle cx="18" cy="15" r="3" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">FirmFlow AI</h1>
                <p className="text-xs text-indigo-200">Multi-Tenant CRM & Revenue Suite</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold leading-snug mb-3">
              One intelligent CRM workspace per firm, zero cross-tenant leakage.
            </h2>
            <p className="text-sm text-indigo-100/90 leading-relaxed">
              Manage customers, contacts, lead conversions, multi-currency deals, visual pipelines, and database-driven workflows backed by MySQL 8.0.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Quick Demo Role Selector (Password: Demo@12345)
            </p>
            <div className="grid grid-cols-1 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Demo@12345');
                  }}
                  className="text-left px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 transition text-xs flex items-center justify-between"
                >
                  <span>
                    <strong className="block">{acc.label}</strong>
                    <span className="text-indigo-200">{acc.email} · {acc.firm}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-80" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-slate-900">Sign in to FirmFlow AI</h2>
          <p className="text-sm text-slate-500 mt-1 mb-6">Enter your credentials or pick a demo role on the left.</p>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Work Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : 'Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
