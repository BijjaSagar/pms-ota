// PL03 — Console Frame: role-filtered left menu, top bar (search, refresh, help, live bell, own account), toast.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  HelpCircle,
  KeyRound,
  LogOut,
  Menu,
  RotateCw,
  Search,
  Settings2,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import { listChangeRequests, listPropertyApprovals } from '../../lib/api/superAdminApprovals.js';
import { listApprovals } from '../../lib/api/superAdminSecondApprovals.js';
import {
  getConsoleNotifications,
  markConsoleNotificationsRead,
  searchConsoleGlobal,
} from '../../lib/api/superAdminConsole.js';
import { SA_ROLE_LABELS, initials, isAbort } from './superAdminCommon.jsx';
import './superAdmin.css';

const ALL_ROLES = ['SUPER_ADMIN', 'RELATIONSHIP_MANAGER', 'SECURITY_ANALYST', 'AUDITOR'];

const NAV_GROUPS = [
  {
    id: 'workspace',
    label: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', path: '/super-admin/dashboard', roles: ALL_ROLES },
      {
        id: 'partner-approvals',
        label: 'Partner Approvals',
        path: '/super-admin/property-approvals',
        badgeTone: 'warm',
        roles: ['SUPER_ADMIN', 'RELATIONSHIP_MANAGER'],
      },
      {
        id: 'second-approvals',
        label: 'Second-person Approvals',
        path: '/super-admin/second-approvals',
        badgeTone: 'warm',
        roles: ['SUPER_ADMIN'],
      },
      {
        id: 'change-requests',
        label: 'Change Requests',
        path: '/super-admin/change-requests',
        badgeTone: 'dark',
        roles: ['SUPER_ADMIN', 'RELATIONSHIP_MANAGER'],
      },
      { id: 'rms', label: 'Relationship Managers', path: '/super-admin/rms', roles: ['SUPER_ADMIN'] },
      {
        id: 'partners',
        label: 'Partners',
        path: '/super-admin/partners',
        roles: ['SUPER_ADMIN', 'RELATIONSHIP_MANAGER', 'AUDITOR'],
      },
      {
        id: 'properties',
        label: 'Properties',
        path: '/super-admin/properties',
        roles: ['SUPER_ADMIN', 'RELATIONSHIP_MANAGER', 'AUDITOR'],
      },
    ],
  },
  {
    id: 'operations',
    label: 'OPERATIONS',
    items: [
      {
        id: 'bookings',
        label: 'Bookings',
        path: '/super-admin/bookings',
        roles: ['SUPER_ADMIN', 'SECURITY_ANALYST', 'AUDITOR'],
      },
      { id: 'commission', label: 'Commission', path: '/super-admin/commission', roles: ['SUPER_ADMIN', 'AUDITOR'] },
      { id: 'promotions', label: 'Coupons & Campaigns', path: '/super-admin/promotions', roles: ['SUPER_ADMIN'] },
      { id: 'loyalty', label: 'Points & Gift Cards', path: '/super-admin/loyalty', roles: ['SUPER_ADMIN'] },
      { id: 'events', label: 'Regional Free Cancellation', path: '/super-admin/events', roles: ['SUPER_ADMIN'] },
      {
        id: 'reviews-moderation',
        label: 'Reviews Moderation',
        path: '/super-admin/reviews',
        roles: ['SUPER_ADMIN', 'AUDITOR'],
      },
    ],
  },
  {
    id: 'platform',
    label: 'PLATFORM & CONTENT',
    items: [
      { id: 'masters', label: 'Masters', path: '/super-admin/masters', roles: ['SUPER_ADMIN'] },
      { id: 'content', label: 'Site Content', path: '/super-admin/content', roles: ['SUPER_ADMIN'] },
      { id: 'settings', label: 'Settings, Fees & Tax', path: '/super-admin/settings', roles: ['SUPER_ADMIN'] },
    ],
  },
];

const DEFAULT_PAGE_HELP = {
  dashboard: 'Overview of platform activity, approval queues, partner submissions, and recent decisions.',
  'partner-approvals': 'Review newly submitted and resubmitted partner properties section by section before publishing them live.',
  'second-approvals': 'Dual-control approvals: a second Super Admin must verify and approve sensitive platform changes.',
  'change-requests': 'Compare proposed live edits from partners against current published values and approve or reject them.',
  rms: 'Manage Relationship Managers, configure partner capacity limits, and control approval permissions.',
  partners: 'View active property partners, assign Relationship Managers, inspect properties, and manage partner status.',
  properties: 'Search and inspect all properties across the platform, adjust commission, or suspend listings.',
  bookings: 'Search platform bookings, inspect payment ledgers, log guest contact reveals, and manage refund requests.',
  commission: 'Propose and manage platform and property-level commission rates (requires second-person approval).',
  promotions: 'Configure platform coupons and promotional campaigns.',
  loyalty: 'Manage TriponX reward points rules and gift cards.',
  events: 'Configure regional free-cancellation policies for emergency or weather events.',
  'reviews-moderation': 'Moderate guest reviews and partner replies.',
  masters: 'Manage global master lists for property types, room types, amenities, and inclusions.',
  content: 'Edit public site content pages such as Terms, Privacy Policy, and Help pages.',
  settings: 'Manage platform feature switches, service fees, GST slabs, and second-person approval limits.',
  'own-account': 'View your read-only platform profile, manage signed-in devices, and set Bell / E-mail / None message switches.',
};

function relativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/**
 * Nav badge counts: Partner Approvals, Change Requests, Second-person Approvals.
 */
function useNavCounts({ enabled, role, approvalsPending, changesPending, secondPending, countsVersion }) {
  const [fetched, setFetched] = useState({ approvals: null, changes: null, second: null });
  const canApprovals = !role || role === 'SUPER_ADMIN' || role === 'RELATIONSHIP_MANAGER';
  const canSecond = !role || role === 'SUPER_ADMIN';
  const needApprovals = canApprovals && approvalsPending == null;
  const needChanges = canApprovals && changesPending == null;
  const needSecond = canSecond && secondPending == null;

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
  const [openPopover, setOpenPopover] = useState(null); // 'bell' | 'account' | 'help' | 'search' | null
  const [localRefreshTick, setLocalRefreshTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Live bell state (PL03)
  const [notifData, setNotifData] = useState({ unreadCount: 0, items: [] });
  const [notifLoading, setNotifLoading] = useState(false);

  // Global quick search state (when page doesn't supply onSearch)
  const [globalQuery, setGlobalQuery] = useState('');
  const [globalResults, setGlobalResults] = useState(null);
  const [globalLoading, setGlobalLoading] = useState(false);

  const popoverRef = useRef(null);
  const adminRole = admin?.role || 'SUPER_ADMIN';

  // Filter left menu strictly to pages allowed for the signed-in role (PL03)
  const visibleGroups = useMemo(() => {
    return NAV_GROUPS
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.roles || item.roles.includes(adminRole)),
      }))
      .filter((group) => group.items.length > 0);
  }, [adminRole]);

  const flatVisiblePages = useMemo(
    () => visibleGroups.flatMap((g) => g.items),
    [visibleGroups],
  );

  const badges = useNavCounts({
    enabled: authReady && isAuthenticated,
    role: adminRole,
    approvalsPending,
    changesPending,
    secondPending: secondApprovalsPending,
    countsVersion: countsVersion + localRefreshTick,
  });

  // Load live bell notifications
  const loadNotifications = useCallback(async (signal) => {
    setNotifLoading(true);
    try {
      const res = await getConsoleNotifications(signal ? { signal } : undefined);
      setNotifData({
        unreadCount: res?.unreadCount ?? 0,
        items: Array.isArray(res?.items) ? res.items : [],
      });
    } catch (err) {
      if (!isAbort(err)) {
        // Keep previous notifications on transient failure
      }
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !isAuthenticated) return undefined;
    const controller = new AbortController();
    loadNotifications(controller.signal);
    return () => controller.abort();
  }, [authReady, isAuthenticated, countsVersion, localRefreshTick, loadNotifications]);

  // Debounced global quick search (only when page has no local onSearch handler)
  useEffect(() => {
    if (onSearch || !authReady || !isAuthenticated) return undefined;
    const trimmed = globalQuery.trim();
    if (!trimmed) {
      setGlobalResults(null);
      setGlobalLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setGlobalLoading(true);
      searchConsoleGlobal(trimmed, { signal: controller.signal })
        .then((res) => setGlobalResults(res))
        .catch((err) => { if (!isAbort(err)) setGlobalResults(null); })
        .finally(() => setGlobalLoading(false));
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [globalQuery, onSearch, authReady, isAuthenticated]);

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!openPopover) return undefined;
    const onDown = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setOpenPopover(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openPopover]);

  // Hooks stay above the early returns (same hook order on every render).
  const matchingPages = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || onSearch) return [];
    return flatVisiblePages.filter((p) => p.label.toLowerCase().includes(q)).slice(0, 5);
  }, [globalQuery, onSearch, flatVisiblePages]);

  if (!authReady) return <RouteLoading />;
  if (!isAuthenticated) return <Navigate to="/super-admin/login" state={{ from: location }} replace />;

  const handleSignOut = async () => {
    setOpenPopover(null);
    await logout();
    navigate('/super-admin/login', { replace: true });
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setLocalRefreshTick((t) => t + 1);
    if (onRefresh) {
      onRefresh();
    }
    setTimeout(() => setRefreshing(false), 500);
  };

  const handleMarkAllRead = async () => {
    try {
      await markConsoleNotificationsRead();
      setNotifData((prev) => ({
        unreadCount: 0,
        items: prev.items.map((n) => ({ ...n, unread: false })),
      }));
    } catch (err) {
      onToast?.(err?.message || 'Could not mark notifications as read.', 'error');
    }
  };

  const handleNotificationClick = async (item) => {
    setOpenPopover(null);
    if (item.unread) {
      markConsoleNotificationsRead().catch(() => {});
      setNotifData((prev) => ({
        unreadCount: Math.max(0, prev.unreadCount - 1),
        items: prev.items.map((n) => (n.id === item.id ? { ...n, unread: false } : n)),
      }));
    }
    if (item.path) navigate(item.path);
  };

  const adminName = admin?.fullName || admin?.name || admin?.email || 'Admin';
  const unreadCount = notifData.unreadCount;
  const resolvedHelp = helpText || DEFAULT_PAGE_HELP[active] || 'Use the left navigation to switch sections, search from the top bar, or manage your devices under Own Account.';
  const currentTitle = crumbs?.[crumbs.length - 1]?.label || 'Super Admin Console';

  const hasGlobalHits = Boolean(
    matchingPages.length ||
    globalResults?.properties?.length ||
    globalResults?.partners?.length ||
    globalResults?.bookings?.length,
  );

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
          {visibleGroups.map((group) => (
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
          className={`sa-sidebar-admin sa-sidebar-admin-btn ${active === 'own-account' ? 'is-active' : ''}`}
          onClick={() => {
            setSidebarOpen(false);
            navigate('/super-admin/account');
          }}
          title="Own account, devices & messages"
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
            {/* Search (max 100 chars): list-filter if page provides onSearch, else global console quick-search */}
            <div className="sa-popover-anchor sa-search-wrap">
              <Search size={14} className="sa-search-icon" aria-hidden="true" />
              {onSearch ? (
                <input
                  type="search"
                  className="sa-search sa-search--with-icon"
                  placeholder={searchPlaceholder || 'Search this list…'}
                  aria-label={searchPlaceholder || 'Search this list'}
                  maxLength={100}
                  value={search ?? ''}
                  onChange={(e) => onSearch(e.target.value)}
                />
              ) : (
                <>
                  <input
                    type="search"
                    className="sa-search sa-search--with-icon"
                    placeholder="Search properties, partners, bookings…"
                    aria-label="Search console"
                    maxLength={100}
                    value={globalQuery}
                    onFocus={() => { if (globalQuery.trim()) setOpenPopover('search'); }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGlobalQuery(val);
                      setOpenPopover(val.trim() ? 'search' : null);
                    }}
                  />
                  {openPopover === 'search' && globalQuery.trim() && (
                    <div className="sa-popover sa-search-pop" role="dialog" aria-label="Search results">
                      <div className="sa-popover-head">
                        <strong>Quick search</strong>
                        <span className="sa-muted-xs">{globalLoading ? 'Searching…' : `${globalQuery.trim().length}/100`}</span>
                      </div>
                      <div className="sa-popover-list">
                        {!globalLoading && !hasGlobalHits && (
                          <div className="sa-popover-empty">No matches for “{globalQuery.trim()}”.</div>
                        )}
                        {matchingPages.length > 0 && (
                          <div className="sa-search-group">
                            <span className="sa-search-group-label">Pages</span>
                            {matchingPages.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                className="sa-notif-item"
                                onClick={() => { setOpenPopover(null); setGlobalQuery(''); navigate(p.path); }}
                              >
                                <strong>{p.label}</strong>
                              </button>
                            ))}
                          </div>
                        )}
                        {globalResults?.properties?.length > 0 && (
                          <div className="sa-search-group">
                            <span className="sa-search-group-label">Properties</span>
                            {globalResults.properties.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className="sa-notif-item"
                                onClick={() => { setOpenPopover(null); setGlobalQuery(''); navigate(item.path); }}
                              >
                                <strong>{item.title}</strong>
                                <p>{item.subtitle}</p>
                              </button>
                            ))}
                          </div>
                        )}
                        {globalResults?.partners?.length > 0 && (
                          <div className="sa-search-group">
                            <span className="sa-search-group-label">Partners</span>
                            {globalResults.partners.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className="sa-notif-item"
                                onClick={() => { setOpenPopover(null); setGlobalQuery(''); navigate(item.path); }}
                              >
                                <strong>{item.title}</strong>
                                <p>{item.subtitle}</p>
                              </button>
                            ))}
                          </div>
                        )}
                        {globalResults?.bookings?.length > 0 && (
                          <div className="sa-search-group">
                            <span className="sa-search-group-label">Bookings</span>
                            {globalResults.bookings.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className="sa-notif-item"
                                onClick={() => { setOpenPopover(null); setGlobalQuery(''); navigate(item.path); }}
                              >
                                <strong>{item.title}</strong>
                                <p>{item.subtitle}</p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Refresh */}
            <button
              type="button"
              className={`sa-top-icon-btn ${refreshing ? 'is-spinning' : ''}`}
              aria-label="Refresh"
              title="Refresh page & notifications"
              onClick={handleRefresh}
            >
              <RotateCw size={15} aria-hidden="true" />
            </button>

            {/* Help */}
            <div className="sa-popover-anchor">
              <button
                type="button"
                className="sa-top-icon-btn"
                aria-label="Help"
                aria-expanded={openPopover === 'help'}
                title="Page help"
                onClick={() => setOpenPopover((p) => (p === 'help' ? null : 'help'))}
              >
                <HelpCircle size={15} aria-hidden="true" />
              </button>
              {openPopover === 'help' && (
                <div className="sa-popover sa-help-pop" role="dialog" aria-label="Page help">
                  <div className="sa-popover-head">
                    <strong>Help · {currentTitle}</strong>
                    <button
                      type="button"
                      className="sa-link-btn"
                      onClick={() => setOpenPopover(null)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="sa-help-body">
                    <p>{resolvedHelp}</p>
                    <div className="sa-help-meta">
                      <span>Role: <strong>{SA_ROLE_LABELS[adminRole] ?? adminRole}</strong></span>
                      <span>Session limit: <strong>15m idle · 12h max</strong></span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live Bell */}
            <div className="sa-popover-anchor">
              <button
                type="button"
                className="sa-top-icon-btn sa-bell-btn"
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                aria-expanded={openPopover === 'bell'}
                title="Notifications"
                onClick={() => {
                  const next = openPopover === 'bell' ? null : 'bell';
                  setOpenPopover(next);
                  if (next === 'bell') loadNotifications();
                }}
              >
                <Bell size={15} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="sa-bell-count" aria-hidden="true">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
              {openPopover === 'bell' && (
                <div className="sa-popover" role="dialog" aria-label="Notifications">
                  <div className="sa-popover-head">
                    <strong>Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}</strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="sa-link-btn"
                        onClick={handleMarkAllRead}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="sa-popover-list">
                    {notifLoading && notifData.items.length === 0 ? (
                      <div className="sa-popover-empty">Loading notifications…</div>
                    ) : notifData.items.length === 0 ? (
                      <div className="sa-popover-empty">You’re all caught up. No pending alerts.</div>
                    ) : (
                      notifData.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`sa-notif-item ${item.unread ? 'is-unread' : ''}`}
                          onClick={() => handleNotificationClick(item)}
                        >
                          <div className="sa-notif-top">
                            <strong>{item.title}</strong>
                            <span>{relativeTime(item.createdAt)}</span>
                          </div>
                          <p>{item.detail}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="sa-popover-foot">
                    <button
                      type="button"
                      className="sa-link-btn"
                      onClick={() => { setOpenPopover(null); navigate('/super-admin/account'); }}
                    >
                      Notification preferences (Bell / E-mail / None)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Own Account */}
            <div className="sa-popover-anchor">
              <button
                type="button"
                className="sa-top-icon-btn"
                aria-label="Own account"
                aria-expanded={openPopover === 'account'}
                title="Own account"
                onClick={() => setOpenPopover((p) => (p === 'account' ? null : 'account'))}
              >
                <UserRound size={15} aria-hidden="true" />
              </button>
              {openPopover === 'account' && (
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
                      onClick={() => { setOpenPopover(null); navigate('/super-admin/account'); }}
                    >
                      <Settings2 size={14} aria-hidden="true" /> Account, devices &amp; messages
                    </button>
                    <button
                      type="button"
                      className="sa-outline-btn"
                      onClick={() => { setOpenPopover(null); navigate('/super-admin/first-signin'); }}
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
