// Super Admin > Relationship Managers > Targets (RM09). The Super Admin sets, per RM and month, how many new live
// hotels and bookings and how much revenue (INR) the manager should reach. Any figure may be empty (no target);
// at least one is needed. Months: current month -12 .. +12. The history shows what was reached against each target.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, History, Target, X } from 'lucide-react';
import { getRmTargets, setRmTarget } from '../../lib/api/superAdminManagement.js';
import { errorText, isAbort } from './superAdminCommon.jsx';
import './rmTargets.css';

const MAX_COUNT = 100_000;
const MAX_REVENUE = 10_000_000_000;

const FIELDS = [
  { key: 'newLiveHotels', label: 'New live hotels', hint: 'Hotels that go live for the first time in the month.', step: '1', max: MAX_COUNT },
  { key: 'bookings', label: 'Bookings', hint: 'Bookings made in the month (not cancelled, payment not pending).', step: '1', max: MAX_COUNT },
  { key: 'revenue', label: 'Revenue (₹)', hint: 'Amount of those bookings, in rupees.', step: '0.01', max: MAX_REVENUE },
];

/** "2027-01" -> "January 2027" */
export const monthLabel = (key) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function monthsFrom(min, max) {
  const out = [];
  if (!min || !max) return out;
  let [y, m] = min.split('-').map(Number);
  const [yEnd, mEnd] = max.split('-').map(Number);
  while (y < yEnd || (y === yEnd && m <= mEnd)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

const toText = (v) => (v === null || v === undefined ? '' : String(v));
const fmtCount = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('en-IN'));
const fmtInr = (v) =>
  v === null || v === undefined ? '—' : `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Client check, same rules as the server (which checks again). */
function checkForm(form) {
  const errors = {};
  const values = {};
  for (const f of FIELDS) {
    const raw = form[f.key].trim();
    if (raw === '') { values[f.key] = null; continue; }
    const n = Number(raw);
    if (!Number.isFinite(n)) errors[f.key] = 'Enter a number.';
    else if (n < 0) errors[f.key] = 'Cannot be below 0.';
    else if (n > f.max) errors[f.key] = `At most ${f.key === 'revenue' ? '₹' : ''}${f.max.toLocaleString('en-IN')}.`;
    else if (f.key !== 'revenue' && !Number.isInteger(n)) errors[f.key] = 'Enter a whole number.';
    else if (f.key === 'revenue' && !/^\d+(\.\d{1,2})?$/.test(raw)) errors[f.key] = 'Enter rupees with at most 2 decimals.';
    else values[f.key] = n;
  }
  if (!Object.keys(errors).length && FIELDS.every((f) => values[f.key] === null)) {
    errors.form = 'Enter at least one target: new live hotels, bookings or revenue.';
  }
  return { errors, values };
}

function Progress({ actual, target, pct, money }) {
  if (target === null || target === undefined) {
    return <span className="sa-tg-none">{money ? fmtInr(actual) : fmtCount(actual)} <small>no target</small></span>;
  }
  const width = Math.max(0, Math.min(100, pct ?? 0));
  return (
    <span className="sa-tg-progress">
      <span className="sa-tg-figures">
        <strong>{money ? fmtInr(actual) : fmtCount(actual)}</strong>
        <small> / {money ? fmtInr(target) : fmtCount(target)}</small>
        <em className={pct >= 100 ? 'is-met' : ''}>{pct}%</em>
      </span>
      <span className="sa-tg-bar" aria-hidden="true"><span style={{ width: `${width}%` }} className={pct >= 100 ? 'is-met' : ''} /></span>
    </span>
  );
}

/** Popup: month picker, the three figures, and the targets already set (newest first). */
export function RmTargetsDialog({ rm, onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [month, setMonth] = useState('');
  const [form, setForm] = useState({ newLiveHotels: '', bookings: '', revenue: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(null);
    getRmTargets(rm.id, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setMonth((m) => m || res.currentMonth);
      })
      .catch((error) => { if (!isAbort(error)) setLoadError(error); });
    return () => controller.abort();
  }, [rm.id, reloadKey]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const byMonth = useMemo(() => new Map((data?.items ?? []).map((i) => [i.month, i])), [data]);
  const months = useMemo(() => monthsFrom(data?.minMonth, data?.maxMonth), [data]);

  // Fill the inputs with the chosen month's target (empty when none is set).
  const fillFrom = useCallback((key, map) => {
    const t = map.get(key)?.target;
    setForm({ newLiveHotels: toText(t?.newLiveHotels), bookings: toText(t?.bookings), revenue: toText(t?.revenue) });
    setErrors({});
  }, []);
  useEffect(() => { if (month && data) fillFrom(month, byMonth); }, [month, data, byMonth, fillFrom]);
  useEffect(() => { setDone(''); }, [month]);

  const existing = byMonth.get(month);
  const save = async (e) => {
    e.preventDefault();
    const { errors: found, values } = checkForm(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setDone('');
    try {
      const res = await setRmTarget(rm.id, { month, ...values });
      const text = `${existing ? 'Changed' : 'Set'} the ${monthLabel(month)} targets.`;
      setData(res);
      setErrors({});
      setDone(text);
      onSaved?.(`${text.slice(0, -1)} of ${rm.fullName}.`);
    } catch (err) {
      const fe = err?.fieldErrors ?? {};
      const field = err?.body?.field;
      setErrors({
        ...fe,
        ...(field && FIELDS.some((f) => f.key === field) && !fe[field] ? { [field]: errorText(err, 'Check this figure.') } : {}),
        form: errorText(err, 'Could not save the targets.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const items = data?.items ?? [];
  return createPortal(
    <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !saving && onClose()}>
      <div className="sa-modal sa-tg-modal" role="dialog" aria-modal="true" aria-label={`Targets of ${rm.fullName}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sa-modal-head">
          <div>
            <p className="sa-tg-eyebrow"><Target size={12} aria-hidden="true" /> Monthly targets</p>
            <h2>Targets of {rm.fullName}</h2>
            <p>Set what {rm.fullName} should reach each month. Leave a figure empty for no target.</p>
          </div>
          <button type="button" className="sa-modal-close" aria-label="Close" disabled={saving} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-tg-body">
          {loadError && (
            <div className="sa-tg-state is-error" role="alert">
              <strong>Could not load the targets</strong>
              <span>{errorText(loadError, 'Please try again.')}</span>
              <button type="button" className="sa-outline-btn" onClick={() => setReloadKey((k) => k + 1)}>Try again</button>
            </div>
          )}
          {!data && !loadError && <div className="sa-tg-state" aria-busy="true"><span className="sa-tg-spinner" aria-hidden="true" /> Loading targets…</div>}

          {data && (
            <>
              <form className="sa-tg-form" onSubmit={save} noValidate>
                <label className="sa-mgmt-field sa-tg-month">
                  <span>Month</span>
                  <select value={month} onChange={(e) => setMonth(e.target.value)} disabled={saving}>
                    {months.map((m) => (
                      <option key={m} value={m}>
                        {monthLabel(m)}{m === data.currentMonth ? ' (this month)' : ''}{byMonth.has(m) ? ' · set' : ''}
                      </option>
                    ))}
                  </select>
                  <small>From {monthLabel(data.minMonth)} to {monthLabel(data.maxMonth)}.</small>
                </label>
                <div className="sa-tg-inputs">
                  {FIELDS.map((f) => (
                    <label key={f.key} className={`sa-mgmt-field ${errors[f.key] ? 'has-error' : ''}`}>
                      <span>{f.label}</span>
                      <input
                        type="number"
                        inputMode={f.key === 'revenue' ? 'decimal' : 'numeric'}
                        min="0"
                        max={f.max}
                        step={f.step}
                        value={form[f.key]}
                        placeholder="No target"
                        disabled={saving}
                        aria-invalid={Boolean(errors[f.key])}
                        onChange={(e) => { const v = e.target.value; setForm((s) => ({ ...s, [f.key]: v })); setErrors((er) => ({ ...er, [f.key]: undefined, form: undefined })); setDone(''); }}
                      />
                      {errors[f.key] ? <small className="sa-tg-err">{errors[f.key]}</small> : <small>{f.hint}</small>}
                    </label>
                  ))}
                </div>
                {errors.form && <div className="sa-inline-error" role="alert">{errors.form}</div>}
                {done && !errors.form && <div className="sa-tg-done" role="status"><Check size={14} aria-hidden="true" /> {done}</div>}
                {existing && (
                  <p className="sa-tg-meta">
                    Set by {existing.setByName}{existing.updatedAt ? ` on ${new Date(existing.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.
                  </p>
                )}
                <div className="sa-tg-actions">
                  <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={saving}>
                    <Check size={14} aria-hidden="true" /> {saving ? 'Saving…' : existing ? 'Save changes' : 'Set targets'}
                  </button>
                </div>
              </form>

              <section className="sa-tg-history" aria-label="Targets set">
                <h3><History size={14} aria-hidden="true" /> Targets set</h3>
                {items.length === 0 ? (
                  <div className="sa-tg-state is-empty">
                    <strong>No targets yet</strong>
                    <span>Choose a month above and enter at least one figure.</span>
                  </div>
                ) : (
                  <div className="sa-tg-table-wrap">
                    <table className="sa-tg-table">
                      <thead>
                        <tr><th>Month</th><th>New live hotels</th><th>Bookings</th><th>Revenue</th><th>Set by</th></tr>
                      </thead>
                      <tbody>
                        {items.map((i) => (
                          <tr key={i.month} className={i.month === month ? 'is-on' : ''}>
                            <td data-label="Month">
                              <button type="button" className="sa-tg-month-btn" onClick={() => setMonth(i.month)} disabled={saving}>
                                {monthLabel(i.month)}
                              </button>
                              {i.month === data.currentMonth && <span className="sa-tg-now">This month</span>}
                              {i.month > data.currentMonth && <span className="sa-tg-future">Upcoming</span>}
                            </td>
                            <td data-label="New live hotels"><Progress actual={i.actual.newLiveHotels} target={i.target.newLiveHotels} pct={i.achieved.newLiveHotels} /></td>
                            <td data-label="Bookings"><Progress actual={i.actual.bookings} target={i.target.bookings} pct={i.achieved.bookings} /></td>
                            <td data-label="Revenue"><Progress actual={i.actual.revenue} target={i.target.revenue} pct={i.achieved.revenue} money /></td>
                            <td data-label="Set by" className="sa-tg-by">{i.setByName}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
