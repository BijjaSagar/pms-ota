// PL14 — Property details: Summary (7 fields) + Suspend / Restore & commission controls.
// Wired to live /api/v1/super-admin/manage/properties endpoints.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BedDouble,
  Building2,
  CheckCircle2,
  MapPin,
  Percent,
  ShieldCheck,
  UserCheck,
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
} from './superAdminCommon.jsx';

const STATUS_PILL = {
  LIVE: 'sa-pill-green',
  UNDER_REVIEW: 'sa-pill-amber',
  CHANGES_REQUESTED: 'sa-pill-amber',
  REJECTED: 'sa-pill-red',
  SUSPENDED: 'sa-pill-red',
  DRAFT: 'sa-pill-blue',
  DEACTIVATED: 'sa-pill-blue',
};

export default function SuperAdminPropertyDetailsPage() {
  const { propertyId } = useParams();
  const navigate = useNavigate();
  const [toast, setToast] = useSaToast();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  const [commissionPercent, setCommissionPercent] = useState('20');
  const [onlineBookings, setOnlineBookings] = useState(true);
  const [suspendReason, setSuspendReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listManagedProperties({}, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [propertyId, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const prop = useMemo(
    () => (state.data?.items ?? []).find((p) => p.id === propertyId) ?? null,
    [state.data, propertyId],
  );

  useEffect(() => {
    if (!prop) return;
    setCommissionPercent(String(Number(((prop.commissionRate ?? 0.2) * 100).toFixed(2))));
    setOnlineBookings(Boolean(prop.onlineBookings));
    setSuspendReason(prop.reviewNote || '');
  }, [prop]);

  const handleSaveControls = async (e) => {
    e.preventDefault();
    if (!prop) return;
    setFormError('');
    const pct = Number(commissionPercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
      setFormError('Commission rate must be between 0% and 50%.');
      return;
    }
    setSaving(true);
    try {
      await updateManagedProperty(prop.id, {
        status: prop.status,
        commissionRate: Number((pct / 100).toFixed(4)),
        onlineBookings,
        reviewNote: suspendReason.trim(),
      });
      setToast(`${prop.name} controls updated.`);
      reload();
    } catch (error) {
      setFormError(errorText(error, 'Could not update property.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSuspendOrRestore = async () => {
    if (!prop) return;
    const isSuspending = prop.status !== 'SUSPENDED';
    if (isSuspending && suspendReason.trim().length < 6) {
      setFormError('Provide a short reason (at least 6 characters) before suspending a property.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      await updateManagedProperty(prop.id, {
        status: isSuspending ? 'SUSPENDED' : 'LIVE',
        commissionRate: Number((Number(commissionPercent) / 100).toFixed(4)),
        onlineBookings: isSuspending ? false : onlineBookings,
        reviewNote: suspendReason.trim(),
      });
      setToast(isSuspending ? `${prop.name} has been suspended.` : `${prop.name} restored to LIVE.`);
      reload();
    } catch (error) {
      setFormError(errorText(error, 'Could not change property status.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SuperAdminShell
      active="properties"
      crumbs={[
        { label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') },
        { label: 'Properties', onClick: () => navigate('/super-admin/properties') },
        { label: prop?.name || 'Property details' },
      ]}
      onRefresh={reload}
      helpText="Review property summary, commission & booking availability, or suspend/restore a listing with a logged reason."
      toast={toast}
      onToast={setToast}
    >
      <div className="sa-back-row">
        <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/properties')}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to Properties
        </button>
        <TestDeleteButton
          api={saTestDeleteApi}
          path={`properties/${propertyId}`}
          property={propertyId}
          what="this hotel"
          label="Delete hotel"
          small={false}
          onDeleted={() => navigate('/super-admin/properties')}
        />
      </div>

      {state.loading ? (
        <SaLoadingBlock label="Loading property details…" />
      ) : state.error ? (
        <SaErrorBlock error={state.error} onRetry={reload} />
      ) : !prop ? (
        <div className="sa-card sa-empty-state">Property not found.</div>
      ) : (
        <>
          <section className="sa-card sa-detail-hero">
            <div>
              <div className="sa-inline-badges">
                <h1 className="sa-hero-title">{prop.name}</h1>
                <span className={`sa-pill ${STATUS_PILL[prop.status] || 'sa-pill-blue'}`}>{prop.status}</span>
              </div>
              <p className="sa-muted-sm">
                <MapPin size={13} aria-hidden="true" /> {prop.city || '—'}{prop.state ? `, ${prop.state}` : ''} · Reference: <code>{prop.reference || prop.id.slice(0, 8).toUpperCase()}</code>
              </p>
            </div>
            {prop.partner?.id && (
              <button
                type="button"
                className="sa-outline-btn"
                onClick={() => navigate(`/super-admin/partners/${prop.partner.id}`)}
              >
                View Partner ({prop.partner.fullName})
              </button>
            )}
          </section>

          <div className="sa-two-col-grid">
            {/* Summary (7 fields) */}
            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><Building2 size={16} aria-hidden="true" /> Property Summary</h2>
                <p>Live listing configuration, ownership, and inventory metrics.</p>
              </div>
              <dl className="sa-kv-grid">
                <div><dt>Property Name</dt><dd>{prop.name}</dd></div>
                <div><dt>Listing Status</dt><dd><span className={`sa-pill ${STATUS_PILL[prop.status] || 'sa-pill-blue'}`}>{prop.status}</span></dd></div>
                <div><dt>Location</dt><dd>{prop.city || '—'}{prop.state ? `, ${prop.state}` : ''}</dd></div>
                <div><dt>Partner Owner</dt><dd>{prop.partner?.fullName || '—'}</dd></div>
                <div><dt>Assigned RM</dt><dd><UserCheck size={13} aria-hidden="true" /> {prop.partner?.assignedRm?.fullName || 'Unassigned'}</dd></div>
                <div><dt>Room Types</dt><dd><BedDouble size={13} aria-hidden="true" /> {prop.roomCount ?? 0} room types</dd></div>
                <div><dt>Commission &amp; Bookings</dt><dd><Percent size={12} aria-hidden="true" /> {Number(((prop.commissionRate ?? 0.2) * 100).toFixed(2))}% · {prop.onlineBookings ? 'Online bookings ON' : 'Online bookings OFF'}</dd></div>
              </dl>
            </section>

            {/* Suspend & Platform Controls */}
            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><ShieldCheck size={16} aria-hidden="true" /> Controls &amp; Suspension</h2>
                <p>Adjust commission or online availability, or suspend this listing immediately.</p>
              </div>

              {formError && <div className="sa-form-error" role="alert">{formError}</div>}

              <form onSubmit={handleSaveControls} className="sa-form-grid">
                <label className="sa-field">
                  <span>Commission rate (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={commissionPercent}
                    onChange={(e) => setCommissionPercent(e.target.value)}
                  />
                </label>

                <label className="sa-field sa-check-box">
                  <span>Online bookings</span>
                  <label className="sa-check-row">
                    <input
                      type="checkbox"
                      checked={onlineBookings}
                      onChange={(e) => setOnlineBookings(e.target.checked)}
                    />
                    <span>{onlineBookings ? 'Enabled on OTA' : 'Paused'}</span>
                  </label>
                </label>

                <label className="sa-field sa-field-full">
                  <span>Reason / internal note (required to suspend)</span>
                  <textarea
                    rows={3}
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Document why this property is being adjusted or suspended…"
                  />
                </label>

                <div className="sa-form-actions sa-field-full">
                  <button type="submit" className="sa-primary-btn" disabled={saving}>
                    {saving ? 'Saving…' : 'Save controls'}
                  </button>
                </div>
              </form>

              <div className="sa-suspend-box">
                <div className="sa-suspend-head">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <strong>{prop.status === 'SUSPENDED' ? 'Property is currently suspended' : 'Suspend property'}</strong>
                </div>
                <p>
                  {prop.status === 'SUSPENDED'
                    ? 'Guests cannot see or book this listing. Restore it to LIVE once resolved.'
                    : 'Suspending immediately hides this listing from travellers and disables online bookings.'}
                </p>
                <button
                  type="button"
                  className={prop.status === 'SUSPENDED' ? 'sa-primary-btn' : 'sa-danger-btn'}
                  disabled={saving}
                  onClick={handleSuspendOrRestore}
                >
                  {prop.status === 'SUSPENDED' ? <><CheckCircle2 size={14} aria-hidden="true" /> Restore to LIVE</> : <><Ban size={14} aria-hidden="true" /> Suspend property</>}
                </button>
              </div>
            </section>
          </div>
        </>
      )}
    </SuperAdminShell>
  );
}
