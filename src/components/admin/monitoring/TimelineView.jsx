// View 3: User Timeline — chronological per-actor journey grouped by day with expandable metadata.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  KeyRound,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { getActivityTimeline, getSessionSummary } from '../../../lib/api/monitoring.js';
import {
  ChangesPanel,
  RecordHistoryButton,
  RecordHistoryDrawer,
  SessionSummaryStats,
  parseChanges,
} from './ChangesPanel.jsx';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  OutcomePill,
  PaginationBar,
  SeverityPill,
  SourcePill,
  formatDateOnly,
  formatTimeOnly,
  guestDeviceLabel,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 40;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function timelineIcon(item) {
  const cat = String(item.activityType || item.kind || '').toUpperCase();
  if (cat === 'AUTH' || cat === 'LOGIN') return KeyRound;
  if (cat === 'NAVIGATION' || cat === 'PAGE_VISIT') return Eye;
  if (cat === 'INTERACTION') return MousePointerClick;
  if (cat === 'SECURITY' || cat === 'ADMIN') return ShieldAlert;
  return Activity;
}

function summarizeTimelineEvent(item) {
  if (item.summary) return item.summary;
  if (item.description) return item.description;
  const action = String(item.title || item.actionName || item.eventType || 'Activity')
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  if (item.pageName) return `${action} — ${item.pageName}`;
  if (item.pageUrl) return `${action} (${item.pageUrl})`;
  return action;
}

export function TimelineView() {
  const [searchParams] = useSearchParams();
  const initialFromUrl = {
    actorType: searchParams.get('actorType') || 'ALL',
    actorId: searchParams.get('actorId') || '',
    guestId: searchParams.get('guestId') || '',
    search: searchParams.get('search') || '',
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || '',
    sessionId: searchParams.get('sessionId') || '',
    hasChanges: searchParams.get('hasChanges') === 'true' ? 'true' : 'ALL',
  };

  const [filters, setFilters] = useState(initialFromUrl);
  const [applied, setApplied] = useState(initialFromUrl);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1 });
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyTarget, setHistoryTarget] = useState(null);
  const [sessionSummary, setSessionSummary] = useState({ id: '', data: null, loading: false });
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (signal) => {
      const id = ++reqIdRef.current;
      const isStale = () => signal?.aborted || id !== reqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const query = {
          actorType: applied.actorType,
          search: applied.search,
          from: applied.from,
          to: applied.to,
          hasChanges: applied.hasChanges,
          page,
          limit: PAGE_SIZE,
        };
        if (applied.sessionId && UUID_PATTERN.test(applied.sessionId.trim())) {
          query.sessionId = applied.sessionId.trim();
        }
        const scopedGuest = applied.guestId?.trim() || '';
        if (scopedGuest && UUID_PATTERN.test(scopedGuest)) {
          // Guest visitor: scoped by the anonymous guest ID instead of actor type + id.
          query.guestId = scopedGuest.toLowerCase();
          delete query.actorType;
        } else if (applied.actorId && UUID_PATTERN.test(applied.actorId.trim())) {
          query.actorId = applied.actorId.trim();
        } else if (applied.actorId && !query.search) {
          query.search = applied.actorId.trim();
        }
        const res = await getActivityTimeline(query, signal ? { signal } : undefined);
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load activity timeline.' }));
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

  // Live: reload page 1 the moment something happens in another tab; on later pages just count.
  const live = useLiveRefresh({
    kinds: ['activity', 'security', 'visit'],
    paused: page !== 1,
    onRefresh: () => {
      load();
    },
  });


  // Session-scoped timeline: show engagement numbers above the journey.
  const scopedSessionId =
    applied.sessionId && UUID_PATTERN.test(applied.sessionId.trim()) ? applied.sessionId.trim() : '';
  useEffect(() => {
    if (!scopedSessionId) {
      setSessionSummary({ id: '', data: null, loading: false });
      return undefined;
    }
    const controller = new AbortController();
    setSessionSummary({ id: scopedSessionId, data: null, loading: true });
    getSessionSummary(scopedSessionId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setSessionSummary({ id: scopedSessionId, data, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSessionSummary({ id: scopedSessionId, data: null, loading: false });
      });
    return () => controller.abort();
  }, [scopedSessionId]);

  // Guest-scoped timeline: "Guest · Chrome · Windows · Desktop · ID 1a2b3c4d" in the scope header.
  const scopedGuestId =
    applied.guestId && UUID_PATTERN.test(applied.guestId.trim()) ? applied.guestId.trim().toLowerCase() : '';
  const guestScopeLabel = useMemo(() => {
    if (!scopedGuestId) return '';
    const sample =
      state.items.find((item) => item.guest?.label) ||
      state.items.find((item) => (item.guestId || item.guest?.id) === scopedGuestId) ||
      null;
    const linked = sample?.guest?.linkedUser;
    return [
      sample ? `Guest · ${guestDeviceLabel(sample)}` : 'Guest',
      `ID ${scopedGuestId.slice(0, 8)}`,
      linked?.email || linked?.name ? `signed in later as ${linked.email || linked.name}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }, [scopedGuestId, state.items]);

  const groupedByDay = useMemo(() => {
    const groups = new Map();
    state.items.forEach((item) => {
      const stamp = item.createdAt || item.timestamp || item.enteredAt;
      const dayKey = formatDateOnly(stamp);
      if (!groups.has(dayKey)) groups.set(dayKey, []);
      groups.get(dayKey).push(item);
    });
    return Array.from(groups.entries());
  }, [state.items]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyFilters = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  const resetFilters = () => {
    const empty = {
      actorType: 'ALL',
      actorId: '',
      guestId: '',
      search: '',
      from: '',
      to: '',
      sessionId: '',
      hasChanges: 'ALL',
    };
    setFilters(empty);
    setApplied(empty);
    setPage(1);
  };

  return (
    <div className="adm-view">
      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span className="adm-timeline-scope-title">
            Timeline Scope
            {guestScopeLabel && (
              <span className="adm-guest-scope" title={scopedGuestId}>
                <ActorPill type="ANONYMOUS" /> {guestScopeLabel}
              </span>
            )}
          </span>
          <button type="button" className="adm-btn adm-btn-ghost" onClick={resetFilters}>
            <RotateCcw size={14} aria-hidden="true" /> Reset
          </button>
        </div>

        <div className="adm-filter-grid">
          <label className="adm-field">
            <span>Actor Type</span>
            <select
              className="adm-input"
              value={filters.actorType}
              onChange={(e) => setFilters((f) => ({ ...f, actorType: e.target.value }))}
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
            <span>Actor UUID</span>
            <input
              type="text"
              className="adm-input adm-mono-sm"
              placeholder="Paste user / partner / admin UUID"
              value={filters.actorId}
              onChange={(e) => setFilters((f) => ({ ...f, actorId: e.target.value }))}
            />
          </label>

          <label className="adm-field">
            <span>Guest ID</span>
            <input
              type="text"
              className="adm-input adm-mono-sm"
              placeholder="Optional guest visitor ID"
              value={filters.guestId}
              onChange={(e) => setFilters((f) => ({ ...f, guestId: e.target.value }))}
            />
          </label>

          <label className="adm-field">
            <span>Search</span>
            <div className="adm-search-input">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                placeholder="Email, action, URL, module…"
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              />
            </div>
          </label>

          <label className="adm-field">
            <span>Session ID</span>
            <input
              type="text"
              className="adm-input adm-mono-sm"
              placeholder="Optional session UUID"
              value={filters.sessionId}
              onChange={(e) => setFilters((f) => ({ ...f, sessionId: e.target.value }))}
            />
          </label>

          <label className="adm-field">
            <span>Data Changes</span>
            <select
              className="adm-input"
              value={filters.hasChanges}
              onChange={(e) => setFilters((f) => ({ ...f, hasChanges: e.target.value }))}
            >
              <option value="ALL">All Events</option>
              <option value="true">Only old → new changes</option>
            </select>
          </label>

          <label className="adm-field">
            <span>From Date</span>
            <input
              type="date"
              className="adm-input"
              value={filters.from}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            />
          </label>

          <label className="adm-field">
            <span>To Date</span>
            <input
              type="date"
              className="adm-input"
              value={filters.to}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            />
          </label>

          <div className="adm-filter-submit">
            <button type="submit" className="adm-btn adm-btn-primary">
              Load Timeline
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              disabled={loading}
              onClick={() => load()}
              aria-label="Refresh timeline"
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

      {scopedSessionId && (
        <section className="adm-card adm-stack-md" aria-label="Session summary">
          <div className="adm-filter-head">
            <span>Session Summary</span>
            <code className="adm-mono-xs" title={scopedSessionId}>
              {scopedSessionId.slice(0, 13)}…
            </code>
          </div>
          <SessionSummaryStats summary={sessionSummary.data} loading={sessionSummary.loading} />
        </section>
      )}

      <section className="adm-card">
        {loading && state.items.length === 0 ? (
          <LoadingBlock label="Building chronological timeline…" />
        ) : state.items.length === 0 ? (
          <EmptyState
            title="No timeline events"
            message="Filter by an Actor UUID, email, or broader date range to inspect user journeys."
          />
        ) : (
          <>
            <div className="adm-timeline-groups">
              {groupedByDay.map(([dayLabel, events]) => (
                <div key={dayLabel} className="adm-timeline-day">
                  <div className="adm-timeline-day-head">
                    <span>{dayLabel}</span>
                    <small>{events.length} events</small>
                  </div>

                  <ol className="adm-timeline-list">
                    {events.map((item, idx) => {
                      const rowId = item.id || `${dayLabel}-${idx}`;
                      const Icon = timelineIcon(item);
                      const actor = resolveActor(item);
                      const isExpanded = expandedIds.has(rowId);
                      const stamp = item.createdAt || item.timestamp || item.enteredAt;
                      const severity = String(item.severity || '').toUpperCase();
                      const outcome = item.outcome
                        ? String(item.outcome).toUpperCase()
                        : severity === 'HIGH' || severity === 'CRITICAL' || severity === 'MEDIUM'
                          ? 'FAILURE'
                          : 'SUCCESS';

                      return (
                        <li key={rowId} className="adm-timeline-item">
                          <span className={`adm-timeline-node is-${outcome.toLowerCase()}`} aria-hidden="true">
                            <Icon size={14} />
                          </span>

                          <div className="adm-timeline-card">
                            <div className="adm-timeline-top">
                              <div className="adm-timeline-headline">
                                <time className="adm-timeline-time">{formatTimeOnly(stamp)}</time>
                                <span className="adm-timeline-sep" aria-hidden="true">—</span>
                                <strong>{summarizeTimelineEvent(item)}</strong>
                              </div>

                              <div className="adm-timeline-badges">
                                <ActorPill type={actor.type} />
                                {item.source && <SourcePill source={item.source} />}
                                {item.severity && <SeverityPill severity={item.severity} />}
                                {item.outcome && <OutcomePill outcome={item.outcome} />}
                              </div>
                            </div>

                            <div className="adm-timeline-meta">
                              <span>
                                Actor: <strong>{actor.primary}</strong>
                                {actor.isGuest && actor.secondary ? ` · ${actor.secondary}` : ''}
                              </span>
                              {item.moduleName && <span>Module: <strong>{item.moduleName}</strong></span>}
                              {item.ipAddress && <span>IP: <code className="adm-mono-xs">{item.ipAddress}</code></span>}
                              {item.browser && <span>Client: {[item.browser, item.os].filter(Boolean).join(' / ')}</span>}
                              <button
                                type="button"
                                className="adm-link-btn adm-timeline-toggle"
                                onClick={() => toggleExpand(rowId)}
                              >
                                {isExpanded ? (
                                  <>Hide metadata <ChevronUp size={13} /></>
                                ) : (
                                  <>Metadata <ChevronDown size={13} /></>
                                )}
                              </button>
                            </div>

                            {parseChanges(item.changes) && (
                              <ChangesPanel changes={item.changes} title="What changed" />
                            )}

                            {item.recordType && item.recordId && (
                              <div className="adm-timeline-meta">
                                <span>
                                  Record: <strong>{item.recordType}</strong>{' '}
                                  <code className="adm-mono-xs">{item.recordId}</code>
                                </span>
                                <RecordHistoryButton
                                  recordType={item.recordType}
                                  recordId={item.recordId}
                                  onOpen={setHistoryTarget}
                                />
                              </div>
                            )}

                            {isExpanded && (
                              <pre className="adm-json-inline">
                                {JSON.stringify(
                                  {
                                    kind: item.kind,
                                    title: item.title || item.actionName || item.eventType,
                                    category: item.category || item.activityType,
                                    severity: item.severity ?? undefined,
                                    outcome: item.outcome ?? undefined,
                                    pageUrl: item.pageUrl ?? undefined,
                                    recordType: item.recordType ?? undefined,
                                    recordId: item.recordId ?? undefined,
                                    requestId: item.requestId ?? undefined,
                                    sessionId: item.sessionId ?? undefined,
                                    metadata: item.metadata ?? {},
                                  },
                                  null,
                                  2,
                                )}
                              </pre>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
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

      <RecordHistoryDrawer target={historyTarget} onClose={() => setHistoryTarget(null)} />
    </div>
  );
}
