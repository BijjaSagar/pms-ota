// View 6: Page Visit Analytics — per-page summary table + individual page visit log table + CSV/Excel export.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Eye, Filter, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { getPageVisitAnalytics } from '../../../lib/api/monitoring.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  ExportActions,
  LoadingBlock,
  PaginationBar,
  formatDateTime,
  formatDurationSec,
  formatNumber,
  formatPercent,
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
  moduleName: '',
  from: '',
  to: '',
};

export function PageVisitAnalyticsView({ onOpenTimeline }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [summaryRows, setSummaryRows] = useState([]);
  const [visits, setVisits] = useState({ items: [], total: 0, totalPages: 1 });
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
        const res = await getPageVisitAnalytics(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;

        const summaries = res?.pageSummary ?? res?.summary ?? res?.pages ?? [];
        setSummaryRows(Array.isArray(summaries) ? summaries : []);

        const logPayload = res?.visits ?? res?.logs ?? res;
        const parsed = normalizePagedResponse(logPayload, page, PAGE_SIZE);
        setVisits({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load page visit analytics.' }));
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

  const applyFilters = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  // Tab counts follow the applied filters, so each tab shows how many rows it holds.
  // Live: reload page 1 the moment something happens in another tab; on later pages just count.
  const [liveTick, setLiveTick] = useState(0);
  const live = useLiveRefresh({
    kinds: ['visit'],
    paused: page !== 1,
    onRefresh: () => {
      load();
      setLiveTick((t) => t + 1);
    },
  });
  const tabCounts = useActorTabCounts(getPageVisitAnalytics, applied, undefined, liveTick);

  const switchTab = (actorType) => {
    if (actorType === applied.actorType) return;
    setFilters((prev) => ({ ...prev, actorType, visitor: 'ALL' }));
    setApplied((prev) => ({ ...prev, actorType, visitor: 'ALL' }));
    setPage(1);
    setSummaryRows([]);
    setVisits({ items: [], total: 0, totalPages: 1 });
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
        idPrefix="page-visits"
        ariaLabel="Whose page visits to show"
        trackAction="ADMIN_PAGE_VISITS_TAB"
        trackLabel="Page visits tab"
      />

      {applied.actorType === 'USER' && (
        <VisitorFilter value={applied.visitor} onChange={setVisitor} idPrefix="page-visits" />
      )}

      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span>
            <Filter size={15} aria-hidden="true" /> Page Visit Filters
          </span>
          <div className="adm-filter-head-actions">
            <ExportActions reportType="page-visits" params={applied} />
            <button type="button" className="adm-btn adm-btn-ghost" onClick={resetFilters}>
              <RotateCcw size={14} aria-hidden="true" /> Reset
            </button>
          </div>
        </div>

        <div className="adm-filter-grid">
          <label className="adm-field adm-field-span-2">
            <span>Search Page or URL</span>
            <div className="adm-search-input">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                placeholder="Page name, URL path, page title…"
                value={filters.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </div>
          </label>


          <label className="adm-field">
            <span>Module</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. HOTELS, PARTNER_HUB"
              value={filters.moduleName}
              onChange={(e) => setField('moduleName', e.target.value)}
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
              aria-label="Refresh page visits"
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

      <div
        className="adm-view"
        role="tabpanel"
        id="page-visits-tab-panel"
        aria-labelledby={`page-visits-tab-${applied.actorType}`}
      >
      {/* Per-page aggregated summary table */}
      <section className="adm-card adm-table-card">
        <div className="adm-card-head">
          <div>
            <h3>
              <Eye size={15} aria-hidden="true" /> Per-Page Performance Summary
            </h3>
            <p>Aggregated visit volume, average active vs. idle dwell time, and scroll engagement</p>
          </div>
          <span className="adm-pill adm-pill-sage">{summaryRows.length} pages</span>
        </div>

        {loading && summaryRows.length === 0 ? (
          <LoadingBlock label="Aggregating page visit metrics…" />
        ) : summaryRows.length === 0 ? (
          <EmptyState title="No page summaries yet" message="Page summaries appear once visits are tracked." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Page Name &amp; Module</th>
                  <th>Total Visits</th>
                  <th>Avg Total Time</th>
                  <th>Avg Active Time</th>
                  <th>Avg Idle Time</th>
                  <th>Avg Scroll Depth</th>
                </tr>
              </thead>
              <tbody>
                {summaryRows.map((row, idx) => {
                  const scroll = Math.max(0, Math.min(100, Math.round(Number(row.avgScrollDepthPct ?? 0))));
                  return (
                    <tr key={`${row.pageName || row.pageUrl}-${idx}`}>
                      <td data-label="Page Name & Module">
                        <strong>{row.pageName || row.pageUrl || 'Unknown'}</strong>
                        <span className="adm-cell-sub">{row.moduleName || 'GENERAL'}</span>
                      </td>
                      <td data-label="Total Visits">
                        <strong>{formatNumber(row.totalVisits ?? row.visits ?? row.count ?? 0)}</strong>
                      </td>
                      <td data-label="Avg Total Time">
                        <strong>{formatDurationSec(row.avgTotalDurationSec)}</strong>
                      </td>
                      <td data-label="Avg Active Time">
                        <strong className="is-success">{formatDurationSec(row.avgActiveDurationSec)}</strong>
                      </td>
                      <td data-label="Avg Idle Time">
                        <span>{formatDurationSec(row.avgIdleDurationSec)}</span>
                      </td>
                      <td data-label="Avg Scroll Depth">
                        <div className="adm-scroll-meter">
                          <div className="adm-hbar-track">
                            <div className="adm-hbar-fill is-accent" style={{ width: `${scroll}%` }} />
                          </div>
                          <strong>{formatPercent(scroll)}</strong>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Individual page visit log table */}
      <section className="adm-card adm-table-card">
        <div className="adm-card-head">
          <div>
            <h3>Individual Page Visit Logs</h3>
            <p>Visit-level telemetry with entry/exit timestamps, active vs. idle durations, and scroll depth</p>
          </div>
          <span className="adm-pill adm-pill-sage">{formatNumber(visits.total)} records</span>
        </div>

        {loading && visits.items.length === 0 ? (
          <LoadingBlock label="Loading individual page visits…" />
        ) : visits.items.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Entered / Exited</th>
                    <th>Visitor</th>
                    <th>Page &amp; URL</th>
                    <th>Total / Active / Idle</th>
                    <th>Scroll Depth</th>
                    <th>IP &amp; Client</th>
                  </tr>
                </thead>
                <tbody>
                  {visits.items.map((row) => {
                    const actor = resolveActor(row);
                    const scroll = Math.max(0, Math.min(100, Math.round(Number(row.maxScrollDepthPct ?? 0))));
                    return (
                      <tr key={row.id || row.visitKey}>
                        <td data-label="Entered / Exited" className="adm-nowrap">
                          <strong>{formatDateTime(row.enteredAt || row.createdAt)}</strong>
                          <span className="adm-cell-sub">
                            {row.exitedAt ? `Exit: ${formatDateTime(row.exitedAt)}` : 'In progress / heartbeat'}
                          </span>
                        </td>
                        <td data-label="Visitor">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            {actor.secondary && <span className="adm-cell-sub">{actor.secondary}</span>}
                            {actor.timeline && onOpenTimeline && (
                              <button
                                type="button"
                                className="adm-link-btn adm-inline-link"
                                onClick={() =>
                                  onOpenTimeline(actor.timeline)
                                }
                              >
                                <Clock size={12} aria-hidden="true" /> Timeline
                              </button>
                            )}
                          </div>
                        </td>
                        <td data-label="Page & URL">
                          <strong>{row.pageName || 'Page'}</strong>
                          <span className="adm-cell-sub adm-truncate" title={row.pageUrl || ''}>
                            {row.moduleName} · {row.pageUrl || '—'}
                          </span>
                        </td>
                        <td data-label="Total / Active / Idle" className="adm-nowrap">
                          <strong>{formatDurationSec(row.totalDurationSec)} total</strong>
                          <span className="adm-cell-sub">
                            {formatDurationSec(row.activeDurationSec)} active · {formatDurationSec(row.idleDurationSec)} idle
                          </span>
                        </td>
                        <td data-label="Scroll Depth">
                          <div className="adm-scroll-meter">
                            <div className="adm-hbar-track">
                              <div className="adm-hbar-fill is-accent" style={{ width: `${scroll}%` }} />
                            </div>
                            <strong>{formatPercent(scroll)}</strong>
                          </div>
                        </td>
                        <td data-label="IP & Client">
                          <code className="adm-mono-sm">{row.ipAddress || '—'}</code>
                          <span className="adm-cell-sub">
                            {[row.browser, row.os, row.deviceType].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={page}
              totalPages={visits.totalPages}
              total={visits.total}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </section>
      </div>
    </div>
  );
}
