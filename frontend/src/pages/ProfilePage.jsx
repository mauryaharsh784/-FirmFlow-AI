import { useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader } from '../components/PageHeader';
import { ROLE_META } from '../utils/formatters';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { addToast } = useToast();

  const [profile, setProfile] = useState({
    fullName: user?.fullName || '',
    jobTitle: user?.jobTitle || '',
    phone: user?.phone || '',
    timezone: user?.timezone || 'UTC',
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest('/auth/profile', { method: 'PUT', body: profile });
      setUser(res.data.user);
      addToast('Profile updated');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePwSave = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await apiRequest('/auth/password', { method: 'PUT', body: pw });
      setPw({ currentPassword: '', newPassword: '' });
      addToast('Password changed successfully');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const rMeta = ROLE_META[user?.role] || { label: user?.role, badge: 'bg-slate-100 text-slate-700' };

  return (
    <div>
      <PageHeader
        title="My User Profile"
        subtitle="Manage your personal information, timezone, and account password."
        sectionKey="profile"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleProfileSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Account Details</h2>
              <p className="text-xs text-slate-400">{user?.email} · {user?.firmName || 'Platform Governance'}</p>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${rMeta.badge}`}>{rMeta.label}</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
            <input required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Job Title</label>
            <input value={profile.jobTitle} onChange={(e) => setProfile({ ...profile, jobTitle: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
            <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Timezone</label>
            <input value={profile.timezone} onChange={(e) => setProfile({ ...profile, timezone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <button type="submit" disabled={savingProfile} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <form onSubmit={handlePwSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">Security & Password</h2>
            <p className="text-xs text-slate-400">Passwords are verified and hashed using bcrypt.</p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Current Password *</label>
            <input type="password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (min 8 chars) *</label>
            <input type="password" required minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <button type="submit" disabled={savingPw} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60">
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
