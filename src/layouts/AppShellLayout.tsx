import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pill,
  Settings,
  ShieldAlert,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { notificationService } from '../services/part2Service';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  showUnread?: boolean;
}

const PATIENT_NAV: NavItem[] = [
  { to: '/patient/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/patient/today', label: "Today's Doses", icon: CheckSquare },
  { to: '/patient/upcoming', label: 'Upcoming Doses', icon: Clock },
  { to: '/patient/calendar', label: 'Medication Calendar', icon: CalendarDays },
  { to: '/patient/medications', label: 'Medications', icon: Pill },
  { to: '/patient/prescriptions', label: 'Prescriptions', icon: FileText },
  { to: '/patient/history', label: 'Dose History', icon: History },
  { to: '/patient/analytics', label: 'Adherence Analytics', icon: BarChart3 },
  { to: '/patient/notifications', label: 'Notifications', icon: Bell, showUnread: true },
  { to: '/patient/inventory', label: 'Inventory & Refills', icon: Package },
  { to: '/patient/risk', label: 'Risk & Insights', icon: Activity },
  { to: '/patient/reports', label: 'Reports', icon: FileSpreadsheet },
  { to: '/patient/caregivers', label: 'Caregivers', icon: Users },
  { to: '/patient/profile', label: 'Profile', icon: UserCircle },
  { to: '/patient/settings', label: 'Settings', icon: Settings },
];

const CAREGIVER_NAV: NavItem[] = [
  { to: '/caregiver/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/caregiver/patients', label: 'Linked Patients', icon: Users },
  { to: '/caregiver/alerts', label: 'Alerts', icon: ShieldAlert },
  { to: '/caregiver/notifications', label: 'Notifications', icon: Bell, showUnread: true },
  { to: '/caregiver/profile', label: 'Caregiver Profile', icon: UserCircle },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: ShieldAlert },
  { to: '/admin/users', label: 'User Management', icon: Users },
  { to: '/admin/audit', label: 'Audit & Notifications', icon: ClipboardList },
];

export function AppShellLayout({
  title,
  breadcrumb,
  action,
  children,
}: {
  title: string;
  breadcrumb?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isAuthenticated || user?.role === 'ADMIN') return;
    let active = true;
    notificationService
      .getUnreadCount()
      .then((cnt) => {
        if (active) setUnreadCount(cnt);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.role]);

  const navItems =
    user?.role === 'CAREGIVER'
      ? CAREGIVER_NAV
      : user?.role === 'ADMIN'
      ? ADMIN_NAV
      : PATIENT_NAV;

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center px-6 border-b border-slate-200">
          <Link to="/" className="font-display text-xl font-bold tracking-tight text-blue-800 whitespace-nowrap">
            SmartMed
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.showUnread && unreadCount > 0 && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-700" aria-label={`${unreadCount} unread notifications`}>
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 truncate">{user?.fullName}</p>
            <p className="text-xs text-slate-500 truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative flex w-64 flex-col bg-white border-r border-slate-200 z-50">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
              <span className="font-display text-lg font-bold text-blue-800">SmartMed</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-600 hover:bg-slate-50'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && <p className="text-xs text-slate-500 truncate">{breadcrumb}</p>}
              <h1 className="font-display text-lg font-semibold text-slate-900 truncate">{title}</h1>
            </div>
          </div>
          {action && <div className="flex items-center gap-3 shrink-0">{action}</div>}
        </header>

        <main className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
