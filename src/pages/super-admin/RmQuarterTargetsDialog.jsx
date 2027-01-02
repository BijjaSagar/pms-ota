// PL07 — Quarterly Targets per Relationship Manager:
// new partners, live properties, booked nights, answer time (hours).
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Target, X } from 'lucide-react';
import { getRmQuarterTargets, setRmQuarterTarget } from '../../lib/api/superAdminManagement.js';
import { errorText, isAbort } from './superAdminCommon.jsx';

function buildQuarterChoices(currentQuarter) {
  const m = /^(\d{4})-Q([1-4])$/.exec(currentQuarter || '');
  const baseYear = m ? Number(m[1]) : new Date().getFullYear();
  const out = [];
  for (let y = baseYear - 1; y <= baseYear + 1; y += 1) {
    for (let q = 1; q <= 4; q += 1) {
      out.push(`${y}-Q${q}`);
    }
  }
  return out;
}

const toStr = (v) => (v === null || v === undefined ? '' : String(v));

export function RmQuarterTargetsDialog({ rm, onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [quarter, setQuarter] = useState('');
  const [form, setForm] = useState({
    newPartners: '',
    liveProperties: '',
    bookedNights: '',
    answerTimeHours: '',
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(null);
    getRmQuarterTargets(rm.id, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setQuarter((prev) => prev || res.currentQuarter);
      })
      .catch((err) => {
        if (!isAbort(err)) setLoadError(err);
      });
    return () => controller.abort();
  }, [rm.id]);

  const byQuarter = useMemo(
    () => new Map((data?.items ?? []).map((item) => [item.quarter, item])),
    [data],
  );
  const quarters = useMemo(
    () => buildQuarterChoices(data?.currentQuarter),
    [data?.currentQuarter],
  );

  useEffect(() => {
    if (!quarter || !data) return;
    const row = byQuarter.get(quarter)?.target;
    setForm({
      newPartners: toStr(row?.newPartners),
      liveProperties: toStr(row?.liveProperties),
      bookedNights: toStr(row?.bookedNights),
      answerTimeHours: toStr(row?.answerTimeHours),
    });
    setFormError('');
  }, [quarter, data, byQuarter]);

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const parseIntOpt = (val) => (val.trim() === '' ? null : Number(val.trim()));
    const payload = {
      quarter,
      newPartners: parseIntOpt(form.newPartners),
      liveProperties: parseIntOpt(form.liveProperties),
      bookedNights: parseIntOpt(form.bookedNights),
      answerTimeHours: parseIntOpt(form.answerTimeHours),
    };
    if (
      payload.newPartners === null &&
      payload.liveProperties === null &&
      payload.bookedNights === null &&
      payload.answerTimeHours === null
    ) {
      setFormError('Enter at least one quarterly target.');
      return;
    }
    setSaving(true);
    try {
      const updated = await setRmQuarterTarget(rm.id, payload);
      setData(updated);
      onSaved?.(`Quarterly targets for ${rm.fullName} (${quarter}) saved.`);
    } catch (err) {
      setFormError(errorText(err, 'Could not save quarterly targets.'));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !saving && onClose()}>
      <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className="sa-modal-head">
          <div>
            <h2><Target size={16} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />Quarterly Targets · {rm.fullName}</h2>
            <p>Set quarterly goals for new partners, live properties, booked nights, and answer time.</p>
          </div>
          <button type="button" className="sa-modal-close" aria-label="Close" disabled={saving} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} noValidate>
          <div className="sa-modal-body sa-mgmt-form">
            {loadError && <div className="sa-inline-error" role="alert">{errorText(loadError, 'Could not load quarterly targets.')}</div>}
            {formError && <div className="sa-inline-error" role="alert">{formError}</div>}

            <div className="sa-mgmt-form-grid">
              <label className="sa-mgmt-field">
                <span>Quarter</span>
                <select value={quarter} onChange={(e) => setQuarter(e.target.value)}>
                  {quarters.map((q) => (
                    <option key={q} value={q}>
                      {q}{q === data?.currentQuarter ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sa-mgmt-field">
                <span>New partners</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  placeholder="e.g. 12"
                  value={form.newPartners}
                  onChange={(e) => setForm((f) => ({ ...f, newPartners: e.target.value }))}
                />
              </label>

              <label className="sa-mgmt-field">
                <span>Live properties</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  placeholder="e.g. 20"
                  value={form.liveProperties}
                  onChange={(e) => setForm((f) => ({ ...f, liveProperties: e.target.value }))}
                />
              </label>

              <label className="sa-mgmt-field">
                <span>Booked nights</span>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  placeholder="e.g. 500"
                  value={form.bookedNights}
                  onChange={(e) => setForm((f) => ({ ...f, bookedNights: e.target.value }))}
                />
              </label>

              <label className="sa-mgmt-field">
                <span>Target answer time (hours)</span>
                <input
                  type="number"
                  min={0.1}
                  max={720}
                  step="0.5"
                  placeholder="e.g. 4"
                  value={form.answerTimeHours}
                  onChange={(e) => setForm((f) => ({ ...f, answerTimeHours: e.target.value }))}
                />
              </label>
            </div>

            {(data?.items ?? []).length > 0 && (
              <div className="sa-qt-history">
                <h4>Saved quarterly targets &amp; live actuals</h4>
                <div className="sa-qt-list">
                  {data.items.map((item) => (
                    <div key={item.quarter} className="sa-qt-row">
                      <strong>{item.quarter}</strong>
                      <span>Partners: <b>{item.actuals.newPartners}</b> / {item.target.newPartners ?? '—'}</span>
                      <span>Live props: <b>{item.actuals.liveProperties}</b> / {item.target.liveProperties ?? '—'}</span>
                      <span>Nights: <b>{item.actuals.bookedNights}</b> / {item.target.bookedNights ?? '—'}</span>
                      <span>Answer: <b>{item.actuals.answerTimeHours != null ? `${item.actuals.answerTimeHours}h` : '—'}</b> / {item.target.answerTimeHours != null ? `${item.target.answerTimeHours}h` : '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="sa-modal-foot">
            <button type="button" className="sa-outline-btn" disabled={saving} onClick={onClose}>
              Close
            </button>
            <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={saving || !quarter}>
              <Check size={14} aria-hidden="true" />
              {saving ? 'Saving…' : `Save ${quarter} target`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
