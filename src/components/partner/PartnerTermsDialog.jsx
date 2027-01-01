// The TriponX partner terms in a dialog: read only (invitation page) or read and accept (Partner Hub).
// The text comes from the server (GET /partner/agreement/terms), so the version shown is the one accepted.
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, FileText, Loader2, X } from 'lucide-react';
import { getPartnerTerms } from '../../lib/api/partnerAgreement.js';
import { toUserMessage } from '../../lib/api/userMessage.js';
import '../../styles/partner-agreement.css';

export function PartnerTermsDialog({ terms: given, onClose, onAccept }) {
  const [terms, setTerms] = useState(given ?? null);
  const [loadError, setLoadError] = useState('');
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closeRef = useRef(null);

  useEffect(() => {
    if (given) return undefined;
    const controller = new AbortController();
    getPartnerTerms({ signal: controller.signal })
      .then(setTerms)
      .catch((err) => { if (err?.name !== 'AbortError') setLoadError(toUserMessage(err, { fallback: 'Could not load the partner terms.' })); });
    return () => controller.abort();
  }, [given]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose, busy]);

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await onAccept(terms.version);
    } catch (err) {
      setError(toUserMessage(err, { fallback: 'Could not save your acceptance. Please try again.' }));
      setBusy(false);
    }
  };

  return (
    <div className="pag-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <section className="pag-dialog" role="dialog" aria-modal="true" aria-labelledby="pag-title">
        <header className="pag-head">
          <span className="pag-head-icon" aria-hidden="true"><FileText size={18} /></span>
          <div>
            <h2 id="pag-title">{terms?.title ?? 'TriponX Partner Terms'}</h2>
            {terms && <p>Version {terms.version}{terms.draft ? ' · Draft' : ''}</p>}
          </div>
          <button type="button" ref={closeRef} className="pag-close" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="pag-body" tabIndex={0}>
          {!terms && !loadError && <p className="pag-loading"><Loader2 size={16} className="pag-spin" aria-hidden="true" /> Loading the terms…</p>}
          {loadError && <p className="pag-error" role="alert"><AlertCircle size={15} aria-hidden="true" /> {loadError}</p>}
          {terms?.draft && <p className="pag-draft">Draft text: TriponX will replace it with the final partner terms.</p>}
          {terms?.sections.map((s) => (
            <section key={s.heading} className="pag-section">
              <h3>{s.heading}</h3>
              {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
            </section>
          ))}
        </div>
        <footer className="pag-foot">
          {onAccept ? (
            <>
              {error && <p className="pag-error" role="alert"><AlertCircle size={15} aria-hidden="true" /> {error}</p>}
              <label className={`pag-tick ${ticked ? 'is-on' : ''}`}>
                <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} disabled={!terms || busy} />
                <span>I have read the TriponX partner terms{terms ? ` (version ${terms.version})` : ''} and accept them for my business.</span>
              </label>
              <div className="pag-actions">
                <button type="button" className="pag-btn is-quiet" onClick={onClose} disabled={busy}>Later</button>
                <button type="button" className="pag-btn" onClick={accept} disabled={!terms || !ticked || busy}>
                  {busy ? 'Saving…' : 'Accept the terms'}
                </button>
              </div>
            </>
          ) : (
            <div className="pag-actions">
              <button type="button" className="pag-btn" onClick={onClose}>Close</button>
            </div>
          )}
        </footer>
      </section>
    </div>
  );
}
