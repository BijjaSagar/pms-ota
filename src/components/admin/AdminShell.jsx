// Protected Layout Shell for the Super Admin Monitoring Console (/admin/monitoring/*).
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  Clock,
  Eye,
  KeyRound,
  Laptop,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  RadioTower,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../lib/context/AdminAuthContext.jsx';
import { useLiveMonitor } from './monitoring/liveMonitorStore.js';
import { LiveIndicator, LiveToaster } from './monitoring/LiveWidgets.jsx';
import '../../styles/admin-monitoring.css';

export const ADMIN_MONITORING_VIEWS = [
  {
    id: 'overview',
    label: 'Overview',
    group: 'Telemetry & Activity',
    description: 'Platform KPIs, login velocity, page usage, and device telemetry',
    icon: LayoutDashboard,
  },
  {
    id: 'live',
    label: 'Live Feed',
    group: 'Telemetry & Activity',
    description: 'Security events, alerts and business activity the moment they happen',
    icon: RadioTower,
  },
  {
    id: 'activities',
    label: 'Activity Logs',
    group: 'Telemetry & Activity',
    description: 'Normalized frontend & backend activity stream with metadata inspection',
    icon: Activity,
  },
  {
    id: 'timeline',
    label: 'User Timeline',
    group: 'Telemetry & Activity',
    description: 'Chronological per-actor journey across authentication, browsing, and actions',
    icon: Clock,
  },
  {
    id: 'page-visits',
    label: 'Page Visits',
    group: 'Telemetry & Activity',
    description: 'Per-page visit volume, active vs. idle dwell time, and scroll depth',
    icon: Eye,
  },
  {
    id: 'logins',
    label: 'Login History',
    group: 'Access & Sessions',
    description: 'Successful logins, failed attempts, logouts, and client fingerprints',
    icon: KeyRound,
  },
  {
    id: 'sessions',
    label: 'Sessions',
    group: 'Access & Sessions',
    description: 'Active and historical sessions across Travellers, Partners, and Admins',
    icon: MonitorSmartphone,
  },
  {
    id: 'ip-devices',
    label: 'IP & Devices',
    group: 'Access & Sessions',
    description: 'Actor-wise device & IP history with unseen device indicators',
    icon: Laptop,
  },
  {
    id: 'security-logs',
    label: 'Security Audit',
    group: 'Security & Governance',
    description: 'Trusted append-only backend security events by severity and event type',
    icon: ShieldAlert,
  },
  {
    id: 'alerts',
    label: 'Suspicious Alerts',
    group: 'Security & Governance',
    description: 'Automated anomaly detection queue with investigation & resolution workflow',
    icon: AlertTriangle,
  },
];

const NAV_GROUPS = ['Telemetry & Activity', 'Access & Sessions', 'Security & Governance'];

const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  SECURITY_ANALYST: 'Security Analyst',
  AUDITOR: 'Auditor',
};

function getInitials(admin) {
  const parts = String(admin?.fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (admin?.email || 'A')[0].toUpperCase();
}

export function AdminShell({ activeView = 'overview', onSelectView, openAlertCount, children }) {
  const { admin, authReady, isAuthenticated, logout, logoutAll } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const accountRef = useRef(null);
  // ONE shared live-feed connection per tab (refcounted singleton); opens only for a signed-in admin.
  const live = useLiveMonitor({ enabled: Boolean(authReady && isAuthenticated) });

  const currentMeta =
    ADMIN_MONITORING_VIEWS.find((v) => v.id === activeView) || ADMIN_MONITORING_VIEWS[0];

  useEffect(() => {
    const prev = document.title;
    document.title = `${currentMeta.label} · Super Admin Monitoring — TriponX`;
    return () => {
      document.title = prev;
    };
  }, [currentMeta.label]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [activeView]);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (e) => {
      if (!accountRef.current?.contains(e.target)) setAccountOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen]);

  if (!authReady) {
    return (
      <div className="adm-boot-screen" role="status" aria-live="polite">
        <span className="adm-spinner" aria-hidden="true" />
        <span>Verifying Super Admin session…</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  const handleLogout = async () => {
    setBusyAction('logout');
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } finally {
      setBusyAction('');
      setAccountOpen(false);
    }
  };

  const handleLogoutAll = async () => {
    setBusyAction('logoutAll');
    try {
      await logoutAll();
      navigate('/admin/login', { replace: true });
    } finally {
      setBusyAction('');
      setAccountOpen(false);
    }
  };

  const handleNavClick = (viewId) => {
    setMobileNavOpen(false);
    if (onSelectView) {
      onSelectView(viewId);
    } else {
      navigate(`/admin/monitoring/${viewId}`);
    }
  };

  const roleCode = admin?.role || 'SUPER_ADMIN';
  const roleLabel = ROLE_LABELS[roleCode] || roleCode;

  return (
    <div className="adm-shell">
      {mobileNavOpen && (
        <div
          className="adm-drawer-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`adm-sidebar ${mobileNavOpen ? 'is-open' : ''}`} aria-label="Monitoring navigation">
        <div className="adm-sidebar-head">
          <Link to="/admin/monitoring/overview" className="adm-sidebar-brand">
            <span className="adm-brand-mark is-sm" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <div>
              <strong>TriponX</strong>
              <span>Monitoring Console</span>
            </div>
          </Link>
          <button
            type="button"
            className="adm-icon-btn adm-mobile-only"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="adm-nav">
          {NAV_GROUPS.map((group) => {
            const items = ADMIN_MONITORING_VIEWS.filter((v) => v.group === group);
            return (
              <div key={group} className="adm-nav-group">
                <span className="adm-nav-group-label">{group}</span>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeView;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`adm-nav-item ${active ? 'is-active' : ''}`}
                      onClick={() => handleNavClick(item.id)}
                      aria-current={active ? 'page' : undefined}
                      data-track-action="admin_nav_switch"
                      data-track-module="ADMIN_MONITORING"
                      data-track-label={`Switch to ${item.label}`}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span>{item.label}</span>
                      {item.id === 'live' && (
                        <span className={`adm-live-dot is-${live.status}`} aria-hidden="true" />
                      )}
                      {item.id === 'alerts' && Number(openAlertCount) > 0 && (
                        <span className="adm-nav-badge">{openAlertCount > 99 ? '99+' : openAlertCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="adm-sidebar-foot">
          <div className="adm-sidebar-role">
            <span className={`adm-role-pill is-${roleCode.toLowerCase()}`}>{roleLabel}</span>
            <small>{admin?.email}</small>
          </div>
          <Link to="/" className="adm-sidebar-link">
            <span>Open TriponX Site</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </aside>

      <div className="adm-main-col">
        <header className="adm-topbar">
          <div className="adm-topbar-left">
            <button
              type="button"
              className="adm-icon-btn adm-mobile-only"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="adm-topbar-heading">
              <h1>{currentMeta.label}</h1>
              <p>{currentMeta.description}</p>
            </div>
          </div>

          <div className="adm-topbar-right">
            <LiveIndicator
              status={live.status}
              unseen={live.unseenCritical}
              active={activeView === 'live'}
            />
            <span className={`adm-role-pill is-${roleCode.toLowerCase()} adm-desktop-only`}>
              {roleLabel}
            </span>

            <div className="adm-account" ref={accountRef}>
              <button
                type="button"
                className="adm-account-btn"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((open) => !open)}
              >
                <span className="adm-avatar" aria-hidden="true">
                  {getInitials(admin)}
                </span>
                <span className="adm-account-name">{admin?.fullName || 'Super Admin'}</span>
                <ChevronDown size={15} className={accountOpen ? 'is-open' : ''} aria-hidden="true" />
              </button>

              {accountOpen && (
                <div className="adm-account-menu" role="menu">
                  <div className="adm-account-who">
                    <strong>{admin?.fullName || 'Super Admin'}</strong>
                    <span>{admin?.email}</span>
                    <span className={`adm-role-pill is-${roleCode.toLowerCase()}`}>{roleLabel}</span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="adm-menu-item"
                    disabled={Boolean(busyAction)}
                    onClick={handleLogout}
                  >
                    <LogOut size={15} aria-hidden="true" />
                    <span>{busyAction === 'logout' ? 'Signing out…' : 'Sign out'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="adm-menu-item is-danger"
                    disabled={Boolean(busyAction)}
                    onClick={handleLogoutAll}
                  >
                    <ShieldAlert size={15} aria-hidden="true" />
                    <span>
                      {busyAction === 'logoutAll' ? 'Revoking sessions…' : 'Sign out all devices'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="adm-content">{children}</main>
      </div>

      <LiveToaster
        toasts={live.toasts}
        announcement={live.announcement}
        onView={() => handleNavClick('live')}
      />
    </div>
  );
}

export default AdminShell;
