// View 9: Suspicious Activity Alerts — alert queue (NEW/UNDER_REVIEW/RESOLVED/IGNORED), investigation modal + CSV/Excel export.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { listSuspiciousAlerts, updateSuspiciousAlert } from '../../../lib/api/monitoring.js';
import { useAdminAuth } from '../../../lib/context/AdminAuthContext.jsx';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  ExportActions,
  LoadingBlock,
  PaginationBar,
  SeverityPill,
  StatusPill,
  formatDateTime,
  normalizePagedResponse,
  resolveActor,
} from './monitoringUtils.jsx';
import { useLiveRefresh } from './useLiveRefresh.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const PAGE_SIZE = 25;

const STATUS_TABS = [
  { id: 'ALL', label: 'All Alerts' },
  { id: 'NEW', label: 'New' },
  { id: 'UNDER_REVIEW', label: 'Under Review' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'IGNORED', label: 'Ignored' },
];

const INITIAL_FILTERS = {
  search: '',
  status: 'ALL',
  severity: 'ALL',
  actorType: 'ALL',
  ruleCode: '',
  ipAddress: '',
  from: '',
  to: '',
};

export function SuspiciousAlertsView({ onOpenTimeline, onAlertCountChange }) {
  const { admin } = useAdminAuth();
  const canMutate = admin?.role === 'SUPER_ADMIN' || admin?.role === 'SECURITY_ANALYST';
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [applied, setApplied] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeAlert, setActiveAlert] = useState(null);
  const [nextStatus, setNextStatus] = useState('UNDER_REVIEW');
  const [resolutionNote, setResolutionNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (signal) => {
      const id = ++reqIdRef.current;
      const isStale = () => signal?.aborted || id !== reqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await listSuspiciousAlerts(
          { ...applied, page, limit: PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (isStale()) return;
        const parsed = normalizePagedResponse(res, page, PAGE_SIZE);
        setState({ items: parsed.items, total: parsed.total, totalPages: parsed.totalPages });

        if (typeof onAlertCountChange === 'function' && (applied.status === 'ALL' || applied.status === 'NEW')) {
          const openCount =
            res?.openCount ??
            res?.counts?.open ??
            parsed.items.filter((a) => a.status === 'NEW' || a.status === 'UNDER_REVIEW').length;
          onAlertCountChange(Number(openCount) || 0);
        }
      } catch (err) {
        if (isStale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load suspicious activity alerts.' }));
      } finally {
        if (!isStale()) setLoading(false);
      }
    },
    [applied, page, onAlertCountChange],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Live: reload the moment something happens in another tab (page 1; later pages just count).
  const live = useLiveRefresh({
    kinds: ['alert', 'activity'],
    // New alerts, and alerts another admin acknowledged / resolved in a different tab.
    match: (event) => event.kind === 'alert' || /ALERT/.test(String(event.type || '')),
    paused: page !== 1,
    minIntervalMs: 800,
    onRefresh: () => load(),
  });


  const selectStatusTab = (statusId) => {
    setFilters((prev) => ({ ...prev, status: statusId }));
    setApplied((prev) => ({ ...prev, status: statusId }));
    setPage(1);
  };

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

  const openInvestigation = (alert) => {
    setActiveAlert(alert);
    setNextStatus(alert.status === 'NEW' ? 'UNDER_REVIEW' : alert.status || 'UNDER_REVIEW');
    setResolutionNote(alert.resolutionNote || '');
    setSaveError('');
  };

  const saveInvestigation = async (e) => {
    e.preventDefault();
    if (!activeAlert) return;
    setSaving(true);
    setSaveError('');
    try {
      await updateSuspiciousAlert(activeAlert.id, {
        status: nextStatus,
        resolutionNote: resolutionNote.trim() || undefined,
      });
      setActiveAlert(null);
      load();
    } catch (err) {
      setSaveError(toUserMessage(err, { fallback: 'Unable to update alert status.' }));
    } finally {
      setSaving(false);
    }
  };

  const setField = (k, v) => setFilters((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="adm-view">
      <div className="adm-status-tabs" role="tablist" aria-label="Alert status filter">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={applied.status === tab.id}
            className={`adm-chip ${applied.status === tab.id ? 'is-active' : ''}`}
            onClick={() => selectStatusTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form className="adm-card adm-filter-card" onSubmit={applyFilters}>
        <div className="adm-filter-head">
          <span>
            <Filter size={15} aria-hidden="true" /> Alert Queue Filters
          </span>
          <div className="adm-filter-head-actions">
            <ExportActions reportType="alerts" params={applied} />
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
                placeholder="Description, rule code, resolution note…"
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
              <option value="ANONYMOUS">GUEST</option>
            </select>
          </label>

          <label className="adm-field">
            <span>Rule Code</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. BRUTE_FORCE_IP"
              value={filters.ruleCode}
              onChange={(e) => setField('ruleCode', e.target.value)}
            />
          </label>

          <label className="adm-field">
            <span>IP Address</span>
            <input
              type="text"
              className="adm-input"
              placeholder="e.g. 198.51.100.2"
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
              aria-label="Refresh alerts"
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
          <LoadingBlock label="Loading suspicious activity queue…" />
        ) : state.items.length === 0 ? (
          <EmptyState
            title="No alerts match this queue"
            message="Suspicious behavior rules will surface anomalies here automatically."
          />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Detected</th>
                    <th>Severity &amp; Status</th>
                    <th>Rule &amp; Description</th>
                    <th>Target Actor &amp; IP</th>
                    <th>Resolution</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((alert) => {
                    const actor = resolveActor(alert);
                    return (
                      <tr key={alert.id}>
                        <td data-label="Detected" className="adm-nowrap">
                          <strong>{formatDateTime(alert.detectedAt || alert.createdAt)}</strong>
                        </td>
                        <td data-label="Severity & Status">
                          <div className="adm-pill-stack">
                            <SeverityPill severity={alert.severity} />
                            <StatusPill status={alert.status} />
                          </div>
                        </td>
                        <td data-label="Rule & Description">
                          <strong className="adm-mono-sm">{alert.ruleCode}</strong>
                          <span className="adm-cell-sub">{alert.description}</span>
                        </td>
                        <td data-label="Target Actor & IP">
                          <div className="adm-actor-cell">
                            <ActorPill type={actor.type} />
                            <strong>{actor.primary}</strong>
                            <code className="adm-mono-xs">{alert.ipAddress || '—'}</code>
                          </div>
                        </td>
                        <td data-label="Resolution">
                          {alert.reviewedAt ? (
                            <>
                              <strong>{alert.reviewedByAdmin?.fullName || 'Reviewed'}</strong>
                              <span className="adm-cell-sub">
                                {alert.resolutionNote || formatDateTime(alert.reviewedAt)}
                              </span>
                            </>
                          ) : (
                            <span className="adm-muted-xs">Awaiting triage</span>
                          )}
                        </td>
                        <td data-label="Action">
                          <div className="adm-row-actions">
                            {canMutate ? (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-primary"
                                onClick={() => openInvestigation(alert)}
                              >
                                <AlertTriangle size={13} aria-hidden="true" /> Investigate
                              </button>
                            ) : (
                              <span className="adm-muted-xs">Read-only</span>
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

      {activeAlert && (
        <div
          className="adm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Investigate suspicious alert"
          onClick={() => !saving && setActiveAlert(null)}
        >
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <div>
                <h3>Investigate Alert · {activeAlert.ruleCode}</h3>
                <p>
                  Detected {formatDateTime(activeAlert.detectedAt || activeAlert.createdAt)} ·{' '}
                  {activeAlert.eventType}
                </p>
              </div>
              <button
                type="button"
                className="adm-icon-btn"
                disabled={saving}
                onClick={() => setActiveAlert(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveInvestigation}>
              <div className="adm-modal-body adm-stack-md">
                <div className="adm-detail-box">
                  <div>
                    <span>Severity</span>
                    <SeverityPill severity={activeAlert.severity} />
                  </div>
                  <div>
                    <span>Current Status</span>
                    <StatusPill status={activeAlert.status} />
                  </div>
                  <div>
                    <span>Actor</span>
                    <strong>{resolveActor(activeAlert).primary}</strong>
                  </div>
                  <div>
                    <span>IP Address</span>
                    <code className="adm-mono-xs">{activeAlert.ipAddress || '—'}</code>
                  </div>
                </div>

                <p className="adm-detail-desc">{activeAlert.description}</p>

                {activeAlert.metadata && Object.keys(activeAlert.metadata).length > 0 && (
                  <div className="adm-field">
                    <span>Alert Telemetry Metadata</span>
                    <pre className="adm-json-pre is-compact">
                      {JSON.stringify(activeAlert.metadata, null, 2)}
                    </pre>
                  </div>
                )}

                {saveError && <ErrorBanner message={saveError} />}

                <label className="adm-field">
                  <span>Update Status</span>
                  <select
                    className="adm-input"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    disabled={saving}
                  >
                    <option value="NEW">NEW</option>
                    <option value="UNDER_REVIEW">UNDER REVIEW</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="IGNORED">IGNORED</option>
                  </select>
                </label>

                <label className="adm-field">
                  <span>Investigation &amp; Resolution Notes</span>
                  <textarea
                    rows={3}
                    maxLength={500}
                    className="adm-input adm-textarea"
                    placeholder="Document root cause, mitigation steps, or why this alert was closed…"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    disabled={saving}
                  />
                </label>
              </div>

              <div className="adm-modal-foot">
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary"
                  disabled={saving}
                  onClick={() => setActiveAlert(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-primary" disabled={saving}>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{saving ? 'Saving…' : 'Save Resolution'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
