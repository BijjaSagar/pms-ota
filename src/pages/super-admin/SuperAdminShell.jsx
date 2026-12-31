// Super Admin layout: sidebar (with live nav badges), top bar, toast. Used by Partner Approvals and Change Requests.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Clock, KeyRound, LogOut, Menu, RotateCw, ShieldCheck, UserRound, X } from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import { listChangeRequests, listPropertyApprovals } from '../../lib/api/superAdminApprovals.js';
import { listApprovals } from '../../lib/api/superAdminSecondApprovals.js';
import { SA_ROLE_LABELS, initials, isAbort } from './superAdminCommon.jsx';
import './superAdmin.css';

const NAV_GROUPS = [
  {
    id: 'workspace',
    label: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', path: '/super-admin/dashboard' },
      { id: 'partner-approvals', label: 'Partner Approvals', path: '/super-admin/property-approvals', badgeTone: 'warm' },
      { id: 'second-approvals', label: 'Second-person Approvals', path: '/super-admin/second-approvals', badgeTone: 'warm' },
      { id: 'change-requests', label: 'Change Requests', path: '/super-admin/change-requests', badgeTone: 'dark' },
      { id: 'rms', label: 'Relationship Managers', path: '/super-admin/rms' },
      { id: 'partners', label: 'Partners', path: '/super-admin/partners' },
      { id: 'properties', label: 'Properties', path: '/super-admin/properties' },
    ],
  },
  {
    id: 'operations',
    label: 'OPERATIONS',
    items: [
      { id: 'bookings', label: 'Bookings', path: '/super-admin/bookings' },
      { id: 'commission', label: 'Commission', path: '/super-admin/commission' },
      { id: 'promotions', label: 'Coupons & Campaigns', path: '/super-admin/promotions' },
      { id: 'loyalty', label: 'Points & Gift Cards', path: '/super-admin/loyalty' },
      { id: 'events', label: 'Regional Free Cancellation', path: '/super-admin/events' },
      { id: 'reviews-moderation', label: 'Reviews Moderation', path: '/super-admin/reviews' },
    ],
  },
  {
    id: 'platform',
    label: 'PLATFORM & CONTENT',
    items: [
      { id: 'masters', label: 'Masters', path: '/super-admin/masters' },
      { id: 'content', label: 'Site Content', path: '/super-admin/content' },
      { id: 'settings', label: 'Settings, Fees & Tax', path: '/super-admin/settings' },
    ],
  },
];

const INITIAL_NOTIFICATIONS = [
  {
    id: 'n-1',
    title: 'Second-person approval waiting',
    detail: 'Reject listing (Fake documents) · Budget Rooms Andheri requires a 2nd Super Admin.',
    time: '12m ago',
    path: '/super-admin/second-approvals',
    unread: true,
  },
  {
    id: 'n-2',
    title: 'High-risk bank change request',
    detail: 'Hotel Lotus Inn submitted a new payout bank account for review.',
    time: '45m ago',
    path: '/super-admin/change-requests',
    unread: true,
  },
  {
    id: 'n-3',
    title: 'New partner property submitted',
    detail: 'A new listing is waiting in Partner Approvals.',
    time: '2h ago',
    path: '/super-admin/property-approvals',
    unread: false,
  },
];

/**
 * Nav badge counts: Partner Approvals = counts.allPending (route 1), Change Requests = counts.pending (route 8).
 * A page that already has one of the numbers passes it in (`approvalsPending` / `changesPending`), so only the
 * missing one is fetched. `countsVersion` changes after a decision to fetch again.
 */
function useNavCounts({ enabled, approvalsPending, changesPending, secondPending, countsVersion }) {
  const [fetched, setFetched] = useState({ approvals: null, changes: null, second: null });
  const needApprovals = approvalsPending == null;
  const needChanges = changesPending == null;
  const needSecond = secondPending == null;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const opts = { signal: controller.signal };
    if (needApprovals) {
      listPropertyApprovals({ tab: 'all-pending', page: 1, pageSize: 1 }, opts)
        .then((d) => setFetched((s) => ({ ...s, approvals: d?.counts?.allPending ?? null })))
        .catch((e) => { if (!isAbort(e)) setFetched((s) => ({ ...s, approvals: null })); });
    }
    if (needChanges) {
      listChangeRequests({ status: 'PENDING', page: 1, pageSize: 1 }, opts)
        .then((d) => setFetched((s) => ({ ...s, changes: d?.counts?.waiting ?? d?.counts?.pending ?? null })))
        .catch((e) => { if (!isAbort(e)) setFetched((s) => ({ ...s, changes: null })); });
    }
    if (needSecond) {
      listApprovals({ tab: 'PENDING', page: 1 }, opts)
        .then((d) => setFetched((s) => ({ ...s, second: d?.counts?.pending ?? null })))
        .catch((e) => { if (!isAbort(e)) setFetched((s) => ({ ...s, second: null })); });
    }
    return () => controller.abort();
  }, [enabled, needApprovals, needChanges, needSecond, countsVersion]);

  return {
    'partner-approvals': approvalsPending ?? fetched.approvals,
    'change-requests': changesPending ?? fetched.changes,
    'second-approvals': secondPending ?? fetched.second,
  };
}

export default function SuperAdminShell({
  active,
  crumbs,
  search,
  onSearch,
  searchPlaceholder,
  onRefresh,
  helpText,
  toast,
  onToast,
  approvalsPending,
  changesPending,
  secondApprovalsPending,
  countsVersion = 0,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, isAuthenticated, authReady, logout } = useSuperAdminAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const popoverRef = useRef(null);
  const badges = useNavCounts({
    enabled: authReady && isAuthenticated,
    approvalsPending,
    changesPending,
    secondPending: secondApprovalsPending,
    countsVersion,
  });

  useEffect(() => {
    if (!bellOpen && !accountOpen) return undefined;
    const onDown = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setBellOpen(false);
        setAccountOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setBellOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [bellOpen, accountOpen]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  if (!authReady) return <RouteLoading />;
  if (!isAuthenticated) return <Navigate to="/super-admin/login" state={{ from: location }} replace />;

  const handleSignOut = async () => {
    await logout();
    navigate('/super-admin/login', { replace: true });
  };

  const adminName = admin?.fullName || admin?.name || admin?.email || 'Admin';

  return (
    <div className="sa-shell">
      <div
        className={`sa-backdrop ${sidebarOpen ? 'is-open' : ''}`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sa-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Super Admin navigation">
        <div className="sa-brand-row">
          <div className="sa-brand">
            <span className="sa-brand-mark" aria-hidden="true">T</span>
            <div className="sa-brand-text">
              <strong>TriponX</strong>
              <span>SUPER ADMIN</span>
            </div>
          </div>
          <button
            type="button"
            className="sa-sidebar-close"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <nav className="sa-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <span className="sa-nav-group-label">{group.label}</span>
              <div className="sa-nav-list">
                {group.items.map((item) => {
                  const isActive = item.id === active;
                  const badge = badges[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`sa-nav-item ${isActive ? 'is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        setSidebarOpen(false);
                        if (item.path) navigate(item.path);
                        else onToast?.(`${item.label} is not available yet.`);
                      }}
                    >
                      <span className="sa-nav-dot" aria-hidden="true" />
                      <span className="sa-nav-item-label">{item.label}</span>
                      {badge != null && badge > 0 && (
                        <span className={`sa-nav-badge ${item.badgeTone === 'warm' ? 'is-warm' : 'is-dark'}`}>
                          {badge > 999 ? '999+' : badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <button
          type="button"
          className="sa-sidebar-admin sa-sidebar-admin-btn"
          onClick={() => {
            setSidebarOpen(false);
            navigate('/super-admin/first-signin');
          }}
          title="Own account & security setup"
        >
          <span className="sa-reviewer-avatar" aria-hidden="true">{initials(adminName)}</span>
          <div>
            <strong>{adminName}</strong>
            <small>{SA_ROLE_LABELS[admin?.role] ?? admin?.role ?? ''}</small>
          </div>
        </button>
      </aside>

      <div className="sa-main">
        <header className="sa-topbar">
          <div className="sa-topbar-left">
            <button
              type="button"
              className="sa-menu-btn"
              aria-label="Open Super Admin menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <div className="sa-breadcrumb">
              {crumbs.map((c, i) => (
                <span key={`${c.label}-${i}`} className="sa-breadcrumb-part">
                  {i > 0 && <span className="sa-breadcrumb-sep">/</span>}
                  {c.onClick ? (
                    <button type="button" className="sa-breadcrumb-link" onClick={c.onClick}>
                      {c.label}
                    </button>
                  ) : (
                    <span className="sa-breadcrumb-current">{c.label}</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="sa-topbar-right" ref={popoverRef}>
            {onSearch && (
              <input
                type="search"
                className="sa-search"
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                maxLength={100}
                value={search}
                onChange={(e) => onSearch(e.target.value)}
              />
            )}
            {helpText && (
              <button
                type="button"
                className="sa-top-icon-btn"
                aria-label="Help"
                onClick={() => onToast?.(helpText)}
              >
                ?
              </button>
            )}
            {onRefresh && (
              <button type="button" className="sa-top-icon-btn" aria-label="Refresh" title="Refresh" onClick={onRefresh}>
                <RotateCw size={15} aria-hidden="true" />
              </button>
            )}
            <div className="sa-popover-anchor">
              <button
                type="button"
                className="sa-top-icon-btn"
                aria-label="Notifications"
                aria-expanded={bellOpen}
                title="Notifications"
                onClick={() => { setBellOpen((o) => !o); setAccountOpen(false); }}
              >
                <Bell size={15} aria-hidden="true" />
                {unreadCount > 0 && <span className="sa-ping-dot" aria-hidden="true" />}
              </button>
              {bellOpen && (
                <div className="sa-popover" role="dialog" aria-label="Notifications">
                  <div className="sa-popover-head">
                    <strong>Notifications</strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="sa-link-btn"
                        onClick={() => setNotifications((list) => list.map((n) => ({ ...n, unread: false })))}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="sa-popover-list">
                    {notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`sa-notif-item ${item.unread ? 'is-unread' : ''}`}
                        onClick={() => {
                          setNotifications((list) => list.map((n) => (n.id === item.id ? { ...n, unread: false } : n)));
                          setBellOpen(false);
                          if (item.path) navigate(item.path);
                        }}
                      >
                        <div className="sa-notif-top">
                          <strong>{item.title}</strong>
                          <span>{item.time}</span>
                        </div>
                        <p>{item.detail}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="sa-popover-anchor">
              <button
                type="button"
                className="sa-top-icon-btn"
                aria-label="Own account"
                aria-expanded={accountOpen}
                title="Own account"
                onClick={() => { setAccountOpen((o) => !o); setBellOpen(false); }}
              >
                <UserRound size={15} aria-hidden="true" />
              </button>
              {accountOpen && (
                <div className="sa-popover sa-account-pop" role="dialog" aria-label="Own account">
                  <div className="sa-account-head">
                    <span className="sa-reviewer-avatar" aria-hidden="true">{initials(adminName)}</span>
                    <div>
                      <strong>{adminName}</strong>
                      <small>{admin?.email || 'superadmin@triponx.local'}</small>
                      <span className="sa-pill sa-pill-green">{SA_ROLE_LABELS[admin?.role] ?? admin?.role ?? 'Super Admin'}</span>
                    </div>
                  </div>
                  <div className="sa-account-meta">
                    <span><ShieldCheck size={13} aria-hidden="true" /> 2FA / Authenticator active</span>
                    <span><Clock size={13} aria-hidden="true" /> Session: 15m idle · 12h max</span>
                  </div>
                  <div className="sa-account-actions">
                    <button
                      type="button"
                      className="sa-outline-btn"
                      onClick={() => { setAccountOpen(false); navigate('/super-admin/first-signin'); }}
                    >
                      <KeyRound size={14} aria-hidden="true" /> Password &amp; second factor
                    </button>
                    <button
                      type="button"
                      className="sa-danger-btn"
                      onClick={handleSignOut}
                    >
                      <LogOut size={14} aria-hidden="true" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="sa-content">
          {toast && (
            <div className={`sa-toast ${toast.tone === 'error' ? 'is-error' : ''}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
              <span>{toast.text}</span>
              <button type="button" aria-label="Dismiss message" onClick={() => onToast?.('')}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/** Small toast state helper: setToast('text') / setToast('text', 'error') / setToast('') */
export function useSaToast() {
  const [toast, setToastState] = useState(null);
  const setToast = useCallback((text, tone = 'info') => setToastState(text ? { text, tone } : null), []);
  return [toast, setToast];
}
