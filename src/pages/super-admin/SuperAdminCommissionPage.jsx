// PL17 — Commission: per-property commission with start date and second person.
// Columns: Property, Partner, Now, Next, Starts on, Proposed by, State.
// Propose a change: Property (one or several), New commission (0-50%), Starts on (tomorrow or later),
// Reason (10-500 characters) -> waits for a second person in Second-person Approvals (PL08).
// Super Admin proposes; Relationship Manager and Auditor look only. Data: /super-admin/commission.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Percent, Send, ShieldCheck, X } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { listCommission, proposeCommission } from '../../lib/api/superAdminSecondApprovals.js';
import { SaErrorBlock, SaLoadingBlock, errorText, formatDate, isAbort, useDebounced } from './superAdminCommon.jsx';

const REASON_MIN = 10;
const REASON_MAX = 500;
const EMPTY_FORM = { propertyIds: [], newCommission: '', startsOn: '', reason: '' };

/** Tomorrow in India (the earliest start date the server accepts). */
function istTomorrow() {
  const ist = new Date(Date.now() + 5.5 * 3_600_000);
  const day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1));
  return day.toISOString().slice(0, 10);
}

const STATE_PILL = { WAITING: 'sa-pill-amber', SCHEDULED: 'sa-pill-blue' };
const STATE_LABEL = { WAITING: 'Waiting for a second person', SCHEDULED: 'Approved · scheduled' };

export default function SuperAdminCommissionPage() {
  const { admin } = useSuperAdminAuth();
  const canPropose = admin?.role === 'SUPER_ADMIN';
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pickText, setPickText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const tomorrow = istTomorrow();

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    listCommission({ search: debounced }, { signal: controller.signal })
      .then((d) => setData(d))
      .catch((e) => { if (!isAbort(e)) setLoadError(errorText(e, 'Could not load commission.')); });
    return () => controller.abort();
  }, [debounced, reload]);

  const items = data?.items ?? [];
  const byId = useMemo(() => new Map(items.map((i) => [i.propertyId, i])), [items]);
  // Properties that can take a proposal: none waiting already.
  const choices = items.filter((i) => !i.next && !form.propertyIds.includes(i.propertyId));

  const addProperty = (text) => {
    const match = choices.find((i) => `${i.property} · ${i.reference}` === text);
    if (!match) return;
    setForm((f) => ({ ...f, propertyIds: [...f.propertyIds, match.propertyId] }));
    setPickText('');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    const pct = Number(form.newCommission);
    const reason = form.reason.trim();
    if (form.propertyIds.length === 0) { setError('Pick one or several properties.'); return; }
    if (form.newCommission === '' || !Number.isFinite(pct) || pct < 0 || pct > 50) { setError('New commission must be 0 to 50%.'); return; }
    if (Math.round(pct * 100) !== pct * 100) { setError('New commission can have at most 2 decimals.'); return; }
    if (!form.startsOn || form.startsOn < tomorrow) { setError('Starts on must be tomorrow or later. Bookings already made keep the old value.'); return; }
    if (reason.length < REASON_MIN || reason.length > REASON_MAX) { setError(`Reason must be ${REASON_MIN} to ${REASON_MAX} characters.`); return; }
    setSaving(true);
    try {
      const result = await proposeCommission({ propertyIds: form.propertyIds, ratePercent: pct, startsOn: form.startsOn, reason });
      const n = result?.items?.length ?? form.propertyIds.length;
      setToast(`Proposed for ${n} ${n === 1 ? 'property' : 'properties'}. It waits for a second person in Second-person Approvals.`);
      setForm(EMPTY_FORM);
      setReload((x) => x + 1);
    } catch (err) {
      setError(errorText(err, 'Could not propose the change.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SuperAdminShell
      active="commission"
      crumbs={[{ label: 'Super Admin' }, { label: 'Commission' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search property, reference, city or partner…"
      helpText="Commission per property. A change starts on a date you choose (tomorrow or later) and only after a second person approves it. Bookings already made keep the old value."
      toast={toast}
      onToast={setToast}
      countsVersion={reload}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Commission</h1>
          <p className="sa-queue-sub">Commission per property, with start date and second person.</p>
        </div>
        {data ? (
          <span className="sa-pill sa-pill-green"><Percent size={12} aria-hidden="true" /> Platform default: {data.defaultRatePercent}%</span>
        ) : null}
      </section>

      {loadError ? (
        <SaErrorBlock message={loadError} onRetry={() => setReload((x) => x + 1)} />
      ) : !data ? (
        <SaLoadingBlock label="Loading commission…" />
      ) : (
        <div className="sa-split-layout">
          {canPropose ? (
            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><Send size={16} aria-hidden="true" /> Propose a change</h2>
                <p>Waits for a second person. Bookings already made keep the old value.</p>
              </div>
              {error && <div className="sa-form-error" role="alert">{error}</div>}
              <form onSubmit={submit} className="sa-form-grid" noValidate>
                <div className="sa-field sa-field-full">
                  <span>Property <strong className="sa-req">*</strong> <span className="sa-muted-sm">(one or several)</span></span>
                  {form.propertyIds.length > 0 && (
                    <div className="sa-chip-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                      {form.propertyIds.map((id) => (
                        <span key={id} className="sa-pill sa-pill-blue">
                          {byId.get(id)?.property ?? 'Property'} · {byId.get(id)?.nowPercent}%
                          <button
                            type="button"
                            className="sa-link-btn"
                            aria-label={`Remove ${byId.get(id)?.property ?? 'property'}`}
                            onClick={() => setForm((f) => ({ ...f, propertyIds: f.propertyIds.filter((x) => x !== id) }))}
                            style={{ marginLeft: 4 }}
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    list="sa-comm-props"
                    value={pickText}
                    onChange={(e) => { setPickText(e.target.value); addProperty(e.target.value); }}
                    placeholder={choices.length ? 'Search a property to add…' : 'No more properties to add'}
                    aria-label="Add a property"
                    data-live-ignore
                  />
                  <datalist id="sa-comm-props">
                    {choices.map((r) => <option key={r.propertyId} value={`${r.property} · ${r.reference}`} />)}
                  </datalist>
                </div>
                <label className="sa-field">
                  <span>New commission (%) <strong className="sa-req">*</strong></span>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.01"
                    value={form.newCommission}
                    onChange={(e) => setForm((f) => ({ ...f, newCommission: e.target.value }))}
                    placeholder="0 to 50"
                  />
                </label>
                <label className="sa-field">
                  <span>Starts on <strong className="sa-req">*</strong></span>
                  <input
                    type="date"
                    min={tomorrow}
                    value={form.startsOn}
                    onChange={(e) => setForm((f) => ({ ...f, startsOn: e.target.value }))}
                  />
                </label>
                <label className="sa-field sa-field-full">
                  <span>Reason <strong className="sa-req">*</strong> <span className="sa-muted-sm">({REASON_MIN} to {REASON_MAX} characters)</span></span>
                  <textarea
                    rows={3}
                    maxLength={REASON_MAX}
                    value={form.reason}
                    onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                    placeholder="Why the commission changes (agreement, renewal…)"
                  />
                  <span className="sa-muted-sm">{form.reason.trim().length}/{REASON_MAX}</span>
                </label>
                <div className="sa-form-actions sa-field-full">
                  <button type="submit" className="sa-primary-btn" disabled={saving}>{saving ? 'Proposing…' : 'Propose'}</button>
                </div>
              </form>
            </section>
          ) : null}

          <section className="sa-card sa-tabs-card" style={canPropose ? undefined : { gridColumn: '1 / -1' }}>
            <div className="sa-readonly-note" style={{ marginBottom: 12 }}>
              <ShieldCheck size={14} aria-hidden="true" /> A proposed change waits for a second person in{' '}
              <Link to="/super-admin/second-approvals">Second-person Approvals</Link>.
            </div>
            {items.length === 0 ? (
              <div className="sa-empty-state">No properties match this search.</div>
            ) : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Property</th>
                      <th>Partner</th>
                      <th>Now</th>
                      <th>Next</th>
                      <th>Starts on</th>
                      <th>Proposed by</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.propertyId}>
                        <td>
                          <strong>{r.property}</strong>
                          <div className="sa-muted-sm">{[r.reference, r.city].filter(Boolean).join(' · ')}</div>
                        </td>
                        <td>{r.partner}</td>
                        <td>{r.nowPercent}%</td>
                        <td><strong>{r.next?.value ?? '—'}</strong></td>
                        <td>{r.next?.startsOn ? formatDate(r.next.startsOn) : '—'}</td>
                        <td>{r.next?.proposedBy ?? '—'}</td>
                        <td>
                          <span className={`sa-pill ${r.next ? STATE_PILL[r.next.state] : 'sa-pill-green'}`}>
                            {r.next ? STATE_LABEL[r.next.state] : 'Active'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </SuperAdminShell>
  );
}
