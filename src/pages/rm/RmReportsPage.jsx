// RM09 Reports of the manager (/rm/reports): results of the own portfolio. Choose a report and a period
// (at most 366 days); preview the first rows and download a CSV file without bank and guest contact data.
import { useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { downloadReport, listReportKinds, previewReport, todayIst } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import RmTargetCard from './RmTargetCard.jsx';
import { Empty, Field, Loading, Notice, PageHead, errorText, useRmData } from './rmUi.jsx';

const DESCRIPTION = {
  portfolio: 'Each property: status, content and review score, bookings, revenue, room nights, cancellations.',
  bookings: 'Each booking of the period: dates, room, nights, guests count, status and amount. No guest names or contacts.',
  'content-score': 'Each property: content score with the points of every part, against the city average.',
  payouts: 'Each payout of the period: amounts and state. No bank details.',
  targets: 'Each month of the period: the targets your Super Admin set against new live hotels, bookings and revenue reached.',
};

export default function RmReportsPage() {
  const kinds = useRmData((signal) => listReportKinds({ signal }));
  const [kind, setKind] = useState('portfolio');
  const [from, setFrom] = useState(todayIst(-29));
  const [to, setTo] = useState(todayIst());
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const spanDays = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const max = kinds.data?.maxDays ?? 366;
  const periodError = !from || !to ? 'Choose both days.' : spanDays < 1 ? 'The end day must be on or after the start day.' : spanDays > max ? `At most ${max} days.` : null;

  const run = async (mode) => {
    setBusy(mode);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'preview') setPreview(await previewReport(kind, { from, to }));
      else setNotice(`Downloaded ${await downloadReport(kind, { from, to })}.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy('');
    }
  };
  const quick = (days) => { setFrom(todayIst(-(days - 1))); setTo(todayIst()); setPreview(null); };

  return (
    <RmShell title="Reports">
      <PageHead eyebrow="RM09 · Reports" title="Reports of your portfolio">
        Files never hold bank details or guest contact data.
      </PageHead>
      {notice && <Notice onClose={() => setNotice(null)}>{notice}</Notice>}

      <RmTargetCard />

      <section className="rm-card">
        <h3>Choose</h3>
        {!kinds.data && kinds.loading && <Loading />}
        {kinds.data && (
          <div className="rm-form">
            <div className="rm-report-kinds" role="radiogroup" aria-label="Report">
              {kinds.data.reports.map((r) => (
                <label key={r.id} className={`rm-report-kind ${kind === r.id ? 'is-on' : ''}`}>
                  <input type="radio" name="report" value={r.id} checked={kind === r.id} onChange={() => { setKind(r.id); setPreview(null); }} />
                  <strong>{r.label}</strong>
                  <span>{DESCRIPTION[r.id]}</span>
                </label>
              ))}
            </div>
            {kind === 'targets' && <p className="rm-muted">Targets are monthly, so every month the period touches is shown in full.</p>}
            <div className="rm-form-row">
              <Field label="From">
                <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPreview(null); }} />
              </Field>
              <Field label="To" error={periodError}>
                <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPreview(null); }} />
              </Field>
            </div>
            <div className="rm-chips" role="group" aria-label="Quick periods">
              {[[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 365 days']].map(([d, label]) => (
                <button key={d} type="button" className={spanDays === d && to === todayIst() ? 'is-on' : ''} onClick={() => quick(d)}>{label}</button>
              ))}
            </div>
            {error && <Notice tone="bad">{errorText(error)}</Notice>}
            <div className="rm-form-actions">
              <button type="button" className="rm-btn" disabled={Boolean(periodError) || Boolean(busy)} onClick={() => run('preview')}><Eye size={14} aria-hidden="true" /> {busy === 'preview' ? 'Loading…' : 'Preview'}</button>
              <button type="button" className="rm-btn is-primary" disabled={Boolean(periodError) || Boolean(busy)} onClick={() => run('csv')}><Download size={14} aria-hidden="true" /> {busy === 'csv' ? 'Preparing…' : 'Download CSV'}</button>
            </div>
          </div>
        )}
      </section>

      {preview && (
        <section className="rm-card is-flush">
          <div className="rm-card-head">
            <h3>{preview.title} · {preview.from} to {preview.to}</h3>
            <span className="rm-muted-text">{preview.totalRows > preview.rows.length ? `First ${preview.rows.length} of ${preview.totalRows} rows` : `${preview.totalRows} row${preview.totalRows === 1 ? '' : 's'}`}</span>
          </div>
          {preview.rows.length === 0 ? <Empty title="Nothing in this period" /> : (
            <div className="rm-table-wrap">
              <table className="rm-table is-dense">
                <thead><tr>{preview.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {preview.rows.map((row, i) => (
                    <tr key={i}>{row.map((v, j) => <td key={j} data-label={preview.columns[j]}>{v ?? '—'}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </RmShell>
  );
}
