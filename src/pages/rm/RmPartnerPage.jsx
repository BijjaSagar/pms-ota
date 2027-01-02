// RM03 Partner page of the manager (/rm/partners/:id): company (PAN / GSTIN / bank as last 4 only, no reveal),
// figures per property and month, payouts, tasks and notes, and assisted editing (ask the partner for a
// time-limited permission, at most 7 days). A partner of another manager answers "not found".
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Building2, ClipboardList, KeyRound, Mail, NotebookPen, Phone, ShieldCheck, ShieldAlert,
} from 'lucide-react';
import {
  askEditPermission, cancelEditPermission, dateTime, day, getMyPartner, inr, NOTE_KIND, num, PROPERTY_STATUS,
  SECTION_LABEL, TASK_STATE,
} from '../../lib/api/rmConsole.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { rmTestDeleteApi } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import './rmPartnerCompliance.css';
import { Bars, Empty, ErrorState, Field, Loading, Modal, Notice, PageHead, Pill, errorText, useRmData } from './rmUi.jsx';

const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
const PERMISSION_STATE = { REQUESTED: 'Waiting for partner', GRANTED: 'Allowed', DECLINED: 'Declined', CANCELLED: 'Taken back', EXPIRED: 'Ended' };

function AskPermission({ properties, onClose, onDone }) {
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? '');
  const [sections, setSections] = useState([]);
  const [days, setDays] = useState(3);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const toggle = (id) => setSections((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await askEditPermission(propertyId, { sections, days: Number(days), reason: reason.trim() });
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Ask for permission to edit"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="rm-btn is-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="rm-ask" className="rm-btn is-primary" disabled={busy || !sections.length || reason.trim().length < 10}>
            {busy ? 'Sending…' : 'Send to partner'}
          </button>
        </>
      )}
    >
      <form id="rm-ask" className="rm-form" onSubmit={submit}>
        <p className="rm-form-note">The partner gets the request in the Action Center and decides. You can edit only the sections they allow, for the days they allow.</p>
        {error && <Notice tone="bad">{errorText(error)}</Notice>}
        <Field label="Property">
          <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} required>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <fieldset className="rm-field">
          <legend className="rm-field-label">Sections</legend>
          <div className="rm-checks">
            {Object.entries(SECTION_LABEL).map(([id, label]) => (
              <label key={id} className={`rm-check ${sections.includes(id) ? 'is-on' : ''}`}>
                <input type="checkbox" checked={sections.includes(id)} onChange={() => toggle(id)} /> {label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="For how many days" hint="At most 7 days.">
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{d} day{d === 1 ? '' : 's'}</option>)}
          </select>
        </Field>
        <Field label="Why" count={`${reason.trim().length} / 500`} hint="10 to 500 characters. The partner reads this.">
          <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. I will add the room photos from my visit and fix the check-in time." />
        </Field>
      </form>
    </Modal>
  );
}

export default function RmPartnerPage() {
  const { partnerId } = useParams();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useRmData((signal) => getMyPartner(partnerId, { signal }), [partnerId]);
  const [figureProperty, setFigureProperty] = useState('all');
  const [metric, setMetric] = useState('bookings');
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState(null);

  const chart = useMemo(() => {
    if (!data) return [];
    const props = data.figures.properties.filter((p) => figureProperty === 'all' || p.propertyId === figureProperty);
    return data.figures.months.map((month, i) => {
      const rows = props.map((p) => p.months[i]);
      const value = metric === 'conversion'
        ? (() => { const v = rows.reduce((t, r) => t + r.visits, 0); const b = rows.reduce((t, r) => t + r.bookings, 0); return v ? Math.round((b / v) * 1000) / 10 : 0; })()
        : rows.reduce((t, r) => t + (r[metric] ?? 0), 0);
      return { label: monthLabel(month), value };
    });
  }, [data, figureProperty, metric]);

  const cancel = async (id) => {
    try {
      await cancelEditPermission(id);
      setNotice({ tone: 'ok', text: 'The request was taken back.' });
      reload();
    } catch (err) {
      setNotice({ tone: 'bad', text: errorText(err) });
    }
  };

  const fmt = metric === 'revenue' ? inr : metric === 'conversion' ? (v) => `${v}%` : num;
  const p = data?.partner;
  const c = data?.compliance;
  const editable = (data?.properties ?? []).filter((x) => x.status !== 'REJECTED');

  return (
    <RmShell title="Partner">
      <Link to="/rm/partners" className="rm-back"><ArrowLeft size={14} aria-hidden="true" /> My partners</Link>
      {!data && loading && <Loading />}
      {error && !data && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      {data && (
        <>
          <PageHead
            eyebrow="RM03 · Partner"
            title={p.company}
            actions={(
              <>
                <button type="button" className="rm-btn" onClick={() => navigate('/rm/notes', { state: { partnerId: p.id } })}><NotebookPen size={14} aria-hidden="true" /> Write a note</button>
                <button type="button" className="rm-btn is-primary" onClick={() => navigate('/rm/tasks', { state: { partnerId: p.id } })}><ClipboardList size={14} aria-hidden="true" /> Set a task</button>
              </>
            )}
          >
            Owner {p.owner} · with you since {day(p.assignedSince)} · partner since {day(p.memberSince)}
          </PageHead>
          {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}

          <div className="rm-grid">
            <section className="rm-card">
              <h3>Contact for the daily work</h3>
              <dl className="rm-kv">
                <div><dt>Owner</dt><dd>{p.owner}</dd></div>
                <div><dt><Mail size={12} aria-hidden="true" /> E-mail</dt><dd><a href={`mailto:${p.email}`}>{p.email}</a></dd></div>
                <div><dt><Phone size={12} aria-hidden="true" /> Mobile</dt><dd>{p.mobile ? <a href={`tel:${p.mobile}`}>{p.mobile}</a> : '—'}</dd></div>
                <div><dt>Account</dt><dd><Pill status={p.status}>{p.status === 'ACTIVE' ? 'Active' : 'Suspended'}</Pill></dd></div>
                <div><dt>Last sign-in</dt><dd>{p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never'}</dd></div>
              </dl>
            </section>
            <section className="rm-card">
              <h3>Verification</h3>
              <dl className="rm-kv">
                <div><dt>PAN</dt><dd>{c.panLast4 ? `•••• ${c.panLast4}` : 'Not given'}</dd></div>
                <div><dt>GSTIN</dt><dd>{c.hasGst ? (c.gstinLast4 ? `•••• ${c.gstinLast4}` : 'Not given') : 'Not registered'}</dd></div>
                <div><dt>Bank</dt><dd>{c.accountLast4 ? `${c.bankName ?? 'Account'} •••• ${c.accountLast4}` : 'Not given'}</dd></div>
                <div><dt>Bank check</dt><dd><Pill status={c.bankVerification}>{c.bankVerification.replace(/_/g, ' ').toLowerCase()}</Pill></dd></div>
                <div>
                  <dt>Agreement</dt>
                  <dd>
                    {c.agreement?.status === 'ACCEPTED' ? (
                      <><Pill status="VERIFIED">Accepted</Pill><small className="rm-agree-meta">Version {c.agreement.version} · {day(c.agreement.acceptedAt)}</small></>
                    ) : (
                      <><Pill status="REQUESTED">Pending</Pill><small className="rm-agree-meta">{c.agreement?.lastAccepted ? `Version ${c.agreement.lastAccepted.version} accepted; ${c.agreement.currentVersion} not yet` : `Version ${c.agreement?.currentVersion ?? ''} not accepted yet`}</small></>
                    )}
                  </dd>
                </div>
              </dl>
              {c.missing.length ? (
                <div className="rm-missing">
                  <p className="rm-muted rm-warn-text"><ShieldAlert size={13} aria-hidden="true" /> Missing ({c.missing.length})</p>
                  <ul>{c.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              ) : (
                <p className="rm-muted"><ShieldCheck size={13} aria-hidden="true" /> Nothing missing. Full numbers are never shown to managers.</p>
              )}
            </section>
          </div>

          <section className="rm-card is-flush">
            <div className="rm-card-head"><h3><Building2 size={15} aria-hidden="true" /> Properties</h3></div>
            {data.properties.length === 0 ? <Empty title="No properties yet" /> : (
              <div className="rm-table-wrap">
                <table className="rm-table">
                  <thead><tr><th>Property</th><th>Status</th><th className="num">Content score</th><th className="num">Review score</th><th className="num">Bookings 30 days</th><th>Rooms loaded until</th><th aria-label="Open" /></tr></thead>
                  <tbody>
                    {data.properties.map((x) => (
                      <tr key={x.id}>
                        <td data-label="Property"><strong>{x.name}</strong><small>{[x.type, x.city, x.reference].filter(Boolean).join(' · ')}</small></td>
                        <td data-label="Status"><Pill status={x.status}>{PROPERTY_STATUS[x.status] ?? x.status}</Pill></td>
                        <td data-label="Content score" className="num"><span className={x.score < 70 ? 'rm-bad-text' : ''}>{Math.round(x.score)}</span></td>
                        <td data-label="Review score" className="num">{x.reviewAvg === null ? '—' : `${x.reviewAvg} / 5`}</td>
                        <td data-label="Bookings 30 days" className="num">{x.bookings30}</td>
                        <td data-label="Rooms loaded until">{x.status !== 'LIVE' ? '—' : x.roomsLoadedOpen ? 'A year or more' : x.roomsLoadedUntil ? day(x.roomsLoadedUntil) : <span className="rm-bad-text">No rooms</span>}</td>
                        <td className="rm-row-action">
                          <Link className="rm-btn is-small" to={`/rm/properties/${x.id}`}>View</Link>
                          <TestDeleteButton api={rmTestDeleteApi} path={`properties/${x.id}`} property={x.id} what="this hotel" onDeleted={() => { setNotice({ tone: 'ok', text: 'The hotel was deleted.' }); reload(); }} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rm-card">
            <div className="rm-card-head is-wrap">
              <h3>Figures per month</h3>
              <div className="rm-inline-filters">
                <select value={figureProperty} onChange={(e) => setFigureProperty(e.target.value)} aria-label="Property">
                  <option value="all">All properties</option>
                  {data.figures.properties.map((x) => <option key={x.propertyId} value={x.propertyId}>{x.name}</option>)}
                </select>
                <div className="rm-seg" role="group" aria-label="Figure">
                  {[['bookings', 'Bookings'], ['revenue', 'Revenue'], ['cancellations', 'Cancellations'], ['conversion', 'Conversion']].map(([id, label]) => (
                    <button key={id} type="button" className={metric === id ? 'is-on' : ''} onClick={() => setMetric(id)}>{label}</button>
                  ))}
                </div>
              </div>
            </div>
            {data.figures.properties.length === 0 ? <Empty title="No figures yet">Figures start once a property is submitted.</Empty> : <Bars items={chart} format={fmt} />}
            {metric === 'conversion' && <p className="rm-muted">Conversion = bookings ÷ visits of the hotel page in the month.</p>}
          </section>

          <section className="rm-card is-flush">
            <div className="rm-card-head is-wrap">
              <h3>Payouts</h3>
              {data.payouts.onHold.bookings > 0 && (
                <span className="rm-pill is-warn">{data.payouts.onHold.bookings} booking{data.payouts.onHold.bookings === 1 ? '' : 's'} on hold · {inr(data.payouts.onHold.amount)}</span>
              )}
            </div>
            {data.payouts.holds?.length > 0 && (
              <div className="rm-holds">
                <h4>Payouts on hold{data.payouts.onHold.bookings > data.payouts.holds.length ? ` (newest ${data.payouts.holds.length} of ${data.payouts.onHold.bookings})` : ''}</h4>
                <div className="rm-table-wrap">
                  <table className="rm-table">
                    <thead><tr><th>Booking</th><th>Property</th><th className="num">Amount</th><th>Held since</th><th>Reason of the hold</th></tr></thead>
                    <tbody>
                      {data.payouts.holds.map((h) => (
                        <tr key={h.id}>
                          <td data-label="Booking"><strong>{h.bookingReference}</strong></td>
                          <td data-label="Property">{h.property.name}</td>
                          <td data-label="Amount" className="num">{inr(h.amount)}</td>
                          <td data-label="Held since">{h.heldAt ? dateTime(h.heldAt) : '—'}</td>
                          <td data-label="Reason of the hold"><span className={h.reasonRecorded ? '' : 'rm-muted-text'}>{h.reason}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {data.payouts.items.length === 0 ? <Empty title="No payouts yet">{data.payouts.holds?.length ? 'Held bookings are paid out once the hold ends.' : undefined}</Empty> : (
              <div className="rm-table-wrap">
                <table className="rm-table">
                  <thead><tr><th>Payout</th><th>Paid on</th><th className="num">Amount</th><th>State</th><th>Reason / note</th></tr></thead>
                  <tbody>
                    {data.payouts.items.map((x) => (
                      <tr key={x.id}>
                        <td data-label="Payout">{x.reference}</td>
                        <td data-label="Paid on">{day(x.paidAt)}</td>
                        <td data-label="Amount" className="num">{inr(x.amount)}</td>
                        <td data-label="State"><Pill status={x.status}>{x.status.toLowerCase()}</Pill></td>
                        <td data-label="Reason / note">{x.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="rm-grid">
            <section className="rm-card is-flush">
              <div className="rm-card-head">
                <h3>Tasks</h3>
                <Link className="rm-link" to="/rm/tasks" state={{ partnerId: p.id }}>Set a task</Link>
              </div>
              {data.tasks.length === 0 ? <Empty title="No tasks yet" /> : (
                <div className="rm-table-wrap">
                  <table className="rm-table">
                    <thead><tr><th>Task</th><th>Property</th><th>Due</th><th>State</th><th>Done by</th></tr></thead>
                    <tbody>
                      {data.tasks.map((t) => (
                        <tr key={t.id}>
                          <td data-label="Task">{t.title}</td>
                          <td data-label="Property">{t.property?.name ?? '—'}</td>
                          <td data-label="Due">{day(t.due)}</td>
                          <td data-label="State"><Pill status={t.state}>{TASK_STATE[t.state]}</Pill></td>
                          <td data-label="Done by">{t.doneBy ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="rm-card is-flush">
              <div className="rm-card-head">
                <h3>Notes</h3>
                <Link className="rm-link" to="/rm/notes" state={{ partnerId: p.id }}>Write a note</Link>
              </div>
              {data.notes.length === 0 ? <Empty title="No notes yet">Notes stay with the partner if the manager changes.</Empty> : (
                <ul className="rm-note-list">
                  {data.notes.slice(0, 8).map((n) => (
                    <li key={n.id}>
                      <div className="rm-note-meta"><Pill status="OPEN">{NOTE_KIND[n.kind]}</Pill> <span>{dateTime(n.date)}</span> <span>by {n.by}</span></div>
                      <p>{n.text}</p>
                      <small>Spoke with {n.spokenWith}{n.property ? ` · ${n.property.name}` : ''}{n.nextContactOn ? ` · next contact ${day(n.nextContactOn)}` : ''}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rm-card">
            <div className="rm-card-head is-wrap">
              <h3><KeyRound size={15} aria-hidden="true" /> Assisted editing</h3>
              <button type="button" className="rm-btn" onClick={() => setAsking(true)} disabled={!editable.length}>Ask for permission</button>
            </div>
            <p className="rm-muted">You never change content, prices or rooms without a time-limited permission of the partner (at most 7 days).</p>
            {data.permissions.length === 0 ? <p className="rm-muted-text rm-top-gap">No requests yet.</p> : (
              <ul className="rm-permissions">
                {data.permissions.map((x) => (
                  <li key={x.id}>
                    <div>
                      <strong>{x.property.name}</strong>
                      <span>{x.sections.map((s) => SECTION_LABEL[s] ?? s).join(', ')}</span>
                      <small>
                        {x.status === 'GRANTED' ? `Allowed until ${dateTime(x.validUntil)}` : `${x.days} day${x.days === 1 ? '' : 's'} asked ${day(x.requestedAt)} by ${x.requestedBy}`}
                      </small>
                    </div>
                    <Pill status={x.status}>{PERMISSION_STATE[x.status] ?? x.status}</Pill>
                    {x.status === 'REQUESTED' && <button type="button" className="rm-btn is-ghost is-small" onClick={() => cancel(x.id)}>Take back</button>}
                    <TestDeleteButton api={rmTestDeleteApi} path={`permissions/${x.id}`} what="this permission request" onDeleted={() => { setNotice({ tone: 'ok', text: 'Permission request deleted.' }); reload(); }} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {asking && (
            <AskPermission
              properties={editable}
              onClose={() => setAsking(false)}
              onDone={() => { setAsking(false); setNotice({ tone: 'ok', text: 'Sent. The partner sees the request in the Action Center.' }); reload(); }}
            />
          )}
        </>
      )}
    </RmShell>
  );
}
