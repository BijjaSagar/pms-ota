// Shared formatting helpers, badges, pagination, export buttons, and modals for Super Admin Monitoring views.
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Inbox,
  X,
} from 'lucide-react';
import { downloadMonitoringReport } from '../../../lib/api/monitoring.js';
import { toUserMessage } from '../../../lib/api/userMessage.js';

export function formatNumber(value) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('en-IN').format(n);
}

export function formatPercent(value) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0%';
  return `${Math.round(n)}%`;
}

export function formatDurationSec(seconds) {
  const total = Math.max(0, Math.round(Number(seconds ?? 0)));
  if (total === 0) return '0s';
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTimeOnly(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatDateOnly(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDefaultDateRange(days = 7) {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - Math.max(0, days - 1));
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

/** Normalizes list responses across { items, pagination } and { items, total, page, totalPages } shapes. */
export function normalizePagedResponse(payload, fallbackPage = 1, fallbackLimit = 25) {
  const items = Array.isArray(payload)
    ? payload
    : payload?.items ?? payload?.rows ?? payload?.logs ?? payload?.data ?? [];
  const meta = payload?.pagination ?? payload?.meta ?? {};
  const total = Number(payload?.total ?? meta.total ?? items.length);
  const page = Number(payload?.page ?? meta.page ?? fallbackPage);
  const limit = Number(payload?.limit ?? payload?.pageSize ?? meta.limit ?? fallbackLimit);
  const totalPages = Math.max(
    1,
    Number(payload?.totalPages ?? meta.totalPages ?? Math.ceil(total / Math.max(1, limit))),
  );
  return { items, total, page, limit, totalPages };
}

/** Device text of a guest row: the server's guest label, else browser · OS · device of the row. */
export function guestDeviceLabel(row = {}) {
  return (
    row.guest?.label ||
    [row.guest?.browser || row.browser, row.guest?.os || row.os, row.guest?.deviceType || row.deviceType]
      .filter(Boolean)
      .join(' · ') ||
    'Unknown device'
  );
}

/** Actor type as shown in the console: signed-out visitors read "Guest", never "Anonymous". */
export function actorTypeLabel(type) {
  const normalized = String(type || 'ANONYMOUS').toUpperCase();
  return normalized === 'ANONYMOUS' || normalized === 'GUEST' ? 'GUEST' : normalized;
}

/** Extracts normalized actor identity from any monitoring row. */
export function resolveActor(row = {}) {
  const type = String(row.actorType || (row.adminId ? 'ADMIN' : row.partnerId ? 'PARTNER' : row.userId ? 'USER' : 'ANONYMOUS')).toUpperCase();
  const actorObj = row.actor || row.user || row.partner || row.admin || null;
  const fullName =
    row.actorName ||
    actorObj?.fullName ||
    actorObj?.name ||
    [actorObj?.firstName, actorObj?.lastName].filter(Boolean).join(' ').trim() ||
    '';
  const email = row.actorEmail || actorObj?.email || '';
  const id = row.actorId || row.userId || row.partnerId || row.adminId || actorObj?.id || '';
  const guestId = typeof (row.guestId || row.guest?.id) === 'string' ? row.guestId || row.guest.id : '';

  // Signed-out visitor: show the device it used plus a short guest ID instead of "Anonymous".
  if (type === 'ANONYMOUS' || type === 'GUEST') {
    const linked = row.guest?.linkedUser;
    const secondary = [
      guestId ? `ID ${guestId.slice(0, 8)}` : '',
      linked?.email || linked?.name ? `→ signed in as ${linked.email || linked.name}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return {
      type: 'ANONYMOUS',
      primary: `Guest · ${guestDeviceLabel(row)}`,
      secondary,
      id: '',
      email: '',
      isGuest: true,
      guestId,
      timeline: guestId ? { guestId } : null,
    };
  }

  const primary = fullName || email || (type === 'SYSTEM' ? 'System' : id ? `${id.slice(0, 8)}…` : 'Unknown');
  const secondary = fullName && email ? email : id ? `${id.slice(0, 8)}…` : '';
  return {
    type,
    primary,
    secondary,
    id,
    email,
    isGuest: false,
    guestId,
    timeline: id ? { actorType: type, actorId: id } : null,
  };
}

export function ActorPill({ type }) {
  const label = actorTypeLabel(type);
  return <span className={`adm-pill adm-actor-${label.toLowerCase()}`}>{label}</span>;
}

export function SeverityPill({ severity }) {
  const normalized = String(severity || 'INFO').toUpperCase();
  return <span className={`adm-pill adm-sev-${normalized.toLowerCase()}`}>{normalized}</span>;
}

export function StatusPill({ status }) {
  const normalized = String(status || 'UNKNOWN').toUpperCase();
  const key = normalized.toLowerCase().replace(/_/g, '-');
  return <span className={`adm-pill adm-status-${key}`}>{normalized.replace(/_/g, ' ')}</span>;
}

export function SourcePill({ source }) {
  const normalized = String(source || 'BACKEND').toUpperCase();
  return <span className={`adm-pill adm-source-${normalized.toLowerCase()}`}>{normalized}</span>;
}

export function OutcomePill({ outcome }) {
  const normalized = String(outcome || 'SUCCESS').toUpperCase();
  return <span className={`adm-pill adm-outcome-${normalized.toLowerCase()}`}>{normalized}</span>;
}

export function ExportActions({ reportType, params }) {
  const [busy, setBusy] = useState('');
  const [exportErr, setExportErr] = useState('');

  const handleDownload = async (format) => {
    setBusy(format);
    setExportErr('');
    try {
      await downloadMonitoringReport(reportType, format, params);
    } catch (err) {
      setExportErr(toUserMessage(err, { fallback: 'Unable to export report right now.' }));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="adm-export-group">
      <button
        type="button"
        className="adm-btn adm-btn-secondary"
        disabled={Boolean(busy)}
        onClick={() => handleDownload('csv')}
        data-track-action="admin_export_csv"
        data-track-module="ADMIN_MONITORING"
        data-track-label={`Export ${reportType} CSV`}
      >
        <Download size={14} aria-hidden="true" />
        <span>{busy === 'csv' ? 'Exporting…' : 'Export CSV'}</span>
      </button>
      <button
        type="button"
        className="adm-btn adm-btn-secondary"
        disabled={Boolean(busy)}
        onClick={() => handleDownload('excel')}
        data-track-action="admin_export_excel"
        data-track-module="ADMIN_MONITORING"
        data-track-label={`Export ${reportType} Excel`}
      >
        <FileSpreadsheet size={14} aria-hidden="true" />
        <span>{busy === 'excel' ? 'Exporting…' : 'Export Excel'}</span>
      </button>
      {exportErr && <span className="adm-export-err" role="alert">{exportErr}</span>}
    </div>
  );
}

export function PaginationBar({ page, totalPages, total, pageSize, onPageChange }) {
  if (total <= 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  const pages = [];
  const winStart = Math.max(1, page - 2);
  const winEnd = Math.min(totalPages, page + 2);
  for (let p = winStart; p <= winEnd; p += 1) pages.push(p);

  return (
    <div className="adm-pagination" role="navigation" aria-label="Pagination">
      <span className="adm-pagination-info">
        Showing <strong>{formatNumber(start)}–{formatNumber(end)}</strong> of{' '}
        <strong>{formatNumber(total)}</strong>
      </span>
      <div className="adm-pagination-controls">
        <button
          type="button"
          className="adm-page-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={14} aria-hidden="true" /> Prev
        </button>
        {winStart > 1 && (
          <>
            <button type="button" className="adm-page-num" onClick={() => onPageChange(1)}>1</button>
            {winStart > 2 && <span className="adm-page-ellipsis">…</span>}
          </>
        )}
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            className={`adm-page-num ${p === page ? 'is-current' : ''}`}
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </button>
        ))}
        {winEnd < totalPages && (
          <>
            {winEnd < totalPages - 1 && <span className="adm-page-ellipsis">…</span>}
            <button type="button" className="adm-page-num" onClick={() => onPageChange(totalPages)}>
              {totalPages}
            </button>
          </>
        )}
        <button
          type="button"
          className="adm-page-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function MetadataModal({ open, title = 'Event Metadata', subtitle, data, onClose }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const formatted = JSON.stringify(data ?? {}, null, 2);
  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable.
    }
  };

  return (
    <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="adm-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>
        <div className="adm-modal-body">
          <pre className="adm-json-pre">{formatted}</pre>
        </div>
        <div className="adm-modal-foot">
          <button type="button" className="adm-btn adm-btn-secondary" onClick={copyJson}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span>{copied ? 'Copied JSON' : 'Copy JSON'}</span>
          </button>
          <button type="button" className="adm-btn adm-btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="adm-alert-banner is-error" role="alert">
      <AlertCircle size={16} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="adm-link-btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'No records found', message = 'Try adjusting your filters or date range.' }) {
  return (
    <div className="adm-empty">
      <span className="adm-empty-icon" aria-hidden="true">
        <Inbox size={22} />
      </span>
      <h4>{title}</h4>
      <p>{message}</p>
    </div>
  );
}

export function LoadingBlock({ label = 'Loading telemetry…' }) {
  return (
    <div className="adm-loading-block" role="status" aria-live="polite">
      <span className="adm-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
