// Testing only: a Delete button with a confirmation popup, for the Super Admin and RM consoles.
// Shown only when the backend says ALLOW_TEST_DELETE is on (never in production). The popup is drawn on
// document.body, and errors are shown inside it, so nothing can hide behind the backdrop.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import '../styles/test-delete.css';

const statusCache = new Map(); // base -> Promise<boolean>

/** Whether the Delete buttons of this console are switched on (asked once per console). */
export function useTestDeleteEnabled(api) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!api) return undefined;
    let alive = true;
    if (!statusCache.has(api.base)) {
      statusCache.set(
        api.base,
        api.status().then((r) => Boolean(r?.enabled)).catch(() => {
          statusCache.delete(api.base); // retry on the next page (e.g. signed in later)
          return false;
        }),
      );
    }
    statusCache.get(api.base).then((value) => { if (alive) setEnabled(value); });
    return () => { alive = false; };
  }, [api]);
  return enabled;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * api: makeTestDeleteApi(...) of the console. path: what to delete, e.g. `properties/<id>`.
 * property: id of a hotel: the popup lists what goes with it. onDeleted: called after a successful delete.
 */
export default function TestDeleteButton({ api, path, property = null, what = 'this entry', label = 'Delete', small = true, onDeleted }) {
  const enabled = useTestDeleteEnabled(api);
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !property) return undefined;
    const controller = new AbortController();
    api.propertyImpact(property, { signal: controller.signal }).then(setImpact).catch(() => setImpact(null));
    return () => controller.abort();
  }, [open, property, api]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !busy) setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy]);

  if (!enabled) return null;

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await api.remove(path);
      setOpen(false);
      onDeleted?.();
    } catch (err) {
      setError(err?.message || 'Could not delete. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const stop = (e) => { e.stopPropagation(); };
  return (
    <>
      <button
        type="button"
        className={`td-btn ${small ? 'is-small' : ''}`}
        onClick={(e) => { stop(e); setError(''); setImpact(null); setOpen(true); }}
        onKeyDown={stop}
        title="Testing only: delete permanently"
      >
        <Trash2 size={small ? 12 : 14} aria-hidden="true" /> {label}
      </button>
      {open && createPortal(
        <div className="td-backdrop" role="presentation" onMouseDown={(e) => { stop(e); if (e.target === e.currentTarget && !busy) setOpen(false); }} onClick={stop}>
          <div className="td-modal" role="dialog" aria-modal="true" aria-label={`Delete ${what}?`}>
            <header>
              <span className="td-icon" aria-hidden="true"><AlertTriangle size={18} /></span>
              <h3>Delete {what}?</h3>
              <button type="button" className="td-close" aria-label="Close" disabled={busy} onClick={() => setOpen(false)}><X size={16} /></button>
            </header>
            <p>This is permanent and cannot be undone. Only for testing.</p>
            {property && (
              impact ? (
                <ul className="td-impact">
                  <li>The hotel <strong>{impact.name}</strong> ({impact.reference}) and all its details</li>
                  <li>{plural(impact.rooms, 'room type')} with rates and inventory, {plural(impact.photos, 'photo')}</li>
                  <li><strong>{plural(impact.bookings, 'booking')}</strong> with their payments{impact.payouts ? `, ${plural(impact.payouts, 'payout')}` : ''}</li>
                  <li>{plural(impact.reviews, 'review')}, {plural(impact.changeRequests, 'change request')}, reviews of TriponX, RM tasks and notes of this hotel</li>
                  <li className="td-keep">The partner account stays. Activity logs stay.</li>
                </ul>
              ) : (
                <p className="td-muted"><Loader2 size={13} className="td-spin" aria-hidden="true" /> Checking what goes with it…</p>
              )
            )}
            {error && <p className="td-error" role="alert">{error}</p>}
            <footer>
              <button type="button" className="td-cancel" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
              <button type="button" className="td-confirm" onClick={confirm} disabled={busy || (property && !impact)}>
                {busy ? 'Deleting…' : 'Delete permanently'}
              </button>
            </footer>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
