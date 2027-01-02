// PL05 — Partners: full search (company, owner, email, mobile, PAN last 4, reference),
// 5 statuses (Registered, Verified, Active, Suspended, Closed), RM & City/State filters,
// all 8 PL05 columns, Open button -> PL06, and server-logged CSV Export.
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import {
  assignPartnerRm,
  exportPartners,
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
  useDebounced,
} from './superAdminCommon.jsx';

const STATUS_TABS = [
  ['', 'All'],
  ['REGISTERED', 'Registered'],
  ['VERIFIED', 'Verified'],
  ['ACTIVE', 'Active'],
  ['SUSPENDED', 'Suspended'],
  ['CLOSED', 'Closed'],
];

const LIFECYCLE_PILL = {
  ACTIVE: { cls: 'sa-pill-green', label: 'Active' },
  VERIFIED: { cls: 'sa-pill-blue', label: 'Verified' },
  REGISTERED: { cls: 'sa-pill-amber', label: 'Registered' },
  SUSPENDED: { cls: 'sa-pill-red', label: 'Suspended' },
  CLOSED: { cls: 'sa-pill-red', label: 'Closed' },
};

const PROP_STATUS_PILL = {
  LIVE: 'sa-pill-green',
  UNDER_REVIEW: 'sa-pill-amber',
  CHANGES_REQUESTED: 'sa-pill-amber',
  REJECTED: 'sa-pill-red',
  SUSPENDED: 'sa-pill-red',
  DRAFT: 'sa-pill-blue',
  DEACTIVATED: 'sa-pill-red',
};

function fmtIndianDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export default function SuperAdminPartnersPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || '');
  const [rmFilter, setRmFilter] = useState(() => searchParams.get('rmId') || '');
  const [cityStateFilter, setCityStateFilter] = useState(() => searchParams.get('cityState') || '');
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listPartners(
      { q, status: statusFilter, rmId: rmFilter, cityState: cityStateFilter },
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [q, statusFilter, rmFilter, cityStateFilter, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const handleAssignRm = async (partner, nextRmId) => {
    setBusyId(partner.id);
    try {
      await assignPartnerRm(partner.id, nextRmId || null);
      const rmName = (state.data?.rmOptions ?? []).find((r) => r.id === nextRmId)?.fullName;
      setToast(
        nextRmId
          ? `${partner.fullName} (and all ${partner.propertyCount} properties) assigned to ${rmName}.`
          : `${partner.fullName} unassigned from RM.`,
      );
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not assign RM.'), 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleToggleStatus = async (partner) => {
    const nextStatus = partner.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setBusyId(partner.id);
    try {
      await updatePartnerStatus(partner.id, nextStatus);
      setToast(`${partner.fullName} is now ${nextStatus === 'ACTIVE' ? 'Active' : 'Suspended'}.`);
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not update partner status.'), 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await exportPartners({
        q,
        status: statusFilter,
        rmId: rmFilter,
        cityState: cityStateFilter,
      });
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || `triponx-partners-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setToast(`Exported ${res.rowCount} ${res.rowCount === 1 ? 'partner' : 'partners'} (logged in audit trail).`);
    } catch (error) {
      setToast(errorText(error, 'Could not export partners list.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const items = state.data?.items ?? [];
  const rmOptions = state.data?.rmOptions ?? [];
  const cityStateOptions = state.data?.cityStateOptions ?? [];
  const summary = state.data?.summary ?? {};

  return (
    <SuperAdminShell
      active="partners"
      crumbs={[{ label: 'Super Admin' }, { label: 'Partners' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search company, owner, email, mobile, PAN (last 4) or reference…"
      onRefresh={reload}
      helpText="All partner companies. Filter by status, Relationship Manager, or city/state, inspect live vs total properties, 30-day bookings, open tickets, and export the filtered list (exports are logged)."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Partners</h1>
          <p className="sa-queue-sub">
            All partner companies, Relationship Manager assignments, live vs total properties, bookings, and support tickets.
          </p>
        </div>
        <div className="sa-head-actions">
          <button
            type="button"
            className="sa-outline-btn"
            disabled={exporting || state.loading}
            onClick={handleExport}
          >
            <Download size={14} aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export'}
          </button>
          <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/rms')}>
            Manage RMs <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Summary Cards (PL05: Partners, active, assigned, unassigned and live properties) */}
      <section className="sa-mgmt-kpis sa-partners-kpis" aria-label="Partner summary">
        <div className="sa-card sa-mgmt-kpi">
          <span>PARTNERS</span>
          <strong>{summary.totalPartners ?? 0}</strong>
          <small>{summary.activePartners ?? 0} active</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>ASSIGNED</span>
          <strong>{summary.assignedPartners ?? 0}</strong>
          <small>With a Relationship Manager</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>UNASSIGNED</span>
          <strong>{summary.unassignedPartners ?? 0}</strong>
          <small>Needs RM assignment</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>LIVE PROPERTIES</span>
          <strong>{summary.liveProperties ?? 0}</strong>
          <small>{summary.totalProperties ?? 0} total properties</small>
        </div>
      </section>

      {/* Filters: Status (5 states), Relationship Manager, City & State */}
      <section className="sa-card sa-filter-bar" aria-label="Filter partners">
        <div className="sa-filter-pills" role="tablist">
          {STATUS_TABS.map(([val, label]) => (
            <button
              key={val || 'all'}
              type="button"
              role="tab"
              aria-selected={statusFilter === val}
              className={`sa-filter-pill ${statusFilter === val ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sa-filter-selects">
          <select
            className="sa-filter-select"
            aria-label="Filter by Relationship Manager"
            value={rmFilter}
            onChange={(e) => setRmFilter(e.target.value)}
          >
            <option value="">All RMs</option>
            <option value="unassigned">Unassigned only</option>
            {rmOptions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullName} ({r.assignedPartnerCount}/{r.maxPartners})
              </option>
            ))}
          </select>

          <select
            className="sa-filter-select"
            aria-label="Filter by City, state"
            value={cityStateFilter}
            onChange={(e) => setCityStateFilter(e.target.value)}
          >
            <option value="">All cities &amp; states</option>
            {cityStateOptions.map((cs) => (
              <option key={cs} value={cs}>
                {cs}
              </option>
            ))}
          </select>
        </div>
      </section>

      {state.error && !state.data ? (
        <SaErrorBlock message={errorText(state.error, 'Could not load partners.')} onRetry={reload} />
      ) : state.loading && !state.data ? (
        <SaLoadingBlock label="Loading partners…" />
      ) : items.length === 0 ? (
        <div className="sa-card sa-queue-empty">
          <h3>No matching partners</h3>
          <p>Try clearing your search or switching status, RM, or city/state filters.</p>
        </div>
      ) : (
        <div className="sa-card sa-partners-table-wrap">
          <table className="sa-partners-table">
            <thead>
              <tr>
                <th>Partner &amp; reference</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Relationship Manager</th>
                <th>Properties live / all</th>
                <th>Bookings 30 days</th>
                <th>Open tickets</th>
                <th>Registered on</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {items.map((partner) => {
                const expanded = expandedId === partner.id;
                const currentRmId = partner.assignedRm?.id ?? '';
                const pill = LIFECYCLE_PILL[partner.lifecycleStatus] ?? LIFECYCLE_PILL.ACTIVE;

                return (
                  <Fragment key={partner.id}>
                    <tr>
                      <td>
                        <div className="sa-pt-partner-cell">
                          <span className="sa-reviewer-avatar sa-pt-avatar">
                            {initials(partner.companyName || partner.fullName)}
                          </span>
                          <div>
                            <strong className="sa-pt-title">{partner.companyName || partner.fullName}</strong>
                            <div className="sa-pt-sub">
                              <span className="sa-prop-id">{partner.reference}</span>
                              {partner.panLast4 && <span> · PAN ••••••{partner.panLast4}</span>}
                            </div>
                            {partner.cityStates?.length > 0 && (
                              <div className="sa-pt-sub">
                                <MapPin size={11} aria-hidden="true" style={{ verticalAlign: -1 }} />{' '}
                                {partner.cityStates.slice(0, 2).join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="sa-pt-owner-cell">
                          <strong>{partner.fullName}</strong>
                          <span className="sa-pt-sub">
                            <Mail size={11} aria-hidden="true" style={{ verticalAlign: -1 }} /> {partner.email}
                          </span>
                          {partner.mobile && (
                            <span className="sa-pt-sub">
                              <Phone size={11} aria-hidden="true" style={{ verticalAlign: -1 }} /> {partner.mobile}
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className={`sa-pill ${pill.cls}`}>{pill.label}</span>
                      </td>

                      <td>
                        <select
                          className="sa-filter-select sa-pt-rm-select"
                          aria-label={`Assign Relationship Manager for ${partner.fullName}`}
                          value={currentRmId}
                          disabled={busyId === partner.id}
                          onChange={(e) => handleAssignRm(partner, e.target.value)}
                        >
                          <option value="">Unassigned</option>
                          {rmOptions.map((rm) => {
                            const isCurrent = rm.id === currentRmId;
                            const isFull = !isCurrent && rm.assignedPartnerCount >= rm.maxPartners;
                            const isSuspended = rm.status !== 'ACTIVE';
                            return (
                              <option key={rm.id} value={rm.id} disabled={isFull || isSuspended}>
                                {rm.fullName} ({rm.assignedPartnerCount}/{rm.maxPartners})
                                {isFull ? ' — Full' : isSuspended ? ' — Suspended' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </td>

                      <td className="sa-pt-num">
                        <button
                          type="button"
                          className="sa-link-btn sa-pt-prop-toggle"
                          disabled={partner.propertyCount === 0}
                          onClick={() => setExpandedId(expanded ? null : partner.id)}
                          title={partner.propertyCount > 0 ? 'Show properties' : 'No properties yet'}
                        >
                          <strong>{partner.livePropertyCount}</strong> / {partner.propertyCount}
                          {partner.propertyCount > 0 && (
                            expanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />
                          )}
                        </button>
                      </td>

                      <td className="sa-pt-num">
                        <strong>{partner.bookings30d ?? 0}</strong>
                      </td>

                      <td className="sa-pt-num">
                        <span className={partner.openTicketCount > 0 ? 'sa-pill sa-pill-amber' : 'sa-pt-muted'}>
                          {partner.openTicketCount ?? 0}
                        </span>
                      </td>

                      <td className="sa-pt-date">
                        {fmtIndianDate(partner.createdAt)}
                      </td>

                      <td>
                        <div className="sa-row-actions">
                          <button
                            type="button"
                            className="sa-outline-btn"
                            onClick={() => navigate(`/super-admin/partners/${partner.id}`)}
                          >
                            Open <ArrowRight size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className={`sa-outline-btn ${partner.status === 'ACTIVE' ? 'sa-danger-btn' : ''}`}
                            disabled={busyId === partner.id}
                            onClick={() => handleToggleStatus(partner)}
                          >
                            {partner.status === 'ACTIVE' ? (
                              <><Ban size={13} aria-hidden="true" /> Suspend</>
                            ) : (
                              <><CheckCircle2 size={13} aria-hidden="true" /> Activate</>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {expanded && partner.properties.length > 0 && (
                      <tr className="sa-pt-expand-row">
                        <td colSpan={9}>
                          <div className="sa-mgmt-sublist">
                            {partner.properties.map((prop) => (
                              <div key={prop.id} className="sa-mgmt-subrow">
                                <div>
                                  <div className="sa-mgmt-title-row">
                                    <strong>{prop.name || 'Untitled property'}</strong>
                                    <span className={`sa-pill ${PROP_STATUS_PILL[prop.status] ?? 'sa-pill-blue'}`}>
                                      {prop.status.replace(/_/g, ' ')}
                                    </span>
                                  </div>
                                  <small>
                                    {prop.reference}
                                    {prop.city ? <> · <MapPin size={11} style={{ verticalAlign: -1 }} /> {prop.city}{prop.state ? `, ${prop.state}` : ''}</> : ''}
                                    {' · '}Commission {(prop.commissionRate * 100).toFixed(1)}%
                                  </small>
                                </div>
                                <button
                                  type="button"
                                  className="sa-outline-btn"
                                  onClick={() => navigate(`/super-admin/properties/${prop.id}`)}
                                >
                                  Open property <ArrowRight size={13} aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SuperAdminShell>
  );
}
