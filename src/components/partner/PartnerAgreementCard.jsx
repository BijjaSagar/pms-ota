// Partner Hub > Action Center: asks a partner who has not accepted the current TriponX partner terms to read
// and accept them (GET /partner/agreement, POST /partner/agreement/accept). Hidden once accepted; a short
// confirmation stays until the page is left.
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSignature } from 'lucide-react';
import { acceptAgreement, getMyAgreement } from '../../lib/api/partnerAgreement.js';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { PartnerTermsDialog } from './PartnerTermsDialog.jsx';
import '../../styles/partner-agreement.css';

const longDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

export function PartnerAgreementCard({ onChanged }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [justAccepted, setJustAccepted] = useState(null);

  const load = useCallback(async (signal) => {
    try {
      setState(await getMyAgreement({ signal }));
      setError('');
    } catch (err) {
      if (err?.name !== 'AbortError') setError(toUserMessage(err, { fallback: 'Could not check the partner terms.' }));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const accept = async (version) => {
    const result = await acceptAgreement(version);
    setJustAccepted(result.accepted);
    setOpen(false);
    await load();
    onChanged?.();
  };

  if (justAccepted) {
    return (
      <div className="pag-card is-done" role="status">
        <span className="pag-card-icon" aria-hidden="true"><CheckCircle2 size={20} /></span>
        <div className="pag-card-copy">
          <strong>Partner terms accepted</strong>
          <p>Version {justAccepted.version}, accepted on {longDate(justAccepted.acceptedAt)} by {justAccepted.acceptedByName}. Thank you.</p>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="pag-card is-error" role="alert">
        <span className="pag-card-icon" aria-hidden="true"><AlertCircle size={20} /></span>
        <div className="pag-card-copy">
          <strong>Partner terms</strong>
          <p>{error}</p>
        </div>
        <button type="button" className="pag-btn is-quiet" onClick={() => load()}>Try again</button>
      </div>
    );
  }
  if (!state || state.accepted) return null;

  const updated = Boolean(state.lastAccepted);
  return (
    <>
      <div className="pag-card">
        <span className="pag-card-icon" aria-hidden="true"><FileSignature size={20} /></span>
        <div className="pag-card-copy">
          <span className="pag-card-kicker">Action needed</span>
          <strong>{updated ? 'The TriponX partner terms were updated' : 'Accept the TriponX partner terms'}</strong>
          <p>
            {updated
              ? `You accepted version ${state.lastAccepted.version}. Please read and accept version ${state.terms.version}.`
              : `Read the partner terms (version ${state.terms.version}) and accept them online. Your Relationship Manager sees when they are accepted.`}
          </p>
        </div>
        <button type="button" className="pag-btn" onClick={() => setOpen(true)}>Read and accept</button>
      </div>
      {open && <PartnerTermsDialog terms={state.terms} onClose={() => setOpen(false)} onAccept={accept} />}
    </>
  );
}
