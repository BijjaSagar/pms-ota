// Old → new change rendering for activity rows ({ old: {...}, new: {...} }),
// the per-record history drawer, and the session engagement summary.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, History, Lock, X } from 'lucide-react';
import { getRecordHistory } from '../../../lib/api/monitoring.js';
import {
  ActorPill,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  OutcomePill,
  formatDateTime,
  formatDurationSec,
  formatNumber,
  resolveActor,
} from './monitoringUtils.jsx';
import { toUserMessage } from '../../../lib/api/userMessage.js';

const REDACTED = '[REDACTED]';
const MASKED_PATTERN = /^•{2,}/;

/** Normalizes a stored change set; returns null when there is nothing to show. */
export function parseChanges(changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null;
  const pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const oldVals = pick(changes.old);
  const newVals = pick(changes.new);
  const oldKeys = Object.keys(oldVals);
  const newKeys = Object.keys(newVals);
  const fields = [...new Set([...oldKeys, ...newKeys])];
  if (!fields.length) return null;
  const kind = oldKeys.length === 0 ? 'created' : newKeys.length === 0 ? 'deleted' : 'updated';
  return {
    kind,
    rows: fields.map((field) => ({
      field,
      hasOld: Object.prototype.hasOwnProperty.call(oldVals, field),
      hasNew: Object.prototype.hasOwnProperty.call(newVals, field),
      oldVal: oldVals[field],
      newVal: newVals[field],
    })),
  };
}

/** camelCase / snake_case field → "Payment status". */
export function humanizeField(field) {
  const text = String(field)
    .replace(/[._-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : String(field);
}

// Full ISO timestamps (what the backend stores for Date fields) read as local time.
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

function valueToText(value) {
  if (typeof value === 'string') return ISO_DATETIME.test(value) ? formatDateTime(value) : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function ChangeValue({ value, present = true, tone }) {
  if (!present || value === undefined) {
    return <span className="adm-chg-chip is-empty">not set</span>;
  }
  if (value === null || value === '') {
    return <span className="adm-chg-chip is-empty">{value === null ? 'empty' : '""'}</span>;
  }
  if (value === REDACTED) {
    return (
      <span className="adm-chg-chip is-secret" title="Sensitive value — never stored">
        <Lock size={10} aria-hidden="true" /> Redacted
      </span>
    );
  }
  if (typeof value === 'string' && MASKED_PATTERN.test(value)) {
    return (
      <span className="adm-chg-chip is-secret" title="Masked value — only last digits stored">
        <Lock size={10} aria-hidden="true" /> {value}
      </span>
    );
  }
  if (typeof value === 'boolean') {
    return <span className={`adm-chg-val is-${tone}`}>{value ? 'Yes' : 'No'}</span>;
  }
  const isComplex = typeof value === 'object';
  const text = valueToText(value);
  return (
    <span className={`adm-chg-val is-${tone} ${isComplex ? 'is-mono' : ''}`} title={text}>
      {text}
    </span>
  );
}

const KIND_LABEL = {
  created: 'Record created',
  deleted: 'Record deleted',
  updated: 'Updated',
};

/** Full field-by-field "old → new" panel. */
export function ChangesPanel({ changes, title = 'Changes', className = '' }) {
  const parsed = parseChanges(changes);
  if (!parsed) return null;
  const { kind, rows } = parsed;

  return (
    <section className={`adm-chg-panel is-${kind} ${className}`} aria-label={title}>
      <header className="adm-chg-head">
        <strong>{title}</strong>
        <span className={`adm-chg-kind is-${kind}`}>{KIND_LABEL[kind]}</span>
        <small>
          {rows.length} field{rows.length === 1 ? '' : 's'}
        </small>
      </header>
      <ul className="adm-chg-rows">
        {rows.map((row) => (
          <li key={row.field} className="adm-chg-row">
            <span className="adm-chg-field" title={row.field}>
              {humanizeField(row.field)}
            </span>
            <span className="adm-chg-values">
              {kind !== 'created' && (
                <ChangeValue value={row.oldVal} present={row.hasOld} tone="old" />
              )}
              {kind === 'updated' && (
                <ArrowRight size={13} className="adm-chg-arrow" aria-label="changed to" />
              )}
              {kind !== 'deleted' && (
                <ChangeValue value={row.newVal} present={row.hasNew} tone="new" />
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Compact one-line summary for table cells: "Status: CONFIRMED → CANCELLED +2". */
export function ChangesSummary({ changes, onOpen }) {
  const parsed = parseChanges(changes);
  if (!parsed) return <span className="adm-muted-xs">—</span>;
  const first = parsed.rows[0];
  const extra = parsed.rows.length - 1;
  const content = (
    <>
      <span className={`adm-chg-kind is-${parsed.kind}`}>
        {parsed.kind === 'updated' ? `${parsed.rows.length} changed` : KIND_LABEL[parsed.kind]}
      </span>
      <span className="adm-chg-inline">
        <span className="adm-chg-inline-field">{humanizeField(first.field)}:</span>
        {parsed.kind !== 'created' && (
          <ChangeValue value={first.oldVal} present={first.hasOld} tone="old" />
        )}
        {parsed.kind === 'updated' && <ArrowRight size={11} className="adm-chg-arrow" aria-hidden="true" />}
        {parsed.kind !== 'deleted' && (
          <ChangeValue value={first.newVal} present={first.hasNew} tone="new" />
        )}
        {extra > 0 && <span className="adm-chg-more">+{extra}</span>}
      </span>
    </>
  );
  if (!onOpen) return <div className="adm-chg-summary">{content}</div>;
  return (
    <button
      type="button"
      className="adm-chg-summary is-button"
      onClick={onOpen}
      aria-label="View all changes"
    >
      {content}
    </button>
  );
}

/** Button that opens the record history drawer for a row with recordType + recordId. */
export function RecordHistoryButton({ recordType, recordId, onOpen, compact = false }) {
  if (!recordType || !recordId || !onOpen) return null;
  return (
    <button
      type="button"
      className={compact ? 'adm-icon-btn' : 'adm-btn adm-btn-sm adm-btn-secondary'}
      title={`Change history of ${recordType} ${recordId}`}
      aria-label={`Open change history of ${recordType} ${recordId}`}
      onClick={() => onOpen({ recordType, recordId })}
    >
      <History size={13} aria-hidden="true" />
      {!compact && <span>History</span>}
    </button>
  );
}

const HISTORY_PAGE_SIZE = 20;

/** Right-side drawer listing every change of one record, newest first. */
export function RecordHistoryDrawer({ target, onClose }) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const reqRef = useRef(0);
  const recordType = target?.recordType;
  const recordId = target?.recordId;

  const load = useCallback(
    async (nextPage, signal) => {
      if (!recordType || !recordId) return;
      const id = ++reqRef.current;
      const stale = () => signal?.aborted || id !== reqRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await getRecordHistory(
          recordType,
          recordId,
          { page: nextPage, limit: HISTORY_PAGE_SIZE },
          signal ? { signal } : undefined,
        );
        if (stale()) return;
        const rows = Array.isArray(res?.items) ? res.items : [];
        setItems((prev) => (nextPage === 1 ? rows : [...prev, ...rows]));
        setPage(nextPage);
        setTotal(Number(res?.pagination?.total ?? rows.length));
        setTotalPages(Number(res?.pagination?.totalPages ?? 1));
      } catch (err) {
        if (stale() || err?.name === 'AbortError') return;
        setError(toUserMessage(err, { fallback: 'Unable to load record history.' }));
      } finally {
        if (!stale()) setLoading(false);
      }
    },
    [recordType, recordId],
  );

  useEffect(() => {
    if (!recordType || !recordId) return undefined;
    setItems([]);
    const controller = new AbortController();
    load(1, controller.signal);
    return () => controller.abort();
  }, [recordType, recordId, load]);

  useEffect(() => {
    if (!target) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  return (
    <div className="adm-hist-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="adm-hist-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Change history of ${recordType} ${recordId}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="adm-hist-head">
          <div>
            <span className="adm-hist-eyebrow">
              <History size={13} aria-hidden="true" /> Record history
            </span>
            <h3>
              {humanizeField(recordType)}{' '}
              <code className="adm-mono-xs" title={recordId}>
                {recordId}
              </code>
            </h3>
            <p>{total ? `${formatNumber(total)} change${total === 1 ? '' : 's'} · newest first` : 'Every old → new change'}</p>
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close history">
            <X size={18} />
          </button>
        </header>

        <div className="adm-hist-body">
          <ErrorBanner message={error} onRetry={() => load(1)} />
          {loading && items.length === 0 ? (
            <LoadingBlock label="Loading change history…" />
          ) : items.length === 0 && !error ? (
            <EmptyState
              title="No recorded changes"
              message="This record has no before/after changes logged yet."
            />
          ) : (
            <ol className="adm-hist-list">
              {items.map((entry) => {
                const actor = resolveActor(entry);
                return (
                  <li key={entry.id} className="adm-hist-item">
                    <span className="adm-hist-dot" aria-hidden="true" />
                    <div className="adm-hist-card">
                      <div className="adm-hist-top">
                        <strong className="adm-mono-sm">{entry.actionName}</strong>
                        <time>{formatDateTime(entry.createdAt)}</time>
                      </div>
                      <div className="adm-hist-meta">
                        <ActorPill type={actor.type} />
                        <span>{actor.primary}</span>
                        {entry.outcome && entry.outcome !== 'SUCCESS' && (
                          <OutcomePill outcome={entry.outcome} />
                        )}
                        {entry.ipAddress && <code className="adm-mono-xs">{entry.ipAddress}</code>}
                      </div>
                      {entry.description && <p className="adm-hist-desc">{entry.description}</p>}
                      <ChangesPanel changes={entry.changes} title="Changed fields" />
                      {entry.requestId && (
                        <span className="adm-hist-req" title="Request ID">
                          req {entry.requestId}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {page < totalPages && (
            <button
              type="button"
              className="adm-btn adm-btn-secondary adm-hist-more"
              disabled={loading}
              onClick={() => load(page + 1)}
            >
              {loading ? 'Loading…' : 'Load older changes'}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Engagement numbers for one session (pages, clicks, active/idle, avg per page). */
export function SessionSummaryStats({ summary, loading = false }) {
  if (loading && !summary) return <LoadingBlock label="Summarising session…" />;
  if (!summary) return null;
  const totalTracked = (summary.activeTimeSec || 0) + (summary.idleTimeSec || 0);
  const activePct = totalTracked ? Math.round((summary.activeTimeSec / totalTracked) * 100) : 0;
  const stats = [
    { label: 'Pages visited', value: formatNumber(summary.pageViews), sub: `${formatNumber(summary.uniquePages)} unique` },
    { label: 'Clicks', value: formatNumber(summary.clicks), sub: `${formatNumber(summary.events)} events total` },
    { label: 'Active time', value: formatDurationSec(summary.activeTimeSec), sub: `${activePct}% of tracked time` },
    { label: 'Idle time', value: formatDurationSec(summary.idleTimeSec), sub: 'tab open, no input' },
    { label: 'Avg per page', value: formatDurationSec(summary.avgTimePerPageSec), sub: `${formatDurationSec(summary.avgActiveTimePerPageSec)} active` },
    { label: 'Searches', value: formatNumber(summary.searches), sub: `${formatNumber(summary.formSubmissions)} forms submitted` },
    { label: 'Data changes', value: formatNumber(summary.dataChanges), sub: `${formatNumber(summary.downloads)} downloads` },
    { label: 'Session span', value: formatDurationSec(summary.spanSec), sub: `scroll avg ${formatNumber(summary.avgScrollDepthPct)}%` },
  ];
  return (
    <div className="adm-sess-stats">
      <div className="adm-sess-bar" aria-label={`Active ${activePct}%, idle ${100 - activePct}%`}>
        <span className="is-active" style={{ width: `${activePct}%` }} />
      </div>
      <div className="adm-sess-grid">
        {stats.map((s) => (
          <div key={s.label} className="adm-sess-stat">
            <span>{s.label}</span>
            <strong>{s.value}</strong>
            <small>{s.sub}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
