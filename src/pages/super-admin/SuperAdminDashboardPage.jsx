// Super Admin — Dashboard (Static UI, matches reference design & TriponX Super Admin theme)
import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Flag, LogOut, Menu, RotateCw, X } from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import { SUPER_ADMIN_NAV_GROUPS } from './propertyApprovalsData.js';
import './superAdmin.css';

const DASHBOARD_KPIS = [
  { id: 'pending', label: 'PENDING APPROVALS', value: '18', sub: '+5 since yesterday', tone: 'danger' },
  { id: 'changes', label: 'CHANGE REQUESTS', value: '7', sub: 'Live properties editing', tone: 'success' },
  { id: 'approved', label: 'APPROVED THIS WEEK', value: '42', sub: '+12% vs last week', tone: 'success' },
  { id: 'avg-time', label: 'AVG. REVIEW TIME', value: '14 h', sub: '-3 h vs last week', tone: 'success' },
  { id: 'rejected', label: 'REJECTED THIS WEEK', value: '6', sub: '12% rejection rate', tone: 'danger' },
];

const OLDEST_QUEUE = [
  {
    id: 'TPX-PR-20931',
    name: 'The Banyan Courtyard Resort',
    meta: 'Aarav Hospitality LLP · Lonavala',
    waiting: '1 d 18 h',
    tone: 'danger',
    gradient: 'linear-gradient(135deg, #8BB5A7 0%, #4E796B 100%)',
  },
  {
    id: 'TPX-PR-20940',
    name: 'Sea Shell Homestay',
    meta: "Maria D'Souza · Goa",
    waiting: '22 h',
    tone: 'warn',
    gradient: 'linear-gradient(135deg, #D5B084 0%, #AC7C46 100%)',
  },
  {
    id: 'TPX-PR-20944',
    name: 'Hotel Grand Sapphire',
    meta: 'Sapphire Hotels Pvt Ltd · Pune',
    waiting: '9 h',
    tone: 'success',
    gradient: 'linear-gradient(135deg, #98ABC5 0%, #61789C 100%)',
  },
  {
    id: 'TPX-PR-20951',
    name: 'Pine Ridge Cottages',
    meta: 'Himalaya Stays · Manali',
    waiting: '4 h',
    tone: 'success',
    gradient: 'linear-gradient(135deg, #C7A093 0%, #946555 100%)',
  },
];

const WEEKLY_SUBMISSIONS = [
  { day: 'Mon', count: 8, pct: 46, active: false },
  { day: 'Tue', count: 12, pct: 70, active: false },
  { day: 'Wed', count: 10, pct: 56, active: false },
  { day: 'Thu', count: 15, pct: 86, active: false },
  { day: 'Fri', count: 11, pct: 64, active: false },
  { day: 'Sat', count: 7, pct: 40, active: false },
  { day: 'Sun', count: 17, pct: 96, active: true },
];

const QUEUE_STAGES = [
  { id: 'new', label: 'New submissions', count: 9, pct: 50, color: '#A9814C' },
  { id: 'resub', label: 'Resubmitted after changes', count: 5, pct: 28, color: '#2F6F8F' },
  { id: 'kyc', label: 'KYC / bank check pending', count: 4, pct: 22, color: '#C68B2C' },
];

const REVIEWER_LOAD = [
  {
    initials: 'NS',
    name: 'Neha Shah',
    meta: '6 open · 4 done today',
    status: 'Available',
    statusTone: 'success',
    avatarBg: '#4E796B',
  },
  {
    initials: 'AJ',
    name: 'Arjun Joshi',
    meta: '8 open · 2 done today',
    status: 'Busy',
    statusTone: 'warn',
    avatarBg: '#5C7499',
  },
  {
    initials: 'PM',
    name: 'Priya Menon',
    meta: '4 open · 5 done today',
    status: 'Available',
    statusTone: 'success',
    avatarBg: '#9B6B5C',
  },
];

const COMMON_FLAGS = [
  { label: 'Blurry or low-quality photos', pct: '31%' },
  { label: 'Map pin does not match address', pct: '18%' },
  { label: 'Bank name mismatch with PAN', pct: '14%' },
  { label: 'Missing cancellation policy', pct: '11%' },
  { label: 'GST certificate expired', pct: '7%' },
];

const RECENT_DECISIONS = [
  {
    id: 'dec-1',
    tone: 'approved',
    title: 'Approved · Hotel Lotus Inn, Nashik',
    meta: 'Priya Menon · 12 min ago',
  },
  {
    id: 'dec-2',
    tone: 'changes',
    title: 'Changes requested · Coral Bay Villas',
    meta: 'Neha Shah · 40 min ago · 2 flags',
  },
  {
    id: 'dec-3',
    tone: 'rejected',
    title: 'Rejected · Budget Rooms Andheri',
    meta: 'Arjun Joshi · 1 h ago · Fake documents',
  },
  {
    id: 'dec-4',
    tone: 'approved',
    title: 'Approved · Misty Hills Homestay',
    meta: 'Neha Shah · 2 h ago',
  },
];

export default function SuperAdminDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, authReady, logout } = useSuperAdminAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState('');

  const filteredOldest = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return OLDEST_QUEUE;
    return OLDEST_QUEUE.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  if (!authReady) {
    return <RouteLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/super-admin/login" state={{ from: location }} replace />;
  }

  const handleSignOut = async () => {
    await logout();
    navigate('/super-admin/login', { replace: true });
  };

  return (
    <div className="sa-shell">
      {/* Mobile Drawer Backdrop */}
      <div
        className={`sa-backdrop ${sidebarOpen ? 'is-open' : ''}`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />

      {/* Left Sidebar */}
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
          {SUPER_ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <span className="sa-nav-group-label">{group.label}</span>
              <div className="sa-nav-list">
                {group.items.map((item) => {
                  const isActive = item.id === 'dashboard';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`sa-nav-item ${isActive ? 'is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        setSidebarOpen(false);
                        if (item.id === 'dashboard') {
                          navigate('/super-admin/dashboard');
                        } else if (item.id === 'partner-approvals') {
                          navigate('/super-admin/property-approvals');
                        } else if (item.id === 'change-requests') {
                          navigate('/super-admin/change-requests');
                        } else if (item.id === 'second-approvals') {
                          navigate('/super-admin/second-approvals');
                        } else if (item.id === 'rms') {
                          navigate('/super-admin/rms');
                        } else if (item.id === 'partners') {
                          navigate('/super-admin/partners');
                        } else if (item.id === 'properties') {
                          navigate('/super-admin/properties');
                        } else if (item.id === 'bookings') {
                          navigate('/super-admin/bookings');
                        } else if (item.id === 'commission') {
                          navigate('/super-admin/commission');
                        } else if (item.id === 'promotions') {
                          navigate('/super-admin/promotions');
                        } else if (item.id === 'loyalty') {
                          navigate('/super-admin/loyalty');
                        } else if (item.id === 'events') {
                          navigate('/super-admin/events');
                        } else if (item.id === 'reviews-moderation') {
                          navigate('/super-admin/reviews');
                        } else if (item.id === 'masters') {
                          navigate('/super-admin/masters');
                        } else if (item.id === 'content') {
                          navigate('/super-admin/content');
                        } else if (item.id === 'settings') {
                          navigate('/super-admin/settings');
                        } else {
                          setToast(`${item.label} module will be implemented next.`);
                        }
                      }}
                    >
                      <span className="sa-nav-dot" aria-hidden="true" />
                      <span className="sa-nav-item-label">{item.label}</span>
                      {item.badge != null && (
                        <span className={`sa-nav-badge ${item.badgeTone === 'warm' ? 'is-warm' : 'is-dark'}`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content Shell */}
      <div className="sa-main">
        {/* Top Utility Header */}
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
              <span className="sa-breadcrumb-muted">Super Admin</span>
              <span className="sa-breadcrumb-sep">/</span>
              <span className="sa-breadcrumb-current">Dashboard</span>
            </div>
          </div>

          <div className="sa-topbar-right">
            <input
              type="search"
              className="sa-search"
              placeholder="Search partner, property, PAN, phone or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Help"
              onClick={() => setToast('Overview of pending property approvals, weekly submissions, and team load.')}
            >
              ?
            </button>
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Refresh"
              onClick={() => setToast('Dashboard metrics are up to date (static preview).')}
            >
              <RotateCw size={15} aria-hidden="true" />
              <span className="sa-ping-dot" aria-hidden="true" />
            </button>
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
            <div className="sa-toast" role="status">
              <span>{toast}</span>
              <button type="button" aria-label="Dismiss message" onClick={() => setToast('')}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Greeting Header */}
          <section className="sa-dash-head">
            <div>
              <h1 className="sa-dash-title">Good morning, Rohit</h1>
              <p className="sa-dash-sub">
                18 partner listings are waiting for review. 3 are past the 48-hour target.
              </p>
            </div>
            <div className="sa-dash-head-actions">
              <button
                type="button"
                className="sa-dash-btn-outline"
                onClick={() => setToast('Static preview: Dashboard report export triggered.')}
              >
                Export report
              </button>
              <button
                type="button"
                className="sa-dash-btn-dark"
                onClick={() => navigate('/super-admin/property-approvals')}
              >
                Open approval queue
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Row 1: 5 KPI Cards */}
          <section className="sa-dash-kpi-grid" aria-label="Key approval metrics">
            {DASHBOARD_KPIS.map((kpi) => (
              <article key={kpi.id} className="sa-card sa-dash-kpi">
                <span className="sa-dash-kpi-label">{kpi.label}</span>
                <strong className="sa-dash-kpi-val">{kpi.value}</strong>
                <small className={`sa-dash-kpi-sub is-${kpi.tone}`}>{kpi.sub}</small>
              </article>
            ))}
          </section>

          {/* Row 2: Oldest in Queue + Right Stack (Submissions + Queue by Stage) */}
          <div className="sa-dash-mid-grid">
            {/* Left: Oldest in queue */}
            <section className="sa-card sa-dash-card sa-dash-oldest" aria-labelledby="sa-oldest-h">
              <div className="sa-dash-card-head">
                <div>
                  <h2 id="sa-oldest-h">Oldest in queue</h2>
                  <p>Review the oldest first to stay inside the 48 h target</p>
                </div>
                <button
                  type="button"
                  className="sa-dash-btn-mini"
                  onClick={() => navigate('/super-admin/property-approvals')}
                >
                  See all 18
                </button>
              </div>

              <div className="sa-dash-table-head">
                <span>PROPERTY</span>
                <span>WAITING</span>
                <span aria-hidden="true" />
              </div>

              <div className="sa-dash-oldest-list">
                {filteredOldest.length === 0 ? (
                  <p className="sa-dash-empty">No matching properties in the oldest queue.</p>
                ) : (
                  filteredOldest.map((item) => (
                    <div key={item.id} className="sa-dash-oldest-row">
                      <div className="sa-dash-prop-cell">
                        <span
                          className="sa-dash-prop-thumb"
                          style={{ background: item.gradient }}
                          aria-hidden="true"
                        />
                        <div className="sa-dash-prop-copy">
                          <strong>{item.name}</strong>
                          <span>{item.meta}</span>
                        </div>
                      </div>

                      <div className="sa-dash-wait-cell">
                        <span className={`sa-dash-wait-pill is-${item.tone}`}>
                          <i aria-hidden="true" />
                          {item.waiting}
                        </span>
                      </div>

                      <div className="sa-dash-action-cell">
                        <button
                          type="button"
                          className="sa-dash-btn-mini"
                          onClick={() => navigate('/super-admin/property-approvals')}
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Right: Submissions this week + Queue by stage */}
            <div className="sa-dash-right-stack">
              <section className="sa-card sa-dash-card" aria-labelledby="sa-week-h">
                <div className="sa-dash-card-head is-compact">
                  <h2 id="sa-week-h">Submissions this week</h2>
                </div>
                <div className="sa-dash-bars" role="img" aria-label="Weekly property submissions from Monday to Sunday">
                  {WEEKLY_SUBMISSIONS.map((bar) => (
                    <div key={bar.day} className="sa-dash-bar-col" title={`${bar.day}: ${bar.count} submissions`}>
                      <div className="sa-dash-bar-track">
                        <span
                          className={`sa-dash-bar-fill ${bar.active ? 'is-active' : ''}`}
                          style={{ height: `${bar.pct}%` }}
                        />
                      </div>
                      <span className="sa-dash-bar-day">{bar.day}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="sa-card sa-dash-card" aria-labelledby="sa-stage-h">
                <div className="sa-dash-card-head is-compact">
                  <h2 id="sa-stage-h">Queue by stage</h2>
                </div>
                <div className="sa-dash-stages">
                  {QUEUE_STAGES.map((stage) => (
                    <div key={stage.id} className="sa-dash-stage-row">
                      <div className="sa-dash-stage-top">
                        <span>{stage.label}</span>
                        <strong>{stage.count}</strong>
                      </div>
                      <div className="sa-dash-stage-track" aria-hidden="true">
                        <span
                          className="sa-dash-stage-fill"
                          style={{ width: `${stage.pct}%`, background: stage.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Row 3: Reviewer load + Most common flags + Recent decisions */}
          <div className="sa-dash-bottom-grid">
            <section className="sa-card sa-dash-card" aria-labelledby="sa-load-h">
              <div className="sa-dash-card-head is-compact">
                <h2 id="sa-load-h">Reviewer load</h2>
              </div>
              <div className="sa-dash-reviewers">
                {REVIEWER_LOAD.map((rev) => (
                  <div key={rev.name} className="sa-dash-reviewer-row">
                    <div className="sa-dash-reviewer-left">
                      <span
                        className="sa-dash-avatar"
                        style={{ background: rev.avatarBg }}
                        aria-hidden="true"
                      >
                        {rev.initials}
                      </span>
                      <div>
                        <strong>{rev.name}</strong>
                        <span>{rev.meta}</span>
                      </div>
                    </div>
                    <span className={`sa-dash-status-pill is-${rev.statusTone}`}>
                      {rev.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="sa-card sa-dash-card" aria-labelledby="sa-flags-h">
              <div className="sa-dash-card-head is-compact">
                <h2 id="sa-flags-h">Most common flags</h2>
              </div>
              <div className="sa-dash-flags">
                {COMMON_FLAGS.map((flg) => (
                  <div key={flg.label} className="sa-dash-flag-row">
                    <span>
                      <Flag size={12} aria-hidden="true" />
                      {flg.label}
                    </span>
                    <strong>{flg.pct}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="sa-card sa-dash-card" aria-labelledby="sa-decisions-h">
              <div className="sa-dash-card-head is-compact">
                <h2 id="sa-decisions-h">Recent decisions</h2>
              </div>
              <ol className="sa-dash-timeline">
                {RECENT_DECISIONS.map((dec) => (
                  <li key={dec.id} className="sa-dash-timeline-item">
                    <span className={`sa-dash-dot is-${dec.tone}`} aria-hidden="true" />
                    <div className="sa-dash-timeline-copy">
                      <strong>{dec.title}</strong>
                      <span>{dec.meta}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
