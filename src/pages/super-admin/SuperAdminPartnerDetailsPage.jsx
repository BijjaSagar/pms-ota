// PL06 — Partner details: 100% live from /api/v1/super-admin/manage/partners/:partnerId
// Head, Company & KYC, Relationship Manager, and live tabs: Properties, Team, Money (immutable), Tickets.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  IndianRupee,
  LifeBuoy,
  Mail,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  addPartnerTeamMember,
  assignPartnerRm,
  createPartnerTicket,
  getPartnerDetails,
  removePartnerTeamMember,
  updatePartnerStatus,
  updatePartnerTicket,
} from '../../lib/api/superAdminManagement.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { saTestDeleteApi } from '../../lib/api/superAdminApprovals.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
  formatDate,
  initials,
  isAbort,
} from './superAdminCommon.jsx';

const TABS = [
  ['properties', 'Properties', Building2],
  ['team', 'Team', Users],
  ['money', 'Money', IndianRupee],
  ['tickets', 'Tickets', LifeBuoy],
];

const PROP_STATUS_PILL = {
  LIVE: 'sa-pill-green',
  UNDER_REVIEW: 'sa-pill-amber',
  CHANGES_REQUESTED: 'sa-pill-amber',
  REJECTED: 'sa-pill-red',
  SUSPENDED: 'sa-pill-red',
};

const TICKET_STATUS_PILL = {
  OPEN: 'sa-pill-warm',
  IN_PROGRESS: 'sa-pill-blue',
  RESOLVED: 'sa-pill-green',
  CLOSED: 'sa-pill-muted',
};

const formatInr = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

export default function SuperAdminPartnerDetailsPage() {
  const { partnerId } = useParams();
  const navigate = useNavigate();
  const [toast, setToast] = useSaToast();
  const [tab, setTab] = useState('properties');
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);

  // Team member form
  const [teamForm, setTeamForm] = useState({ fullName: '', email: '', phone: '', role: 'Operations' });
  const [teamBusy, setTeamBusy] = useState(false);

  // Ticket form
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'General', priority: 'NORMAL', description: '' });
  const [ticketBusy, setTicketBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    getPartnerDetails(partnerId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [partnerId, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const partner = state.data?.partner ?? null;
  const rmOptions = state.data?.rmOptions ?? [];

  const handleAssignRm = async (nextRmId) => {
    if (!partner) return;
    setBusy(true);
    try {
      await assignPartnerRm(partner.id, nextRmId || null);
      const rmName = rmOptions.find((r) => r.id === nextRmId)?.fullName;
      setToast(nextRmId ? `Assigned to ${rmName}.` : 'Unassigned from RM.');
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not assign RM.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!partner) return;
    const nextStatus = partner.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setBusy(true);
    try {
      await updatePartnerStatus(partner.id, nextStatus);
      setToast(`${partner.fullName} is now ${nextStatus === 'ACTIVE' ? 'Active' : 'Suspended'}.`);
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not update partner status.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTeam = async (e) => {
    e.preventDefault();
    if (!partner) return;
    if (teamForm.fullName.trim().length < 2 || !teamForm.email.includes('@')) {
      setToast('Enter a valid name and email address.', 'error');
      return;
    }
    setTeamBusy(true);
    try {
      await addPartnerTeamMember(partner.id, {
        fullName: teamForm.fullName.trim(),
        email: teamForm.email.trim(),
        phone: teamForm.phone.trim() || undefined,
        role: teamForm.role.trim() || 'Operations',
      });
      setTeamForm({ fullName: '', email: '', phone: '', role: 'Operations' });
      setToast('Team member added.');
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not add team member.'), 'error');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleRemoveTeam = async (member) => {
    if (!partner) return;
    setTeamBusy(true);
    try {
      await removePartnerTeamMember(partner.id, member.id);
      setToast(`Removed ${member.fullName}.`);
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not remove team member.'), 'error');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!partner) return;
    if (ticketForm.subject.trim().length < 4) {
      setToast('Ticket subject must be at least 4 characters.', 'error');
      return;
    }
    setTicketBusy(true);
    try {
      await createPartnerTicket(partner.id, {
        subject: ticketForm.subject.trim(),
        category: ticketForm.category,
        priority: ticketForm.priority,
        description: ticketForm.description.trim() || undefined,
      });
      setTicketForm({ subject: '', category: 'General', priority: 'NORMAL', description: '' });
      setToast('Support ticket logged.');
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not create ticket.'), 'error');
    } finally {
      setTicketBusy(false);
    }
  };

  const handleUpdateTicketStatus = async (ticket, nextStatus) => {
    if (!partner) return;
    setTicketBusy(true);
    try {
      await updatePartnerTicket(partner.id, ticket.id, { status: nextStatus });
      setToast(`Ticket ${ticket.ticketNumber} marked ${nextStatus}.`);
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not update ticket.'), 'error');
    } finally {
      setTicketBusy(false);
    }
  };

  const company = partner?.company ?? {};
  const money = partner?.money ?? { summary: {}, payouts: [], ledgers: [] };
  const teamMembers = partner?.teamMembers ?? [];
  const tickets = partner?.tickets ?? [];

  return (
    <SuperAdminShell
      active="partners"
      crumbs={[
        { label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') },
        { label: 'Partners', onClick: () => navigate('/super-admin/partners') },
        { label: partner?.fullName || 'Partner details' },
      ]}
      onRefresh={reload}
      helpText="Inspect live partner company details, assigned Relationship Manager, properties, team contacts, immutable money ledger, and support tickets."
      toast={toast}
      onToast={setToast}
    >
      <div className="sa-back-row">
        <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/partners')}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to Partners
        </button>
      </div>

      {state.loading && !partner ? (
        <SaLoadingBlock label="Loading partner details…" />
      ) : state.error && !partner ? (
        <SaErrorBlock message={errorText(state.error, 'Could not load partner details.')} onRetry={reload} />
      ) : !partner ? (
        <div className="sa-card sa-empty-state">Partner not found.</div>
      ) : (
        <>
          {/* Head */}
          <section className="sa-card sa-detail-hero">
            <div className="sa-detail-hero-left">
              <span className="sa-reviewer-avatar is-lg" aria-hidden="true">{initials(partner.fullName)}</span>
              <div>
                <div className="sa-inline-badges">
                  <h1 className="sa-hero-title">{partner.fullName}</h1>
                  <span className={`sa-pill ${partner.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>
                    {partner.status}
                  </span>
                </div>
                <p className="sa-muted-sm">
                  <Mail size={13} aria-hidden="true" /> {partner.email} · {partner.propertyCount} {partner.propertyCount === 1 ? 'property' : 'properties'} ({partner.livePropertyCount} live)
                </p>
              </div>
            </div>
            <div className="sa-inline-actions">
              <button
                type="button"
                className={partner.status === 'ACTIVE' ? 'sa-danger-btn' : 'sa-primary-btn'}
                disabled={busy}
                onClick={handleToggleStatus}
              >
                {partner.status === 'ACTIVE'
                  ? <><Ban size={14} aria-hidden="true" /> Suspend partner</>
                  : <><CheckCircle2 size={14} aria-hidden="true" /> Reactivate partner</>}
              </button>
            </div>
          </section>

          {/* Company + Relationship Manager */}
          <div className="sa-two-col-grid">
            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><Building2 size={16} aria-hidden="true" /> Company &amp; KYC</h2>
                <p>Live legal &amp; payout metadata from this partner&apos;s properties.</p>
              </div>
              <dl className="sa-kv-grid">
                <div><dt>Legal entity</dt><dd>{company.legalName || 'Not submitted yet'}</dd></div>
                <div><dt>Primary city</dt><dd>{[company.primaryCity, company.primaryState].filter(Boolean).join(', ') || '—'}</dd></div>
                <div><dt>PAN (masked)</dt><dd className="sa-mono">{company.panLast4 ? `******${company.panLast4}` : '—'}</dd></div>
                <div><dt>GSTIN (masked)</dt><dd className="sa-mono">{company.hasGst && company.gstinLast4 ? `***********${company.gstinLast4}` : 'Not registered'}</dd></div>
                <div><dt>Bank account</dt><dd className="sa-mono">{company.accountLast4 ? `${company.bankName || 'Bank'} · ****${company.accountLast4}` : '—'}</dd></div>
                <div>
                  <dt>Bank verification</dt>
                  <dd>
                    <span className={`sa-pill ${company.bankVerificationStatus === 'VERIFIED' ? 'sa-pill-green' : 'sa-pill-muted'}`}>
                      <ShieldCheck size={12} aria-hidden="true" /> {company.bankVerificationStatus}
                    </span>
                  </dd>
                </div>
              </dl>
            </section>

            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><UserCheck size={16} aria-hidden="true" /> Relationship Manager</h2>
                <p>Assigned RM oversees all properties owned by this partner.</p>
              </div>
              <label className="sa-field sa-field-full">
                <span>Assigned RM</span>
                <select
                  value={partner.assignedRm?.id || ''}
                  disabled={busy}
                  onChange={(e) => handleAssignRm(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {rmOptions.map((rm) => {
                    const isCurrent = rm.id === partner.assignedRm?.id;
                    const isFull = !isCurrent && rm.assignedPartnerCount >= rm.maxPartners;
                    const isSuspended = rm.status !== 'ACTIVE';
                    return (
                      <option key={rm.id} value={rm.id} disabled={isFull || isSuspended}>
                        {rm.fullName} ({rm.assignedPartnerCount}/{rm.maxPartners} partners)
                        {isFull ? ' — Full' : isSuspended ? ' — Suspended' : ''}
                      </option>
                    );
                  })}
                </select>
              </label>
              {partner.assignedRm ? (
                <p className="sa-muted-sm">
                  Current RM: <strong>{partner.assignedRm.fullName}</strong> ({partner.assignedRm.email})
                </p>
              ) : (
                <p className="sa-muted-sm">No RM assigned yet. Select one above to assign all partner properties.</p>
              )}
              <dl className="sa-kv-grid" style={{ marginTop: 12 }}>
                <div><dt>Joined</dt><dd>{formatDate(partner.createdAt)}</dd></div>
                <div><dt>Last login</dt><dd>{partner.lastLoginAt ? formatDate(partner.lastLoginAt) : 'Never'}</dd></div>
              </dl>
            </section>
          </div>

          {/* Tabs: Properties, Team, Money, Tickets */}
          <section className="sa-card sa-tabs-card">
            <div className="sa-filter-tabs" role="tablist" aria-label="Partner detail sections">
              {TABS.map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={`sa-filter-tab ${tab === id ? 'is-active' : ''}`}
                  onClick={() => setTab(id)}
                >
                  <Icon size={14} aria-hidden="true" /> {label}
                  {id === 'properties' ? ` (${partner.properties.length})` : ''}
                  {id === 'team' ? ` (${teamMembers.length + 1})` : ''}
                  {id === 'tickets' ? ` (${tickets.length})` : ''}
                </button>
              ))}
            </div>

            {tab === 'properties' && (
              <div className="sa-tab-body">
                {partner.properties.length === 0 ? (
                  <p className="sa-muted-sm">This partner has not added any properties yet.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Property</th>
                          <th>Location</th>
                          <th>Rooms</th>
                          <th>Commission</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {partner.properties.map((prop) => (
                          <tr key={prop.id}>
                            <td>
                              <strong>{prop.name || 'Untitled property'}</strong>
                              <div className="sa-cell-sub sa-mono">{prop.reference || prop.hotelCode}</div>
                            </td>
                            <td>
                              <span className="sa-inline-meta">
                                <MapPin size={12} aria-hidden="true" />
                                {[prop.city, prop.state].filter(Boolean).join(', ') || '—'}
                              </span>
                            </td>
                            <td className="sa-mono">{prop.roomCount ?? 0}</td>
                            <td className="sa-mono">{(Number(prop.commissionRate || 0) * 100).toFixed(1)}%</td>
                            <td>
                              <span className={`sa-pill ${PROP_STATUS_PILL[prop.status] || 'sa-pill-muted'}`}>{prop.status}</span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="sa-outline-btn"
                                onClick={() => navigate(`/super-admin/properties/${prop.id}`)}
                              >
                                Manage <ArrowRight size={12} aria-hidden="true" />
                              </button>{' '}
                              <TestDeleteButton
                                api={saTestDeleteApi}
                                path={`properties/${prop.id}`}
                                property={prop.id}
                                what="this hotel"
                                onDeleted={() => { setToast('The hotel was deleted.'); reload(); }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'team' && (
              <div className="sa-tab-body">
                <div className="sa-table-wrap">
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>{partner.fullName}</strong></td>
                        <td>{partner.email}</td>
                        <td>—</td>
                        <td>Primary Owner</td>
                        <td><span className={`sa-pill ${partner.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>{partner.status}</span></td>
                        <td><span className="sa-muted-text">Account owner</span></td>
                      </tr>
                      {teamMembers.map((m) => (
                        <tr key={m.id}>
                          <td><strong>{m.fullName}</strong></td>
                          <td>{m.email}</td>
                          <td className="sa-mono">{m.phone || '—'}</td>
                          <td>{m.role}</td>
                          <td><span className={`sa-pill ${m.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>{m.status}</span></td>
                          <td>
                            <button type="button" className="sa-danger-btn" disabled={teamBusy} onClick={() => handleRemoveTeam(m)}>
                              <Trash2 size={12} aria-hidden="true" /> Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <form onSubmit={handleAddTeam} className="sa-form-grid" style={{ marginTop: 14 }}>
                  <label className="sa-field">
                    <span>Full name <strong className="sa-req">*</strong></span>
                    <input type="text" value={teamForm.fullName} onChange={(e) => setTeamForm((f) => ({ ...f, fullName: e.target.value }))} placeholder="Staff name" />
                  </label>
                  <label className="sa-field">
                    <span>Email <strong className="sa-req">*</strong></span>
                    <input type="email" value={teamForm.email} onChange={(e) => setTeamForm((f) => ({ ...f, email: e.target.value }))} placeholder="staff@hotel.com" />
                  </label>
                  <label className="sa-field">
                    <span>Phone</span>
                    <input type="text" value={teamForm.phone} onChange={(e) => setTeamForm((f) => ({ ...f, phone: e.target.value }))} placeholder="Optional" />
                  </label>
                  <label className="sa-field">
                    <span>Role</span>
                    <input type="text" value={teamForm.role} onChange={(e) => setTeamForm((f) => ({ ...f, role: e.target.value }))} placeholder="Reservations Manager" />
                  </label>
                  <div className="sa-form-actions sa-field-full">
                    <button type="submit" className="sa-primary-btn" disabled={teamBusy}>
                      <Plus size={14} aria-hidden="true" /> {teamBusy ? 'Adding…' : 'Add Team Member'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {tab === 'money' && (
              <div className="sa-tab-body">
                <p className="sa-readonly-note">
                  <ShieldCheck size={14} aria-hidden="true" />
                  Immutable financial ledger from PostgreSQL — money entries can never be edited or deleted.
                </p>

                <section className="sa-mgmt-kpis" style={{ marginBottom: 8 }}>
                  <div className="sa-card sa-mgmt-kpi">
                    <span>GROSS BOOKINGS</span>
                    <strong className="sa-mono">{formatInr(money.summary?.grossBookingAmount)}</strong>
                    <small>{money.summary?.totalBookings ?? 0} ledger entries</small>
                  </div>
                  <div className="sa-card sa-mgmt-kpi">
                    <span>PAYABLE TO PARTNER</span>
                    <strong className="sa-mono">{formatInr(money.summary?.totalPayable)}</strong>
                    <small>Commission: {formatInr(money.summary?.totalCommission)}</small>
                  </div>
                  <div className="sa-card sa-mgmt-kpi">
                    <span>TOTAL SETTLED</span>
                    <strong className="sa-mono">{formatInr(money.summary?.totalSettled)}</strong>
                    <small>{money.payouts?.length ?? 0} payouts recorded</small>
                  </div>
                </section>

                <h3 style={{ margin: '8px 0 0', fontSize: 14 }}>Payout Settlements</h3>
                {money.payouts.length === 0 ? (
                  <p className="sa-muted-sm">No payout settlements recorded for this partner yet.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Date</th>
                          <th>Bookings</th>
                          <th>Transferred</th>
                          <th>Bank</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {money.payouts.map((row) => (
                          <tr key={row.id}>
                            <td className="sa-mono"><strong>{row.reference}</strong></td>
                            <td className="sa-mono">{formatDate(row.createdAt)}</td>
                            <td className="sa-mono">{row.bookingsCount}</td>
                            <td className="sa-mono"><strong>{formatInr(row.transferredAmount)}</strong></td>
                            <td className="sa-mono">{row.bankAccountLast4 ? `****${row.bankAccountLast4}` : '—'}</td>
                            <td><span className="sa-pill sa-pill-green">{row.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h3 style={{ margin: '14px 0 0', fontSize: 14 }}>Recent Booking Payment Ledger</h3>
                {money.ledgers.length === 0 ? (
                  <p className="sa-muted-sm">No booking ledger entries for this partner yet.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>PNR</th>
                          <th>Date</th>
                          <th>Gross</th>
                          <th>Commission + GST</th>
                          <th>TDS</th>
                          <th>Payable</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {money.ledgers.map((row) => (
                          <tr key={row.id}>
                            <td className="sa-mono"><strong>{row.pnr}</strong></td>
                            <td className="sa-mono">{formatDate(row.createdAt)}</td>
                            <td className="sa-mono">{formatInr(row.bookingAmount)}</td>
                            <td className="sa-mono">{formatInr(row.commissionAmount + row.commissionGstAmount)}</td>
                            <td className="sa-mono">{formatInr(row.tdsAmount)}</td>
                            <td className="sa-mono"><strong>{formatInr(row.payableToProperty)}</strong></td>
                            <td><span className="sa-pill sa-pill-muted">{row.settlementStatus}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'tickets' && (
              <div className="sa-tab-body">
                {tickets.length === 0 ? (
                  <p className="sa-muted-sm">No support tickets logged for this partner yet.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Ticket</th>
                          <th>Subject &amp; Category</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Updated</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tickets.map((t) => (
                          <tr key={t.id}>
                            <td className="sa-mono"><strong>{t.ticketNumber}</strong></td>
                            <td>
                              <strong>{t.subject}</strong>
                              <div className="sa-cell-sub">{t.category}{t.description ? ` · ${t.description}` : ''}</div>
                            </td>
                            <td>{t.priority}</td>
                            <td><span className={`sa-pill ${TICKET_STATUS_PILL[t.status] || 'sa-pill-muted'}`}>{t.status}</span></td>
                            <td className="sa-mono">{formatDate(t.updatedAt)}</td>
                            <td>
                              <select
                                className="sa-filter-select"
                                value={t.status}
                                disabled={ticketBusy}
                                onChange={(e) => handleUpdateTicketStatus(t, e.target.value)}
                              >
                                <option value="OPEN">Open</option>
                                <option value="IN_PROGRESS">In progress</option>
                                <option value="RESOLVED">Resolved</option>
                                <option value="CLOSED">Closed</option>
                              </select>{' '}
                              <TestDeleteButton
                                api={saTestDeleteApi}
                                path={`partners/${partner.id}/tickets/${t.id}`}
                                what={`ticket ${t.ticketNumber}`}
                                onDeleted={() => { setToast(`Ticket ${t.ticketNumber} deleted.`); reload(); }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <form onSubmit={handleCreateTicket} className="sa-form-grid" style={{ marginTop: 14 }}>
                  <label className="sa-field sa-field-full">
                    <span>New Ticket Subject <strong className="sa-req">*</strong></span>
                    <input type="text" value={ticketForm.subject} onChange={(e) => setTicketForm((f) => ({ ...f, subject: e.target.value }))} placeholder="e.g. Payout settlement inquiry or GST invoice request" />
                  </label>
                  <label className="sa-field">
                    <span>Category</span>
                    <select value={ticketForm.category} onChange={(e) => setTicketForm((f) => ({ ...f, category: e.target.value }))}>
                      <option value="General">General</option>
                      <option value="Payouts & Finance">Payouts &amp; Finance</option>
                      <option value="Property Listing">Property Listing</option>
                      <option value="Rates & Inventory">Rates &amp; Inventory</option>
                      <option value="Account Access">Account Access</option>
                    </select>
                  </label>
                  <label className="sa-field">
                    <span>Priority</span>
                    <select value={ticketForm.priority} onChange={(e) => setTicketForm((f) => ({ ...f, priority: e.target.value }))}>
                      <option value="LOW">Low</option>
                      <option value="NORMAL">Normal</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </label>
                  <label className="sa-field sa-field-full">
                    <span>Description (optional)</span>
                    <textarea rows={2} value={ticketForm.description} onChange={(e) => setTicketForm((f) => ({ ...f, description: e.target.value }))} placeholder="Details of the partner request…" />
                  </label>
                  <div className="sa-form-actions sa-field-full">
                    <button type="submit" className="sa-primary-btn" disabled={ticketBusy}>
                      <Plus size={14} aria-hidden="true" /> {ticketBusy ? 'Logging…' : 'Log Support Ticket'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </>
      )}
    </SuperAdminShell>
  );
}
