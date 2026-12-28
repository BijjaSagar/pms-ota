// Super Admin — Change Requests (Static UI, matches reference design & TriponX Super Admin theme)
import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Check, Flag, LogOut, Menu, RotateCw, X } from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import { SUPER_ADMIN_NAV_GROUPS } from './propertyApprovalsData.js';
import './superAdmin.css';

const INITIAL_CHANGE_REQUESTS = [
  {
    id: 'CR-9041',
    propertyName: 'Hotel Lotus Inn',
    locationMeta: 'Nashik · Live',
    whatChanged: 'Bank account, Name',
    waiting: '2 h',
    riskLabel: 'High risk',
    riskTone: 'danger',
    thumbGradient: 'linear-gradient(135deg, #98ABC5 0%, #5F779B 100%)',
    changesCountLabel: '2 changes',
    editedMeta: 'Edited by Sanjay Patil (owner) · 26 Dec, 8:14 AM · from new device in Surat',
    partnerPhone: '+91 98231 44019',
    diffs: [
      {
        id: 'cr1-bank',
        label: 'BANK ACCOUNT',
        oldVal: 'HDFC Bank · •••• 4410 · HDFC0000812',
        newVal: 'Kotak Bank · •••• 9932 · KKBK0001777',
        state: 'pending',
      },
      {
        id: 'cr1-holder',
        label: 'ACCOUNT HOLDER NAME',
        oldVal: 'LOTUS INN HOSPITALITY',
        newVal: 'S PATIL TRADERS',
        state: 'pending',
      },
    ],
    alerts: [
      {
        tone: 'error',
        title: 'Name does not match PAN',
        detail:
          'New account holder "S PATIL TRADERS" ≠ PAN name "LOTUS INN HOSPITALITY". Payouts are on hold until this is cleared.',
      },
      {
        tone: 'warn',
        title: 'Login from a new device',
        detail: 'Chrome on Windows · Surat, GJ · first time seen. OTP passed.',
      },
    ],
    history: [
      { id: 'h1', tone: 'approved', title: 'Description updated · approved', meta: 'Priya Menon · 14 Nov 2026' },
      { id: 'h2', tone: 'approved', title: 'Went live', meta: 'Arjun Joshi · 02 Aug 2026' },
      { id: 'h3', tone: 'changes', title: 'Changes requested · 3 flags', meta: 'Arjun Joshi · 30 Jul 2026' },
      { id: 'h4', tone: 'changes', title: 'Submitted for review', meta: 'Sanjay Patil · 28 Jul 2026' },
    ],
  },
  {
    id: 'CR-9038',
    propertyName: 'Misty Hills Homestay',
    locationMeta: 'Coorg · Live',
    whatChanged: '12 photos',
    waiting: '5 h',
    riskLabel: 'Normal',
    riskTone: 'neutral',
    thumbGradient: 'linear-gradient(135deg, #B5BE98 0%, #7F8E5B 100%)',
    changesCountLabel: '12 photos updated',
    editedMeta: 'Edited by Kavya Nair (manager) · 26 Dec, 5:40 AM · Coorg',
    partnerPhone: '+91 99004 22810',
    diffs: [
      {
        id: 'cr2-cover',
        label: 'COVER PHOTO',
        oldVal: 'Estate_View_2025.jpg (1440×960)',
        newVal: 'Coffee_Mist_Morning_2026.jpg (1920×1080)',
        state: 'approved',
      },
      {
        id: 'cr2-gallery',
        label: 'GALLERY PHOTOS',
        oldVal: '14 property photos active',
        newVal: '26 property photos (+12 new room & garden shots)',
        state: 'pending',
      },
    ],
    alerts: [],
    history: [
      { id: 'h21', tone: 'approved', title: 'Went live', meta: 'Neha Shah · 18 Oct 2026' },
      { id: 'h22', tone: 'changes', title: 'Submitted for review', meta: 'Kavya Nair · 15 Oct 2026' },
    ],
  },
  {
    id: 'CR-9032',
    propertyName: 'Coral Bay Villas',
    locationMeta: 'Goa · Live',
    whatChanged: 'Cancellation policy',
    waiting: '8 h',
    riskLabel: 'Guest impact',
    riskTone: 'warn',
    thumbGradient: 'linear-gradient(135deg, #87B0A2 0%, #4E786B 100%)',
    changesCountLabel: '1 change',
    editedMeta: 'Edited by Rohan Fernandes (owner) · 25 Dec, 11:20 PM · Panaji',
    partnerPhone: '+91 98221 71045',
    diffs: [
      {
        id: 'cr3-cancel',
        label: 'CANCELLATION POLICY',
        oldVal: 'Free cancellation up to 48 hours before check-in',
        newVal: 'Non-refundable for all bookings',
        state: 'pending',
      },
    ],
    alerts: [
      {
        tone: 'warn',
        title: 'Stricter policy affects upcoming guests',
        detail:
          'Existing 14 confirmed bookings will retain the previous 48-hour free cancellation rule automatically.',
      },
    ],
    history: [
      { id: 'h31', tone: 'approved', title: 'Pool photos updated · approved', meta: 'Neha Shah · 05 Dec 2026' },
      { id: 'h32', tone: 'approved', title: 'Went live', meta: 'Priya Menon · 11 Sep 2026' },
      { id: 'h33', tone: 'changes', title: 'Submitted for review', meta: 'Rohan Fernandes · 08 Sep 2026' },
    ],
  },
  {
    id: 'CR-9025',
    propertyName: 'The Orchid Suites',
    locationMeta: 'Mumbai · Live',
    whatChanged: 'Description, amenities',
    waiting: '1 d',
    riskLabel: 'Normal',
    riskTone: 'neutral',
    thumbGradient: 'linear-gradient(135deg, #D5B084 0%, #AC7C46 100%)',
    changesCountLabel: '2 changes',
    editedMeta: 'Edited by Meera Shah (ops) · 25 Dec, 10:05 AM · Mumbai',
    partnerPhone: '+91 98201 66120',
    diffs: [
      {
        id: 'cr4-desc',
        label: 'PROPERTY DESCRIPTION',
        oldVal: 'Business boutique suites near Bandra Kurla Complex.',
        newVal: 'Business & family suites near BKC with rooftop café and EV charging.',
        state: 'pending',
      },
      {
        id: 'cr4-amen',
        label: 'AMENITIES ADDED',
        oldVal: 'Wi-Fi, Parking, Restaurant',
        newVal: 'Wi-Fi, Parking, Restaurant, Rooftop Café, EV Charging Station',
        state: 'pending',
      },
    ],
    alerts: [],
    history: [
      { id: 'h41', tone: 'approved', title: 'Went live', meta: 'Arjun Joshi · 22 Jun 2026' },
      { id: 'h42', tone: 'changes', title: 'Submitted for review', meta: 'Meera Shah · 19 Jun 2026' },
    ],
  },
];

export default function ChangeRequestsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, authReady, logout } = useSuperAdminAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [requests, setRequests] = useState(INITIAL_CHANGE_REQUESTS);
  const [selectedId, setSelectedId] = useState(INITIAL_CHANGE_REQUESTS[0].id);
  const [toast, setToast] = useState('');

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(
      (r) =>
        r.propertyName.toLowerCase().includes(q) ||
        r.locationMeta.toLowerCase().includes(q) ||
        r.whatChanged.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q),
    );
  }, [requests, searchQuery]);

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedId) ?? filteredRequests[0] ?? requests[0],
    [requests, selectedId, filteredRequests],
  );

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

  const toggleDiffState = (reqId, diffId, nextState) => {
    setRequests((prev) =>
      prev.map((r) =>
        r.id !== reqId
          ? r
          : {
              ...r,
              diffs: r.diffs.map((d) =>
                d.id === diffId
                  ? { ...d, state: d.state === nextState ? 'pending' : nextState }
                  : d,
              ),
            },
      ),
    );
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
                  const isActive = item.id === 'change-requests';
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
                        } else {
                          setToast(`${item.label} module will be implemented next.`);
                        }
                      }}
                    >
                      <span className="sa-nav-dot" aria-hidden="true" />
                      <span className="sa-nav-item-label">{item.label}</span>
                      {item.badge != null && (
                        <span
                          className={`sa-nav-badge ${
                            isActive ? 'is-warm' : 'is-dark'
                          }`}
                        >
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
              <span className="sa-breadcrumb-current">Change Requests</span>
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
              onClick={() =>
                setToast('Review edits made by partners on live properties. Guests see old details until approved.')
              }
            >
              ?
            </button>
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Refresh"
              onClick={() => setToast('Change requests queue is up to date (static preview).')}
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

          {/* Header */}
          <section className="sa-cr-head">
            <h1 className="sa-dash-title">Change Requests</h1>
            <p className="sa-dash-sub">
              Edits made by partners on properties that are already live. Guests keep seeing the old details until you approve.
            </p>
          </section>

          {/* 2-Column Split: Left Table + Right Detail & History */}
          <div className="sa-cr-grid">
            {/* Left Queue Card */}
            <section className="sa-card sa-cr-list-card" aria-label="Pending change requests">
              <div className="sa-cr-table-head">
                <span>PROPERTY</span>
                <span>WHAT CHANGED</span>
                <span>WAITING</span>
                <span aria-hidden="true" />
              </div>

              <div className="sa-cr-rows">
                {filteredRequests.length === 0 ? (
                  <p className="sa-dash-empty">No matching change requests.</p>
                ) : (
                  filteredRequests.map((req) => {
                    const isSelected = selectedRequest?.id === req.id;
                    return (
                      <button
                        key={req.id}
                        type="button"
                        className={`sa-cr-row ${isSelected ? 'is-selected' : ''}`}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => {
                          setSelectedId(req.id);
                          setToast('');
                        }}
                      >
                        <div className="sa-cr-prop-cell">
                          <span
                            className="sa-dash-prop-thumb"
                            style={{ background: req.thumbGradient }}
                            aria-hidden="true"
                          />
                          <div className="sa-cr-prop-copy">
                            <strong>{req.propertyName}</strong>
                            <span>{req.locationMeta}</span>
                          </div>
                        </div>

                        <span className="sa-cr-what">{req.whatChanged}</span>
                        <span className="sa-cr-wait">{req.waiting}</span>

                        <span className="sa-cr-risk-cell">
                          <span className={`sa-cr-risk-pill is-${req.riskTone}`}>
                            {req.riskLabel}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Right Detail + History Column */}
            {selectedRequest && (
              <div className="sa-cr-right-col">
                {/* Detail Card */}
                <section className="sa-card sa-cr-detail-card" aria-labelledby="sa-cr-detail-h">
                  <div className="sa-cr-detail-head">
                    <div>
                      <h2 id="sa-cr-detail-h">
                        {selectedRequest.propertyName} · {selectedRequest.changesCountLabel}
                      </h2>
                      <p>{selectedRequest.editedMeta}</p>
                    </div>
                    <span className={`sa-cr-risk-pill is-${selectedRequest.riskTone} has-dot`}>
                      {selectedRequest.riskTone === 'danger' && <i aria-hidden="true" />}
                      {selectedRequest.riskLabel}
                    </span>
                  </div>

                  {/* Diff Cards */}
                  <div className="sa-cr-diffs">
                    {selectedRequest.diffs.map((diff) => {
                      const isApproved = diff.state === 'approved';
                      const isFlagged = diff.state === 'flagged';
                      return (
                        <div
                          key={diff.id}
                          className={`sa-cr-diff-card ${isFlagged ? 'is-flagged' : ''}`}
                        >
                          <div className="sa-cr-diff-top">
                            <span className="sa-field-label">{diff.label}</span>
                            <div className="sa-field-actions">
                              <button
                                type="button"
                                className={`sa-mark-btn ${isApproved ? 'is-approved' : ''}`}
                                aria-label={`Approve ${diff.label} change`}
                                aria-pressed={isApproved}
                                onClick={() => toggleDiffState(selectedRequest.id, diff.id, 'approved')}
                              >
                                <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className={`sa-mark-btn ${isFlagged ? 'is-flagged' : ''}`}
                                aria-label={`Flag ${diff.label} change`}
                                aria-pressed={isFlagged}
                                onClick={() => toggleDiffState(selectedRequest.id, diff.id, 'flagged')}
                              >
                                <Flag size={13} strokeWidth={2.2} aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="sa-cr-diff-values">
                            <span className="sa-cr-val is-old">{diff.oldVal}</span>
                            <span className="sa-cr-arrow" aria-hidden="true">→</span>
                            <span className="sa-cr-val is-new">{diff.newVal}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Alert Banners */}
                  {selectedRequest.alerts.length > 0 && (
                    <div className="sa-cr-alerts">
                      {selectedRequest.alerts.map((al, idx) => (
                        <div
                          key={`${selectedRequest.id}-al-${idx}`}
                          className={`sa-cr-alert is-${al.tone}`}
                        >
                          <span className="sa-cr-alert-mark" aria-hidden="true">!</span>
                          <div>
                            <strong>{al.title}</strong>
                            <span>{al.detail}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="sa-cr-actions">
                    <div className="sa-cr-actions-left">
                      <button
                        type="button"
                        className="sa-approve-cancel"
                        onClick={() =>
                          setToast(`Static preview: calling ${selectedRequest.propertyName} (${selectedRequest.partnerPhone}).`)
                        }
                      >
                        Call partner
                      </button>
                      <button
                        type="button"
                        className="sa-cr-btn-reject"
                        onClick={() =>
                          setToast(`Static preview: change request for "${selectedRequest.propertyName}" rejected.`)
                        }
                      >
                        Reject change
                      </button>
                    </div>
                    <button
                      type="button"
                      className="sa-approve-publish"
                      onClick={() =>
                        setToast(`Static preview: change request for "${selectedRequest.propertyName}" approved and published.`)
                      }
                    >
                      Approve change
                    </button>
                  </div>
                </section>

                {/* History Card */}
                <section className="sa-card sa-dash-card" aria-labelledby="sa-cr-hist-h">
                  <div className="sa-dash-card-head is-compact">
                    <h2 id="sa-cr-hist-h">History for this property</h2>
                  </div>
                  <ol className="sa-dash-timeline">
                    {selectedRequest.history.map((item) => (
                      <li key={item.id} className="sa-dash-timeline-item">
                        <span className={`sa-dash-dot is-${item.tone}`} aria-hidden="true" />
                        <div className="sa-dash-timeline-copy">
                          <strong>{item.title}</strong>
                          <span>{item.meta}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
