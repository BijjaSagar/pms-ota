import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Mail,
  MapPin,
  UserCheck,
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
  useDebounced,
} from './superAdminCommon.jsx';

const PROP_STATUS_PILL = {
  LIVE: 'sa-pill-green',
  UNDER_REVIEW: 'sa-pill-amber',
  CHANGES_REQUESTED: 'sa-pill-amber',
  REJECTED: 'sa-pill-red',
  SUSPENDED: 'sa-pill-red',
};

export default function SuperAdminPartnersPage() {
  const navigate = useNavigate();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [rmFilter, setRmFilter] = useState('');
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listPartners({ q, status: statusFilter, rmId: rmFilter }, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [q, statusFilter, rmFilter, reloadKey]);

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

  const items = state.data?.items ?? [];
  const rmOptions = state.data?.rmOptions ?? [];
  const summary = state.data?.summary ?? {};

  return (
    <SuperAdminShell
      active="partners"
      crumbs={[{ label: 'Super Admin' }, { label: 'Partners' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search partner name, email, property or city…"
      onRefresh={reload}
      helpText="Assign each property partner to a Relationship Manager (respecting each RM's partner capacity). One partner's multiple properties are handled together by their assigned RM."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Property Partners</h1>
          <p className="sa-queue-sub">
            Assign partners to Relationship Managers, view all properties owned by each partner, and manage partner access.
          </p>
        </div>
        <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/rms')}>
          Manage RMs &amp; Limits <ArrowRight size={14} aria-hidden="true" />
        </button>
      </section>

      <section className="sa-mgmt-kpis" aria-label="Partner summary">
        <div className="sa-card sa-mgmt-kpi">
          <span>TOTAL PARTNERS</span>
          <strong>{summary.totalPartners ?? 0}</strong>
          <small>{summary.activePartners ?? 0} active</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>ASSIGNED TO RM</span>
          <strong>{summary.assignedPartners ?? 0}</strong>
          <small>{summary.unassignedPartners ?? 0} unassigned</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>TOTAL PROPERTIES</span>
          <strong>{summary.totalProperties ?? 0}</strong>
          <small>Across all partners</small>
        </div>
      </section>

      <section className="sa-card sa-filter-bar" aria-label="Filter partners">
        <div className="sa-filter-pills" role="tablist">
          {[
            ['', 'All'],
            ['ACTIVE', 'Active'],
            ['SUSPENDED', 'Suspended'],
          ].map(([val, label]) => (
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
        </div>
      </section>

      {state.error && !state.data ? (
        <SaErrorBlock message={errorText(state.error, 'Could not load partners.')} onRetry={reload} />
      ) : state.loading && !state.data ? (
        <SaLoadingBlock label="Loading partners…" />
      ) : items.length === 0 ? (
        <div className="sa-card sa-queue-empty">
          <h3>No matching partners</h3>
          <p>Try clearing your search or switching filters.</p>
        </div>
      ) : (
        <div className="sa-mgmt-list">
          {items.map((partner) => {
            const expanded = expandedId === partner.id;
            const currentRmId = partner.assignedRm?.id ?? '';
            return (
              <article key={partner.id} className="sa-card sa-mgmt-card">
                <div className="sa-mgmt-card-top">
                  <div className="sa-mgmt-identity">
                    <span className="sa-reviewer-avatar">{initials(partner.fullName)}</span>
                    <div>
                      <div className="sa-mgmt-title-row">
                        <h3>{partner.fullName}</h3>
                        <span className={`sa-pill ${partner.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>
                          {partner.status === 'ACTIVE' ? 'Active' : 'Suspended'}
                        </span>
                      </div>
                      <div className="sa-hero-meta">
                        <span className="sa-inline-meta"><Mail size={12} aria-hidden="true" /> {partner.email}</span>
                        <span className="sa-inline-meta">
                          <Building2 size={12} aria-hidden="true" />
                          <strong>{partner.propertyCount}</strong> {partner.propertyCount === 1 ? 'property' : 'properties'} ({partner.livePropertyCount} live)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="sa-mgmt-actions">
                    <label className="sa-mgmt-rm-assign">
                      <span><UserCheck size={12} aria-hidden="true" /> Assigned RM</span>
                      <select
                        className="sa-filter-select"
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
                    </label>
                    <button
                      type="button"
                      className="sa-outline-btn"
                      onClick={() => navigate(`/super-admin/partners/${partner.id}`)}
                    >
                      Details <ArrowRight size={13} aria-hidden="true" />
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
                </div>

                <div className="sa-mgmt-card-foot">
                  <button
                    type="button"
                    className="sa-link-btn"
                    onClick={() => setExpandedId(expanded ? null : partner.id)}
                  >
                    {expanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                    {partner.propertyCount > 0
                      ? `${expanded ? 'Hide' : 'View'} ${partner.propertyCount} ${partner.propertyCount === 1 ? 'property' : 'properties'} under this partner`
                      : 'No properties added by this partner yet'}
                  </button>
                </div>

                {expanded && partner.properties.length > 0 && (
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
                            {prop.city ? <> · <MapPin size={11} style={{ verticalAlign: -1 }} /> {prop.city}</> : ''}
                            {' · '}Commission {(prop.commissionRate * 100).toFixed(1)}%
                          </small>
                        </div>
                        <button
                          type="button"
                          className="sa-outline-btn"
                          onClick={() => navigate(`/super-admin/property-approvals?property=${prop.id}`)}
                        >
                          Open Review <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </SuperAdminShell>
  );
}
