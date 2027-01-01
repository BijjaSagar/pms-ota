// Small building blocks shared by the Relationship Manager pages (RM01-RM09).
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { fetchRmFile } from '../../lib/api/rmConsole.js';

/** Loads data with `loader(signal)`; reload() runs it again. Keeps the old data while reloading. */
export function useRmData(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  const run = useCallback(() => {
    const id = ++seq.current;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    loader(controller.signal)
      .then((data) => { if (id === seq.current) setState({ data, error: null, loading: false }); })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        if (id === seq.current) setState((s) => ({ ...s, error, loading: false }));
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => run(), [run]);
  // Live refresh: come back to the tab -> fresh numbers.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [run]);
  return { ...state, reload: run };
}

export const errorText = (error) =>
  (error?.status >= 400 && error?.status < 500 && error?.message) || error?.message || 'Something went wrong. Please try again.';

export function PageHead({ eyebrow, title, children, actions }) {
  return (
    <header className="rm-page-head">
      <div>
        {eyebrow && <span className="rm-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      {actions && <div className="rm-page-actions">{actions}</div>}
    </header>
  );
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="rm-state" role="status">
      <Loader2 size={18} className="rm-spin" aria-hidden="true" /> {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="rm-state is-error" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>{errorText(error)}</span>
      {onRetry && (
        <button type="button" className="rm-btn is-ghost is-small" onClick={onRetry}>
          <RefreshCw size={13} aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="rm-empty">
      <span className="rm-empty-icon" aria-hidden="true"><Inbox size={20} /></span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

const PILL_TONE = {
  LIVE: 'ok', DONE: 'ok', CONFIRMED: 'ok', GRANTED: 'ok', ACTIVE: 'ok', SETTLED: 'ok', VERIFIED: 'ok',
  OPEN: 'info', SEEN: 'info', INVITED: 'info', UNDER_REVIEW: 'info', IN_WORK: 'warn', REQUESTED: 'warn', PROCESSING: 'warn',
  DRAFT: 'muted', CONFIRMED_STEP: 'info', WITHDRAWN: 'muted', CANCELLED: 'muted', EXPIRED: 'muted', DECLINED: 'muted',
  LATE: 'bad', CHANGES_REQUESTED: 'warn', REJECTED: 'bad', SUSPENDED: 'bad', DEACTIVATED: 'muted', FAILED: 'bad', REVERSED: 'bad',
};

export function Pill({ status, children }) {
  return <span className={`rm-pill is-${PILL_TONE[status] ?? 'muted'}`}>{children ?? status}</span>;
}

export function Stat({ label, value, hint, tone, icon: Icon }) {
  return (
    <div className={`rm-stat ${tone ? `is-${tone}` : ''}`}>
      <span className="rm-stat-label">{Icon && <Icon size={14} aria-hidden="true" />} {label}</span>
      <strong className="rm-stat-value">{value}</strong>
      {hint && <span className="rm-stat-hint">{hint}</span>}
    </div>
  );
}

/** A popup on document.body (so messages inside it are never hidden behind the backdrop). */
export function Modal({ title, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  return createPortal(
    <div className="rm-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`rm-modal ${wide ? 'is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="rm-modal-head">
          <h3>{title}</h3>
          <button type="button" className="rm-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </header>
        <div className="rm-modal-body">{children}</div>
        {footer && <footer className="rm-modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Field({ label, hint, error, children, count }) {
  return (
    <label className={`rm-field ${error ? 'has-error' : ''}`}>
      <span className="rm-field-label">
        {label}
        {count && <small className="rm-field-count">{count}</small>}
      </span>
      {children}
      {error ? <span className="rm-field-error">{error}</span> : hint ? <span className="rm-field-hint">{hint}</span> : null}
    </label>
  );
}

export function Notice({ tone = 'ok', children, onClose }) {
  return (
    <div className={`rm-banner is-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && <button type="button" className="rm-banner-close" onClick={onClose} aria-label="Dismiss">×</button>}
    </div>
  );
}

/** A photo behind the RM sign-in (fetched with the token, shown from a blob URL). */
export function RmImage({ url, alt }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let objectUrl;
    const controller = new AbortController();
    fetchRmFile(url, { signal: controller.signal })
      .then((blob) => { objectUrl = URL.createObjectURL(blob); setSrc(objectUrl); })
      .catch((e) => { if (e?.name !== 'AbortError') setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);
  if (failed) return <div className="rm-img is-failed">Photo not available</div>;
  if (!src) return <div className="rm-img is-loading" aria-label="Loading photo" />;
  return <img className="rm-img" src={src} alt={alt} loading="lazy" />;
}

/** Simple horizontal bars (no chart library): [{ label, value }]. */
export function Bars({ items, format = (v) => v }) {
  const max = Math.max(1, ...items.map((i) => i.value || 0));
  return (
    <ul className="rm-bars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="rm-bars-label">{item.label}</span>
          <span className="rm-bars-track"><span style={{ width: `${Math.max(item.value ? 3 : 0, (item.value / max) * 100)}%` }} /></span>
          <span className="rm-bars-value">{format(item.value)}</span>
        </li>
      ))}
    </ul>
  );
}
