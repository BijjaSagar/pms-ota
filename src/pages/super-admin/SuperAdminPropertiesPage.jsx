import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  CalendarCheck,
  CalendarRange,
  Check,
  FileCheck2,
  MapPin,
  Percent,
  Settings2,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import {
  listManagedProperties,
  updateManagedProperty,
} from '../../lib/api/superAdminManagement.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { saTestDeleteApi } from '../../lib/api/superAdminApprovals.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
  isAbort,
  useDebounced,
} from './superAdminCommon.jsx';

const STATUS_TABS = [
  ['', 'All', 'ALL'],
  ['LIVE', 'Live', 'LIVE'],
  ['UNDER_REVIEW', 'Under review', 'UNDER_REVIEW'],
  ['CHANGES_REQUESTED', 'Changes requested', 'CHANGES_REQUESTED'],
  ['DRAFT', 'Draft', 'DRAFT'],
  ['SUSPENDED', 'Suspended', 'SUSPENDED'],
  ['REJECTED', 'Rejected', 'REJECTED'],
  ['DEACTIVATED', 'Deactivated', 'DEACTIVATED'],
];

const STATUS_PILL = {
  LIVE: 'sa-pill-green',
  UNDER_REVIEW: 'sa-pill-amber',
  CHANGES_REQUESTED: 'sa-pill-amber',
  REJECTED: 'sa-pill-red',
  SUSPENDED: 'sa-pill-red',
  DRAFT: 'sa-pill-blue',
  DEACTIVATED: 'sa-pill-blue',
};

function fmtLiveSince(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export default function SuperAdminPropertiesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || '');
  const [cityFilter, setCityFilter] = useState(() => searchParams.get('city') || '');
  const [typeFilter, setTypeFilter] = useState(() => searchParams.get('typeCode') || '');
  const [rmFilter, setRmFilter] = useState(() => searchParams.get('rmId') || '');
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  // Edit modal
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    status: 'LIVE',
    commissionPercent: '20',
    onlineBookings: true,
    reviewNote: '',
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listManagedProperties(
      { q, status: statusFilter, city: cityFilter, typeCode: typeFilter, rmId: rmFilter },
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
  }, [q, statusFilter, cityFilter, typeFilter, rmFilter, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const openManage = (prop) => {
    setEditing(prop);
    setForm({
      status: prop.status,
      commissionPercent: String(Number((prop.commissionRate * 100).toFixed(2))),
      onlineBookings: Boolean(prop.onlineBookings),
      reviewNote: prop.reviewNote || '',
    });
    setFormError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const pct = Number(form.commissionPercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
      setFormError('Commission must be between 0% and 50%.');
      return;
    }

    setSaving(true);
    try {
      await updateManagedProperty(editing.id, {
        status: form.status,
        commissionRate: Number((pct / 100).toFixed(4)),
        onlineBookings: form.onlineBookings,
        reviewNote: form.reviewNote,
      });
      setToast(`${editing.name} updated.`);
      setEditing(null);
      reload();
    } catch (error) {
      setFormError(errorText(error, 'Could not update property.'));
    } finally {
      setSaving(false);
    }
  };

  const items = state.data?.items ?? [];
  const counts = state.data?.counts ?? {};
  const filterOptions = state.data?.filterOptions ?? { cities: [], types: [], managers: [] };

  return (
    <SuperAdminShell
      active="properties"
      crumbs={[{ label: 'Super Admin' }, { label: 'Properties' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search property, reference, city or partner…"
      onRefresh={reload}
      helpText="Full Super Admin control over every property: override listing status, commission rate, online bookings, or open the full field-by-field review."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">All Properties</h1>
          <p className="sa-queue-sub">
            Oversee every property across all partners and RMs — manage live status, commission rates, and booking controls.
          </p>
        </div>
      </section>

      <section className="sa-card sa-filter-bar" aria-label="Filter properties">
        <div className="sa-filter-pills" role="tablist">
          {STATUS_TABS.map(([val, label, countKey]) => (
            <button
              key={val || 'all'}
              type="button"
              role="tab"
              aria-selected={statusFilter === val}
              className={`sa-filter-pill ${statusFilter === val ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {label}
              {counts[countKey] != null && <span className="sa-pill-count">{counts[countKey]}</span>}
            </button>
          ))}
        </div>

        <div className="sa-filter-selects">
          <select
            className="sa-filter-select"
            aria-label="Filter by city"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
          >
            <option value="">All cities</option>
            {filterOptions.cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            className="sa-filter-select"
            aria-label="Filter by property type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            {filterOptions.types.map((t) => (
              <option key={t.code} value={t.code}>{t.label}</option>
            ))}
          </select>

          <select
            className="sa-filter-select"
            aria-label="Filter by Relationship Manager"
            value={rmFilter}
            onChange={(e) => setRmFilter(e.target.value)}
          >
            <option value="">All managers</option>
            <option value="unassigned">Unassigned only</option>
            {filterOptions.managers.map((m) => (
              <option key={m.id} value={m.id}>{m.fullName}</option>
            ))}
          </select>
        </div>
      </section>

      {state.error && !state.data ? (
        <SaErrorBlock message={errorText(state.error, 'Could not load properties.')} onRetry={reload} />
      ) : state.loading && !state.data ? (
        <SaLoadingBlock label="Loading properties…" />
      ) : items.length === 0 ? (
        <div className="sa-card sa-queue-empty">
          <h3>No matching properties</h3>
          <p>Try clearing your search or switching status tabs.</p>
        </div>
      ) : (
        <div className="sa-mgmt-list">
          {items.map((prop) => (
            <article key={prop.id} className="sa-card sa-mgmt-card">
              <div className="sa-mgmt-card-top">
                <div className="sa-mgmt-identity">
                  <div>
                    <div className="sa-mgmt-title-row">
                      <h3>{prop.name}</h3>
                      <span className={`sa-pill ${STATUS_PILL[prop.status] ?? 'sa-pill-blue'}`}>
                        {prop.status.replace(/_/g, ' ')}
                      </span>
                      {!prop.onlineBookings && (
                        <span className="sa-pill sa-pill-red">Bookings paused</span>
                      )}
                    </div>
                    <div className="sa-hero-meta">
                      <span>{prop.reference} · {prop.hotelCode}</span>
                      {prop.city && (
                        <span className="sa-inline-meta">
                          <MapPin size={12} aria-hidden="true" />
                          {[prop.city, prop.state].filter(Boolean).join(', ')}
                        </span>
                      )}
                      <span>
                        Partner: <strong>{prop.partner?.fullName}</strong>
                      </span>
                      <span className="sa-inline-meta">
                        <UserCheck size={12} aria-hidden="true" />
                        RM: <strong>{prop.partner?.assignedRm?.fullName || 'Unassigned'}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="sa-mgmt-actions">
                  <button
                    type="button"
                    className="sa-outline-btn"
                    onClick={() => navigate(`/super-admin/properties/${prop.id}`)}
                  >
                    Details <ArrowRight size={13} aria-hidden="true" />
                  </button>
                  <button type="button" className="sa-outline-btn" onClick={() => openManage(prop)}>
                    <Settings2 size={13} aria-hidden="true" /> Manage
                  </button>
                  <button
                    type="button"
                    className="sa-review-open-btn"
                    onClick={() => navigate(`/super-admin/property-approvals?property=${prop.id}`)}
                  >
                    Review <ArrowRight size={13} aria-hidden="true" />
                  </button>
                  <TestDeleteButton
                    api={saTestDeleteApi}
                    path={`properties/${prop.id}`}
                    property={prop.id}
                    what="this hotel"
                    onDeleted={() => { setToast(`${prop.name || 'The hotel'} was deleted.`); reload(); }}
                  />
                </div>
              </div>

              <div className="sa-mgmt-stat-pills">
                <span className="sa-mgmt-stat-chip">
                  <Percent size={12} aria-hidden="true" />
                  Commission <strong>{(prop.commissionRate * 100).toFixed(1)}%</strong>
                </span>
                <span className="sa-mgmt-stat-chip">
                  <BedDouble size={12} aria-hidden="true" />
                  <strong>{prop.roomCount}</strong> room types · <strong>{prop.bookingCount}</strong> total bookings
                </span>
                <span className="sa-mgmt-stat-chip">
                  <CalendarRange size={12} aria-hidden="true" />
                  Bookings (30d): <strong>{prop.bookings30d ?? 0}</strong>
                </span>
                <span className="sa-mgmt-stat-chip">
                  <FileCheck2 size={12} aria-hidden="true" />
                  Content score: <strong>{prop.contentScore ?? 0}%</strong>
                </span>
                <span className="sa-mgmt-stat-chip">
                  <Star size={12} aria-hidden="true" />
                  Review score: <strong>{prop.reviewScore != null ? `${prop.reviewScore} ★ (${prop.reviewCount})` : '—'}</strong>
                </span>
                <span className="sa-mgmt-stat-chip">
                  <CalendarCheck size={12} aria-hidden="true" />
                  Live since: <strong>{fmtLiveSince(prop.liveSince)}</strong>
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !saving && setEditing(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2>Manage {editing.name}</h2>
                <p>{editing.reference} · Partner: {editing.partner?.fullName}</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" disabled={saving} onClick={() => setEditing(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSave} noValidate>
              <div className="sa-modal-body sa-mgmt-form">
                {formError && <div className="sa-inline-error" role="alert">{formError}</div>}
                <div className="sa-mgmt-form-grid">
                  <label className="sa-mgmt-field">
                    <span>Property Status <span className="req-mark" aria-hidden="true">*</span></span>
                    <select
                      value={form.status}
                      onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    >
                      <option value="LIVE">LIVE</option>
                      <option value="UNDER_REVIEW">UNDER REVIEW</option>
                      <option value="CHANGES_REQUESTED">CHANGES REQUESTED</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="REJECTED">REJECTED</option>
                      <option value="DEACTIVATED">DEACTIVATED</option>
                      <option value="DRAFT">DRAFT</option>
                    </select>
                  </label>
                  <label className="sa-mgmt-field">
                    <span>OTA Commission (%) <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.1"
                      value={form.commissionPercent}
                      onChange={(e) => setForm((f) => ({ ...f, commissionPercent: e.target.value }))}
                    />
                  </label>
                </div>

                <label className="sa-mgmt-check">
                  <input
                    type="checkbox"
                    checked={form.onlineBookings}
                    onChange={(e) => setForm((f) => ({ ...f, onlineBookings: e.target.checked }))}
                  />
                  <span>Allow online bookings on TriponX</span>
                </label>

                <label className="sa-mgmt-field">
                  <span>Admin / Review Note (optional)</span>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={form.reviewNote}
                    onChange={(e) => setForm((f) => ({ ...f, reviewNote: e.target.value }))}
                    placeholder="Reason for status or commission override…"
                  />
                </label>
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" disabled={saving} onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={saving}>
                  <Check size={14} aria-hidden="true" />
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
