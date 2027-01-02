// RM05 (owner side): /list-property/invite/:token. A Relationship Manager registered the owner; the owner
// opens the e-mailed link, checks the details and sets a password. Only then the account works, with a
// first draft property (company, city, type) and the manager as the named contact. The owner also accepts the
// TriponX partner terms (versioned, read in a dialog); the acceptance is stored with the account.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Eye, EyeOff, Loader2, MailWarning } from 'lucide-react';
import { publicApi } from '../lib/api/client.js';
import { PartnerTopBar } from '../components/partner/PartnerTopBar.jsx';
import { PARTNER_PATHS } from '../components/partner/paths.js';
import { PartnerTermsDialog } from '../components/partner/PartnerTermsDialog.jsx';
import '../styles/account.css';
import '../styles/partner.css';
import '../styles/partner-invite.css';

const RULES = [
  ['8 to 15 characters', (p) => p.length >= 8 && p.length <= 15],
  ['A letter', (p) => /[A-Za-z]/.test(p)],
  ['A number', (p) => /\d/.test(p)],
  ['A special character', (p) => /[^A-Za-z0-9\s]/.test(p)],
  ['No spaces', (p) => p.length > 0 && !/\s/.test(p)],
];

export default function PartnerInvitePage() {
  const { token } = useParams();
  const [invite, setInvite] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [termsOk, setTermsOk] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Set up your Partner Hub account — TriponX';
    return () => { document.title = prev; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    publicApi.get(`/partner/invite/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(setInvite)
      .catch((err) => { if (err?.name !== 'AbortError') setLoadError(err); });
    return () => controller.abort();
  }, [token]);

  const okRules = RULES.every(([, test]) => test(password));
  const matches = password && password === confirm;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setDone(await publicApi.post(`/partner/invite/${encodeURIComponent(token)}`, {
        password, confirmPassword: confirm, termsVersion: invite.terms.version, acceptTerms: termsOk,
      }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lp-shell">
      <PartnerTopBar />
      <main className="pi-wrap">
        <section className="pi-card" aria-live="polite">
          {!invite && !loadError && <p className="pi-loading"><Loader2 size={18} className="pi-spin" aria-hidden="true" /> Opening your invitation…</p>}

          {loadError && (
            <div className="pi-state">
              <span className="pi-icon is-bad" aria-hidden="true"><MailWarning size={22} /></span>
              <h1>This link can't be used</h1>
              <p>{loadError.message || 'The link is not valid.'}</p>
              <Link className="btn btn-primary" to={PARTNER_PATHS.landing}>Go to the Partner Hub</Link>
            </div>
          )}

          {done && (
            <div className="pi-state">
              <span className="pi-icon" aria-hidden="true"><CheckCircle2 size={22} /></span>
              <h1>Your account is ready</h1>
              <p>Sign in with <strong>{done.email}</strong> and the password you just set. Your first property is waiting as a draft.</p>
              <Link className="btn btn-primary" to={PARTNER_PATHS.landing}>Sign in</Link>
            </div>
          )}

          {invite && !done && (
            <>
              <span className="pi-kicker">TriponX Partner Hub</span>
              <h1>Welcome, {invite.fullName.split(' ')[0]}</h1>
              <p className="pi-lead">
                {invite.invitedBy ? `${invite.invitedBy}, your Relationship Manager at TriponX,` : 'Your Relationship Manager at TriponX'} started an account for <strong>{invite.company}</strong> ({invite.city}). Set a password to start.
              </p>
              <dl className="pi-facts">
                <div><dt>E-mail</dt><dd>{invite.email}</dd></div>
                <div><dt>Property</dt><dd>{invite.company}</dd></div>
              </dl>
              <form className="pi-form" onSubmit={submit}>
                {error && <p className="pi-error" role="alert">{error.fieldErrors?.password || error.fieldErrors?.confirmPassword || error.fieldErrors?.acceptTerms || error.message}</p>}
                <label className="pi-field">
                  <span>New password</span>
                  <div className="pi-pass">
                    <input type={show ? 'text' : 'password'} value={password} maxLength={15} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} required />
                    <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  </div>
                </label>
                <ul className="pi-rules">
                  {RULES.map(([label, test]) => (
                    <li key={label} className={test(password) ? 'is-ok' : ''}><Check size={12} aria-hidden="true" /> {label}</li>
                  ))}
                </ul>
                <label className="pi-field">
                  <span>Confirm password</span>
                  <input type={show ? 'text' : 'password'} value={confirm} maxLength={15} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} required />
                  {confirm && !matches && <small className="pi-bad">The passwords do not match.</small>}
                </label>
                <label className={`pi-terms ${termsOk ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={termsOk} onChange={(e) => setTermsOk(e.target.checked)} required />
                  <span>
                    I have read and accept the{' '}
                    <button type="button" className="pi-terms-link" onClick={() => setReading(true)}>TriponX partner terms</button>
                    {invite.terms ? ` (version ${invite.terms.version})` : ''}.
                  </span>
                </label>
                <button type="submit" className="btn btn-primary pi-submit" disabled={busy || !okRules || !matches || !termsOk}>
                  {busy ? 'Setting up…' : 'Set password and start'}
                </button>
                <p className="pi-small">Your details are handled as in the TriponX privacy policy.</p>
              </form>
            </>
          )}
        </section>
      </main>
      {reading && <PartnerTermsDialog onClose={() => setReading(false)} />}
    </div>
  );
}
