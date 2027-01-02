// RM06 Alerts of the manager (/rm/alerts): what needs a call. Worked out from live data each time the page
// opens (no rooms in the next 30 days, price above the comparison, content score under 70, unanswered
// reviews, more cancellations, no booking in 30 days). Make a task (fills RM07) or mark as done (note needed).
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ClipboardList, RotateCcw } from 'lucide-react';
import { ALERT_STATE, day, listAlerts, markAlertDone, reopenAlert } from '../../lib/api/rmConsole.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { rmTestDeleteApi } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import { Empty, ErrorState, Field, Loading, Modal, Notice, PageHead, Pill, errorText, useRmData } from './rmUi.jsx';

function DoneDialog({ alert, onClose, onDone }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await markAlertDone(alert.id, note.trim());
      onDone();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Mark as done"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="rm-btn is-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="rm-alert-done" className="rm-btn is-primary" disabled={busy || note.trim().length < 5}>{busy ? 'Saving…' : 'Mark as done'}</button>
        </>
      )}
    >
      <form id="rm-alert-done" className="rm-form" onSubmit={submit}>
        <p className="rm-form-note"><strong>{alert.label}</strong> · {alert.property.name} · {alert.figure}</p>
        {error && <Notice tone="bad">{errorText(error)}</Notice>}
        <Field label="What was done" count={`${note.trim().length} / 500`} hint="5 to 500 characters.">
          <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called the owner; rooms for February are loaded now." autoFocus />
        </Field>
      </form>
    </Modal>
  );
}

export default function RmAlertsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = params.get('kind') ?? '';
  const state = params.get('state') ?? 'OPEN';
  const { data, error, loading, reload } = useRmData(
    (signal) => listAlerts({ kind, state: state === 'ALL' ? '' : state }, { signal }),
    [kind, state],
  );
  const [closing, setClosing] = useState(null);
  const [notice, setNotice] = useState(null);

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const makeTask = (a) => navigate('/rm/tasks', {
    state: {
      partnerId: a.partner.id,
      propertyId: a.property.id,
      alertId: a.id,
      link: a.taskLink,
      title: a.label.slice(0, 80),
      body: `${a.label}: ${a.figure}. Please look at this and update it in the Partner Hub.`,
    },
  });
  const reopen = async (a) => {
    try {
      await reopenAlert(a.id);
      setNotice({ tone: 'ok', text: 'The alert is open again.' });
      reload();
    } catch (err) {
      setNotice({ tone: 'bad', text: errorText(err) });
    }
  };

  return (
    <RmShell title="Alerts">
      <PageHead eyebrow="RM06 · Alerts" title="What needs a call">
        Checked from live data each time you open this page.
      </PageHead>
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}

      {data && (
        <div className="rm-chips" role="group" aria-label="Kind">
          <button type="button" className={!kind ? 'is-on' : ''} onClick={() => set('kind', '')}>All kinds</button>
          {data.kinds.map((k) => (
            <button key={k.id} type="button" className={kind === k.id ? 'is-on' : ''} onClick={() => set('kind', k.id)}>
              {k.label} {data.byKind[k.id] > 0 && <small>{data.byKind[k.id]}</small>}
            </button>
          ))}
        </div>
      )}
      <div className="rm-tabs" role="tablist" aria-label="State">
        {[['OPEN', 'Open'], ['IN_WORK', 'In work'], ['DONE', 'Done'], ['ALL', 'All']].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={state === id} className={state === id ? 'is-on' : ''} onClick={() => set('state', id === 'OPEN' ? '' : id)}>
            {label} {data && id !== 'ALL' && <small>{data.counts[id]}</small>}
          </button>
        ))}
      </div>

      {!data && loading && <Loading label="Checking your properties…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <section className="rm-card is-flush">
          {data.items.length === 0 ? (
            <Empty title={state === 'DONE' ? 'Nothing marked done yet' : 'Nothing needs a call'}>
              {state === 'OPEN' || !state ? 'All your live properties look fine right now.' : 'Try another state or kind.'}
            </Empty>
          ) : (
            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead><tr><th>Property</th><th>Alert</th><th>Since</th><th>Figure</th><th>State</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {data.items.map((a) => (
                    <tr key={a.id}>
                      <td data-label="Property"><Link to={`/rm/properties/${a.property.id}`}><strong>{a.property.name}</strong></Link><small>{a.partner.name}{a.property.city ? ` · ${a.property.city}` : ''}</small></td>
                      <td data-label="Alert">{a.label}</td>
                      <td data-label="Since">{day(a.since)}</td>
                      <td data-label="Figure">{a.figure}</td>
                      <td data-label="State">
                        <Pill status={a.state}>{ALERT_STATE[a.state]}</Pill>
                        {a.state === 'DONE' && a.doneNote && <small title={a.doneNote}>{a.doneNote}</small>}
                      </td>
                      <td className="rm-row-action">
                        {a.state !== 'DONE' ? (
                          <>
                            <button type="button" className="rm-btn is-small" onClick={() => makeTask(a)}><ClipboardList size={13} aria-hidden="true" /> Make a task</button>
                            <button type="button" className="rm-btn is-ghost is-small" onClick={() => setClosing(a)}><CheckCircle2 size={13} aria-hidden="true" /> Done</button>
                          </>
                        ) : (
                          <button type="button" className="rm-btn is-ghost is-small" onClick={() => reopen(a)}><RotateCcw size={13} aria-hidden="true" /> Open again</button>
                        )}
                        <TestDeleteButton api={rmTestDeleteApi} path={`alerts/${a.id}`} what="this alert" onDeleted={() => { setNotice({ tone: 'ok', text: 'Alert deleted. It comes back if the problem is still there at the next check.' }); reload(); }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {closing && (
        <DoneDialog
          alert={closing}
          onClose={() => setClosing(null)}
          onDone={() => { setClosing(null); setNotice({ tone: 'ok', text: 'Marked as done.' }); reload(); }}
        />
      )}
    </RmShell>
  );
}
