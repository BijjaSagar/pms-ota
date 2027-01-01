// RM05 Register a partner (/rm/onboarding): starts an account on the owner's behalf and follows it.
// Owner's full name (2-100), e-mail (not used by another partner), Indian mobile, company, city and property
// type (for the draft of the first property). The owner confirms by e-mail and sets the password; the
// account does not work before that. Progress: invited, confirmed, agreement (partner terms accepted), draft,
// under review, live.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, RotateCw, Send, XCircle } from 'lucide-react';
import { cancelInvite, day, getPropertyTypes, listOnboarding, registerPartner, resendInvite } from '../../lib/api/rmConsole.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { rmTestDeleteApi } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import { Empty, ErrorState, Field, Loading, Modal, Notice, PageHead, Pill, errorText, useRmData } from './rmUi.jsx';

const STEPS = ['INVITED', 'CONFIRMED', 'AGREEMENT', 'DRAFT', 'UNDER_REVIEW', 'LIVE'];
const STEP_LABEL = { INVITED: 'Invited', CONFIRMED: 'Confirmed', AGREEMENT: 'Agreement', DRAFT: 'Draft', UNDER_REVIEW: 'Under review', LIVE: 'Live', EXPIRED: 'Link expired' };
const EMPTY = { fullName: '', email: '', mobile: '', company: '', city: '', propertyType: '' };

function Steps({ step }) {
  const at = STEPS.indexOf(step === 'EXPIRED' ? 'INVITED' : step);
  return (
    <ol className="rm-steps" aria-label={`Step: ${STEP_LABEL[step]}`}>
      {STEPS.map((s, i) => <li key={s} className={i < at ? 'is-done' : i === at ? (step === 'EXPIRED' ? 'is-bad' : 'is-now') : ''} title={STEP_LABEL[s]} />)}
    </ol>
  );
}

export default function RmOnboardingPage() {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const types = useRmData((signal) => getPropertyTypes({ signal }));
  const { data, error: listError, loading, reload } = useRmData((signal) => listOnboarding({ signal }));

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const mobile = form.mobile.replace(/\D/g, '');
  const valid = form.fullName.trim().length >= 2 && /\S+@\S+\.\S+/.test(form.email) && /^[6-9]\d{9}$/.test(mobile)
    && form.company.trim().length >= 2 && form.city.trim().length >= 2 && form.propertyType;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await registerPartner({ ...form, mobile, email: form.email.trim().toLowerCase() });
      setForm(EMPTY);
      setNotice({ tone: 'ok', text: `Invitation sent to ${res.email}. The link works for ${res.expiresInDays} days; the account starts once the owner sets a password.` });
      reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const act = async () => {
    const { kind, row } = confirm;
    try {
      if (kind === 'resend') await resendInvite(row.id);
      else await cancelInvite(row.id);
      setConfirm(null);
      setNotice({ tone: 'ok', text: kind === 'resend' ? `A new link was sent to ${row.email}. The old link no longer works.` : 'The invitation was cancelled.' });
      reload();
    } catch (err) {
      setConfirm((c) => ({ ...c, error: err }));
    }
  };

  return (
    <RmShell title="Register a partner">
      <PageHead eyebrow="RM05 · Register a partner" title="Register a partner">
        Start an account on the owner's behalf. The owner confirms by e-mail and sets the password; nothing works before that.
      </PageHead>
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}

      <section className="rm-card">
        <h3>New partner</h3>
        <form className="rm-form" onSubmit={submit} noValidate>
          {error && <Notice tone="bad">{errorText(error)}</Notice>}
          <div className="rm-form-row">
            <Field label="Owner's full name" error={error?.fieldErrors?.fullName} hint="2 to 100 characters.">
              <input value={form.fullName} maxLength={100} onChange={set('fullName')} autoComplete="off" required />
            </Field>
            <Field label="E-mail" error={error?.fieldErrors?.email} hint="The owner confirms here; not used by another partner.">
              <input type="email" value={form.email} maxLength={255} onChange={set('email')} autoComplete="off" required />
            </Field>
          </div>
          <div className="rm-form-row">
            <Field label="Mobile" error={error?.fieldErrors?.mobile} hint="10-digit Indian mobile number.">
              <div className="rm-prefix"><span>+91</span><input inputMode="numeric" value={form.mobile} maxLength={14} onChange={set('mobile')} placeholder="98765 43210" required /></div>
            </Field>
            <Field label="Company or property name" error={error?.fieldErrors?.company}>
              <input value={form.company} maxLength={120} onChange={set('company')} required />
            </Field>
          </div>
          <div className="rm-form-row">
            <Field label="City" error={error?.fieldErrors?.city}>
              <input value={form.city} maxLength={80} onChange={set('city')} required />
            </Field>
            <Field label="Property type" error={error?.fieldErrors?.propertyType} hint="For the draft of the first property.">
              <select value={form.propertyType} onChange={set('propertyType')} required>
                <option value="">Choose…</option>
                {(types.data?.categories ?? []).map((c) => (
                  <optgroup key={c.code} label={c.label}>
                    {c.types.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
          </div>
          <div className="rm-form-actions">
            <button type="submit" className="rm-btn is-primary" disabled={busy || !valid}><Send size={14} aria-hidden="true" /> {busy ? 'Registering…' : 'Register'}</button>
          </div>
        </form>
      </section>

      <section className="rm-card is-flush">
        <div className="rm-card-head"><h3><MailCheck size={15} aria-hidden="true" /> Progress</h3></div>
        {!data && loading && <Loading />}
        {listError && <ErrorState error={listError} onRetry={reload} />}
        {data && (data.items.length === 0 ? (
          <Empty title="Nobody registered yet">Partners you register appear here with their progress.</Empty>
        ) : (
          <div className="rm-table-wrap">
            <table className="rm-table">
              <thead><tr><th>Partner</th><th>Step</th><th>Since</th><th>Next action</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Partner">
                      {r.partnerId ? <Link to={`/rm/partners/${r.partnerId}`}><strong>{r.company}</strong></Link> : <strong>{r.company}</strong>}
                      <small>{r.owner} · {r.email} · {r.city}</small>
                    </td>
                    <td data-label="Step"><Pill status={r.step === 'CONFIRMED' || r.step === 'AGREEMENT' ? 'CONFIRMED_STEP' : r.step}>{STEP_LABEL[r.step]}</Pill><Steps step={r.step} /></td>
                    <td data-label="Since">{day(r.since)}</td>
                    <td data-label="Next action">{r.nextAction}{r.expiresAt && r.step === 'INVITED' && <small>Link works until {day(r.expiresAt)}</small>}{r.agreement && <small>Partner terms {r.agreement.version} accepted {day(r.agreement.acceptedAt)}</small>}</td>
                    <td className="rm-row-action">
                      {(r.step === 'INVITED' || r.step === 'EXPIRED') && (
                        <>
                          <button type="button" className="rm-btn is-small" onClick={() => setConfirm({ kind: 'resend', row: r })}><RotateCw size={13} aria-hidden="true" /> New link</button>
                          <button type="button" className="rm-btn is-ghost is-small" onClick={() => setConfirm({ kind: 'cancel', row: r })}><XCircle size={13} aria-hidden="true" /> Cancel</button>
                        </>
                      )}
                      <TestDeleteButton api={rmTestDeleteApi} path={`invites/${r.id}`} what="this invitation" onDeleted={() => { setNotice({ tone: 'ok', text: 'Invitation deleted. The partner account (if confirmed) stays.' }); reload(); }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {confirm && (
        <Modal
          title={confirm.kind === 'resend' ? 'Send a new link?' : 'Cancel the invitation?'}
          onClose={() => setConfirm(null)}
          footer={(
            <>
              <button type="button" className="rm-btn is-ghost" onClick={() => setConfirm(null)}>Back</button>
              <button type="button" className={`rm-btn ${confirm.kind === 'cancel' ? 'is-danger' : 'is-primary'}`} onClick={act}>
                {confirm.kind === 'resend' ? 'Send new link' : 'Cancel invitation'}
              </button>
            </>
          )}
        >
          {confirm.error && <Notice tone="bad">{errorText(confirm.error)}</Notice>}
          <p className="rm-form-note">
            {confirm.kind === 'resend'
              ? `${confirm.row.email} gets a new link for 7 days. The old link stops working.`
              : `The link for ${confirm.row.email} stops working. You can register the owner again later.`}
          </p>
        </Modal>
      )}
    </RmShell>
  );
}
