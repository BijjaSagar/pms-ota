// RM08 Notes on calls and visits (/rm/notes): the manager's own record; the partner never sees it and it
// stays with the partner when the manager changes. Partner (property optional), kind (call, visit, e-mail,
// other), date and time (not in the future), spoken with, text 5-2,000, next contact (makes a reminder).
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BellRing, Check, Plus } from 'lucide-react';
import { createNote, dateTime, day, getChoices, listNotes, NOTE_KIND, reminderDone, todayIst } from '../../lib/api/rmConsole.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { rmTestDeleteApi } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import { Empty, ErrorState, Field, Loading, Modal, Notice, PageHead, Pill, errorText, useRmData } from './rmUi.jsx';

/** "YYYY-MM-DDTHH:mm" in the browser's time for <input type="datetime-local">. */
const localNow = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

function NoteForm({ choices, partnerId: presetPartner, onClose, onSaved }) {
  const [form, setForm] = useState({
    partnerId: presetPartner ?? choices.partners[0]?.id ?? '',
    propertyId: '',
    kind: 'CALL',
    contactedAt: localNow(),
    spokenWith: '',
    text: '',
    nextContactOn: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const partner = choices.partners.find((p) => p.id === form.partnerId);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const future = form.contactedAt && new Date(form.contactedAt).getTime() > Date.now() + 60_000;
  const valid = form.partnerId && form.contactedAt && !future && form.spokenWith.trim().length >= 2 && form.text.trim().length >= 5;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createNote({
        partnerId: form.partnerId,
        ...(form.propertyId ? { propertyId: form.propertyId } : {}),
        kind: form.kind,
        contactedAt: new Date(form.contactedAt).toISOString(),
        spokenWith: form.spokenWith.trim(),
        text: form.text.trim(),
        ...(form.nextContactOn ? { nextContactOn: form.nextContactOn } : {}),
      });
      onSaved();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Note on a call or visit"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="rm-btn is-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="rm-note" className="rm-btn is-primary" disabled={busy || !valid}>{busy ? 'Saving…' : 'Save note'}</button>
        </>
      )}
    >
      <form id="rm-note" className="rm-form" onSubmit={submit}>
        <p className="rm-form-note">Only managers read notes. The partner never sees them.</p>
        {error && <Notice tone="bad">{errorText(error)}</Notice>}
        <div className="rm-form-row">
          <Field label="Partner">
            <select value={form.partnerId} onChange={(e) => setForm((f) => ({ ...f, partnerId: e.target.value, propertyId: '' }))} required>
              {choices.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Property" hint="Can be left out.">
            <select value={form.propertyId} onChange={set('propertyId')}>
              <option value="">Whole partner</option>
              {(partner?.properties ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
        <fieldset className="rm-field">
          <legend className="rm-field-label">Kind</legend>
          <div className="rm-checks">
            {Object.entries(NOTE_KIND).map(([id, label]) => (
              <label key={id} className={`rm-check ${form.kind === id ? 'is-on' : ''}`}>
                <input type="radio" name="kind" value={id} checked={form.kind === id} onChange={set('kind')} /> {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="rm-form-row">
          <Field label="Date and time" error={future ? 'Not in the future.' : error?.fieldErrors?.contactedAt}>
            <input type="datetime-local" value={form.contactedAt} max={localNow()} onChange={set('contactedAt')} required />
          </Field>
          <Field label="Spoken with" error={error?.fieldErrors?.spokenWith}>
            <input value={form.spokenWith} maxLength={120} onChange={set('spokenWith')} placeholder="e.g. Owner, front office manager" required />
          </Field>
        </div>
        <Field label="Note" count={`${form.text.trim().length} / 2000`} hint="5 to 2,000 characters." error={error?.fieldErrors?.text}>
          <textarea rows={5} maxLength={2000} value={form.text} onChange={set('text')} required />
        </Field>
        <Field label="Next contact" hint="Optional. Makes a reminder for you.">
          <input type="date" value={form.nextContactOn} min={todayIst()} onChange={set('nextContactOn')} />
        </Field>
      </form>
    </Modal>
  );
}

export default function RmNotesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const presetPartner = location.state?.partnerId ?? null;
  const [partnerFilter, setPartnerFilter] = useState(presetPartner ?? '');
  const [kind, setKind] = useState('');
  const [creating, setCreating] = useState(Boolean(presetPartner));
  const [notice, setNotice] = useState(null);
  const choices = useRmData((signal) => getChoices({ signal }));
  const { data, error, loading, reload } = useRmData(
    (signal) => listNotes({ partnerId: partnerFilter, kind }, { signal }),
    [partnerFilter, kind],
  );
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);
  const noPartners = choices.data && choices.data.partners.length === 0;

  const tick = async (id) => {
    try {
      await reminderDone(id);
      setNotice({ tone: 'ok', text: 'Reminder ticked off.' });
      reload();
    } catch (err) {
      setNotice({ tone: 'bad', text: errorText(err) });
    }
  };

  return (
    <RmShell title="Notes on calls & visits">
      <PageHead
        eyebrow="RM08 · Notes on calls and visits"
        title="Notes on calls & visits"
        actions={<button type="button" className="rm-btn is-primary" disabled={!choices.data || noPartners} onClick={() => setCreating(true)}><Plus size={14} aria-hidden="true" /> New note</button>}
      >
        Your own record. It stays with the partner when the manager changes.
      </PageHead>
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}

      {data?.reminders.length > 0 && (
        <section className="rm-card">
          <h3><BellRing size={15} aria-hidden="true" /> Reminders</h3>
          <ul className="rm-reminders">
            {data.reminders.map((r) => (
              <li key={r.id} className={r.overdue ? 'is-overdue' : r.dueToday ? 'is-today' : ''}>
                <span className="rm-reminder-day">{r.overdue ? 'Overdue · ' : r.dueToday ? 'Today · ' : ''}{day(r.nextContactOn, false)}</span>
                <Link to={`/rm/partners/${r.partner.id}`}>{r.partner.name}</Link>
                <span className="rm-muted-text">{NOTE_KIND[r.kind]} with {r.spokenWith}</span>
                <button type="button" className="rm-btn is-ghost is-small" onClick={() => tick(r.id)}><Check size={13} aria-hidden="true" /> Done</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rm-toolbar">
        <select value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)} aria-label="Partner">
          <option value="">All partners</option>
          {(choices.data?.partners ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind">
          <option value="">All kinds</option>
          {Object.entries(NOTE_KIND).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </section>

      {!data && loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <section className="rm-card is-flush">
          {data.items.length === 0 ? (
            <Empty title="No notes yet">{noPartners ? 'Notes need a partner assigned to you.' : 'Write down each call and visit so the next manager knows the story.'}</Empty>
          ) : (
            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead><tr><th>Note</th><th>Kind</th><th>Date</th><th>By</th><th aria-label="Delete" /></tr></thead>
                <tbody>
                  {data.items.map((n) => (
                    <tr key={n.id}>
                      <td data-label="Note" className="rm-note-cell">
                        <strong><Link to={`/rm/partners/${n.partner.id}`}>{n.partner.name}</Link>{n.property ? ` · ${n.property.name}` : ''}</strong>
                        <p>{n.text}</p>
                        <small>Spoke with {n.spokenWith}{n.nextContactOn ? ` · next contact ${day(n.nextContactOn)}${n.reminderDone ? ' (done)' : ''}` : ''}</small>
                      </td>
                      <td data-label="Kind"><Pill status="OPEN">{NOTE_KIND[n.kind]}</Pill></td>
                      <td data-label="Date">{dateTime(n.date)}</td>
                      <td data-label="By">{n.by}</td>
                      <td className="rm-row-action"><TestDeleteButton api={rmTestDeleteApi} path={`notes/${n.id}`} what="this note" onDeleted={() => { setNotice({ tone: 'ok', text: 'Note deleted.' }); reload(); }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {creating && choices.data && !noPartners && (
        <NoteForm
          choices={choices.data}
          partnerId={presetPartner}
          onClose={() => setCreating(false)}
          onSaved={() => { setCreating(false); setNotice({ tone: 'ok', text: 'Note saved.' }); reload(); }}
        />
      )}
    </RmShell>
  );
}
