import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Users,
  Briefcase,
  Contact,
  Sparkles,
  BadgeDollarSign,
  Kanban,
  CheckSquare,
  BarChart3,
  History,
  Settings,
  UserCircle,
  Bot,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_META } from '../utils/formatters';

export function Layout() {
  const { user, firms, selectedFirmId, activeFirm, switchFirmContext, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role;
  const roleInfo = ROLE_META[role] || { label: role, badge: 'bg-slate-100 text-slate-700' };

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/firms', label: 'Firm Management', icon: Building2, roles: ['super_app_admin'] },
    { to: '/users', label: 'Users & Roles', icon: Users, roles: ['super_app_admin', 'firm_admin', 'manager'] },
    { to: '/customers', label: 'Customers', icon: Briefcase, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/contacts', label: 'Contacts', icon: Contact, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/leads', label: 'Leads', icon: Sparkles, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/deals', label: 'Deals', icon: BadgeDollarSign, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/pipeline', label: 'Sales Pipeline', icon: Kanban, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/tasks', label: 'Tasks', icon: CheckSquare, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/ai-agents', label: 'AI Agents', icon: Bot, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/reports', label: 'Reports & FX', icon: BarChart3, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/activity-logs', label: 'Activity Logs', icon: History, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/settings', label: 'Settings', icon: Settings, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
    { to: '/profile', label: 'Profile', icon: UserCircle, roles: ['super_app_admin', 'firm_admin', 'manager', 'team_user'] },
  ].filter((item) => item.roles.includes(role));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-800">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0 shadow-md">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" />
              <circle cx="18" cy="15" r="3" />
            </svg>
          </div>
          {!collapsed && (
            <div className="leading-tight truncate">
              <span className="font-bold text-base tracking-tight text-white block">FirmFlow AI</span>
              <span className="text-[11px] text-indigo-300 block">Multi-Tenant CRM</span>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1 scrollbar-thin">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-red-500/15 hover:text-red-300 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-20' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full relative z-10">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <button
            onClick={() => setMobileOpen(false)}
            className="absolute top-4 right-4 z-20 p-2 rounded-lg bg-white text-slate-700 shadow"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            {role === 'super_app_admin' ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 hidden sm:inline">
                  Tenant Scope:
                </span>
                <select
                  value={selectedFirmId || ''}
                  onChange={(e) => switchFirmContext(e.target.value ? Number(e.target.value) : null)}
                  className="text-sm font-medium rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">All Firms (Platform Overview)</option>
                  {firms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.base_currency_code})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-800 truncate">{activeFirm?.name}</span>
                {activeFirm?.base_currency_code && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    Base: {activeFirm.base_currency_code}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className={`hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${roleInfo.badge}`}>
              {roleInfo.label}
            </span>
            <div className="text-right hidden md:block">
              <p className="text-sm font-semibold text-slate-800 leading-tight">{user?.fullName}</p>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-bold text-sm flex items-center justify-center">
              {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
