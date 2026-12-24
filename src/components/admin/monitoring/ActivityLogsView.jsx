// View 2: Activity Logs — filterable/searchable paginated table, old → new change details,
// per-record history drawer, Metadata JSON inspector + CSV/Excel export.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Braces, Clock, FileDiff, Filter, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import { listActivityLogs } from '../../../lib/api/monitoring.js';
import { inferRouteMeta } from '../../../lib/analytics/monitoringTracker.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  ExportActions,
  LoadingBlock,
  MetadataModal,
  OutcomePill,
  PaginationBar,
  SourcePill,
  formatDateTime,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { ActorTabs, DEFAULT_ACTOR_TAB, VisitorFilter, useActorTabCounts } from './ActorTabs.jsx';
import {
  ChangesPanel,
  ChangesSummary,
  RecordHistoryButton,
  RecordHistoryDrawer,
  parseChanges,
} from './ChangesPanel.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 25;

/** Page the event happened on (name + path) and, for clicks that navigated, where it led. */
function PageCell({ row }) {
  const from = row.pageUrl ? inferRouteMeta(row.pageUrl.split(/[?#]/)[0]).pageName : null;
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  const targetUrl = typeof meta.targetUrl === 'string' ? meta.targetUrl : null;
  const targetPage = typeof meta.targetPage === 'string' ? meta.targetPage : null;
  return (
    <div className="adm-page-cell">
      {from && <strong className="adm-page-name">{from}</strong>}
      <span className="adm-truncate adm-mono-xs" title={row.pageUrl || ''}>
        {row.pageUrl || '—'}
      </span>
      {targetUrl && (
        <span className="adm-page-target" title={targetUrl}>
          <span aria-hidden="true">→</span>
          <span className="adm-visually-hidden">Went to </span>
          {targetPage && <strong>{targetPage}</strong>}
          <span className="adm-truncate adm-mono-xs">{targetUrl}</span>
        </span>
      )}
    </div>
  );
}

const INITIAL_FILTERS = {
  search: '',
  actorType: DEFAULT_ACTOR_TAB,
  visitor: 'ALL', // Users tab only: ALL | SIGNED_IN | GUEST
  activityType: 'ALL',
  source: 'ALL',
  outcome: 'ALL',
  moduleName: '',
  recordType: '',
  hasChanges: 'ALL',
  ipAddress: '',
  from: '',
  to: '',
};

export function ActivityLogsView({ onOpenTimeline }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inspectRow, setInspectRow] = useState(null);
  const [detailRow, setDetailRow] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (signal) => {
      const id = ++reqIdRef.current;
      const isStale = () => signal?.aborted || id !== reqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await listActivityLogs(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load activity logs.' }));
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

  // Tab counts follow the applied filters, so each tab shows how many rows it holds.
  // Live: reload page 1 the moment something happens in another tab; on later pages just count.
  const [liveTick, setLiveTick] = useState(0);
  const live = useLiveRefresh({
    kinds: ['activity'],
    paused: page !== 1,
    onRefresh: () => {
      load();
      setLiveTick((t) => t + 1);
    },
  });
  const tabCounts = useActorTabCounts(listActivityLogs, applied, undefined, liveTick);

  const switchTab = (actorType) => {
    if (actorType === applied.actorType) return;
    setFilters((prev) => ({ ...prev, actorType, visitor: 'ALL' }));
    setApplied((prev) => ({ ...prev, actorType, visitor: 'ALL' }));
    setPage(1);
    setState({ items: [], total: 0, totalPages: 1 });
  };

  const applyFilters = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied({
      ...filters,
      recordType: filters.recordType.trim().toUpperCase().replace(/[^A-Z0-9_.-]/g, '_').slice(0, 60),
    });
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

  const setField = (key, val) => setFilters((prev) => ({ ...prev, [key]: val }));

  return (
    <div className="adm-view">
      <ActorTabs
        value={applied.actorType}
        onChange={switchTab}
        counts={tabCounts}
        idPrefix="activity"
        ariaLabel="Whose activity to show"
        trackAction="ADMIN_ACTIVITY_TAB"
        trackLabel="Activity tab"
      />

      {applied.actorType === 'USER' && (
        <VisitorFilter value={applied.visitor} onChange={setVisitor} idPrefix="activity" />
      )}

      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span>
            <Filter size={15} aria-hidden="true" /> Activity Filters
          </span>
          <div className="adm-filter-head-actions">
            <ExportActions reportType="activities" params={applied} />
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
                placeholder="Action, description, URL, record ID, email…"
                value={filters.search}
                onChange={(e) => setField('search', e.target.value)}
              />
            </div>
          </label>

          <label className="adm-field">
            <span>Activity Type</span>
            <select
              className="adm-input"
              value={filters.activityType}
              onChange={(e) => setField('activityType', e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="AUTH">AUTH</option>
              <option value="NAVIGATION">NAVIGATION</option>
              <option value="INTERACTION">INTERACTION</option>
              <option value="BUSINESS">BUSINESS</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SYSTEM">SYSTEM</option>
            </select>
          </label>

          <label className="adm-field">
            <span>Source</span>
            <select
              className="adm-input"
              value={filters.source}
              onChange={(e) => setField('source', e.target.value)}
            >
              <option value="ALL">All Sources</option>
              <option value="FRONTEND">FRONTEND</option>
              <option value="BACKEND">BACKEND</option>
            </select>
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
            <span>Module</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. HOTELS, BOOKING"
              value={filters.moduleName}
              onChange={(e) => setField('moduleName', e.target.value)}
            />
          </label>

          <label className="adm-field">
            <span>Record Type</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. BOOKING, OFFER"
              value={filters.recordType}
              onChange={(e) => setField('recordType', e.target.value)}
            />
          </label>

          <label className="adm-field">
            <span>Data Changes</span>
            <select
              className="adm-input"
              value={filters.hasChanges}
              onChange={(e) => setField('hasChanges', e.target.value)}
            >
              <option value="ALL">All Events</option>
              <option value="true">Only old → new changes</option>
            </select>
          </label>

          <label className="adm-field">
            <span>IP Address</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. 127.0.0.1"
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
              Apply Filters
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              disabled={loading}
              onClick={() => load()}
              aria-label="Refresh activity logs"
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
        id="activity-tab-panel"
        aria-labelledby={`activity-tab-${applied.actorType}`}
      >
        {loading && state.items.length === 0 ? (
          <LoadingBlock label="Fetching activity logs…" />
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
                    <th>Action &amp; Module</th>
                    <th>Source / Outcome</th>
                    <th>Page / Record</th>
                    <th>Changes</th>
                    <th>IP &amp; Client</th>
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
                          <span className="adm-cell-sub">{row.activityType}</span>
                        </td>
                        <td data-label="Actor">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            {actor.secondary && <span className="adm-cell-sub">{actor.secondary}</span>}
                          </div>
                        </td>
                        <td data-label="Action & Module">
                          <strong className="adm-mono-sm">{row.actionName}</strong>
                          <span className="adm-cell-sub">
                            {row.moduleName}
                            {row.description ? ` · ${row.description}` : ''}
                          </span>
                        </td>
                        <td data-label="Source / Outcome">
                          <div className="adm-pill-stack">
                            <SourcePill source={row.source} />
                            <OutcomePill outcome={row.outcome} />
                          </div>
                        </td>
                        <td data-label="Page / Record">
                          <PageCell row={row} />
                          {(row.recordType || row.recordId) && (
                            <span className="adm-cell-sub adm-mono-xs">
                              {[row.recordType, row.recordId].filter(Boolean).join(': ')}
                            </span>
                          )}
                        </td>
                        <td data-label="Changes">
                          <ChangesSummary
                            changes={row.changes}
                            onOpen={parseChanges(row.changes) ? () => setDetailRow(row) : undefined}
                          />
                        </td>
                        <td data-label="IP & Client">
                          <strong className="adm-mono-sm">{row.ipAddress || '—'}</strong>
                          <span className="adm-cell-sub">
                            {[row.browser, row.os, row.deviceType].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </td>
                        <td data-label="Inspect">
                          <div className="adm-row-actions">
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-secondary"
                              onClick={() => setDetailRow(row)}
                            >
                              <FileDiff size={13} aria-hidden="true" /> Details
                            </button>
                            <button
                              type="button"
                              className="adm-icon-btn"
                              title="Raw JSON"
                              aria-label="View raw JSON"
                              onClick={() => setInspectRow(row)}
                            >
                              <Braces size={14} />
                            </button>
                            <RecordHistoryButton
                              compact
                              recordType={row.recordType}
                              recordId={row.recordId}
                              onOpen={setHistoryTarget}
                            />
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
        title={`Activity Metadata · ${inspectRow?.actionName || ''}`}
        subtitle={`${formatDateTime(inspectRow?.createdAt)} · ${inspectRow?.moduleName || ''}`}
        data={{
          id: inspectRow?.id,
          actorType: inspectRow?.actorType,
          sessionId: inspectRow?.sessionId,
          activityType: inspectRow?.activityType,
          source: inspectRow?.source,
          outcome: inspectRow?.outcome,
          actionName: inspectRow?.actionName,
          moduleName: inspectRow?.moduleName,
          pageUrl: inspectRow?.pageUrl,
          pageTitle: inspectRow?.pageTitle,
          description: inspectRow?.description,
          recordType: inspectRow?.recordType,
          recordId: inspectRow?.recordId,
          requestId: inspectRow?.requestId,
          changes: inspectRow?.changes ?? null,
          ipAddress: inspectRow?.ipAddress,
          deviceType: inspectRow?.deviceType,
          browser: inspectRow?.browser,
          os: inspectRow?.os,
          metadata: inspectRow?.metadata ?? {},
        }}
        onClose={() => setInspectRow(null)}
      />

      <ActivityDetailModal
        row={detailRow}
        onClose={() => setDetailRow(null)}
        onOpenHistory={(target) => {
          setDetailRow(null);
          setHistoryTarget(target);
        }}
        onOpenJson={(row) => {
          setDetailRow(null);
          setInspectRow(row);
        }}
      />

      <RecordHistoryDrawer target={historyTarget} onClose={() => setHistoryTarget(null)} />
    </div>
  );
}

function ActivityDetailModal({ row, onClose, onOpenHistory, onOpenJson }) {
  useEffect(() => {
    if (!row) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [row, onClose]);

  if (!row) return null;
  const actor = resolveActor(row);
  const hasChanges = Boolean(parseChanges(row.changes));

  return (
    <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Activity details" onClick={onClose}>
      <div className="adm-modal is-lg" onClick={(e) => e.stopPropagation()}>
        <div className="adm-modal-head">
          <div>
            <h3 className="adm-mono-sm">{row.actionName}</h3>
            <p>
              {formatDateTime(row.createdAt)} · {row.moduleName}
            </p>
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close details">
            <X size={18} />
          </button>
        </div>
        <div className="adm-modal-body adm-stack-md">
          <div className="adm-detail-box">
            <div>
              <span>Actor</span>
              <strong>
                {actor.primary} <ActorPill type={actor.type} />
              </strong>
            </div>
            <div>
              <span>Outcome</span>
              <strong>
                <OutcomePill outcome={row.outcome} /> <SourcePill source={row.source} />
              </strong>
            </div>
            <div>
              <span>Record</span>
              <strong>{[row.recordType, row.recordId].filter(Boolean).join(' · ') || '—'}</strong>
            </div>
            <div>
              <span>IP / Client</span>
              <strong>
                {row.ipAddress || '—'} · {[row.browser, row.os].filter(Boolean).join(' / ') || '—'}
              </strong>
            </div>
            {row.pageUrl && (
              <div>
                <span>Page</span>
                <strong>{row.pageUrl}</strong>
              </div>
            )}
            {row.requestId && (
              <div>
                <span>Request ID</span>
                <strong className="adm-mono-xs">{row.requestId}</strong>
              </div>
            )}
          </div>
          {row.description && <p className="adm-detail-desc">{row.description}</p>}
          {hasChanges ? (
            <ChangesPanel changes={row.changes} title="What changed" />
          ) : (
            <p className="adm-muted-xs">This event did not change any stored data.</p>
          )}
        </div>
        <div className="adm-modal-foot">
          <button type="button" className="adm-btn adm-btn-secondary" onClick={() => onOpenJson(row)}>
            <Braces size={14} aria-hidden="true" /> <span>Raw JSON</span>
          </button>
          <RecordHistoryButton recordType={row.recordType} recordId={row.recordId} onOpen={onOpenHistory} />
          <button type="button" className="adm-btn adm-btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
