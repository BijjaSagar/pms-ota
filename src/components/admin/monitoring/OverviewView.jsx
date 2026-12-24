// View 1: Overview — 8 real-data KPI cards + 7 custom CSS charts + date range selector.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Eye,
  KeyRound,
  MonitorSmartphone,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { getMonitoringOverview } from '../../../lib/api/monitoring.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  formatDurationSec,
  formatNumber,
  getDefaultDateRange,
  resolveActor,
} from './monitoringUtils.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const RANGE_PRESETS = [
  { id: '1', label: 'Today', days: 1 },
  { id: '7', label: 'Last 7 days', days: 7 },
  { id: '30', label: 'Last 30 days', days: 30 },
  { id: '90', label: 'Last 90 days', days: 90 },
];

const DONUT_COLORS = ['#3F6B5C', '#1C2B2D', '#C58B47', '#4B7B9C', '#9A6B8C', '#9EA9A4'];

function shortDayLabel(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(dateStr).slice(5, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

export function OverviewView({ onNavigateView, onAlertCountChange }) {
  const [preset, setPreset] = useState('7');
  const [range, setRange] = useState(() => getDefaultDateRange(7));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (signal) => {
      const id = ++reqIdRef.current;
      const isStale = () => signal?.aborted || id !== reqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await getMonitoringOverview(
          { from: range.from, to: range.to },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        setData(res);
        const openAlerts =
          res?.kpis?.openAlerts ??
          res?.kpis?.suspiciousActivities ??
          res?.summary?.openAlerts ??
          0;
        if (typeof onAlertCountChange === 'function') {
          onAlertCountChange(Number(openAlerts) || 0);
        }
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load monitoring overview.' }));
      } finally {
        if (!isStale()) setLoading(false);
      }
    },
    [range.from, range.to, onAlertCountChange],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Live: reload the moment something happens in another tab.
  const live = useLiveRefresh({
    kinds: ['activity', 'security', 'alert', 'visit'],
    minIntervalMs: 3000,
    onRefresh: () => load(),
  });


  const applyPreset = (days, id) => {
    setPreset(id);
    setRange(getDefaultDateRange(days));
  };

  const kpis = data?.kpis ?? data?.summary ?? {};
  const charts = data?.charts ?? data ?? {};

  const dailyActivities = useMemo(() => {
    const raw = charts.dailyActivities ?? charts.activitiesByDay ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const loginTrends = useMemo(() => {
    const raw = charts.loginTrends ?? charts.loginsByDay ?? charts.successfulVsFailedLogins ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const topPages = useMemo(() => {
    const raw = charts.mostVisitedPages ?? charts.topPages ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const topUsers = useMemo(() => {
    const raw = charts.mostActiveUsers ?? charts.topActors ?? charts.topUsers ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const topModules = useMemo(() => {
    const raw = charts.mostUsedModules ?? charts.moduleBreakdown ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const deviceDist = useMemo(() => {
    const raw = charts.deviceDistribution ?? charts.devices ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const browserDist = useMemo(() => {
    const raw = charts.browserDistribution ?? charts.browsers ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [charts]);

  const kpiCards = [
    {
      id: 'total-activities',
      label: 'Total Activities',
      value: kpis.totalActivities ?? 0,
      note: 'Frontend + backend events',
      icon: Activity,
      tone: 'accent',
      target: 'activities',
    },
    {
      id: 'active-users',
      label: 'Active Users',
      value: kpis.activeUsers ?? kpis.uniqueActiveActors ?? 0,
      note: 'Distinct actors in range',
      icon: UserCheck,
      tone: 'accent',
      target: 'timeline',
    },
    {
      id: 'active-sessions',
      label: 'Active Sessions',
      value: kpis.activeSessions ?? 0,
      note: 'Users, Partners & Admins',
      icon: MonitorSmartphone,
      tone: 'accent',
      target: 'sessions',
    },
    {
      id: 'total-logins',
      label: 'Total Logins',
      value: kpis.totalLogins ?? 0,
      note: 'Successful sign-ins',
      icon: KeyRound,
      tone: 'cobalt',
      target: 'logins',
    },
    {
      id: 'failed-logins',
      label: 'Failed Login Attempts',
      value: kpis.failedLoginAttempts ?? kpis.failedLogins ?? 0,
      note: 'Rejected credentials / OTP',
      icon: XCircle,
      tone: 'danger',
      target: 'logins',
    },
    {
      id: 'security-alerts',
      label: 'Security Alerts',
      value: kpis.securityAlerts ?? kpis.securityEvents ?? 0,
      note: 'High & critical audit logs',
      icon: ShieldAlert,
      tone: 'warn',
      target: 'security-logs',
    },
    {
      id: 'suspicious-activities',
      label: 'Suspicious Activities',
      value: kpis.suspiciousActivities ?? kpis.openAlerts ?? 0,
      note: 'Rule-triggered anomalies',
      icon: AlertTriangle,
      tone: 'danger',
      target: 'alerts',
    },
    {
      id: 'total-page-visits',
      label: 'Total Page Visits',
      value: kpis.totalPageVisits ?? kpis.pageVisits ?? 0,
      note: 'Unique visit sessions',
      icon: Eye,
      tone: 'accent',
      target: 'page-visits',
    },
  ];

  const maxDailyAct = Math.max(1, ...dailyActivities.map((d) => Number(d.count ?? d.total ?? 0)));
  const maxLoginVal = Math.max(
    1,
    ...loginTrends.flatMap((d) => [Number(d.success ?? d.successful ?? 0), Number(d.failed ?? d.failure ?? 0)]),
  );
  const maxPageVisits = Math.max(1, ...topPages.map((p) => Number(p.visits ?? p.count ?? 0)));
  const maxUserActs = Math.max(1, ...topUsers.map((u) => Number(u.activityCount ?? u.count ?? u.activities ?? 0)));
  const totalModuleActs = Math.max(
    1,
    topModules.reduce((acc, m) => acc + Number(m.count ?? m.total ?? 0), 0),
  );
  const totalDevices = deviceDist.reduce((acc, d) => acc + Number(d.count ?? d.total ?? 0), 0);
  const totalBrowsers = Math.max(
    1,
    browserDist.reduce((acc, b) => acc + Number(b.count ?? b.total ?? 0), 0),
  );

  // Build CSS conic-gradient string for the Device Distribution donut chart.
  const deviceGradient = useMemo(() => {
    if (!totalDevices || deviceDist.length === 0) return 'conic-gradient(#e4e2db 0deg 360deg)';
    let cursor = 0;
    const stops = deviceDist.map((item, idx) => {
      const count = Number(item.count ?? item.total ?? 0);
      const deg = (count / totalDevices) * 360;
      const start = cursor;
      cursor += deg;
      const color = DONUT_COLORS[idx % DONUT_COLORS.length];
      return `${color} ${start.toFixed(2)}deg ${cursor.toFixed(2)}deg`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [deviceDist, totalDevices]);

  return (
    <div className="adm-view">
      <section className="adm-card adm-toolbar">
        <div className="adm-preset-row" role="group" aria-label="Date range presets">
          {RANGE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`adm-chip ${preset === p.id ? 'is-active' : ''}`}
              onClick={() => applyPreset(p.days, p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="adm-date-controls">
          <label className="adm-inline-field">
            <span>From</span>
            <input
              type="date"
              className="adm-input"
              value={range.from}
              max={range.to}
              onChange={(e) => {
                setPreset('custom');
                setRange((r) => ({ ...r, from: e.target.value }));
              }}
            />
          </label>
          <label className="adm-inline-field">
            <span>To</span>
            <input
              type="date"
              className="adm-input"
              value={range.to}
              min={range.from}
              onChange={(e) => {
                setPreset('custom');
                setRange((r) => ({ ...r, to: e.target.value }));
              }}
            />
          </label>
          <button
            type="button"
            className="adm-btn adm-btn-secondary"
            disabled={loading}
            onClick={() => load()}
          >
            <RefreshCw size={14} className={loading ? 'adm-spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      <ErrorBanner message={error} onRetry={() => load()} />

      {loading && !data ? (
        <LoadingBlock label="Aggregating platform monitoring KPIs…" />
      ) : (
        <>
          <section className="adm-kpi-grid" aria-label="Key monitoring metrics">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  className={`adm-kpi-card is-${card.tone}`}
                  onClick={() => onNavigateView?.(card.target)}
                >
                  <div className="adm-kpi-top">
                    <span className="adm-kpi-label">{card.label}</span>
                    <span className="adm-kpi-icon" aria-hidden="true">
                      <Icon size={17} />
                    </span>
                  </div>
                  <strong className="adm-kpi-value">{formatNumber(card.value)}</strong>
                  <span className="adm-kpi-note">{card.note}</span>
                </button>
              );
            })}
          </section>

          <section className="adm-charts-grid">
            {/* Chart 1: Daily Activities */}
            <article className="adm-card adm-chart-card">
              <div className="adm-card-head">
                <div>
                  <h3>Daily Activities</h3>
                  <p>Total recorded frontend and backend events per day</p>
                </div>
                <span className="adm-pill adm-pill-sage">{dailyActivities.length} days</span>
              </div>
              {dailyActivities.length === 0 ? (
                <EmptyState title="No daily activity yet" message="Activity bars appear once events are recorded." />
              ) : (
                <div className="adm-vbar-scroll">
                  <div
                    className="adm-vbar-chart"
                    style={{ gridTemplateColumns: `repeat(${dailyActivities.length}, minmax(44px, 1fr))` }}
                  >
                    {dailyActivities.map((item, idx) => {
                      const val = Number(item.count ?? item.total ?? 0);
                      const pct = Math.max(3, Math.round((val / maxDailyAct) * 100));
                      return (
                        <div key={item.date || idx} className="adm-vbar-col" title={`${shortDayLabel(item.date)}: ${formatNumber(val)} activities`}>
                          <div className="adm-vbar-track">
                            <div className="adm-vbar-fill is-accent" style={{ height: `${pct}%` }}>
                              <span>{val > 0 ? formatNumber(val) : ''}</span>
                            </div>
                          </div>
                          <span className="adm-vbar-label">{shortDayLabel(item.date)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>

            {/* Chart 2: Successful vs Failed Logins Trend */}
            <article className="adm-card adm-chart-card">
              <div className="adm-card-head">
                <div>
                  <h3>Successful vs Failed Logins</h3>
                  <p>Authentication outcomes across Travellers, Partners, and Admins</p>
                </div>
                <div className="adm-legend">
                  <span><i className="adm-swatch is-accent" /> Successful</span>
                  <span><i className="adm-swatch is-danger" /> Failed</span>
                </div>
              </div>
              {loginTrends.length === 0 ? (
                <EmptyState title="No login trend data" message="Login outcomes for the selected window will appear here." />
              ) : (
                <div className="adm-vbar-scroll">
                  <div
                    className="adm-vbar-chart"
                    style={{ gridTemplateColumns: `repeat(${loginTrends.length}, minmax(52px, 1fr))` }}
                  >
                    {loginTrends.map((item, idx) => {
                      const ok = Number(item.success ?? item.successful ?? 0);
                      const fail = Number(item.failed ?? item.failure ?? 0);
                      const okPct = ok > 0 ? Math.max(4, Math.round((ok / maxLoginVal) * 100)) : 2;
                      const failPct = fail > 0 ? Math.max(4, Math.round((fail / maxLoginVal) * 100)) : 2;
                      return (
                        <div
                          key={item.date || idx}
                          className="adm-vbar-col"
                          title={`${shortDayLabel(item.date)} — Success: ${ok}, Failed: ${fail}`}
                        >
                          <div className="adm-vbar-track is-paired">
                            <div className="adm-vbar-fill is-accent" style={{ height: `${okPct}%` }}>
                              {ok > 0 && <span>{ok}</span>}
                            </div>
                            <div className="adm-vbar-fill is-danger" style={{ height: `${failPct}%` }}>
                              {fail > 0 && <span>{fail}</span>}
                            </div>
                          </div>
                          <span className="adm-vbar-label">{shortDayLabel(item.date)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>

            {/* Chart 3: Most Visited Pages */}
            <article className="adm-card adm-chart-card">
              <div className="adm-card-head">
                <div>
                  <h3>Most Visited Pages</h3>
                  <p>Top routes by visit volume and average active dwell time</p>
                </div>
                <button type="button" className="adm-link-btn" onClick={() => onNavigateView?.('page-visits')}>
                  Full analytics
                </button>
              </div>
              {topPages.length === 0 ? (
                <EmptyState title="No page visits recorded" message="Visit telemetry will populate as users navigate TriponX." />
              ) : (
                <div className="adm-hbar-list">
                  {topPages.slice(0, 7).map((page, idx) => {
                    const count = Number(page.visits ?? page.count ?? 0);
                    const pct = Math.max(4, Math.round((count / maxPageVisits) * 100));
                    const avgSec =
                      page.avgActiveSec ??
                      page.avgActiveDurationSec ??
                      page.avgDurationSec ??
                      page.avgTotalDurationSec;
                    return (
                      <div key={`${page.pageName || page.pageUrl}-${idx}`} className="adm-hbar-row">
                        <div className="adm-hbar-meta">
                          <span className="adm-hbar-title" title={page.pageUrl || page.pageName}>
                            <strong>{page.pageName || page.pageUrl || 'Unknown'}</strong>
                            {page.moduleName && <small>{page.moduleName}</small>}
                          </span>
                          <span className="adm-hbar-stat">
                            <strong>{formatNumber(count)}</strong>
                            {avgSec !== undefined && <small>avg {formatDurationSec(avgSec)}</small>}
                          </span>
                        </div>
                        <div className="adm-hbar-track">
                          <div className="adm-hbar-fill is-accent" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            {/* Chart 4: Most Active Users */}
            <article className="adm-card adm-chart-card">
              <div className="adm-card-head">
                <div>
                  <h3>Most Active Actors</h3>
                  <p>Highest activity volume by Traveller, Partner, or Admin</p>
                </div>
                <button type="button" className="adm-link-btn" onClick={() => onNavigateView?.('activities')}>
                  View logs
                </button>
              </div>
              {topUsers.length === 0 ? (
                <EmptyState title="No active actors yet" message="Top actors will appear once activity events are recorded." />
              ) : (
                <div className="adm-hbar-list">
                  {topUsers.slice(0, 7).map((actor, idx) => {
                    const count = Number(actor.activityCount ?? actor.count ?? actor.activities ?? 0);
                    const pct = Math.max(4, Math.round((count / maxUserActs) * 100));
                    const label =
                      String(actor.actorType || '').toUpperCase() === 'ANONYMOUS'
                        ? resolveActor(actor).primary
                        : actor.actorName || actor.fullName || actor.email || actor.actorId || 'Unknown';
                    return (
                      <div key={`${actor.actorId || label}-${idx}`} className="adm-hbar-row">
                        <div className="adm-hbar-meta">
                          <span className="adm-hbar-title">
                            <ActorPill type={actor.actorType} />
                            <strong>{label}</strong>
                          </span>
                          <span className="adm-hbar-stat">
                            <strong>{formatNumber(count)}</strong>
                            <small>events</small>
                          </span>
                        </div>
                        <div className="adm-hbar-track">
                          <div className="adm-hbar-fill is-ink" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            {/* Chart 5: Most Used Modules */}
            <article className="adm-card adm-chart-card">
              <div className="adm-card-head">
                <div>
                  <h3>Most Used Modules</h3>
                  <p>Share of activity events across TriponX product domains</p>
                </div>
              </div>
              {topModules.length === 0 ? (
                <EmptyState title="No module usage data" message="Module breakdown appears once activity is logged." />
              ) : (
                <div className="adm-hbar-list">
                  {topModules.slice(0, 7).map((mod, idx) => {
                    const count = Number(mod.count ?? mod.total ?? 0);
                    const share = Math.round((count / totalModuleActs) * 100);
                    return (
                      <div key={`${mod.moduleName || mod.name}-${idx}`} className="adm-hbar-row">
                        <div className="adm-hbar-meta">
                          <span className="adm-hbar-title">
                            <strong>{mod.moduleName || mod.name || 'GENERAL'}</strong>
                          </span>
                          <span className="adm-hbar-stat">
                            <strong>{formatNumber(count)}</strong>
                            <small>{share}%</small>
                          </span>
                        </div>
                        <div className="adm-hbar-track">
                          <div className="adm-hbar-fill is-gold" style={{ width: `${Math.max(4, share)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            {/* Chart 6: Device Distribution (CSS Conic Donut) */}
            <article className="adm-card adm-chart-card">
              <div className="adm-card-head">
                <div>
                  <h3>Device Distribution</h3>
                  <p>Desktop, mobile, and tablet share across sessions &amp; events</p>
                </div>
              </div>
              {deviceDist.length === 0 ? (
                <EmptyState title="No device telemetry" message="Device distribution appears as clients connect." />
              ) : (
                <div className="adm-donut-layout">
                  <div className="adm-donut" style={{ background: deviceGradient }} aria-hidden="true">
                    <div className="adm-donut-hole">
                      <strong>{formatNumber(totalDevices)}</strong>
                      <span>Total</span>
                    </div>
                  </div>
                  <ul className="adm-donut-legend">
                    {deviceDist.map((item, idx) => {
                      const count = Number(item.count ?? item.total ?? 0);
                      const pct = totalDevices > 0 ? Math.round((count / totalDevices) * 100) : 0;
                      const label = item.deviceType || item.label || item.name || 'UNKNOWN';
                      return (
                        <li key={`${label}-${idx}`}>
                          <span
                            className="adm-swatch"
                            style={{ background: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                          />
                          <span className="adm-donut-name">{label}</span>
                          <strong>{formatNumber(count)}</strong>
                          <small>{pct}%</small>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </article>

            {/* Chart 7: Browser Distribution */}
            <article className="adm-card adm-chart-card adm-chart-span-2">
              <div className="adm-card-head">
                <div>
                  <h3>Browser Distribution</h3>
                  <p>Parsed User-Agent breakdown across active traffic</p>
                </div>
              </div>
              {browserDist.length === 0 ? (
                <EmptyState title="No browser data" message="Browser telemetry appears once requests are logged." />
              ) : (
                <div className="adm-browser-grid">
                  {browserDist.slice(0, 8).map((b, idx) => {
                    const count = Number(b.count ?? b.total ?? 0);
                    const pct = Math.round((count / totalBrowsers) * 100);
                    const name = b.browser || b.name || b.label || 'Unknown';
                    return (
                      <div key={`${name}-${idx}`} className="adm-browser-tile">
                        <div className="adm-browser-head">
                          <strong>{name}</strong>
                          <span>{pct}%</span>
                        </div>
                        <div className="adm-hbar-track">
                          <div
                            className="adm-hbar-fill is-accent"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <small>{formatNumber(count)} events</small>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  );
}
