// Super Admin layout: sidebar (with live nav badges), top bar, toast. Used by Partner Approvals and Change Requests.
import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, RotateCw, X } from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import { listChangeRequests, listPropertyApprovals } from '../../lib/api/superAdminApprovals.js';
import { SA_ROLE_LABELS, initials, isAbort } from './superAdminCommon.jsx';
import './superAdmin.css';

const NAV_GROUPS = [
  {
    id: 'workspace',
    label: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', path: '/super-admin/dashboard' },
      { id: 'partner-approvals', label: 'Partner Approvals', path: '/super-admin/property-approvals', badgeTone: 'warm' },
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
      { id: 'bookings', label: 'Bookings' },
      { id: 'payouts-finance', label: 'Payouts & Finance' },
      { id: 'reviews-moderation', label: 'Reviews Moderation' },
      { id: 'support-tickets', label: 'Support Tickets' },
      { id: 'settings', label: 'Settings', path: '/super-admin/settings' },
    ],
  },
];

/**
 * Nav badge counts: Partner Approvals = counts.allPending (route 1), Change Requests = counts.pending (route 8).
 * A page that already has one of the numbers passes it in (`approvalsPending` / `changesPending`), so only the
 * missing one is fetched. `countsVersion` changes after a decision to fetch again.
 */
function useNavCounts({ enabled, approvalsPending, changesPending, countsVersion }) {
  const [fetched, setFetched] = useState({ approvals: null, changes: null });
  const needApprovals = approvalsPending == null;
  const needChanges = changesPending == null;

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
    return () => controller.abort();
  }, [enabled, needApprovals, needChanges, countsVersion]);

  return {
    'partner-approvals': approvalsPending ?? fetched.approvals,
    'change-requests': changesPending ?? fetched.changes,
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
  countsVersion = 0,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, isAuthenticated, authReady, logout } = useSuperAdminAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const badges = useNavCounts({
    enabled: authReady && isAuthenticated,
    approvalsPending,
    changesPending,
    countsVersion,
  });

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

        <div className="sa-sidebar-admin">
          <span className="sa-reviewer-avatar" aria-hidden="true">{initials(adminName)}</span>
          <div>
            <strong>{adminName}</strong>
            <small>{SA_ROLE_LABELS[admin?.role] ?? admin?.role ?? ''}</small>
          </div>
        </div>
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

          <div className="sa-topbar-right">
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
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Sign out"
              title="Sign out"
              onClick={handleSignOut}
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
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
