// PL08 — Second-person approvals (Decision: 2 fields — Approve/Reject + mandatory reason).
// Enforces the platform rule: a Super Admin can NEVER approve an entry they made themselves.
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const INITIAL_QUEUE = [
  {
    id: '2PA-4018',
    category: 'Listing rejection (Fake documents)',
    subject: 'Budget Rooms Andheri · Shree Enterprises',
    summary: 'PAN card & GST certificate failed government verification. Rejecting with 30-day resubmit block + partner suspension.',
    requestedByName: 'Arjun Joshi',
    requestedByEmail: 'arjun.joshi@triponx.local',
    requestedAt: '30 Dec 2026, 09:42 AM',
    risk: 'High risk',
    status: 'PENDING',
    decision: null,
  },
  {
    id: '2PA-4015',
    category: 'Bank account change (Name mismatch)',
    subject: 'Hotel Lotus Inn · Nashik',
    summary: 'Partner changed payout account to Kotak Bank (****9932). Account holder "S PATIL TRADERS" differs from PAN legal name.',
    requestedByName: 'Neha Shah',
    requestedByEmail: 'neha.shah@triponx.local',
    requestedAt: '30 Dec 2026, 08:15 AM',
    risk: 'High risk',
    status: 'PENDING',
    decision: null,
  },
  {
    id: '2PA-4012',
    category: 'Commission override (< 10%)',
    subject: 'The Deccan Verandah Homestay · Coorg',
    summary: 'Requested commission adjustment from 20% to 8% for Q1 promotional partnership.',
    requestedByName: 'Super Admin',
    requestedByEmail: 'superadmin@triponx.local',
    requestedAt: '29 Dec 2026, 06:10 PM',
    risk: 'Policy limit',
    status: 'PENDING',
    decision: null,
  },
  {
    id: '2PA-4009',
    category: 'Payout release above ₹5,00,000',
    subject: 'Sapphire Hotels Pvt Ltd · Pune',
    summary: 'Monthly settlement batch ₹6,42,800 cleared bank verification and awaits second sign-off.',
    requestedByName: 'Priya Menon',
    requestedByEmail: 'priya.menon@triponx.local',
    requestedAt: '29 Dec 2026, 03:20 PM',
    risk: 'Money limit',
    status: 'APPROVED',
    decision: {
      verdict: 'APPROVED',
      by: 'Rohit Deshmukh',
      at: '29 Dec 2026, 04:05 PM',
      note: 'Verified GST invoice and bank penny-drop status before release.',
    },
  },
];

export default function SuperAdminSecondApprovalsPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('PENDING');
  const [items, setItems] = useState(INITIAL_QUEUE);
  const [selectedId, setSelectedId] = useState(INITIAL_QUEUE[0].id);
  const [verdict, setVerdict] = useState('APPROVED');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');

  const myEmail = String(admin?.email || 'superadmin@triponx.local').toLowerCase();
  const myName = admin?.fullName || admin?.name || admin?.email || 'Super Admin';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab !== 'ALL' && item.status !== tab) return false;
      if (!q) return true;
      return `${item.id} ${item.category} ${item.subject} ${item.requestedByName}`.toLowerCase().includes(q);
    });
  }, [items, tab, search]);

  const selected = useMemo(
    () => filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const isOwnEntry = selected
    ? selected.requestedByEmail.toLowerCase() === myEmail
    : false;

  const pendingCount = items.filter((i) => i.status === 'PENDING').length;

  const handleDecide = (e) => {
    e.preventDefault();
    setFormError('');
    if (!selected || selected.status !== 'PENDING') return;
    if (isOwnEntry) {
      setFormError('Rule violation: you cannot approve or decide an entry you created yourself.');
      return;
    }
    if (reason.trim().length < 10) {
      setFormError('Enter an audit reason of at least 10 characters.');
      return;
    }
    const nowLabel = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    setItems((prev) =>
      prev.map((item) =>
        item.id === selected.id
          ? {
              ...item,
              status: verdict,
              decision: { verdict, by: myName, at: nowLabel, note: reason.trim() },
            }
          : item,
      ),
    );
    setReason('');
    setToast(`${selected.id} marked ${verdict === 'APPROVED' ? 'Approved' : 'Rejected'} (logged immutably).`);
  };

  return (
    <SuperAdminShell
      active="second-approvals"
      crumbs={[{ label: 'Super Admin' }, { label: 'Second-person Approvals' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search ID, property, category or requester…"
      helpText="Sensitive actions (fake-document rejections, bank mismatches, commission overrides, high-value payouts) require a second Super Admin. You can never approve your own entry."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Second-Person Approvals</h1>
          <p className="sa-queue-sub">
            Four-eyes sign-off for high-risk decisions, money limits, and policy overrides. Entries you created are locked for another Super Admin.
          </p>
        </div>
        <span className="sa-pill sa-pill-amber">
          <ShieldAlert size={13} aria-hidden="true" /> {pendingCount} waiting for 2nd sign-off
        </span>
      </section>

      <div className="sa-toolbar">
        <div className="sa-filter-tabs" role="tablist">
          {[
            ['PENDING', `Pending (${pendingCount})`],
            ['APPROVED', 'Approved'],
            ['REJECTED', 'Rejected'],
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
      </div>

      <div className="sa-split-layout">
        <section className="sa-card sa-list-pane">
          {filtered.length === 0 ? (
            <div className="sa-empty-state">No second-person approval items match this filter.</div>
          ) : (
            <div className="sa-queue-list">
              {filtered.map((item) => {
                const own = item.requestedByEmail.toLowerCase() === myEmail;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sa-queue-row ${selected?.id === item.id ? 'is-selected' : ''}`}
                    onClick={() => { setSelectedId(item.id); setFormError(''); }}
                  >
                    <div className="sa-queue-row-top">
                      <strong>{item.subject}</strong>
                      <span className={`sa-pill ${item.status === 'APPROVED' ? 'sa-pill-green' : item.status === 'REJECTED' ? 'sa-pill-red' : 'sa-pill-amber'}`}>
                        {item.status === 'PENDING' ? item.risk : item.status}
                      </span>
                    </div>
                    <p className="sa-queue-row-cat">{item.category}</p>
                    <div className="sa-queue-row-meta">
                      <span>{item.id} · By {item.requestedByName}</span>
                      {own && item.status === 'PENDING' && (
                        <span className="sa-own-lock"><Lock size={11} aria-hidden="true" /> Your entry</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="sa-card sa-detail-pane">
          {!selected ? (
            <div className="sa-empty-state">Select an entry on the left to review and decide.</div>
          ) : (
            <>
              <div className="sa-detail-head">
                <div>
                  <span className="sa-kicker">{selected.id} · {selected.category}</span>
                  <h2>{selected.subject}</h2>
                  <p className="sa-muted-sm">
                    Submitted by <strong>{selected.requestedByName}</strong> ({selected.requestedByEmail}) · {selected.requestedAt}
                  </p>
                </div>
                <span className={`sa-pill ${selected.status === 'APPROVED' ? 'sa-pill-green' : selected.status === 'REJECTED' ? 'sa-pill-red' : 'sa-pill-amber'}`}>
                  {selected.status}
                </span>
              </div>

              <div className="sa-info-box">
                <strong>Summary of proposed action</strong>
                <p>{selected.summary}</p>
              </div>

              {selected.status !== 'PENDING' && selected.decision ? (
                <div className="sa-audit-box">
                  <div className="sa-audit-head">
                    {selected.decision.verdict === 'APPROVED'
                      ? <CheckCircle2 size={16} aria-hidden="true" />
                      : <XCircle size={16} aria-hidden="true" />}
                    <strong>
                      {selected.decision.verdict === 'APPROVED' ? 'Approved' : 'Rejected'} by {selected.decision.by}
                    </strong>
                    <span>{selected.decision.at}</span>
                  </div>
                  <p>{selected.decision.note}</p>
                  <small>Audit entries are immutable and cannot be edited or deleted.</small>
                </div>
              ) : isOwnEntry ? (
                <div className="sa-lock-banner" role="alert">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div>
                    <strong>Four-eyes policy: cannot self-approve</strong>
                    <p>You created this request. Another Super Admin must sign in to approve or reject it.</p>
                  </div>
                </div>
              ) : (
                <form className="sa-decision-form" onSubmit={handleDecide}>
                  <h3>Your second-person decision</h3>
                  {formError && <div className="sa-form-error" role="alert">{formError}</div>}

                  <div className="sa-field">
                    <span>Decision <strong className="sa-req">*</strong></span>
                    <div className="sa-seg-row" role="radiogroup" aria-label="Decision">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={verdict === 'APPROVED'}
                        className={`sa-seg-btn ${verdict === 'APPROVED' ? 'is-approve' : ''}`}
                        onClick={() => setVerdict('APPROVED')}
                      >
                        <UserCheck size={15} aria-hidden="true" /> Approve action
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={verdict === 'REJECTED'}
                        className={`sa-seg-btn ${verdict === 'REJECTED' ? 'is-reject' : ''}`}
                        onClick={() => setVerdict('REJECTED')}
                      >
                        <XCircle size={15} aria-hidden="true" /> Reject action
                      </button>
                    </div>
                  </div>

                  <label className="sa-field sa-field-full">
                    <span>Audit note / reason <strong className="sa-req">*</strong></span>
                    <textarea
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain what you verified before approving or rejecting (min 10 characters)…"
                    />
                  </label>

                  <div className="sa-form-actions">
                    <button
                      type="submit"
                      className={verdict === 'APPROVED' ? 'sa-primary-btn' : 'sa-danger-btn'}
                    >
                      {verdict === 'APPROVED' ? 'Confirm approval' : 'Confirm rejection'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </SuperAdminShell>
  );
}
