// View 4: Login History — filterable login attempts (success/failed/logout), IP, client, location + CSV/Excel export.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Filter, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { listLoginHistory } from '../../../lib/api/monitoring.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  ExportActions,
  LoadingBlock,
  OutcomePill,
  PaginationBar,
  formatDateTime,
  formatNumber,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { ActorTabs, DEFAULT_ACTOR_TAB, VisitorFilter, useActorTabCounts } from './ActorTabs.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 25;

const INITIAL_FILTERS = {
  search: '',
  actorType: DEFAULT_ACTOR_TAB,
  visitor: 'ALL', // Users tab only: ALL | SIGNED_IN | GUEST
  outcome: 'ALL',
  eventType: 'ALL',
  ipAddress: '',
  from: '',
  to: '',
};

export function LoginHistoryView({ onOpenTimeline }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1, summary: null });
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
        const res = await listLoginHistory(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({
          items: parsed.items,
          total: parsed.total,
          totalPages: parsed.totalPages,
          summary: res?.summary ?? null,
        });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load login history.' }));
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
    kinds: ['security'],
    paused: page !== 1,
    minIntervalMs: 800,
    onRefresh: () => {
      load();
      setLiveTick((t) => t + 1);
    },
  });


  const applyFilters = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  // Tab counts follow the applied filters, so each tab shows how many rows it holds.
  const tabCounts = useActorTabCounts(listLoginHistory, applied, undefined, liveTick);

  const switchTab = (actorType) => {
    if (actorType === applied.actorType) return;
    setFilters((prev) => ({ ...prev, actorType, visitor: 'ALL' }));
    setApplied((prev) => ({ ...prev, actorType, visitor: 'ALL' }));
    setPage(1);
    setState({ items: [], total: 0, totalPages: 1, summary: null });
  };

  // Signed in / Guests applies at once, like switching a tab.
  const setVisitor = (visitor) => {
    setFilters((prev) => ({ ...prev, visitor }));
    setApplied((prev) => ({ ...prev, visitor }));
    setPage(1);
  };

  const resetFilters = () => {
    const keepTab = { ...INITIAL_FILTERS, actorType: applied.actorType };
    setFilters(keepTab);
    setApplied(keepTab);
    setPage(1);
  };

  const setField = (k, v) => setFilters((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="adm-view">
      <ActorTabs
        value={applied.actorType}
        onChange={switchTab}
        counts={tabCounts}
        idPrefix="logins"
        ariaLabel="Whose sign-ins to show"
        trackAction="ADMIN_LOGINS_TAB"
        trackLabel="Login history tab"
      />

      {applied.actorType === 'USER' && (
        <VisitorFilter value={applied.visitor} onChange={setVisitor} idPrefix="logins" />
      )}

      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span>
            <Filter size={15} aria-hidden="true" /> Login History Filters
          </span>
          <div className="adm-filter-head-actions">
            <ExportActions reportType="logins" params={applied} />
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
                placeholder="Email, name, action, location…"
                value={filters.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </div>
          </label>


          <label className="adm-field">
            <span>Outcome</span>
            <select
              className="adm-input"
              value={filters.outcome}
              onChange={(e) => setField('outcome', e.target.value)}
            >
              <option value="ALL">All Outcomes</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="FAILURE">FAILURE</option>
            </select>
          </label>

          <label className="adm-field">
            <span>Auth Event</span>
            <select
              className="adm-input"
              value={filters.eventType}
              onChange={(e) => setField('eventType', e.target.value)}
            >
              <option value="ALL">All Events</option>
              <option value="LOGIN_SUCCESS">Login Success</option>
              <option value="LOGIN_FAILED">Login Failed</option>
              <option value="LOGOUT">Logout</option>
              <option value="LOGOUT_ALL">Logout All Devices</option>
            </select>
          </label>

          <label className="adm-field">
            <span>IP Address</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. 192.168.1.1"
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
              aria-label="Refresh login history"
            >
              <RefreshCw size={14} className={loading ? 'adm-spin' : ''} aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>

      {state.summary && (
        <section className="adm-mini-stats">
          <div className="adm-mini-stat">
            <span>Total Events</span>
            <strong>{formatNumber(state.summary.total ?? state.total)}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Successful Logins</span>
            <strong className="is-success">{formatNumber(state.summary.success ?? state.summary.successful ?? 0)}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Failed Attempts</span>
            <strong className="is-danger">{formatNumber(state.summary.failed ?? state.summary.failures ?? 0)}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Logouts</span>
            <strong>{formatNumber(state.summary.logouts ?? 0)}</strong>
          </div>
        </section>
      )}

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
        id="logins-tab-panel"
        aria-labelledby={`logins-tab-${applied.actorType}`}
      >
        {loading && state.items.length === 0 ? (
          <LoadingBlock label="Loading login history…" />
        ) : state.items.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Actor</th>
                    <th>Auth Event</th>
                    <th>Outcome</th>
                    <th>IP Address</th>
                    <th>Browser / OS / Device</th>
                    <th>Location</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((row) => {
                    const actor = resolveActor(row);
                    const eventLabel = row.actionName || row.eventType || 'AUTH_EVENT';
                    const outcome =
                      row.outcome ||
                      (/FAIL|DENIED|LOCKED|INVALID/i.test(eventLabel) ? 'FAILURE' : 'SUCCESS');
                    const locationText = row.location || row.metadata?.location || '—';

                    return (
                      <tr key={row.id}>
                        <td data-label="Timestamp" className="adm-nowrap">
                          <strong>{formatDateTime(row.createdAt)}</strong>
                        </td>
                        <td data-label="Actor">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            {actor.secondary && <span className="adm-cell-sub">{actor.secondary}</span>}
                          </div>
                        </td>
                        <td data-label="Auth Event">
                          <strong className="adm-mono-sm">{eventLabel}</strong>
                        </td>
                        <td data-label="Outcome">
                          <OutcomePill outcome={outcome} />
                        </td>
                        <td data-label="IP Address">
                          <code className="adm-mono-sm">{row.ipAddress || '—'}</code>
                        </td>
                        <td data-label="Browser / OS / Device">
                          <strong>{[row.browser, row.os].filter(Boolean).join(' · ') || '—'}</strong>
                          <span className="adm-cell-sub">{row.deviceType || row.deviceName || '—'}</span>
                        </td>
                        <td data-label="Location">{locationText}</td>
                        <td data-label="Details">
                          <div className="adm-row-actions">
                            <span className="adm-cell-sub">{row.description || '—'}</span>
                            {actor.timeline && onOpenTimeline && (
                              <button
                                type="button"
                                className="adm-icon-btn"
                                title="View actor timeline"
                                aria-label={`View timeline for ${actor.primary}`}
                                onClick={() =>
                                  onOpenTimeline(actor.timeline)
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
    </div>
  );
}
