// View 7: Security Audit Logs — severity pills, eventType/actor/IP/date filters, JSON modal + CSV/Excel export.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Braces, Clock, Filter, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { listSecurityAuditLogs } from '../../../lib/api/monitoring.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  ExportActions,
  LoadingBlock,
  MetadataModal,
  PaginationBar,
  SeverityPill,
  formatDateTime,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 25;

const INITIAL_FILTERS = {
  search: '',
  severity: 'ALL',
  eventType: '',
  actorType: 'ALL',
  ipAddress: '',
  from: '',
  to: '',
};

export function SecurityAuditLogsView({ onOpenTimeline }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inspectRow, setInspectRow] = useState(null);
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (signal) => {
      const id = ++reqIdRef.current;
      const isStale = () => signal?.aborted || id !== reqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await listSecurityAuditLogs(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load security audit logs.' }));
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
    kinds: ['security'],
    paused: page !== 1,
    minIntervalMs: 800,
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
            <Filter size={15} aria-hidden="true" /> Security Audit Filters
          </span>
          <div className="adm-filter-head-actions">
            <ExportActions reportType="security-logs" params={applied} />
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
                placeholder="Description, request ID, email, location…"
                value={filters.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </div>
          </label>

          <label className="adm-field">
            <span>Severity</span>
            <select
              className="adm-input"
              value={filters.severity}
              onChange={(e) => setField('severity', e.target.value)}
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
              <option value="INFO">INFO</option>
            </select>
          </label>

          <label className="adm-field">
            <span>Event Type</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. SESSION_REVOKED, LOGIN_FAILED"
              value={filters.eventType}
              onChange={(e) => setField('eventType', e.target.value)}
            />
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
              <option value="SYSTEM">SYSTEM</option>
              <option value="ANONYMOUS">GUEST</option>
            </select>
          </label>

          <label className="adm-field">
            <span>IP Address</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. 203.0.113.5"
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
              aria-label="Refresh security audit logs"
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
        {loading && state.items.length === 0 ? (
          <LoadingBlock label="Loading append-only security audit logs…" />
        ) : state.items.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Severity</th>
                    <th>Event Type &amp; Description</th>
                    <th>Actor</th>
                    <th>IP &amp; Location</th>
                    <th>Client</th>
                    <th>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((row) => {
                    const actor = resolveActor(row);
                    return (
                      <tr key={row.id}>
                        <td data-label="Timestamp" className="adm-nowrap">
                          <strong>{formatDateTime(row.createdAt)}</strong>
                          {row.requestId && (
                            <span className="adm-cell-sub adm-mono-xs" title={row.requestId}>
                              req:{row.requestId.slice(0, 8)}
                            </span>
                          )}
                        </td>
                        <td data-label="Severity">
                          <SeverityPill severity={row.severity} />
                        </td>
                        <td data-label="Event Type & Description">
                          <strong className="adm-mono-sm">{row.eventType}</strong>
                          <span className="adm-cell-sub">{row.description || '—'}</span>
                        </td>
                        <td data-label="Actor">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            {actor.secondary && <span className="adm-cell-sub">{actor.secondary}</span>}
                          </div>
                        </td>
                        <td data-label="IP & Location">
                          <code className="adm-mono-sm">{row.ipAddress || '—'}</code>
                          <span className="adm-cell-sub">{row.location || '—'}</span>
                        </td>
                        <td data-label="Client">
                          <strong>{[row.browser, row.os].filter(Boolean).join(' · ') || '—'}</strong>
                          <span className="adm-cell-sub">{row.deviceType || '—'}</span>
                        </td>
                        <td data-label="Inspect">
                          <div className="adm-row-actions">
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-secondary"
                              onClick={() => setInspectRow(row)}
                            >
                              <Braces size={13} aria-hidden="true" /> JSON
                            </button>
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

      <MetadataModal
        open={Boolean(inspectRow)}
        title={`Security Audit · ${inspectRow?.eventType || ''}`}
        subtitle={`${inspectRow?.severity || ''} · ${formatDateTime(inspectRow?.createdAt)}`}
        data={{
          id: inspectRow?.id,
          severity: inspectRow?.severity,
          eventType: inspectRow?.eventType,
          description: inspectRow?.description,
          actorType: inspectRow?.actorType,
          sessionId: inspectRow?.sessionId,
          ipAddress: inspectRow?.ipAddress,
          location: inspectRow?.location,
          deviceType: inspectRow?.deviceType,
          browser: inspectRow?.browser,
          os: inspectRow?.os,
          requestId: inspectRow?.requestId,
          metadata: inspectRow?.metadata ?? {},
        }}
        onClose={() => setInspectRow(null)}
      />
    </div>
  );
}
