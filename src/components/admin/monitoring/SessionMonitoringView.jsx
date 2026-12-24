// View 5: Active & Historical Sessions across Users, Partners, Admins + Revoke Session modal + CSV/Excel export.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Ban, Check, Clock, Copy, Filter, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import {
  getSessionSummaries,
  listMonitoringSessions,
  revokeMonitoringSession,
} from '../../../lib/api/monitoring.js';
import { SessionSummaryStats } from './ChangesPanel.jsx';
import { useAdminAuth } from '../../../lib/context/AdminAuthContext.jsx';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  ExportActions,
  LoadingBlock,
  PaginationBar,
  StatusPill,
  formatDateTime,
  formatDurationSec,
  formatNumber,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { ActorTabs, DEFAULT_ACTOR_TAB, useActorTabCounts } from './ActorTabs.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 25;

const INITIAL_FILTERS = {
  search: '',
  actorType: DEFAULT_ACTOR_TAB,
  status: 'ALL',
  ipAddress: '',
  from: '',
  to: '',
};

export function SessionMonitoringView({ onOpenTimeline }) {
  const { admin } = useAdminAuth();
  const canMutate = admin?.role === 'SUPER_ADMIN' || admin?.role === 'SECURITY_ANALYST';
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [copiedId, setCopiedId] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState('');
  const [summaries, setSummaries] = useState({});
  const [summaryTarget, setSummaryTarget] = useState(null);
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (signal) => {
      const id = ++reqIdRef.current;
      const isStale = () => signal?.aborted || id !== reqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await listMonitoringSessions(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load sessions.' }));
      } finally {
        if (!isStale()) setLoading(false);
      }
    },
    [applied, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Live: reload the moment something happens in another tab (page 1; later pages just count).
  const [liveTick, setLiveTick] = useState(0);
  const live = useLiveRefresh({
    kinds: ['security', 'activity', 'visit'],
    paused: page !== 1,
    minIntervalMs: 2000,
    onRefresh: () => {
      load();
      setLiveTick((t) => t + 1);
    },
  });


  // One batched aggregate request for the engagement numbers of the visible page.
  const visibleIdsKey = state.items.map((s) => s.id).filter(Boolean).join(',');
  useEffect(() => {
    if (!visibleIdsKey) return undefined;
    const controller = new AbortController();
    getSessionSummaries(visibleIdsKey.split(','), { signal: controller.signal })
      .then((map) => {
        if (!controller.signal.aborted && map && typeof map === 'object') setSummaries(map);
      })
      .catch(() => {
        // Engagement numbers are optional decoration; the list stays usable.
      });
    return () => controller.abort();
  }, [visibleIdsKey]);

  const applyFilters = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  // Tab counts follow the applied filters, so each tab shows how many rows it holds.
  const tabCounts = useActorTabCounts(listMonitoringSessions, applied, undefined, liveTick);

  const switchTab = (actorType) => {
    if (actorType === applied.actorType) return;
    setFilters((prev) => ({ ...prev, actorType }));
    setApplied((prev) => ({ ...prev, actorType }));
    setPage(1);
    setState({ items: [], total: 0, totalPages: 1 });
  };

  const resetFilters = () => {
    const keepTab = { ...INITIAL_FILTERS, actorType: applied.actorType };
    setFilters(keepTab);
    setApplied(keepTab);
    setPage(1);
  };

  const copySessionId = async (sid) => {
    try {
      await navigator.clipboard.writeText(sid);
      setCopiedId(sid);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      // Clipboard unavailable.
    }
  };

  const confirmRevoke = async (e) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setRevoking(true);
    setRevokeError('');
    try {
      const actorType = String(revokeTarget.actorType || 'USER').toUpperCase();
      await revokeMonitoringSession(revokeTarget.id, {
        actorType,
        reason: revokeReason.trim() || 'Revoked by Super Admin',
      });
      setRevokeTarget(null);
      setRevokeReason('');
      load();
    } catch (err) {
      setRevokeError(toUserMessage(err, { fallback: 'Unable to revoke session right now.' }));
    } finally {
      setRevoking(false);
    }
  };

  const setField = (k, v) => setFilters((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="adm-view">
      <ActorTabs
        value={applied.actorType}
        onChange={switchTab}
        counts={tabCounts}
        idPrefix="sessions"
        ariaLabel="Whose sessions to show"
        trackAction="ADMIN_SESSIONS_TAB"
        trackLabel="Sessions tab"
      />

      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span>
            <Filter size={15} aria-hidden="true" /> Session Filters
          </span>
          <div className="adm-filter-head-actions">
            <ExportActions reportType="sessions" params={applied} />
            <button type="button" className="adm-btn adm-btn-ghost" onClick={resetFilters}>
              <RotateCcw size={14} aria-hidden="true" /> Reset
            </button>
          </div>
        </div>

        <div className="adm-filter-grid">
          <label className="adm-field adm-field-span-2">
            <span>Search</span>
            <div className="adm-search-input">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                placeholder="Email, name, session ID, device…"
                value={filters.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </div>
          </label>


          <label className="adm-field">
            <span>Status</span>
            <select
              className="adm-input"
              value={filters.status}
              onChange={(e) => setField('status', e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="LOGGED_OUT">LOGGED OUT</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="REVOKED">REVOKED</option>
            </select>
          </label>

          <label className="adm-field">
            <span>IP Address</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. 103.21.45.10"
              value={filters.ipAddress}
              onChange={(e) => setField('ipAddress', e.target.value)}
            />
          </label>

          <label className="adm-field">
            <span>From Date</span>
            <input
              type="date"
              className="adm-input"
              value={filters.from}
              onChange={(e) => setField('from', e.target.value)}
            />
          </label>

          <label className="adm-field">
            <span>To Date</span>
            <input
              type="date"
              className="adm-input"
              value={filters.to}
              onChange={(e) => setField('to', e.target.value)}
            />
          </label>

          <div className="adm-filter-submit">
            <button type="submit" className="adm-btn adm-btn-primary">
              Apply
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              disabled={loading}
              onClick={() => load()}
              aria-label="Refresh sessions"
            >
              <RefreshCw size={14} className={loading ? 'adm-spin' : ''} aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>

      {live.pending > 0 && (
        <button
          type="button"
          className="adm-live-pending"
          onClick={() => {
            setPage(1);
            live.flush();
          }}
        >
          <span className="adm-live-pending-dot" aria-hidden="true" />
          {live.pending} new · Show latest
        </button>
      )}
      <ErrorBanner message={error} onRetry={() => load()} />

      <section
        className="adm-card adm-table-card"
        role="tabpanel"
        id="sessions-tab-panel"
        aria-labelledby={`sessions-tab-${applied.actorType}`}
      >
        {loading && state.items.length === 0 ? (
          <LoadingBlock label="Loading active and historical sessions…" />
        ) : state.items.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Session ID</th>
                    <th>Actor</th>
                    <th>IP &amp; Location</th>
                    <th>Client &amp; Device</th>
                    <th>Login / Last Activity</th>
                    <th>Active / Idle</th>
                    <th>Engagement</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((session) => {
                    const actor = resolveActor(session);
                    const status = String(session.status || 'ACTIVE').toUpperCase();
                    const canRevoke = status === 'ACTIVE' && canMutate;

                    return (
                      <tr key={`${actor.type}-${session.id}`}>
                        <td data-label="Session ID">
                          <div className="adm-copy-row">
                            <code className="adm-mono-xs" title={session.id}>
                              {String(session.id || '').slice(0, 12)}…
                            </code>
                            <button
                              type="button"
                              className="adm-icon-btn is-xs"
                              onClick={() => copySessionId(session.id)}
                              aria-label="Copy session ID"
                            >
                              {copiedId === session.id ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>
                        <td data-label="Actor">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            {actor.secondary && <span className="adm-cell-sub">{actor.secondary}</span>}
                          </div>
                        </td>
                        <td data-label="IP & Location">
                          <code className="adm-mono-sm">{session.ipAddress || '—'}</code>
                          <span className="adm-cell-sub">{session.location || '—'}</span>
                        </td>
                        <td data-label="Client & Device">
                          <strong>{[session.browser, session.os].filter(Boolean).join(' · ') || '—'}</strong>
                          <span className="adm-cell-sub">
                            {session.deviceName || session.deviceType || '—'}
                          </span>
                        </td>
                        <td data-label="Login / Last Activity" className="adm-nowrap">
                          <strong>{formatDateTime(session.createdAt || session.loginAt)}</strong>
                          <span className="adm-cell-sub">
                            Last: {formatDateTime(session.lastUsedAt || session.lastActivityAt)}
                          </span>
                        </td>
                        <td data-label="Active / Idle" className="adm-nowrap">
                          <strong>{formatDurationSec(session.activeDurationSec)} active</strong>
                          <span className="adm-cell-sub">
                            {formatDurationSec(session.idleDurationSec)} idle
                          </span>
                        </td>
                        <td data-label="Engagement">
                          {summaries[session.id] ? (
                            <button
                              type="button"
                              className="adm-chg-summary is-button"
                              onClick={() => setSummaryTarget(session)}
                              aria-label="Open session summary"
                            >
                              <strong>
                                {formatNumber(summaries[session.id].pageViews)} pages ·{' '}
                                {formatNumber(summaries[session.id].clicks)} clicks
                              </strong>
                              <span className="adm-cell-sub">
                                avg {formatDurationSec(summaries[session.id].avgTimePerPageSec)} / page
                              </span>
                            </button>
                          ) : (
                            <span className="adm-muted-xs">—</span>
                          )}
                        </td>
                        <td data-label="Status">
                          <StatusPill status={status} />
                          {session.revokeReason && (
                            <span className="adm-cell-sub">{session.revokeReason}</span>
                          )}
                        </td>
                        <td data-label="Action">
                          <div className="adm-row-actions">
                            {canRevoke ? (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-danger"
                                onClick={() => {
                                  setRevokeTarget(session);
                                  setRevokeReason('');
                                  setRevokeError('');
                                }}
                              >
                                <Ban size={13} aria-hidden="true" /> Revoke
                              </button>
                            ) : (
                              <span className="adm-muted-xs">Ended</span>
                            )}
                            <button
                              type="button"
                              className="adm-icon-btn"
                              title="Session summary"
                              aria-label="Open session summary"
                              onClick={() => setSummaryTarget(session)}
                            >
                              <BarChart3 size={14} />
                            </button>
                            {actor.id && onOpenTimeline && (
                              <button
                                type="button"
                                className="adm-icon-btn"
                                title="View actor timeline"
                                aria-label={`View timeline for ${actor.primary}`}
                                onClick={() =>
                                  onOpenTimeline({ actorType: actor.type, actorId: actor.id })
                                }
                              >
                                <Clock size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={page}
              totalPages={state.totalPages}
              total={state.total}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      {summaryTarget && (
        <div
          className="adm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Session summary"
          onClick={() => setSummaryTarget(null)}
        >
          <div className="adm-modal is-lg" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <div>
                <h3>Session Summary</h3>
                <p>
                  {resolveActor(summaryTarget).primary} ·{' '}
                  {formatDateTime(summaryTarget.createdAt || summaryTarget.loginAt)}
                </p>
              </div>
              <button
                type="button"
                className="adm-icon-btn"
                onClick={() => setSummaryTarget(null)}
                aria-label="Close summary"
              >
                <X size={18} />
              </button>
            </div>
            <div className="adm-modal-body adm-stack-md">
              <div className="adm-detail-box">
                <div>
                  <span>Session ID</span>
                  <code className="adm-mono-xs">{summaryTarget.id}</code>
                </div>
                <div>
                  <span>IP / Device</span>
                  <strong>
                    {summaryTarget.ipAddress || '—'} ·{' '}
                    {[summaryTarget.browser, summaryTarget.os].filter(Boolean).join(' / ') || '—'}
                  </strong>
                </div>
                <div>
                  <span>Login</span>
                  <strong>{formatDateTime(summaryTarget.createdAt || summaryTarget.loginAt)}</strong>
                </div>
                <div>
                  <span>Last activity</span>
                  <strong>{formatDateTime(summaryTarget.lastUsedAt || summaryTarget.lastActivityAt)}</strong>
                </div>
              </div>
              {summaries[summaryTarget.id] ? (
                <SessionSummaryStats summary={summaries[summaryTarget.id]} />
              ) : (
                <p className="adm-muted-xs">No page or click telemetry recorded for this session yet.</p>
              )}
            </div>
            <div className="adm-modal-foot">
              {onOpenTimeline && (
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary"
                  onClick={() => {
                    const target = summaryTarget;
                    setSummaryTarget(null);
                    onOpenTimeline({
                      actorType: resolveActor(target).type,
                      actorId: resolveActor(target).id,
                      sessionId: target.id,
                    });
                  }}
                >
                  <Clock size={14} aria-hidden="true" /> <span>Session timeline</span>
                </button>
              )}
              <button type="button" className="adm-btn adm-btn-primary" onClick={() => setSummaryTarget(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {revokeTarget && (
        <div
          className="adm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Revoke session confirmation"
          onClick={() => !revoking && setRevokeTarget(null)}
        >
          <div className="adm-modal is-sm" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <div>
                <h3>Revoke Active Session</h3>
                <p>Immediately terminates access and forces re-authentication on this device.</p>
              </div>
              <button
                type="button"
                className="adm-icon-btn"
                disabled={revoking}
                onClick={() => setRevokeTarget(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={confirmRevoke}>
              <div className="adm-modal-body adm-stack-md">
                <div className="adm-detail-box">
                  <div>
                    <span>Actor</span>
                    <strong>{resolveActor(revokeTarget).primary}</strong>
                  </div>
                  <div>
                    <span>Session ID</span>
                    <code className="adm-mono-xs">{revokeTarget.id}</code>
                  </div>
                  <div>
                    <span>IP / Device</span>
                    <strong>
                      {revokeTarget.ipAddress || '—'} · {revokeTarget.browser || 'Unknown'}
                    </strong>
                  </div>
                </div>

                {revokeError && <ErrorBanner message={revokeError} />}

                <label className="adm-field">
                  <span>Revocation Reason (audited)</span>
                  <textarea
                    rows={3}
                    maxLength={250}
                    className="adm-input adm-textarea"
                    placeholder="e.g. Suspicious login from unrecognized IP address"
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    disabled={revoking}
                  />
                </label>
              </div>

              <div className="adm-modal-foot">
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary"
                  disabled={revoking}
                  onClick={() => setRevokeTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-danger" disabled={revoking}>
                  <Ban size={14} aria-hidden="true" />
                  <span>{revoking ? 'Revoking…' : 'Confirm Revoke'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
