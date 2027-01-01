// Shared helpers for the Super Admin pages (Partner Approvals, Change Requests).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RotateCw } from 'lucide-react';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { useApprovalsApi } from '../../lib/context/ApprovalsApiContext.jsx';

export const SA_ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  RELATIONSHIP_MANAGER: 'Relationship Manager',
  SECURITY_ANALYST: 'Security Analyst',
  AUDITOR: 'Auditor',
};

/** Only SUPER_ADMIN may mark, assign, decide and reveal. Everyone else gets a read-only view. */
export const canDecide = (admin) => admin?.role === 'SUPER_ADMIN';

export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '–';
  return `${parts[0][0] ?? ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase();
}

export function formatWaiting(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} m`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

export function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const isAbort = (error) => error?.name === 'AbortError';
export const isConflict = (error) => error?.status === 409;

export function errorText(error, fallback) {
  return toUserMessage(error, { fallback });
}

/** Field errors from a 400 ({ field: message }), as a list of { field, message }. */
export function fieldErrorList(error) {
  const map = error?.fieldErrors;
  if (!map || typeof map !== 'object') return [];
  return Object.entries(map)
    .filter(([, msg]) => typeof msg === 'string' && msg)
    .map(([field, message]) => ({ field, message }));
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Loads a private admin file (route 6) with the Bearer token and returns an object URL for it.
 * Public URLs are returned unchanged. The object URL is revoked when the url changes or on unmount.
 */
export function useAdminFileUrl(url, { enabled = true } = {}) {
  // Super Admin or RM session, whichever console the screen runs in.
  const api = useApprovalsApi();
  const [state, setState] = useState({ src: null, type: '', loading: false, error: null });
  const [attempt, setAttempt] = useState(0);
  const objectUrlRef = useRef(null);

  useEffect(() => {
    if (!url || !enabled) {
      setState({ src: null, type: '', loading: false, error: null });
      return undefined;
    }
    const path = api.toFilePath(url);
    if (!path) {
      setState({ src: url, type: '', loading: false, error: null });
      return undefined;
    }
    const controller = new AbortController();
    setState({ src: null, type: '', loading: true, error: null });
    api.fetchFile(path, { signal: controller.signal })
      .then((blob) => {
        if (controller.signal.aborted) return;
        const objectUrl = URL.createObjectURL(blob);
        objectUrlRef.current = objectUrl;
        setState({ src: objectUrl, type: blob.type || '', loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState({ src: null, type: '', loading: false, error });
      });
    return () => {
      controller.abort();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [api, url, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

export function SaLoadingBlock({ label = 'Loading…' }) {
  return (
    <div className="sa-card sa-state-card" role="status" aria-live="polite">
      <span className="sa-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function SaErrorBlock({ message, onRetry }) {
  return (
    <div className="sa-card sa-state-card is-error" role="alert">
      <AlertCircle size={20} aria-hidden="true" />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="sa-outline-btn" onClick={onRetry}>
          <RotateCw size={13} aria-hidden="true" /> Retry
        </button>
      )}
    </div>
  );
}

export function SaPager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil((Number(total) || 0) / (Number(pageSize) || 1)));
  if (pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="sa-pager" aria-label="Pages">
      <span>
        {from}–{to} of {total}
      </span>
      <div>
        <button type="button" className="sa-outline-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <span className="sa-pager-num">
          Page {page} of {pages}
        </span>
        <button type="button" className="sa-outline-btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </div>
    </nav>
  );
}

export function SaHistory({ items }) {
  if (!Array.isArray(items) || items.length === 0) {
    return <p className="sa-muted-txt">No history yet.</p>;
  }
  return (
    <ol className="sa-history">
      {items.map((h, i) => (
        <li key={`${h.at}-${i}`}>
          <strong>{h.action}</strong>
          <small>
            {[h.by, formatDateTime(h.at)].filter(Boolean).join(' · ')}
          </small>
          {h.note && <span>{h.note}</span>}
        </li>
      ))}
    </ol>
  );
}
