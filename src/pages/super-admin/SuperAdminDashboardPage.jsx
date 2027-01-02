// PL04 — Super Admin Dashboard (100% live from GET /api/v1/super-admin/dashboard)
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Download,
  Flag,
  IndianRupee,
  LifeBuoy,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { getSuperAdminDashboard } from '../../lib/api/superAdminConsole.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { SaErrorBlock, SaLoadingBlock, errorText, initials, isAbort } from './superAdminCommon.jsx';

const THUMB_GRADIENTS = [
  'linear-gradient(135deg, #8BB5A7 0%, #4E796B 100%)',
  'linear-gradient(135deg, #D5B084 0%, #AC7C46 100%)',
  'linear-gradient(135deg, #98ABC5 0%, #61789C 100%)',
  'linear-gradient(135deg, #C7A093 0%, #946555 100%)',
];

const AVATAR_BG = ['#4E796B', '#5C7499', '#9B6B5C', '#8C6E48', '#5E7C73'];

const PERIOD_TABS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
];

function greetingPrefix() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function fmtInr(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

function relativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.floor(hrs / 24);
  return `${days} d ago`;
}

export default function SuperAdminDashboardPage() {
  const navigate = useNavigate();
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getSuperAdminDashboard(signal ? { signal } : undefined);
      if (!signal?.aborted) setData(res);
    } catch (err) {
      if (!isAbort(err) && !signal?.aborted) setError(err);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, reloadTick]);

  const handleRefresh = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const filteredOldest = useMemo(() => {
    const list = data?.oldestInQueue ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.partnerName.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.hotelCode.toLowerCase().includes(q),
    );
  }, [data, searchQuery]);

  const handleExportCsv = () => {
    if (!data) return;
    const s = data.summary;
    const b = data.bookingMetrics?.[period] ?? {};
    const sup = data.supplyHealth ?? {};
    const ops = data.opsAlerts ?? {};
    const rows = [
      ['Metric', 'Value'],
      ['Pending Approvals', s.pendingApprovals],
      ['Past 48h Target', s.past48hCount],
      ['Change Requests', s.changeRequests],
      ['Approved This Week', s.approvedThisWeek],
      ['Avg Review Time (hours)', s.avgReviewTimeHours ?? 'N/A'],
      ['Rejected This Week', s.rejectedThisWeek],
      [`Bookings (${period})`, b.bookingsCount ?? 0],
      [`Gross Booking Value (${period})`, b.grossBookingValue ?? 0],
      [`Platform Revenue (${period})`, b.revenue ?? 0],
      [`Cancellations (${period})`, b.cancellations ?? 0],
      ['Live Properties', sup.liveProperties ?? 0],
      ['Unassigned Partners', sup.unassignedPartners ?? 0],
      ['Payouts Due', ops.payoutsDue ?? 0],
      ['Late Payouts', ops.payoutsLate ?? 0],
      ['Open Tickets', ops.openTickets ?? 0],
      ['Active Security Alerts', ops.activeAlerts ?? 0],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triponx-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setToast('Dashboard summary CSV exported.');
  };

  const firstName = (admin?.fullName || admin?.name || 'Admin').trim().split(/\s+/)[0];
  const s = data?.summary;
  const bookingWindow = data?.bookingMetrics?.[period] ?? {
    bookingsCount: 0,
    grossBookingValue: 0,
    revenue: 0,
    cancellations: 0,
  };
  const supply = data?.supplyHealth ?? {
    liveProperties: 0,
    totalProperties: 0,
    unassignedPartners: 0,
    totalPartners: 0,
  };
  const ops = data?.opsAlerts ?? {
    payoutsDue: 0,
    payoutsDueAmount: 0,
    payoutsLate: 0,
    openTickets: 0,
    ticketsLate: 0,
    activeAlerts: 0,
    alertsHigh: 0,
  };

  // Build Row 1 KPI cards per PL04 spec
  const kpiCards = useMemo(() => {
    if (!s) return [];
    const avgHrs = s.avgReviewTimeHours;
    const targetHrs = s.targetReviewTimeHours ?? 48;
    const avgSub =
      avgHrs == null
        ? `Target: ${targetHrs} h`
        : avgHrs <= targetHrs
          ? `${Math.round((targetHrs - avgHrs) * 10) / 10} h under ${targetHrs} h target`
          : `${Math.round((avgHrs - targetHrs) * 10) / 10} h over ${targetHrs} h target`;
    const avgTone = avgHrs != null && avgHrs > targetHrs ? 'danger' : 'success';

    const approvedDelta =
      s.approvedLastWeek === 0 && s.approvedThisWeek === 0
        ? 'Same as last week'
        : `${s.approvedPctVsLastWeek >= 0 ? '+' : ''}${s.approvedPctVsLastWeek}% vs last week`;

    return [
      {
        id: 'pending',
        label: 'PENDING APPROVALS',
        value: String(s.pendingApprovals),
        sub: s.newSinceYesterday > 0 ? `+${s.newSinceYesterday} since yesterday` : 'No new since yesterday',
        tone: s.pendingApprovals > 0 ? 'danger' : 'success',
        onClick: () => navigate('/super-admin/property-approvals'),
      },
      {
        id: 'changes',
        label: 'CHANGE REQUESTS',
        value: String(s.changeRequests),
        sub:
          s.changeRequestProperties > 0
            ? `${s.changeRequestProperties} live ${s.changeRequestProperties === 1 ? 'property' : 'properties'} editing`
            : 'No live edits waiting',
        tone: s.changeRequests > 0 ? 'warn' : 'success',
        onClick: () => navigate('/super-admin/change-requests'),
      },
      {
        id: 'approved',
        label: 'APPROVED THIS WEEK',
        value: String(s.approvedThisWeek),
        sub: approvedDelta,
        tone: s.approvedPctVsLastWeek >= 0 ? 'success' : 'warn',
        onClick: () => navigate('/super-admin/property-approvals'),
      },
      {
        id: 'avg-time',
        label: 'AVG. REVIEW TIME',
        value: avgHrs == null ? '—' : `${avgHrs} h`,
        sub: avgSub,
        tone: avgTone,
      },
      {
        id: 'rejected',
        label: 'REJECTED THIS WEEK',
        value: String(s.rejectedThisWeek),
        sub:
          s.totalDecidedThisWeek > 0
            ? `${s.rejectionSharePct}% of ${s.totalDecidedThisWeek} decisions`
            : '0% of decisions',
        tone: s.rejectedThisWeek > 0 ? 'danger' : 'success',
      },
    ];
  }, [s, navigate]);

  return (
    <SuperAdminShell
      active="dashboard"
      crumbs={[{ label: 'Super Admin' }, { label: 'Dashboard' }]}
      search={searchQuery}
      onSearch={setSearchQuery}
      searchPlaceholder="Filter oldest queue by property, partner, city or code…"
      onRefresh={handleRefresh}
      helpText="Live platform snapshot: approval queues against the 48-hour SLA, bookings & revenue (Today / 7d / 30d), live supply, payouts/tickets/alerts, and reviewer workload."
      toast={toast}
      onToast={setToast}
      approvalsPending={s?.pendingApprovals}
      changesPending={s?.changeRequests}
      countsVersion={reloadTick}
    >
      {/* Greeting Header */}
      <section className="sa-dash-head">
        <div>
          <h1 className="sa-dash-title">{greetingPrefix()}, {firstName}</h1>
          <p className="sa-dash-sub">
            {s
              ? `${s.pendingApprovals} partner ${s.pendingApprovals === 1 ? 'listing is' : 'listings are'} waiting for review. ${s.past48hCount} ${s.past48hCount === 1 ? 'is' : 'are'} past the 48-hour target.`
              : 'Loading live platform summary…'}
          </p>
        </div>
        <div className="sa-dash-head-actions">
          <button
            type="button"
            className="sa-dash-btn-outline"
            disabled={!data}
            onClick={handleExportCsv}
          >
            <Download size={14} aria-hidden="true" /> Export report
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

      {loading && !data ? (
        <SaLoadingBlock label="Loading live dashboard figures…" />
      ) : error && !data ? (
        <SaErrorBlock message={errorText(error, 'Could not load dashboard figures.')} onRetry={handleRefresh} />
      ) : (
        <>
          {/* Row 1: 5 Core Approval KPI Cards */}
          <section className="sa-dash-kpi-grid" aria-label="Key approval metrics">
            {kpiCards.map((kpi) => {
              const interactive = Boolean(kpi.onClick);
              return (
                <article
                  key={kpi.id}
                  className={`sa-card sa-dash-kpi ${interactive ? 'is-clickable' : ''}`}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  onClick={kpi.onClick}
                  onKeyDown={(e) => {
                    if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      kpi.onClick();
                    }
                  }}
                >
                  <span className="sa-dash-kpi-label">{kpi.label}</span>
                  <strong className="sa-dash-kpi-val">{kpi.value}</strong>
                  <small className={`sa-dash-kpi-sub is-${kpi.tone}`}>{kpi.sub}</small>
                </article>
              );
            })}
          </section>

          {/* Row 2: PL04 Platform Business, Supply Health & Ops Attention */}
          <section className="sa-dash-ops-grid" aria-label="Bookings, supply and operations overview">
            {/* Bookings, GBV, Revenue, Cancellations (Today / 7d / 30d) */}
            <article className="sa-card sa-dash-card sa-dash-biz-card">
              <div className="sa-dash-card-head is-compact">
                <div>
                  <h2>Bookings &amp; revenue</h2>
                  <p>Platform bookings, gross booking value, commission revenue and cancellations</p>
                </div>
                <div className="sa-seg-control" role="tablist" aria-label="Booking metrics period">
                  {PERIOD_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={period === tab.id}
                      className={`sa-seg-btn ${period === tab.id ? 'is-active' : ''}`}
                      onClick={() => setPeriod(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="sa-dash-biz-stats">
                <button
                  type="button"
                  className="sa-dash-mini-stat"
                  onClick={() => navigate('/super-admin/bookings')}
                >
                  <span>Bookings</span>
                  <strong>{bookingWindow.bookingsCount.toLocaleString('en-IN')}</strong>
                </button>
                <div className="sa-dash-mini-stat">
                  <span>Gross booking value</span>
                  <strong>{fmtInr(bookingWindow.grossBookingValue)}</strong>
                </div>
                <div className="sa-dash-mini-stat">
                  <span>Platform revenue</span>
                  <strong className="is-accent">{fmtInr(bookingWindow.revenue)}</strong>
                </div>
                <div className="sa-dash-mini-stat">
                  <span>Cancellations</span>
                  <strong className={bookingWindow.cancellations > 0 ? 'is-danger' : ''}>
                    {bookingWindow.cancellations.toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>
            </article>

            {/* Live Properties & Unassigned Partners (clickable -> filtered list) */}
            <article className="sa-card sa-dash-card">
              <div className="sa-dash-card-head is-compact">
                <h2>Supply &amp; partners</h2>
              </div>
              <div className="sa-dash-link-stats">
                <button
                  type="button"
                  className="sa-dash-link-stat"
                  onClick={() => navigate('/super-admin/properties?status=LIVE')}
                >
                  <div className="sa-dash-link-stat-left">
                    <Building2 size={16} aria-hidden="true" />
                    <div>
                      <strong>Live properties</strong>
                      <small>{supply.totalProperties} submitted total</small>
                    </div>
                  </div>
                  <span className="sa-dash-link-stat-num">{supply.liveProperties}</span>
                </button>

                <button
                  type="button"
                  className="sa-dash-link-stat"
                  onClick={() => navigate('/super-admin/partners?rmId=unassigned')}
                >
                  <div className="sa-dash-link-stat-left">
                    <Users size={16} aria-hidden="true" />
                    <div>
                      <strong>Unassigned partners</strong>
                      <small>{supply.totalPartners} partners total</small>
                    </div>
                  </div>
                  <span className={`sa-dash-link-stat-num ${supply.unassignedPartners > 0 ? 'is-warn' : ''}`}>
                    {supply.unassignedPartners}
                  </span>
                </button>
              </div>
            </article>

            {/* Payouts due, Open tickets, Alerts (late ones in red) */}
            <article className="sa-card sa-dash-card">
              <div className="sa-dash-card-head is-compact">
                <h2>Payouts, tickets &amp; alerts</h2>
              </div>
              <div className="sa-dash-alert-rows">
                <button
                  type="button"
                  className={`sa-dash-alert-row ${ops.payoutsLate > 0 ? 'is-late' : ''}`}
                  onClick={() => navigate('/super-admin/bookings')}
                >
                  <span className="sa-dash-alert-label">
                    <IndianRupee size={14} aria-hidden="true" /> Payouts due ({fmtInr(ops.payoutsDueAmount)})
                  </span>
                  <span className="sa-dash-alert-right">
                    <strong>{ops.payoutsDue}</strong>
                    {ops.payoutsLate > 0 && <em className="sa-late-tag">{ops.payoutsLate} late</em>}
                  </span>
                </button>

                <button
                  type="button"
                  className={`sa-dash-alert-row ${ops.ticketsLate > 0 ? 'is-late' : ''}`}
                  onClick={() => navigate('/super-admin/partners')}
                >
                  <span className="sa-dash-alert-label">
                    <LifeBuoy size={14} aria-hidden="true" /> Open tickets
                  </span>
                  <span className="sa-dash-alert-right">
                    <strong>{ops.openTickets}</strong>
                    {ops.ticketsLate > 0 && <em className="sa-late-tag">{ops.ticketsLate} late</em>}
                  </span>
                </button>

                <button
                  type="button"
                  className={`sa-dash-alert-row ${ops.alertsHigh > 0 ? 'is-late' : ''}`}
                  onClick={() => navigate('/admin/monitoring/alerts')}
                >
                  <span className="sa-dash-alert-label">
                    {ops.alertsHigh > 0
                      ? <AlertTriangle size={14} aria-hidden="true" />
                      : <ShieldAlert size={14} aria-hidden="true" />} Security alerts
                  </span>
                  <span className="sa-dash-alert-right">
                    <strong>{ops.activeAlerts}</strong>
                    {ops.alertsHigh > 0 && <em className="sa-late-tag">{ops.alertsHigh} high</em>}
                  </span>
                </button>
              </div>
            </article>
          </section>

          {/* Row 3: Oldest in Queue + Right Stack (Submissions + Queue by Stage) */}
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
                  See all {s?.pendingApprovals ?? 0}
                </button>
              </div>

              <div className="sa-dash-table-head">
                <span>PROPERTY</span>
                <span>WAITING</span>
                <span aria-hidden="true" />
              </div>

              <div className="sa-dash-oldest-list">
                {filteredOldest.length === 0 ? (
                  <p className="sa-dash-empty">
                    {searchQuery.trim()
                      ? 'No matching properties in the oldest queue.'
                      : 'No properties waiting in the approval queue.'}
                  </p>
                ) : (
                  filteredOldest.map((item, idx) => (
                    <div key={item.reviewId} className="sa-dash-oldest-row">
                      <div className="sa-dash-prop-cell">
                        <span
                          className="sa-dash-prop-thumb"
                          style={{ background: THUMB_GRADIENTS[idx % THUMB_GRADIENTS.length] }}
                          aria-hidden="true"
                        />
                        <div className="sa-dash-prop-copy">
                          <strong>{item.name}</strong>
                          <span>{item.partnerName} · {item.city}</span>
                        </div>
                      </div>

                      <div className="sa-dash-wait-cell">
                        <span className={`sa-dash-wait-pill is-${item.tone}`}>
                          <i aria-hidden="true" />
                          {item.waitingLabel}
                        </span>
                      </div>

                      <div className="sa-dash-action-cell">
                        <button
                          type="button"
                          className="sa-dash-btn-mini"
                          onClick={() =>
                            navigate(`/super-admin/property-approvals?property=${encodeURIComponent(item.propertyId)}`)
                          }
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
                  {(data?.submissionsThisWeek ?? []).map((bar) => (
                    <div key={bar.day} className="sa-dash-bar-col" title={`${bar.day}: ${bar.count} submissions`}>
                      <div className="sa-dash-bar-track">
                        <span
                          className={`sa-dash-bar-fill ${bar.isToday ? 'is-active' : ''}`}
                          style={{ height: `${bar.pct}%` }}
                        />
                      </div>
                      <span className="sa-dash-bar-count">{bar.count}</span>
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
                  {(data?.queueByStage ?? []).map((stage) => (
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

          {/* Row 4: Reviewer load + Most common flags + Recent decisions */}
          <div className="sa-dash-bottom-grid">
            <section className="sa-card sa-dash-card" aria-labelledby="sa-load-h">
              <div className="sa-dash-card-head is-compact">
                <h2 id="sa-load-h">Reviewer load</h2>
              </div>
              <div className="sa-dash-reviewers">
                {(data?.reviewerLoad ?? []).length === 0 ? (
                  <p className="sa-dash-empty">No active reviewers found.</p>
                ) : (
                  (data?.reviewerLoad ?? []).map((rev, idx) => (
                    <div key={rev.id} className="sa-dash-reviewer-row">
                      <div className="sa-dash-reviewer-left">
                        <span
                          className="sa-dash-avatar"
                          style={{ background: AVATAR_BG[idx % AVATAR_BG.length] }}
                          aria-hidden="true"
                        >
                          {initials(rev.name)}
                        </span>
                        <div>
                          <strong>{rev.name}</strong>
                          <span>{rev.openReviews} open · {rev.doneToday} done today</span>
                        </div>
                      </div>
                      <span className={`sa-dash-status-pill is-${rev.statusTone}`}>
                        {rev.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="sa-card sa-dash-card" aria-labelledby="sa-flags-h">
              <div className="sa-dash-card-head is-compact">
                <h2 id="sa-flags-h">Most common flags</h2>
              </div>
              <div className="sa-dash-flags">
                {(data?.commonFlags ?? []).length === 0 ? (
                  <p className="sa-dash-empty">No flagged fields recorded yet.</p>
                ) : (
                  (data?.commonFlags ?? []).map((flg) => (
                    <div key={flg.label} className="sa-dash-flag-row">
                      <span>
                        <Flag size={12} aria-hidden="true" />
                        {flg.label}
                      </span>
                      <strong>{flg.pct}</strong>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="sa-card sa-dash-card" aria-labelledby="sa-decisions-h">
              <div className="sa-dash-card-head is-compact">
                <h2 id="sa-decisions-h">Recent decisions</h2>
              </div>
              {(data?.recentDecisions ?? []).length === 0 ? (
                <p className="sa-dash-empty">No review decisions recorded yet.</p>
              ) : (
                <ol className="sa-dash-timeline">
                  {(data?.recentDecisions ?? []).map((dec) => (
                    <li key={dec.id} className="sa-dash-timeline-item">
                      <span className={`sa-dash-dot is-${dec.tone}`} aria-hidden="true" />
                      <div className="sa-dash-timeline-copy">
                        <button
                          type="button"
                          className="sa-dash-timeline-link"
                          onClick={() =>
                            navigate(`/super-admin/property-approvals?property=${encodeURIComponent(dec.propertyId)}`)
                          }
                        >
                          <strong>{dec.title}</strong>
                        </button>
                        <span>
                          {dec.deciderName} · {relativeTime(dec.decidedAt)}
                          {dec.flagsCount > 0 ? ` · ${dec.flagsCount} ${dec.flagsCount === 1 ? 'flag' : 'flags'}` : ''}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </>
      )}
    </SuperAdminShell>
  );
}
