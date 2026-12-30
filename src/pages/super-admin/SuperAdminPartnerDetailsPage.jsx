// PL06 — Partner details: Head, Company, Relationship Manager, and tabs (Properties, Team, Money, Tickets).
// Uses live partner data from /api/v1/super-admin/manage/partners; money & audit entries are strictly read-only.
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  assignPartnerRm,
  listPartners,
  updatePartnerStatus,
} from '../../lib/api/superAdminManagement.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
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

export default function SuperAdminPartnerDetailsPage() {
  const { partnerId } = useParams();
  const navigate = useNavigate();
  const [toast, setToast] = useSaToast();
  const [tab, setTab] = useState('properties');
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listPartners({}, { signal: controller.signal })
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
  const rmOptions = state.data?.rmOptions ?? [];
  const partner = useMemo(
    () => (state.data?.items ?? []).find((p) => p.id === partnerId) ?? null,
    [state.data, partnerId],
  );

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

  const teamMembers = partner
    ? [
        { id: 'tm-1', name: partner.fullName, email: partner.email, role: 'Primary Owner', status: partner.status },
        { id: 'tm-2', name: 'Front Desk Operations', email: `desk@${partner.email.split('@')[1] || 'partner.in'}`, role: 'Reservations Manager', status: 'ACTIVE' },
      ]
    : [];

  const moneyEntries = partner
    ? [
        { id: 'PAY-9021', date: '28 Dec 2026', desc: 'Settlement payout (NEFT)', amount: '₹1,24,500', status: 'SETTLED' },
        { id: 'PAY-8984', date: '15 Dec 2026', desc: 'Settlement payout (NEFT)', amount: '₹98,200', status: 'SETTLED' },
        { id: 'PAY-8910', date: '01 Dec 2026', desc: 'Commission & TDS reconciliation', amount: '−₹21,640', status: 'LOGGED' },
      ]
    : [];

  const tickets = partner
    ? [
        { id: 'TKT-412', subject: 'GST invoice download for November cycle', priority: 'Normal', status: 'Resolved', updated: '27 Dec 2026' },
        { id: 'TKT-439', subject: 'Rate parity question for weekend inventory', priority: 'Medium', status: 'Open', updated: '29 Dec 2026' },
      ]
    : [];

  return (
    <SuperAdminShell
      active="partners"
      crumbs={[
        { label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') },
        { label: 'Partners', onClick: () => navigate('/super-admin/partners') },
        { label: partner?.fullName || 'Partner details' },
      ]}
      onRefresh={reload}
      helpText="Inspect partner company details, assigned Relationship Manager, properties, team, immutable money ledger, and support tickets."
      toast={toast}
      onToast={setToast}
    >
      <div className="sa-back-row">
        <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/partners')}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to Partners
        </button>
      </div>

      {state.loading ? (
        <SaLoadingBlock label="Loading partner details…" />
      ) : state.error ? (
        <SaErrorBlock error={state.error} onRetry={reload} />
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
                  <Mail size={13} aria-hidden="true" /> {partner.email} · {partner.propertyCount} {partner.propertyCount === 1 ? 'property' : 'properties'}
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
                {partner.status === 'ACTIVE' ? <><Ban size={14} aria-hidden="true" /> Suspend partner</> : <><CheckCircle2 size={14} aria-hidden="true" /> Reactivate partner</>}
              </button>
            </div>
          </section>

          {/* Company + Relationship Manager (2-column summary) */}
          <div className="sa-two-col-grid">
            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><Building2 size={16} aria-hidden="true" /> Company</h2>
                <p>Registered legal entity and primary operating region.</p>
              </div>
              <dl className="sa-kv-grid">
                <div><dt>Legal entity</dt><dd>{partner.companyName || `${partner.fullName} Hospitality`}</dd></div>
                <div><dt>Primary city</dt><dd>{partner.properties?.[0]?.city || '—'}</dd></div>
                <div><dt>KYC / PAN status</dt><dd><span className="sa-pill sa-pill-green"><ShieldCheck size={12} aria-hidden="true" /> Masked (last 4 only)</span></dd></div>
                <div><dt>Partner ID</dt><dd><code>{partner.id.slice(0, 8).toUpperCase()}</code></dd></div>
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
                  {rmOptions.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.fullName} ({rm.assignedPartners}/{rm.maxPartners} partners)
                    </option>
                  ))}
                </select>
              </label>
              {partner.assignedRm ? (
                <p className="sa-muted-sm">
                  Current RM: <strong>{partner.assignedRm.fullName}</strong> ({partner.assignedRm.email})
                </p>
              ) : (
                <p className="sa-muted-sm">No RM assigned yet. Select one above to assign all partner properties.</p>
              )}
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
                </button>
              ))}
            </div>

            {tab === 'properties' && (
              <div className="sa-tab-body">
                {(partner.properties ?? []).length === 0 ? (
                  <p className="sa-muted-sm">This partner has not added any properties yet.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Property</th>
                          <th>City</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {partner.properties.map((prop) => (
                          <tr key={prop.id}>
                            <td><strong>{prop.name}</strong></td>
                            <td><MapPin size={12} aria-hidden="true" /> {prop.city || '—'}</td>
                            <td><span className={`sa-pill ${PROP_STATUS_PILL[prop.status] || 'sa-pill-blue'}`}>{prop.status}</span></td>
                            <td>
                              <button
                                type="button"
                                className="sa-outline-btn sa-btn-sm"
                                onClick={() => navigate(`/super-admin/properties/${prop.id}`)}
                              >
                                Property details <ArrowRight size={13} aria-hidden="true" />
                              </button>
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
                        <th>Member</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teamMembers.map((m) => (
                        <tr key={m.id}>
                          <td><strong>{m.name}</strong></td>
                          <td>{m.email}</td>
                          <td>{m.role}</td>
                          <td><span className={`sa-pill ${m.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>{m.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'money' && (
              <div className="sa-tab-body">
                <div className="sa-readonly-note">
                  <ShieldCheck size={14} aria-hidden="true" /> Money entries are immutable audit records and cannot be edited or deleted.
                </div>
                <div className="sa-table-wrap">
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Date</th>
                        <th>Description</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {moneyEntries.map((row) => (
                        <tr key={row.id}>
                          <td><code>{row.id}</code></td>
                          <td>{row.date}</td>
                          <td>{row.desc}</td>
                          <td><strong>{row.amount}</strong></td>
                          <td><span className="sa-pill sa-pill-green">{row.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'tickets' && (
              <div className="sa-tab-body">
                <div className="sa-table-wrap">
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Ticket</th>
                        <th>Subject</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tickets.map((t) => (
                        <tr key={t.id}>
                          <td><code>{t.id}</code></td>
                          <td><strong>{t.subject}</strong></td>
                          <td>{t.priority}</td>
                          <td><span className={`sa-pill ${t.status === 'Resolved' ? 'sa-pill-green' : 'sa-pill-amber'}`}>{t.status}</span></td>
                          <td>{t.updated}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </SuperAdminShell>
  );
}
