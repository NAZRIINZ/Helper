import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  User,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const ROLE_NAV_ITEMS = {
  SUPER_ADMIN: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/territories', label: 'Territories', icon: MapPin },
    { to: '/admin/franchises', label: 'Franchises', icon: Building2 },
    { to: '/admin/workers', label: 'Workers', icon: Users },
    { to: '/admin/services', label: 'Services', icon: Wrench },
    { to: '/admin/bookings', label: 'Bookings', icon: CalendarCheck },
    { to: '/admin/finance', label: 'Finance', icon: Wallet },
  ],
  FRANCHISE_ADMIN: [
    { to: '/franchise', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/franchise/workers', label: 'Workers', icon: Users },
    { to: '/franchise/bookings', label: 'Bookings', icon: CalendarCheck },
    { to: '/franchise/finance', label: 'Finance & Settlements', icon: Wallet },
  ],
  FRANCHISE_STAFF: [
    { to: '/franchise', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/franchise/workers', label: 'Workers', icon: Users },
    { to: '/franchise/bookings', label: 'Bookings', icon: CalendarCheck },
    { to: '/franchise/finance', label: 'Finance', icon: Wallet },
  ],
  WORKER: [
    { to: '/worker', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/worker/bookings', label: 'My Bookings', icon: Briefcase },
    { to: '/worker/services', label: 'My Services', icon: Wrench },
    { to: '/worker/availability', label: 'Availability', icon: CalendarCheck },
    { to: '/worker/profile', label: 'Profile & Docs', icon: User },
    { to: '/worker/earnings', label: 'Earnings', icon: Wallet },
  ],
  CUSTOMER: [
    { to: '/customer', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/customer/services', label: 'Services', icon: Wrench },
    { to: '/customer/bookings', label: 'My Bookings', icon: ClipboardList },
    { to: '/customer/payments', label: 'Payments', icon: CreditCard },
  ],
};

export default function AppShell({ title, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    if (!profileOpen) return;

    const handleMouseDown = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const navItems = ROLE_NAV_ITEMS[user?.role] || [];

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const renderNavLinks = (onClick) => (
    <nav className="space-y-1 px-3 py-4" aria-label="Primary Navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClick}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-[var(--color-bg-page)] text-[var(--color-text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-bg-surface)] lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-2.5 border-b border-[var(--color-border)] px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold text-slate-900">THE HELPER</span>
              <span className="block text-[11px] text-slate-500">
                {user?.role?.replace(/_/g, ' ')}
              </span>
            </div>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto">{renderNavLinks()}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-slate-900">THE HELPER</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderNavLinks(() => setSidebarOpen(false))}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 w-full flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-bg-surface)]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() => setProfileOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                  {user?.fullName?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <span className="hidden max-w-[140px] truncate sm:inline">{user?.fullName}</span>
                <ChevronDown className="h-4 w-4 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {user?.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{user?.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="min-w-0 w-full flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
