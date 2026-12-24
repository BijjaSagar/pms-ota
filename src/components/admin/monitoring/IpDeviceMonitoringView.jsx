// View 8: IP & Device History — actor-wise device & IP history with session counts, first/last seen, and unseen-device badges.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Filter, Laptop, RefreshCw, RotateCcw, Search, Sparkles } from 'lucide-react';
import { getIpDeviceHistory } from '../../../lib/api/monitoring.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  PaginationBar,
  formatDateTime,
  formatNumber,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 25;

const INITIAL_FILTERS = {
  search: '',
  actorType: 'ALL',
  ipAddress: '',
  from: '',
  to: '',
};

function isRecentlySeenNew(row) {
  if (row.isUnseenDevice || row.isNewDevice || row.unseenDevice) return true;
  if (Number(row.sessionCount ?? 0) === 1 && row.firstSeenAt) {
    const ageMs = Date.now() - Date.parse(row.firstSeenAt);
    return Number.isFinite(ageMs) && ageMs <= 24 * 60 * 60 * 1000;
  }
  return false;
}

export function IpDeviceMonitoringView({ onOpenTimeline }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1 });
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
        const res = await getIpDeviceHistory(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load IP and device history.' }));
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
  const live = useLiveRefresh({
    kinds: ['security', 'activity', 'visit'],
    paused: page !== 1,
    minIntervalMs: 2000,
    onRefresh: () => load(),
  });


  const applyFilters = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setApplied(INITIAL_FILTERS);
    setPage(1);
  };

  const setField = (k, v) => setFilters((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="adm-view">
      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span>
            <Filter size={15} aria-hidden="true" /> IP &amp; Device Filters
          </span>
          <div className="adm-filter-head-actions">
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
                placeholder="Actor name/email, browser, OS, device, location…"
                value={filters.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </div>
          </label>

          <label className="adm-field">
            <span>Actor Type</span>
            <select
              className="adm-input"
              value={filters.actorType}
              onChange={(e) => setField('actorType', e.target.value)}
            >
              <option value="ALL">All Actors</option>
              <option value="USER">USER</option>
              <option value="PARTNER">PARTNER</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </label>

          <label className="adm-field">
            <span>IP Address</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. 49.36.120.8"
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
              aria-label="Refresh IP & device history"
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

      <section className="adm-card adm-table-card">
        <div className="adm-card-head">
          <div>
            <h3>
              <Laptop size={15} aria-hidden="true" /> Actor IP &amp; Device Footprint
            </h3>
            <p>Grouped device &amp; IP fingerprints across Traveller, Partner, and Admin sessions</p>
          </div>
          <span className="adm-pill adm-pill-sage">{formatNumber(state.total)} fingerprints</span>
        </div>

        {loading && state.items.length === 0 ? (
          <LoadingBlock label="Analyzing IP and device history…" />
        ) : state.items.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Actor</th>
                    <th>IP Address &amp; Location</th>
                    <th>Device / Browser / OS</th>
                    <th>Sessions</th>
                    <th>First Seen</th>
                    <th>Last Seen</th>
                    <th>Status / Journey</th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((row, idx) => {
                    const actor = resolveActor(row);
                    const unseen = isRecentlySeenNew(row);
                    const key =
                      row.id ||
                      `${actor.type}-${actor.id}-${row.ipAddress}-${row.browser}-${row.os}-${idx}`;
                    return (
                      <tr key={key}>
                        <td data-label="Actor">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            {actor.secondary && <span className="adm-cell-sub">{actor.secondary}</span>}
                          </div>
                        </td>
                        <td data-label="IP Address & Location">
                          <code className="adm-mono-sm">{row.ipAddress || '—'}</code>
                          <span className="adm-cell-sub">{row.location || '—'}</span>
                        </td>
                        <td data-label="Device / Browser / OS">
                          <strong>{row.deviceName || row.deviceType || 'Unknown Device'}</strong>
                          <span className="adm-cell-sub">
                            {[row.browser, row.os].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </td>
                        <td data-label="Sessions">
                          <strong>{formatNumber(row.sessionCount ?? row.sessions ?? 1)}</strong>
                          {Number(row.activeSessions ?? 0) > 0 && (
                            <span className="adm-cell-sub is-success">
                              {row.activeSessions} active
                            </span>
                          )}
                        </td>
                        <td data-label="First Seen" className="adm-nowrap">
                          {formatDateTime(row.firstSeenAt || row.createdAt)}
                        </td>
                        <td data-label="Last Seen" className="adm-nowrap">
                          {formatDateTime(row.lastSeenAt || row.lastUsedAt)}
                        </td>
                        <td data-label="Status / Journey">
                          <div className="adm-row-actions">
                            {unseen ? (
                              <span className="adm-pill adm-pill-unseen">
                                <Sparkles size={11} aria-hidden="true" /> Unseen Device
                              </span>
                            ) : (
                              <span className="adm-pill adm-pill-sage">Known</span>
                            )}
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
