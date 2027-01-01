// Change Requests > "Changes requested": one property a Super Admin sent back to the partner.
// Each flagged field: value when it was flagged (old, struck through) -> value now (new). Per field: ✓ accept / 🚩 still
// wrong (every field starts 🚩 as the admin raised it; ✓ only after the admin checks the fix). Approve change = the property goes live (only with no
// 🚩 left); Reject change = back to the partner with a note and the 🚩 fields. Data: GET/POST
// /super-admin/change-requests/properties/:id(/decision). Updates live (lib/live/useLiveRefresh.js).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Flag, Info, X } from 'lucide-react';
import { useApprovalsApi } from '../../lib/context/ApprovalsApiContext.jsx';
import {
  SaErrorBlock,
  SaHistory,
  SaLoadingBlock,
  errorText,
  fieldErrorList,
  formatDateTime,
  formatWaiting,
  isAbort,
  isConflict,
  useAdminFileUrl,
} from './superAdminCommon.jsx';

const NOTE_MIN = 10;
const NOTE_MAX = 2000;
const CONFLICT_TEXT = 'This property changed meanwhile (the partner resubmitted, or another admin decided). Reloading…';

function Thumb({ url }) {
  const file = useAdminFileUrl(url);
  return (
    <div className={`sa-hero-thumb sa-queue-thumb ${file.src ? 'has-img' : ''}`} aria-hidden="true">
      {file.src && <img src={file.src} alt="" loading="lazy" />}
    </div>
  );
}

export function stageText(item) {
  if (item.stage === 'RESUBMITTED') return { label: 'Resubmitted · ready to check', tone: 'sa-pill-green' };
  return { label: `With partner · ${item.fixedCount ?? 0} of ${item.flagCount ?? item.rows?.length ?? 0} fixed`, tone: 'sa-pill-amber' };
}

export default function RequestedChangeDetail({ propertyId, round = null, canEdit: canDecideNow, onBack, onToast, onChanged, onName, refreshKey }) {
  const api = useApprovalsApi();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reload, setReload] = useState(0);
  const [marks, setMarks] = useState({}); // fieldKey -> 'ok' | 'flag' (admin's choice; every raised field starts flagged)
  const [mode, setMode] = useState(null); // 'approve' | 'reject' (confirm open)
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api.getRequestedChange(propertyId, { signal: controller.signal }, round)
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ data, loading: false, error: null });
        onName?.(data?.property?.name ?? '');
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [propertyId, round, reload, refreshKey, onName]);

  const doReload = useCallback(() => setReload((n) => n + 1), []);
  const data = state.data;
  // A decided round (history): read-only, old -> new as it was when decided.
  const decision = data?.decision ?? null;
  const canEdit = canDecideNow && !decision;
  const rows = useMemo(() => (Array.isArray(data?.rows) ? data.rows : []), [data]);
  const markOf = (row) => (decision
    ? (row.flaggedAgain ? 'flag' : 'ok')
    // Stays red (as the admin raised it) until the admin checks the fix and taps ✓.
    : marks[row.fieldKey] ?? 'flag');
  const flaggedKeys = rows.filter((row) => markOf(row) === 'flag').map((row) => row.fieldKey);
  const acceptedUnchanged = rows.filter((row) => !row.changed && markOf(row) === 'ok').map((row) => row.fieldKey);
  const missing = Array.isArray(data?.missing) ? data.missing : [];
  const canApprove = canEdit && flaggedKeys.length === 0 && missing.length === 0;
  const canReject = canEdit && flaggedKeys.length > 0;
  const noteLen = note.trim().length;
  const noteInvalid = mode === 'reject' && (noteLen < NOTE_MIN || noteLen > NOTE_MAX);

  const toggle = (row, value) => setMarks((m) => ({ ...m, [row.fieldKey]: value }));

  const submit = async () => {
    setBusy(true);
    setErrors([]);
    try {
      await api.decideRequestedChange(propertyId, mode === 'approve'
        ? { action: 'approve', round: data.round, note, accepted: acceptedUnchanged }
        : { action: 'reject', round: data.round, note, flagged: flaggedKeys });
      onToast(mode === 'approve'
        ? `${data.property?.name ?? 'Property'} approved. It is live now.`
        : 'Sent back to the partner with your note.');
      setMode(null);
      setNote('');
      setMarks({});
      onChanged();
      if (mode === 'approve') onBack();
      else doReload();
    } catch (error) {
      if (isConflict(error)) {
        setMode(null);
        onToast(CONFLICT_TEXT, 'error');
        onChanged();
        doReload();
        return;
      }
      const list = fieldErrorList(error).map((e) => e.message);
      setErrors(list.length ? list : [errorText(error, 'Could not save the decision.')]);
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <div>
      <button type="button" className="sa-back-btn" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        Back to all change requests
      </button>
    </div>
  );

  if (!data) {
    return (
      <>
        {back}
        {state.error ? (
          <SaErrorBlock message={errorText(state.error, 'Could not load this property.')} onRetry={doReload} />
        ) : (
          <SaLoadingBlock label="Loading the requested changes…" />
        )}
      </>
    );
  }

  const stage = stageText({ ...data, flagCount: rows.length });
  const waitingSince = data.stage === 'RESUBMITTED' ? data.resubmittedAt : data.requestedAt;

  return (
    <>
      {back}
      {state.error && <SaErrorBlock message={errorText(state.error, 'Could not refresh this property.')} onRetry={doReload} />}
      {!canDecideNow && !decision && (
        <div className="sa-readonly-banner" role="note">
          <Info size={14} aria-hidden="true" />
          Read-only view. Only a Super Admin can approve or send back changes.
        </div>
      )}

      <section className={`sa-card sa-hero ${state.loading ? 'sa-is-refreshing' : ''}`} aria-label="Property overview">
        <div className="sa-hero-left">
          <Thumb url={data.property?.coverUrl} />
          <div className="sa-hero-info">
            <div className="sa-hero-pills">
              {decision ? (
                <>
                  <span className={`sa-pill ${decision.outcome === 'APPROVED' ? 'sa-pill-green' : 'sa-pill-red'}`}>{decision.outcome === 'APPROVED' ? 'Fixes approved' : 'Sent back'}</span>
                  <span className="sa-pill sa-pill-blue">Changes requested · round {data.round}</span>
                </>
              ) : (
                <>
                  <span className="sa-pill sa-pill-red">Changes requested</span>
                  <span className={`sa-pill ${stage.tone}`}>{stage.label}</span>
                </>
              )}
              {data.property?.reference && <span className="sa-prop-id">{data.property.reference}</span>}
            </div>
            <h1 className="sa-hero-title">{data.property?.name ?? 'Property'}</h1>
            <div className="sa-hero-meta">
              {data.property?.city && <span>{data.property.city}</span>}
              {data.partner?.name && (
                <span>
                  Partner <strong>{data.partner.name}</strong>
                  {data.partner.email ? ` · ${data.partner.email}` : ''}
                </span>
              )}
              <span>Requested <strong>{formatDateTime(data.requestedAt)}</strong> by {data.requestedBy}</span>
              {decision ? (
                <span>Decided <strong>{formatDateTime(decision.decidedAt)}</strong> by {decision.decidedBy}</span>
              ) : (
                <span>Waiting <strong>{formatWaiting(minutesSince(waitingSince))}</strong></span>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="sa-cr-grid">
        <section className="sa-card sa-cr-detail-card" aria-labelledby="sa-rq-head">
          <div className="sa-cr-detail-head">
            <div>
              <h2 id="sa-rq-head">
                {data.property?.name} · {rows.length} {rows.length === 1 ? 'change' : 'changes'}
              </h2>
              <p>
                {data.fixedCount} of {rows.length} fixed by the partner · round {data.round}
                {decision ? ' · decided' : data.stage === 'RESUBMITTED' ? ` · resubmitted ${formatDateTime(data.resubmittedAt)}` : ' · not resubmitted yet'}
              </p>
            </div>
          </div>

          {data.messageToPartner && (
            <div className="sa-cr-alert is-warn" role="note">
              <span className="sa-cr-alert-mark">!</span>
              <div>
                <strong>Changes Super Admin sent to the partner</strong>
                <span>{data.messageToPartner}</span>
              </div>
            </div>
          )}

          {decision && (
            <div className={`sa-cr-alert ${decision.outcome === 'APPROVED' ? 'is-ok' : 'is-error'}`} role="note">
              <span className="sa-cr-alert-mark">{decision.outcome === 'APPROVED' ? '✓' : '!'}</span>
              <div>
                <strong>
                  {decision.outcome === 'APPROVED'
                    ? `Fixes approved by ${decision.decidedBy}. The property went live.`
                    : `Sent back to the partner by ${decision.decidedBy}`}
                  {' · '}{formatDateTime(decision.decidedAt)}
                </strong>
                {decision.message && <span>{decision.message}</span>}
              </div>
            </div>
          )}

          <div className="sa-cr-diffs">
            {rows.map((row) => {
              const mark = markOf(row);
              return (
                <div key={row.fieldKey} className={`sa-cr-diff-card ${mark === 'flag' ? 'is-flagged' : ''}`}>
                  <div className="sa-cr-diff-top">
                    <span className="sa-field-label">
                      {row.label}
                      <span className="sa-rq-section"> · {row.sectionLabel}</span>
                      <span className={`sa-changed-tag ${row.changed ? 'is-changed' : 'is-same'}`}>
                        {row.changed ? 'Fixed' : decision ? 'Not changed' : 'Not fixed yet'}
                      </span>
                    </span>
                    {canEdit && (
                      <span className="sa-field-actions">
                        <button
                          type="button"
                          className={`sa-mark-btn ${mark === 'ok' ? 'is-approved' : ''}`}
                          aria-pressed={mark === 'ok'}
                          aria-label={`Accept ${row.label}`}
                          onClick={() => toggle(row, 'ok')}
                        >
                          <Check size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={`sa-mark-btn ${mark === 'flag' ? 'is-flagged' : ''}`}
                          aria-pressed={mark === 'flag'}
                          aria-label={`${row.label} still needs a fix`}
                          onClick={() => toggle(row, 'flag')}
                        >
                          <Flag size={13} aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>
                  {row.note && <p className="sa-rq-note"><strong>Flag:</strong> {row.note}</p>}
                  <div className="sa-cr-diff-values">
                    <span className="sa-cr-val is-old" aria-label={`Before: ${row.old}`}>{row.old}</span>
                    <span className="sa-cr-arrow" aria-hidden="true">→</span>
                    <span className={`sa-cr-val ${row.changed ? 'is-new' : 'is-same'}`} aria-label={`Now: ${row.new}`}>{row.new}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {missing.length > 0 && (
            <div className="sa-cr-alert is-error" role="note">
              <span className="sa-cr-alert-mark">!</span>
              <div>
                <strong>The property is not complete</strong>
                <span>{missing.slice(0, 4).join(' · ')}{missing.length > 4 ? ` · +${missing.length - 4} more` : ''}</span>
              </div>
            </div>
          )}

          {canEdit && (
            <div className="sa-cr-actions">
              <div className="sa-cr-actions-left">
                <button
                  type="button"
                  className="sa-cr-btn-reject"
                  disabled={!canReject}
                  title={canReject ? '' : 'Flag at least one field to send it back'}
                  onClick={() => { setMode('reject'); setErrors([]); }}
                >
                  Reject change
                </button>
              </div>
              <button
                type="button"
                className="sa-primary-cta"
                disabled={!canApprove}
                title={canApprove ? '' : flaggedKeys.length ? 'Accept every field first (✓)' : 'The property is not complete'}
                onClick={() => { setMode('approve'); setErrors([]); }}
              >
                <Check size={14} aria-hidden="true" /> Approve change
              </button>
            </div>
          )}
        </section>

        <aside className="sa-cr-right-col" aria-label="History">
          <section className="sa-card sa-side-card">
            <h2 className="sa-side-title">History for this property</h2>
            <SaHistory items={data.history} />
          </section>
        </aside>
      </div>

      {mode && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !busy && setMode(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-rq-confirm" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2 id="sa-rq-confirm">{mode === 'approve' ? 'Approve change' : 'Reject change'}</h2>
                <p>{data.property?.name} · round {data.round}</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" disabled={busy} onClick={() => setMode(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="sa-modal-body">
              <p className="sa-modal-intro">
                {mode === 'approve'
                  ? 'The partner\'s fixes are accepted and the property goes live on TriponX right away.'
                  : `The property goes back to the partner. ${flaggedKeys.length} ${flaggedKeys.length === 1 ? 'field is' : 'fields are'} flagged again.`}
              </p>
              <label className="sa-msg-label" htmlFor="sa-rq-note">
                {mode === 'reject' ? <>Message to the partner ({NOTE_MIN}–{NOTE_MAX} characters) <span className="req-mark" aria-hidden="true">*</span></> : 'Note to the partner (optional)'}
              </label>
              <textarea id="sa-rq-note" className="sa-msg-input" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
              <small className="sa-char-count">{noteLen}/{NOTE_MAX}</small>
              {errors.length > 0 && (
                <div className="sa-inline-error" role="alert">
                  <AlertCircle size={13} aria-hidden="true" />
                  <ul>{errors.map((m, i) => <li key={`${i}-${m}`}>{m}</li>)}</ul>
                </div>
              )}
            </div>
            <div className="sa-modal-foot">
              <button type="button" className="sa-outline-btn sa-modal-back-btn" disabled={busy} onClick={() => setMode(null)}>Cancel</button>
              <button type="button" className="sa-warm-cta" disabled={busy || noteInvalid} onClick={submit}>
                {busy ? 'Saving…' : mode === 'approve' ? 'Approve & go live' : 'Send back to partner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function minutesSince(iso) {
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(at) ? Math.max(0, Math.floor((Date.now() - at) / 60000)) : null;
}
