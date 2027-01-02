// PL08 — Second-person approvals: one list of every money change that needs a second person.
// Columns: Kind, Proposed by, Old value, New value, Starts on, Waiting since. Decision: Approve / Refuse
// (a note of 10-500 characters is needed to refuse). Nobody can decide a change they proposed themselves.
// Super Admin checks and approves; Auditor looks only. Data: GET/POST /super-admin/approvals.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Clock, Plus, ShieldAlert, UserCheck, X, XCircle } from 'lucide-react';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { saTestDeleteApi } from '../../lib/api/superAdminApprovals.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import {
  decideApproval,
  getApprovalProposalOptions,
  listApprovals,
  proposeSecondApproval,
} from '../../lib/api/superAdminSecondApprovals.js';
import {
  SaErrorBlock,
  SaLoadingBlock,
  SaPager,
  errorText,
  formatDate,
  formatDateTime,
  formatWaiting,
  isAbort,
  useDebounced,
} from './superAdminCommon.jsx';

const NOTE_MIN = 10;
const NOTE_MAX = 500;

const KIND_FILTERS = [
  ['', 'All kinds'],
  ['COMMISSION', 'Commission'],
  ['FEE', 'Fee'],
  ['TAX_SLAB', 'Tax slab'],
  ['COUPON', 'Coupon'],
  ['REFUND', 'Refund'],
  ['PAYOUT_RUN', 'Payout run'],
];

const PROPOSAL_KIND_OPTIONS = [
  { id: 'FEE', label: 'Fee rule', optKey: 'fees', needsValue: true, valueLabel: 'New fee (e.g. ₹249 or 3%)', placeholder: 'e.g. ₹249' },
  { id: 'TAX_SLAB', label: 'Tax slab (GST)', optKey: 'taxSlabs', needsValue: true, valueLabel: 'New GST % (0–100)', placeholder: 'e.g. 18' },
  { id: 'COUPON', label: 'Coupon discount', optKey: 'coupons', needsValue: true, valueLabel: 'New discount value', placeholder: 'e.g. 15' },
  { id: 'REFUND', label: 'Refund approval', optKey: 'refunds', needsValue: false },
  { id: 'PAYOUT_RUN', label: 'Payout run release', optKey: 'payoutRuns', needsValue: false },
];

const STATUS_PILL = {
  PENDING: 'sa-pill-amber',
  APPROVED: 'sa-pill-blue',
  APPLIED: 'sa-pill-green',
  REFUSED: 'sa-pill-red',
};

const waitingMinutes = (iso) => (Date.now() - new Date(iso).getTime()) / 60000;

export default function SuperAdminSecondApprovalsPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search);
  const [tab, setTab] = useState('PENDING');
  const [kindFilter, setKindFilter] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [decision, setDecision] = useState('APPROVE');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const isAuditor = admin?.role === 'AUDITOR';

  // Propose change modal (Fee, Tax slab, Coupon, Refund, Payout run)
  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposalOptions, setProposalOptions] = useState(null);
  const [proposalForm, setProposalForm] = useState({
    kind: 'FEE',
    targetId: '',
    newValue: '',
    startsOn: '',
    reason: '',
  });
  const [proposalError, setProposalError] = useState('');
  const [proposing, setProposing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    listApprovals({ tab, kind: kindFilter, page, search: debounced }, { signal: controller.signal })
      .then((d) => setData(d))
      .catch((e) => { if (!isAbort(e)) setLoadError(errorText(e, 'Could not load the approvals.')); });
    return () => controller.abort();
  }, [tab, kindFilter, page, debounced, reload]);

  useEffect(() => { setPage(1); }, [tab, kindFilter, debounced]);

  const openProposeModal = async () => {
    setProposeOpen(true);
    setProposalError('');
    setProposalForm({ kind: 'FEE', targetId: '', newValue: '', startsOn: '', reason: '' });
    try {
      const opts = await getApprovalProposalOptions();
      setProposalOptions(opts);
      const firstFee = opts?.fees?.[0]?.id ?? '';
      setProposalForm((f) => ({ ...f, targetId: firstFee }));
    } catch (err) {
      setProposalError(errorText(err, 'Could not load proposal options.'));
    }
  };

  const handleProposalKindChange = (nextKind) => {
    const meta = PROPOSAL_KIND_OPTIONS.find((k) => k.id === nextKind);
    const firstId = proposalOptions?.[meta?.optKey]?.[0]?.id ?? '';
    setProposalForm((f) => ({ ...f, kind: nextKind, targetId: firstId, newValue: '' }));
    setProposalError('');
  };

  const submitProposal = async (e) => {
    e.preventDefault();
    setProposalError('');
    const meta = PROPOSAL_KIND_OPTIONS.find((k) => k.id === proposalForm.kind);
    if (!proposalForm.targetId) {
      setProposalError(`Select a ${meta?.label?.toLowerCase() || 'target'} to propose.`);
      return;
    }
    if (meta?.needsValue && !proposalForm.newValue.trim()) {
      setProposalError(`Enter ${meta.valueLabel.toLowerCase()}.`);
      return;
    }
    const reason = proposalForm.reason.trim();
    if (reason.length < NOTE_MIN || reason.length > NOTE_MAX) {
      setProposalError(`Reason must be ${NOTE_MIN} to ${NOTE_MAX} characters.`);
      return;
    }
    setProposing(true);
    try {
      const created = await proposeSecondApproval({
        kind: proposalForm.kind,
        targetId: proposalForm.targetId,
        ...(meta?.needsValue ? { newValue: proposalForm.newValue.trim() } : {}),
        ...(proposalForm.startsOn ? { startsOn: proposalForm.startsOn } : {}),
        reason,
      });
      setProposeOpen(false);
      setToast(`${created.reference} (${created.kindLabel}) proposed and waiting for a second person.`);
      setReload((n) => n + 1);
    } catch (err) {
      setProposalError(errorText(err, 'Could not create proposal.'));
    } finally {
      setProposing(false);
    }
  };

  const items = data?.items ?? [];
  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
  const counts = data?.counts ?? { pending: 0, decided: 0 };

  const pick = useCallback((id) => {
    setSelectedId(id);
    setDecision('APPROVE');
    setNote('');
    setFormError('');
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!selected?.canDecide || saving) return;
    const text = note.trim();
    if (decision === 'REFUSE' && (text.length < NOTE_MIN || text.length > NOTE_MAX)) {
      setFormError(`A note of ${NOTE_MIN} to ${NOTE_MAX} characters is needed to refuse.`);
      return;
    }
    if (decision === 'APPROVE' && text && text.length < NOTE_MIN) {
      setFormError(`A note must be at least ${NOTE_MIN} characters, or leave it empty.`);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const result = await decideApproval(selected.id, { decision, ...(text ? { note: text } : {}) });
      setToast(
        result.status === 'REFUSED'
          ? `${result.reference} refused. Nothing changes.`
          : result.status === 'APPLIED'
            ? `${result.reference} approved and now in effect (${result.newValue}).`
            : `${result.reference} approved. ${result.newValue} starts on ${formatDate(result.startsOn)}.`,
      );
      setNote('');
      setReload((n) => n + 1);
    } catch (err) {
      setFormError(errorText(err, 'Could not save the decision.'));
      if (err?.status === 409) setReload((n) => n + 1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SuperAdminShell
      active="second-approvals"
      crumbs={[{ label: 'Super Admin' }, { label: 'Second-person Approvals' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search reference, property or who proposed…"
      helpText="Money changes (commission, fees, tax slabs, coupons, refunds, payout runs) take effect only after a second person approves them. You can never decide a change you proposed."
      toast={toast}
      onToast={setToast}
      secondApprovalsPending={data ? counts.pending : undefined}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Second-person Approvals</h1>
          <p className="sa-queue-sub">
            One list of everything that needs a second person: commission, fees, tax slabs, coupons, refunds, and payout runs.
          </p>
        </div>
        <div className="sa-head-actions">
          <span className="sa-pill sa-pill-amber">
            <ShieldAlert size={13} aria-hidden="true" /> {counts.pending} waiting for a second person
          </span>
          {!isAuditor && (
            <button type="button" className="sa-primary-cta sa-inline-cta" onClick={openProposeModal}>
              <Plus size={14} aria-hidden="true" /> Propose change
            </button>
          )}
        </div>
      </section>

      <div className="sa-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="sa-filter-tabs" role="tablist" aria-label="Approvals">
          {[
            ['PENDING', `Waiting (${counts.pending})`],
            ['DECIDED', `Decided (${counts.decided ?? 0})`],
            ['ALL', 'All'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`sa-filter-tab ${tab === key ? 'is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          className="sa-filter-select"
          aria-label="Filter by kind"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
        >
          {KIND_FILTERS.map(([val, label]) => {
            const count = val && counts.byKind ? counts.byKind[val] : null;
            return (
              <option key={val || 'all'} value={val}>
                {count != null ? `${label} (${count})` : label}
              </option>
            );
          })}
        </select>
      </div>

      {loadError ? (
        <SaErrorBlock message={loadError} onRetry={() => setReload((n) => n + 1)} />
      ) : !data ? (
        <SaLoadingBlock label="Loading approvals…" />
      ) : (
        <div className="sa-split-layout sa-split-layout--list-wide">
          <section className="sa-card sa-list-pane" aria-label="Changes">
            {items.length === 0 ? (
              <div className="sa-empty-state">
                {tab === 'PENDING' ? 'Nothing is waiting for a second person.' : 'No changes match this filter.'}
              </div>
            ) : (
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Kind</th>
                      <th>Proposed by</th>
                      <th>Old value</th>
                      <th>New value</th>
                      <th>Starts on</th>
                      <th>{tab === 'PENDING' ? 'Waiting since' : 'State'}</th>
                      <th aria-label="Delete" />
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className={selected?.id === item.id ? 'is-selected' : ''}
                        onClick={() => pick(item.id)}
                        style={{ cursor: 'pointer' }}
                        aria-selected={selected?.id === item.id}
                      >
                        <td>
                          <button type="button" className="sa-link-btn" onClick={(e) => { e.stopPropagation(); pick(item.id); }}>
                            <strong>{item.kindLabel}</strong>
                          </button>
                          <div className="sa-muted-sm">{item.subject}</div>
                        </td>
                        <td>
                          {item.proposedBy.name}
                          {item.proposedByMe ? <div className="sa-muted-sm">You</div> : null}
                        </td>
                        <td>{item.oldValue}</td>
                        <td><strong>{item.newValue}</strong></td>
                        <td>{item.startsOn ? formatDate(item.startsOn) : 'At once'}</td>
                        <td>
                          {item.status === 'PENDING' ? (
                            <span title={formatDateTime(item.proposedAt)}>
                              <Clock size={12} aria-hidden="true" /> {formatWaiting(waitingMinutes(item.proposedAt))}
                            </span>
                          ) : (
                            <span className={`sa-pill ${STATUS_PILL[item.status] ?? ''}`}>{item.statusLabel}</span>
                          )}
                        </td>
                        <td>
                          <TestDeleteButton
                            api={saTestDeleteApi}
                            path={`second-approvals/${item.id}`}
                            what="this approval"
                            onDeleted={() => { setToast('The approval was deleted.'); setReload((n) => n + 1); }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <SaPager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </section>

          <section className="sa-card sa-detail-pane" aria-label="Decision">
            {!selected ? (
              <div className="sa-empty-state">Pick a change on the left to see it and decide.</div>
            ) : (
              <>
                <div className="sa-detail-head">
                  <div>
                    <span className="sa-kicker">{selected.reference} · {selected.kindLabel}</span>
                    <h2>{selected.subject}</h2>
                    <p className="sa-muted-sm">
                      Proposed by <strong>{selected.proposedBy.name}</strong> ({selected.proposedBy.email}) · {formatDateTime(selected.proposedAt)}
                    </p>
                  </div>
                  <span className={`sa-pill ${STATUS_PILL[selected.status] ?? ''}`}>{selected.statusLabel}</span>
                </div>

                <div className="sa-info-box">
                  <strong>
                    {selected.kindLabel}: {selected.oldValue} → {selected.newValue}
                    {selected.startsOn ? ` · starts on ${formatDate(selected.startsOn)}` : ''}
                  </strong>
                  <p>{selected.reason}</p>
                  {selected.kind === 'COMMISSION' ? (
                    <p className="sa-muted-sm">Bookings already made keep the old value.</p>
                  ) : null}
                </div>

                {selected.status !== 'PENDING' ? (
                  <div className="sa-audit-box">
                    <div className="sa-audit-head">
                      {selected.status === 'REFUSED'
                        ? <XCircle size={16} aria-hidden="true" />
                        : <CheckCircle2 size={16} aria-hidden="true" />}
                      <strong>
                        {selected.status === 'REFUSED' ? 'Refused' : 'Approved'} by {selected.decidedBy?.name ?? '—'}
                      </strong>
                      <span>{formatDateTime(selected.decidedAt)}</span>
                    </div>
                    {selected.decisionNote ? <p>{selected.decisionNote}</p> : null}
                    {selected.status === 'APPLIED' ? (
                      <p className="sa-muted-sm">In effect since {formatDateTime(selected.appliedAt)}.</p>
                    ) : selected.status === 'APPROVED' ? (
                      <p className="sa-muted-sm">Takes effect on {formatDate(selected.startsOn)}.</p>
                    ) : null}
                    <small>Decisions are kept as they were and cannot be edited.</small>
                  </div>
                ) : selected.lockedReason ? (
                  <div className="sa-lock-banner" role="alert">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <div>
                      <strong>{selected.lockedReason}</strong>
                      <p>Another Super Admin has to approve or refuse it.</p>
                    </div>
                  </div>
                ) : !selected.canDecide ? (
                  <div className="sa-readonly-note">
                    {isAuditor ? 'Auditors look only: a Super Admin decides.' : 'Only a Super Admin can decide.'}
                  </div>
                ) : (
                  <form className="sa-decision-form" onSubmit={submit}>
                    <h3>Decision</h3>
                    {formError && <div className="sa-form-error" role="alert">{formError}</div>}

                    <div className="sa-field">
                      <span>Decision <strong className="sa-req">*</strong></span>
                      <div className="sa-seg-row" role="radiogroup" aria-label="Decision">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={decision === 'APPROVE'}
                          className={`sa-seg-btn ${decision === 'APPROVE' ? 'is-approve' : ''}`}
                          onClick={() => { setDecision('APPROVE'); setFormError(''); }}
                        >
                          <UserCheck size={15} aria-hidden="true" /> Approve
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={decision === 'REFUSE'}
                          className={`sa-seg-btn ${decision === 'REFUSE' ? 'is-reject' : ''}`}
                          onClick={() => { setDecision('REFUSE'); setFormError(''); }}
                        >
                          <XCircle size={15} aria-hidden="true" /> Refuse
                        </button>
                      </div>
                    </div>

                    <label className="sa-field sa-field-full">
                      <span>
                        Note {decision === 'REFUSE' ? <strong className="sa-req">*</strong> : <span className="sa-muted-sm">(optional)</span>}
                      </span>
                      <textarea
                        rows={3}
                        maxLength={NOTE_MAX}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={decision === 'REFUSE' ? 'Why is it refused? (10 to 500 characters)' : 'Anything you checked (optional, 10 to 500 characters)'}
                      />
                      <span className="sa-muted-sm">{note.trim().length}/{NOTE_MAX}</span>
                    </label>

                    <div className="sa-form-actions">
                      <button type="submit" disabled={saving} className={decision === 'APPROVE' ? 'sa-primary-btn' : 'sa-danger-btn'}>
                        {saving ? 'Saving…' : decision === 'APPROVE' ? 'Approve change' : 'Refuse change'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {proposeOpen && createPortal(
        (() => {
          const kindMeta = PROPOSAL_KIND_OPTIONS.find((k) => k.id === proposalForm.kind) ?? PROPOSAL_KIND_OPTIONS[0];
          const choices = proposalOptions?.[kindMeta.optKey] ?? [];
          const picked = choices.find((c) => c.id === proposalForm.targetId);
          return (
            <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !proposing && setProposeOpen(false)}>
              <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
                <div className="sa-modal-head">
                  <div>
                    <h2>Propose a second-person approval</h2>
                    <p>Another Super Admin must approve before this change takes effect.</p>
                  </div>
                  <button type="button" className="sa-modal-close" aria-label="Close" disabled={proposing} onClick={() => setProposeOpen(false)}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                <form onSubmit={submitProposal} noValidate>
                  <div className="sa-modal-body sa-mgmt-form">
                    {proposalError && <div className="sa-inline-error" role="alert">{proposalError}</div>}
                    <div className="sa-mgmt-form-grid">
                      <label className="sa-mgmt-field">
                        <span>Kind <span className="req-mark" aria-hidden="true">*</span></span>
                        <select value={proposalForm.kind} onChange={(e) => handleProposalKindChange(e.target.value)}>
                          {PROPOSAL_KIND_OPTIONS.map((k) => (
                            <option key={k.id} value={k.id}>{k.label}</option>
                          ))}
                        </select>
                      </label>

                      <label className="sa-mgmt-field">
                        <span>Starts on (optional)</span>
                        <input
                          type="date"
                          value={proposalForm.startsOn}
                          onChange={(e) => setProposalForm((f) => ({ ...f, startsOn: e.target.value }))}
                        />
                      </label>

                      <label className="sa-mgmt-field sa-mgmt-field--full">
                        <span>Target <span className="req-mark" aria-hidden="true">*</span></span>
                        <select
                          value={proposalForm.targetId}
                          onChange={(e) => setProposalForm((f) => ({ ...f, targetId: e.target.value }))}
                        >
                          {choices.length === 0 ? (
                            <option value="">No eligible records found</option>
                          ) : (
                            choices.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label} · Current: {c.currentValue}
                              </option>
                            ))
                          )}
                        </select>
                      </label>

                      {picked && (
                        <div className="sa-mgmt-field sa-mgmt-field--full">
                          <span>Current (Old value)</span>
                          <strong>{picked.currentValue}</strong>
                        </div>
                      )}

                      {kindMeta.needsValue && (
                        <label className="sa-mgmt-field sa-mgmt-field--full">
                          <span>{kindMeta.valueLabel} <span className="req-mark" aria-hidden="true">*</span></span>
                          <input
                            type="text"
                            maxLength={120}
                            placeholder={kindMeta.placeholder}
                            value={proposalForm.newValue}
                            onChange={(e) => setProposalForm((f) => ({ ...f, newValue: e.target.value }))}
                          />
                        </label>
                      )}

                      <label className="sa-mgmt-field sa-mgmt-field--full">
                        <span>Reason (10–500 characters) <span className="req-mark" aria-hidden="true">*</span></span>
                        <textarea
                          rows={3}
                          maxLength={500}
                          placeholder="Explain why this change is needed…"
                          value={proposalForm.reason}
                          onChange={(e) => setProposalForm((f) => ({ ...f, reason: e.target.value }))}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="sa-modal-foot">
                    <button type="button" className="sa-outline-btn" disabled={proposing} onClick={() => setProposeOpen(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={proposing || choices.length === 0}>
                      <Plus size={14} aria-hidden="true" />
                      {proposing ? 'Submitting…' : 'Submit for 2nd approval'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })(),
        document.body,
      )}
    </SuperAdminShell>
  );
}
