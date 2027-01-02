import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  BellRing,
  Building2,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Plus,
  Shield,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  assignPartnerRm,
  createRm,
  deleteRm,
  listRms,
  moveRmPortfolio,
  updateRm,
} from '../../lib/api/superAdminManagement.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { StateCityPicker, useKnownCities } from './RmCities.jsx';
import { INDIA_STATES, stateOfCity } from '../../lib/data/indiaCities.js';
import { RmTargetsDialog } from './RmTargets.jsx';
import { RmQuarterTargetsDialog } from './RmQuarterTargetsDialog.jsx';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
  initials,
  isAbort,
  useDebounced,
} from './superAdminCommon.jsx';

function fmtContactDate(iso) {
  if (!iso) return 'No contact yet';
  try {
    return `Last contact: ${new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`;
  } catch {
    return 'No contact yet';
  }
}

/** "9876543210" -> "+91 98765 43210" (as the phone placeholder shows it); other values unchanged. */
const formatMobile = (phone) => {
  const digits = String(phone ?? '').replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '');
  return /^\d{10}$/.test(digits) ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : String(phone ?? '');
};

const EMPTY_FORM = {
  fullName: '',
  email: '',
  password: '',
  phone: '',
  state: '',
  city: '',
  maxHotels: '',
  status: 'ACTIVE',
  canApproveProperties: true,
  canRejectProperties: true,
  canManagePartners: true,
};

export default function RelationshipManagersPage() {
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [statusFilter, setStatusFilter] = useState('');
  // State / City filter (only states and cities that have RMs are offered).
  const [stateFilter, setStateFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedId, setExpandedId] = useState(null);

  // Modal state
  const [modal, setModal] = useState(null); // null | { mode: 'create' | 'edit', rm? }
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  // The error sits at the top of the popup body: show it and scroll it into view (also when the
  // same message comes again).
  const showFormError = useCallback((message) => {
    setFormError(message);
    requestAnimationFrame(() => {
      document.querySelector('.sa-modal .sa-mgmt-form')?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [confirmDelete, setConfirmDelete] = useState(null);
  // Shown inside the confirmation popup (a toast would sit behind its dark backdrop).
  const [deleteError, setDeleteError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [targetsFor, setTargetsFor] = useState(null);
  const [quarterTargetsFor, setQuarterTargetsFor] = useState(null);
  const [movePortfolioFor, setMovePortfolioFor] = useState(null);
  const [moveTargetRmId, setMoveTargetRmId] = useState('');
  const [moveError, setMoveError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listRms({ q, status: statusFilter, state: stateFilter, city: cityFilter }, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [q, statusFilter, stateFilter, cityFilter, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  // Top card: hotels routed to RMs over the Max Hotels of all active RMs.
  const hotelTotals = (state.data?.items ?? []).reduce(
    (t, rm) => ({
      hotels: t.hotels + (rm.hotels?.total ?? 0),
      cap: t.cap + (rm.status === 'ACTIVE' ? rm.maxHotels ?? 0 : 0),
    }),
    { hotels: 0, cap: 0 },
  );
  // Cities hotels use (hotel counts, RMs of each) for the State / City picker of the popup.
  const knownCities = useKnownCities(Boolean(modal));

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setModal({ mode: 'create' });
  };

  const openEdit = (rm) => {
    const city = rm.cities?.[0]?.label || '';
    const state = INDIA_STATES.includes(rm.region) ? rm.region : stateOfCity(city);
    setForm({
      fullName: rm.fullName || '',
      email: rm.email || '',
      password: '',
      phone: rm.phone ? formatMobile(rm.phone) : '',
      state,
      city,
      maxHotels: rm.maxHotels ? String(rm.maxHotels) : '',
      status: rm.status || 'ACTIVE',
      canApproveProperties: Boolean(rm.canApproveProperties),
      canRejectProperties: Boolean(rm.canRejectProperties),
      canManagePartners: Boolean(rm.canManagePartners),
    });
    setFormError('');
    setModal({ mode: 'edit', rm });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const maxHotels = Number(form.maxHotels);
    const city = form.city.trim().replace(/\s+/g, ' ');

    if (fullName.length < 2) {
      showFormError('Enter the Relationship Manager full name (at least 2 characters).');
      return;
    }
    if (modal.mode === 'create' && !email) {
      showFormError('Enter the Relationship Manager email address.');
      return;
    }
    // name@domain.tld: no spaces, one @, a dot in the domain and a 2+ letter ending.
    if (modal.mode === 'create' && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(email)) {
      showFormError('Enter a valid email address, like name@company.com.');
      return;
    }
    if (modal.mode === 'create' && form.password.length < 8) {
      showFormError('Password must be at least 8 characters.');
      return;
    }
    if (modal.mode === 'edit' && form.password && form.password.length < 8) {
      showFormError('New password must be at least 8 characters.');
      return;
    }
    // Same order as the fields: phone, state, city, max hotels.
    if (!form.phone.trim()) {
      showFormError('Enter the Relationship Manager phone number.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, ''))) {
      showFormError('Enter a 10-digit Indian mobile number, like 98765 43210.');
      return;
    }
    if (!form.state) {
      showFormError('Choose the state of this Relationship Manager.');
      return;
    }
    if (city.length < 2) {
      showFormError('Choose the city this Relationship Manager covers.');
      return;
    }
    if (!form.maxHotels.trim()) {
      showFormError('Enter Max Properties: how many properties this RM can handle.');
      return;
    }
    if (!Number.isInteger(maxHotels) || maxHotels < 1 || maxHotels > 5000) {
      showFormError('Max properties must be a whole number between 1 and 5000.');
      return;
    }

    setSaving(true);
    try {
      if (modal.mode === 'create') {
        const res = await createRm({
          fullName,
          email,
          password: form.password,
          phone: form.phone.trim(),
          state: form.state,
          city,
          maxHotels,
          canApproveProperties: form.canApproveProperties,
          canRejectProperties: form.canRejectProperties,
          canManagePartners: form.canManagePartners,
        });
        const moved = res?.movedHotels ?? 0;
        setToast(`Relationship Manager ${fullName} created for ${city}${moved ? `; ${moved} propert${moved === 1 ? 'y' : 'ies'} of the city came to them` : ''}.`);
      } else {
        const res = await updateRm(modal.rm.id, {
          fullName,
          phone: form.phone.trim(),
          state: form.state,
          city,
          maxHotels,
          status: form.status,
          canApproveProperties: form.canApproveProperties,
          canRejectProperties: form.canRejectProperties,
          canManagePartners: form.canManagePartners,
          ...(form.password ? { password: form.password } : {}),
        });
        const moved = res?.movedHotels ?? 0;
        setToast(`${fullName} updated${moved ? `; ${moved} propert${moved === 1 ? 'y' : 'ies'} moved` : ''}.`);
      }
      setModal(null);
      reload();
    } catch (error) {
      showFormError(errorText(error, 'Could not save Relationship Manager.'));
    } finally {
      setSaving(false);
    }
  };

  const handleUnassignPartner = async (partner) => {
    setBusyId(partner.id);
    try {
      await assignPartnerRm(partner.id, null);
      setToast(`${partner.fullName} unassigned from RM.`);
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not unassign partner.'), 'error');
    } finally {
      setBusyId('');
    }
  };

  const openDelete = (rm) => {
    setDeleteError('');
    setConfirmDelete(rm);
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    setDeleteError('');
    try {
      await deleteRm(confirmDelete.id);
      setToast(`${confirmDelete.fullName} removed. Any assigned partners are now unassigned.`);
      setConfirmDelete(null);
      reload();
    } catch (error) {
      setDeleteError(errorText(error, 'Could not remove the RM. Please try again.'));
    } finally {
      setBusyId('');
    }
  };

  const openMovePortfolio = (rm) => {
    setMoveTargetRmId('');
    setMoveError('');
    setMovePortfolioFor(rm);
  };

  const handleMovePortfolio = async (e) => {
    e.preventDefault();
    if (!movePortfolioFor) return;
    setBusyId(movePortfolioFor.id);
    setMoveError('');
    try {
      const res = await moveRmPortfolio(movePortfolioFor.id, moveTargetRmId || null);
      setToast(
        res.targetRmName
          ? `Moved ${res.movedCount} ${res.movedCount === 1 ? 'partner' : 'partners'} to ${res.targetRmName}.`
          : `Unassigned ${res.movedCount} ${res.movedCount === 1 ? 'partner' : 'partners'} from ${movePortfolioFor.fullName}.`,
      );
      setMovePortfolioFor(null);
      reload();
    } catch (error) {
      setMoveError(errorText(error, 'Could not move portfolio.'));
    } finally {
      setBusyId('');
    }
  };

  const toggleRegionChip = (regionName) => {
    const current = (form.region || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((r) => r.toLowerCase() === regionName.toLowerCase());
    const next = exists
      ? current.filter((r) => r.toLowerCase() !== regionName.toLowerCase())
      : [...current, regionName];
    setForm((f) => ({ ...f, region: next.join(', ') }));
  };

  const items = state.data?.items ?? [];
  const summary = state.data?.summary ?? {};
  // Keep the last filter options while a new list loads (no flicker of the dropdowns).
  const filterOptions = state.data?.filters ?? { states: [], cities: [] };
  const filterStates = filterOptions.states ?? [];
  const filterCities = (filterOptions.cities ?? []).filter((c) => !stateFilter || c.state === stateFilter);
  const filtering = Boolean(stateFilter || cityFilter || statusFilter || q);

  return (
    <SuperAdminShell
      active="rms"
      crumbs={[{ label: 'Super Admin' }, { label: 'Relationship Managers' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search RM by name, email, phone or state…"
      onRefresh={reload}
      helpText="Create and manage Relationship Managers, set how many property partners each RM can handle, and control their approval rights."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Relationship Managers (RMs)</h1>
          <p className="sa-queue-sub">
            Manage RMs under Super Admin, set the city and property limit of each RM, and control property approval rights.
          </p>
        </div>
        <button type="button" className="sa-primary-cta sa-inline-cta" onClick={openCreate}>
          <Plus size={15} aria-hidden="true" /> Add Relationship Manager
        </button>
      </section>

      {/* Summary KPIs */}
      <section className="sa-mgmt-kpis" aria-label="Relationship Manager summary">
        <div className="sa-card sa-mgmt-kpi">
          <span>TOTAL RMs</span>
          <strong>{summary.totalRms ?? 0}</strong>
          <small>{summary.activeRms ?? 0} active</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>PROPERTY CAPACITY</span>
          <strong>
            {hotelTotals.hotels} / {hotelTotals.cap}
          </strong>
          <small>Properties with an RM / Max Properties of all active RMs</small>
        </div>
        <div className="sa-card sa-mgmt-kpi">
          <span>UNASSIGNED PARTNERS</span>
          <strong>{summary.unassignedPartners ?? 0}</strong>
          <small>Ready to assign in Partners</small>
        </div>
      </section>

      {/* Filters */}
      <section className="sa-card sa-filter-bar" aria-label="Filter RMs">
        <div className="sa-filter-pills" role="tablist">
          {[
            ['', 'All RMs'],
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
        <div className="sa-rm-geo-filters" aria-label="Filter RMs by state and city">
          <label className="sa-mgmt-field sa-geo-filter">
            <span className="sa-sr-only">State</span>
            <select
              value={stateFilter}
              disabled={filterStates.length === 0}
              onChange={(e) => { setStateFilter(e.target.value); setCityFilter(''); }}
              aria-label="Filter by state"
            >
              <option value="">All states</option>
              {filterStates.map((f) => (
                <option key={f.state} value={f.state}>{f.state} ({f.count})</option>
              ))}
            </select>
          </label>
          <label className="sa-mgmt-field sa-geo-filter">
            <span className="sa-sr-only">City</span>
            <select
              value={cityFilter}
              disabled={filterCities.length === 0}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter by city"
            >
              <option value="">{stateFilter ? `All cities of ${stateFilter}` : 'All cities'}</option>
              {filterCities.map((f) => (
                <option key={`${f.state}|${f.city}`} value={f.city}>
                  {f.label}{stateFilter || !f.state ? '' : `, ${f.state}`} ({f.count})
                </option>
              ))}
            </select>
          </label>
          {(stateFilter || cityFilter) && (
            <button type="button" className="sa-link-btn" onClick={() => { setStateFilter(''); setCityFilter(''); }}>
              <X size={13} aria-hidden="true" /> Clear
            </button>
          )}
        </div>
      </section>

      {/* RM List (empty because of the filters, or no RM at all) */}
      {state.error && !state.data ? (
        <SaErrorBlock message={errorText(state.error, 'Could not load Relationship Managers.')} onRetry={reload} />
      ) : state.loading && !state.data ? (
        <SaLoadingBlock label="Loading Relationship Managers…" />
      ) : items.length === 0 && filtering ? (
        <div className="sa-card sa-queue-empty">
          <h3>No Relationship Manager matches</h3>
          <p>
            No RM{cityFilter ? ` in ${filterOptions.cities?.find((c) => c.city === cityFilter)?.label ?? cityFilter}` : ''}
            {stateFilter ? `${cityFilter ? ',' : ' in'} ${stateFilter}` : ''}
            {statusFilter ? ` (${statusFilter === 'ACTIVE' ? 'active' : 'suspended'})` : ''}
            {q ? ` for "${q}"` : ''}.
          </p>
          <button
            type="button"
            className="sa-outline-btn"
            onClick={() => { setStateFilter(''); setCityFilter(''); setStatusFilter(''); setSearch(''); }}
          >
            Clear filters
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="sa-card sa-queue-empty">
          <h3>No Relationship Managers yet</h3>
          <p>Add your first RM to assign property partners and delegate property approvals.</p>
          <button type="button" className="sa-primary-cta sa-inline-cta" onClick={openCreate}>
            <Plus size={15} aria-hidden="true" /> Add Relationship Manager
          </button>
        </div>
      ) : (
        <div className="sa-mgmt-list">
          {items.map((rm) => {
            const hotelCap = rm.maxHotels ?? 0;
            const hotelCount = rm.hotels?.total ?? 0;
            const hotelsFull = hotelCount >= hotelCap;
            const hotelPct = hotelCap > 0 ? Math.min(100, Math.round((hotelCount / hotelCap) * 100)) : 0;
            const expanded = expandedId === rm.id;
            return (
              <article key={rm.id} className="sa-card sa-mgmt-card">
                <div className="sa-mgmt-card-top">
                  <div className="sa-mgmt-identity">
                    <span className="sa-reviewer-avatar">{initials(rm.fullName)}</span>
                    <div>
                      <div className="sa-mgmt-title-row">
                        <h3>{rm.fullName}</h3>
                        <span className={`sa-pill ${rm.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>
                          {rm.status === 'ACTIVE' ? 'Active' : 'Suspended'}
                        </span>
                      </div>
                      <div className="sa-hero-meta">
                        <span className="sa-inline-meta"><Mail size={12} aria-hidden="true" /> {rm.email}</span>
                        {rm.phone && <span className="sa-inline-meta"><Phone size={12} aria-hidden="true" /> {formatMobile(rm.phone)}</span>}
                        <span className="sa-inline-meta">
                          <MapPin size={12} aria-hidden="true" />{' '}
                          {[rm.cities?.[0]?.label, rm.region].filter(Boolean).join(', ') || 'No city yet'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="sa-mgmt-actions">
                    <button type="button" className="sa-outline-btn" onClick={() => setQuarterTargetsFor(rm)}>
                      <Target size={13} aria-hidden="true" /> Quarterly targets
                    </button>
                    <button type="button" className="sa-outline-btn" onClick={() => setTargetsFor(rm)}>
                      <CalendarRange size={13} aria-hidden="true" /> Monthly
                    </button>
                    {rm.assignedPartnerCount > 0 && (
                      <button type="button" className="sa-outline-btn" onClick={() => openMovePortfolio(rm)}>
                        <ArrowRightLeft size={13} aria-hidden="true" /> Move portfolio
                      </button>
                    )}
                    <button type="button" className="sa-outline-btn" onClick={() => openEdit(rm)}>
                      <Edit3 size={13} aria-hidden="true" /> Edit &amp; Cap
                    </button>
                    <button
                      type="button"
                      className="sa-outline-btn sa-danger-btn"
                      onClick={() => openDelete(rm)}
                    >
                      <Trash2 size={13} aria-hidden="true" /> Remove
                    </button>
                  </div>
                </div>

                {!rm.cities?.length && (
                  <p className="sa-rm-no-city">No city yet. Properties reach this RM only after you choose a city in Edit &amp; Cap.</p>
                )}

                <div className="sa-mgmt-metrics-row sa-rm-metrics">
                  <div className="sa-mgmt-capacity">
                    <div className="sa-mgmt-cap-head">
                      <span><Building2 size={13} aria-hidden="true" /> Property Capacity</span>
                      <strong className={hotelsFull ? 'is-full' : ''}>
                        {hotelCount} / {hotelCap} properties {hotelsFull ? '(Full)' : ''}
                      </strong>
                    </div>
                    <div className="sa-progress-track">
                      <div className={`sa-progress-fill ${hotelsFull ? 'is-warn' : ''}`} style={{ width: `${hotelPct}%` }} />
                    </div>
                    <small className="sa-rm-cap-sub">
                      {rm.hotels?.live ?? 0} live · {rm.hotels?.toReview ?? 0} to review
                    </small>
                  </div>

                  <div className="sa-mgmt-stat-pills">
                    <span className="sa-mgmt-stat-chip">
                      <CalendarRange size={12} aria-hidden="true" />
                      <strong>{rm.bookings30d ?? 0}</strong> bookings (30d)
                    </span>
                    <span className={`sa-mgmt-stat-chip ${(rm.openAlerts ?? 0) > 0 ? 'is-alert' : ''}`}>
                      <BellRing size={12} aria-hidden="true" />
                      <strong>{rm.openAlerts ?? 0}</strong> open alerts
                    </span>
                    <span className="sa-mgmt-stat-chip">
                      <Clock size={12} aria-hidden="true" />
                      Answer time: <strong>{rm.answerTimeHours != null ? `${rm.answerTimeHours} h` : '—'}</strong>
                    </span>
                  </div>

                  <div className="sa-mgmt-rights">
                    <span className={`sa-right-tag ${rm.canApproveProperties ? 'is-on' : ''}`}>
                      <Shield size={11} aria-hidden="true" /> Approve {rm.canApproveProperties ? 'On' : 'Off'}
                    </span>
                    <span className={`sa-right-tag ${rm.canRejectProperties ? 'is-on' : ''}`}>
                      Reject {rm.canRejectProperties ? 'On' : 'Off'}
                    </span>
                    <span className={`sa-right-tag ${rm.canManagePartners ? 'is-on' : ''}`}>
                      Manage Partners {rm.canManagePartners ? 'On' : 'Off'}
                    </span>
                  </div>
                </div>

                {/* Hand-assigned partners: only shown when there are some (to view / unassign them) */}
                {rm.assignedPartnerCount > 0 && (
                <div className="sa-mgmt-card-foot">
                  <button
                    type="button"
                    className="sa-link-btn"
                    onClick={() => setExpandedId(expanded ? null : rm.id)}
                  >
                    {expanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                    <Users size={13} aria-hidden="true" />
                    {`${expanded ? 'Hide' : 'View'} ${rm.assignedPartnerCount} assigned partner${rm.assignedPartnerCount === 1 ? '' : 's'}`}
                  </button>
                </div>
                )}

                {expanded && rm.assignedPartnerCount > 0 && (
                  <div className="sa-mgmt-sublist">
                    {rm.assignedPartners.length === 0 ? (
                      <p className="sa-muted-txt">Go to Partners to assign property partners to {rm.fullName}.</p>
                    ) : (
                      rm.assignedPartners.map((p) => (
                        <div key={p.id} className="sa-mgmt-subrow">
                          <div>
                            <div className="sa-mgmt-title-row">
                              <strong>{p.fullName}</strong>
                              <span className={`sa-pill ${p.status === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>
                                {p.status === 'ACTIVE' ? 'Active' : 'Suspended'}
                              </span>
                            </div>
                            <small>
                              {p.email} · {p.propertyCount} {p.propertyCount === 1 ? 'property' : 'properties'} · {fmtContactDate(p.lastContactAt)}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="sa-outline-btn"
                            disabled={busyId === p.id}
                            onClick={() => handleUnassignPartner(p)}
                          >
                            Unassign
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit RM Modal (drawn on document.body so nothing on the page can cover it) */}
      {modal && createPortal(
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !saving && setModal(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2>{modal.mode === 'create' ? 'Add Relationship Manager' : `Edit ${modal.rm.fullName}`}</h2>
                <p>Set the RM's account, the city they cover, how many properties they can handle, and approval permissions.</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" disabled={saving} onClick={() => setModal(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSave} noValidate>
              <div className="sa-modal-body sa-mgmt-form">
                {formError && <div className="sa-inline-error" role="alert">{formError}</div>}
                <div className="sa-mgmt-form-grid">
                  <label className="sa-mgmt-field">
                    <span>Full Name <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="text"
                      value={form.fullName}
                      onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="e.g. Neha Shah"
                      maxLength={120}
                    />
                  </label>
                  <label className="sa-mgmt-field">
                    <span>Email Address <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="email"
                      value={form.email}
                      disabled={modal.mode === 'edit'}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="rm@triponx.local"
                      maxLength={255}
                    />
                  </label>
                  <label className="sa-mgmt-field">
                    <span>
                      {modal.mode === 'create' ? (
                        <>Temporary Password <span className="req-mark" aria-hidden="true">*</span></>
                      ) : (
                        'Reset Password (optional)'
                      )}
                    </span>
                    <input
                      type="password"
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder={modal.mode === 'create' ? 'Min 8 characters' : 'Leave blank to keep current'}
                      maxLength={128}
                    />
                  </label>
                  <label className="sa-mgmt-field">
                    <span>Phone <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+91 98765 43210"
                      maxLength={20}
                    />
                  </label>
                  <StateCityPicker
                    state={form.state}
                    city={form.city}
                    known={knownCities}
                    rmId={modal.mode === 'edit' ? modal.rm.id : null}
                    disabled={saving}
                    onChange={({ state, city }) => setForm((f) => ({ ...f, state, city }))}
                  />
                  <label className={`sa-mgmt-field ${modal.mode === 'create' ? 'is-wide' : ''}`}>
                    <span>Max Properties <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={form.maxHotels}
                      placeholder="e.g. 50"
                      onChange={(e) => setForm((f) => ({ ...f, maxHotels: e.target.value }))}
                    />
                    <small>When full, new properties of the city go to its other RMs.</small>
                  </label>
                  {modal.mode === 'edit' && (
                    <label className="sa-mgmt-field">
                      <span>Account Status</span>
                      <select
                        value={form.status}
                        onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                      >
                        <option value="ACTIVE">Active</option>
                        <option value="SUSPENDED">Suspended</option>
                      </select>
                    </label>
                  )}
                </div>

                <div className="sa-mgmt-checks">
                  <span className="sa-msg-label">RM Permissions</span>
                  <label className="sa-mgmt-check">
                    <input
                      type="checkbox"
                      checked={form.canApproveProperties}
                      onChange={(e) => setForm((f) => ({ ...f, canApproveProperties: e.target.checked }))}
                    />
                    <span>Can approve property submissions</span>
                  </label>
                  <label className="sa-mgmt-check">
                    <input
                      type="checkbox"
                      checked={form.canRejectProperties}
                      onChange={(e) => setForm((f) => ({ ...f, canRejectProperties: e.target.checked }))}
                    />
                    <span>Can reject / request changes on properties</span>
                  </label>
                  <label className="sa-mgmt-check">
                    <input
                      type="checkbox"
                      checked={form.canManagePartners}
                      onChange={(e) => setForm((f) => ({ ...f, canManagePartners: e.target.checked }))}
                    />
                    <span>Can manage assigned property partners &amp; their listings</span>
                  </label>
                </div>
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" disabled={saving} onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={saving}>
                  {modal.mode === 'create' ? <Plus size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
                  {saving ? 'Saving…' : modal.mode === 'create' ? 'Add Relationship Manager' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}

      {targetsFor && (
        <RmTargetsDialog
          rm={targetsFor}
          onClose={() => setTargetsFor(null)}
          onSaved={(text) => setToast(text)}
        />
      )}

      {quarterTargetsFor && (
        <RmQuarterTargetsDialog
          rm={quarterTargetsFor}
          onClose={() => setQuarterTargetsFor(null)}
          onSaved={(text) => setToast(text)}
        />
      )}

      {movePortfolioFor && createPortal(
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !busyId && setMovePortfolioFor(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2>Move portfolio · {movePortfolioFor.fullName}</h2>
                <p>
                  Reassign all {movePortfolioFor.assignedPartnerCount} assigned{' '}
                  {movePortfolioFor.assignedPartnerCount === 1 ? 'partner' : 'partners'} to another Relationship Manager or unassign them.
                </p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" disabled={Boolean(busyId)} onClick={() => setMovePortfolioFor(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleMovePortfolio}>
              <div className="sa-modal-body sa-mgmt-form">
                {moveError && <div className="sa-inline-error" role="alert">{moveError}</div>}
                <label className="sa-mgmt-field">
                  <span>Move portfolio to</span>
                  <select
                    value={moveTargetRmId}
                    onChange={(e) => setMoveTargetRmId(e.target.value)}
                  >
                    <option value="">Unassign all partners (no RM)</option>
                    {items
                      .filter((r) => r.id !== movePortfolioFor.id && r.status === 'ACTIVE')
                      .map((r) => {
                        const free = Math.max(0, r.maxPartners - r.assignedPartnerCount);
                        const fits = free >= movePortfolioFor.assignedPartnerCount;
                        return (
                          <option key={r.id} value={r.id} disabled={!fits}>
                            {r.fullName} ({r.assignedPartnerCount}/{r.maxPartners} · {free} free){!fits ? ' — Not enough capacity' : ''}
                          </option>
                        );
                      })}
                  </select>
                </label>
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" disabled={Boolean(busyId)} onClick={() => setMovePortfolioFor(null)}>
                  Cancel
                </button>
                <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={Boolean(busyId)}>
                  <ArrowRightLeft size={14} aria-hidden="true" />
                  {busyId ? 'Moving…' : 'Move portfolio'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}
      {/* Delete RM Confirmation Modal (on document.body, like the one above) */}
      {confirmDelete && createPortal(
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !busyId && setConfirmDelete(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2>Remove {confirmDelete.fullName}?</h2>
                <p>This permanently deletes the RM account. Assigned partners become unassigned and their properties go to another RM of the same city (or back to you).</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" disabled={Boolean(busyId)} onClick={() => setConfirmDelete(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {deleteError && <div className="sa-inline-error" role="alert" style={{ margin: '0 20px' }}>{deleteError}</div>}
            <div className="sa-modal-foot">
              <button type="button" className="sa-outline-btn" disabled={Boolean(busyId)} onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
              <button type="button" className="sa-warm-cta is-danger" disabled={Boolean(busyId)} onClick={handleDelete}>
                {busyId ? 'Removing…' : 'Remove RM'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </SuperAdminShell>
  );
}
