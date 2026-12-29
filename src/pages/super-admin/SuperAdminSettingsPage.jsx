import { useCallback, useEffect, useState } from 'react';
import { Check, ShieldCheck, Sliders, Users } from 'lucide-react';
import {
  getPlatformSettings,
  updatePlatformSettings,
} from '../../lib/api/superAdminManagement.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
  isAbort,
} from './superAdminCommon.jsx';

export default function SuperAdminSettingsPage() {
  const [toast, setToast] = useSaToast();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState({
    defaultMaxPartnersPerRm: '10',
    autoAssignPartnersToRm: false,
    allowRmApproveProperties: true,
    allowRmRejectProperties: true,
    defaultCommissionPercent: '20',
    reviewSlaHours: '48',
    requireSecondAdminOnFakeDocs: true,
    applyMaxPartnersToAllRms: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    getPlatformSettings({ signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ data, loading: false, error: null });
        const s = data?.settings;
        if (s) {
          setForm({
            defaultMaxPartnersPerRm: String(s.defaultMaxPartnersPerRm ?? 10),
            autoAssignPartnersToRm: Boolean(s.autoAssignPartnersToRm),
            allowRmApproveProperties: Boolean(s.allowRmApproveProperties),
            allowRmRejectProperties: Boolean(s.allowRmRejectProperties),
            defaultCommissionPercent: String(Number(((s.defaultCommissionRate ?? 0.2) * 100).toFixed(2))),
            reviewSlaHours: String(s.reviewSlaHours ?? 48),
            requireSecondAdminOnFakeDocs: Boolean(s.requireSecondAdminOnFakeDocs),
            applyMaxPartnersToAllRms: false,
          });
        }
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const handleSave = async (e) => {
    e.preventDefault();
    const maxPartners = Number(form.defaultMaxPartnersPerRm);
    const pct = Number(form.defaultCommissionPercent);
    const sla = Number(form.reviewSlaHours);

    if (!Number.isInteger(maxPartners) || maxPartners < 1 || maxPartners > 500) {
      setToast('Default Max Partners per RM must be between 1 and 500.', 'error');
      return;
    }
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
      setToast('Default commission rate must be between 0% and 50%.', 'error');
      return;
    }
    if (!Number.isInteger(sla) || sla < 1 || sla > 720) {
      setToast('Review SLA target must be between 1 and 720 hours.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await updatePlatformSettings({
        defaultMaxPartnersPerRm: maxPartners,
        autoAssignPartnersToRm: form.autoAssignPartnersToRm,
        allowRmApproveProperties: form.allowRmApproveProperties,
        allowRmRejectProperties: form.allowRmRejectProperties,
        defaultCommissionRate: Number((pct / 100).toFixed(4)),
        reviewSlaHours: sla,
        requireSecondAdminOnFakeDocs: form.requireSecondAdminOnFakeDocs,
        applyMaxPartnersToAllRms: form.applyMaxPartnersToAllRms,
      });
      const extra = res?.appliedToRms
        ? ` Applied to ${res.appliedToRms.updated} RM(s)${res.appliedToRms.skipped ? ` (${res.appliedToRms.skipped} skipped because they already have more partners assigned)` : ''}.`
        : '';
      setToast(`Platform settings saved.${extra}`);
      setForm((f) => ({ ...f, applyMaxPartnersToAllRms: false }));
      reload();
    } catch (error) {
      setToast(errorText(error, 'Could not save platform settings.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const overview = state.data?.overview ?? {};

  return (
    <SuperAdminShell
      active="settings"
      crumbs={[{ label: 'Super Admin' }, { label: 'Settings' }]}
      onRefresh={reload}
      helpText="Configure global RM capacity limits, RM approval rights, default OTA commission, and review SLA governance."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Super Admin Settings</h1>
          <p className="sa-queue-sub">
            Global platform governance — control RM partner limits, approval permissions, commission defaults, and SLA rules.
          </p>
        </div>
      </section>

      {state.error && !state.data ? (
        <SaErrorBlock message={errorText(state.error, 'Could not load settings.')} onRetry={reload} />
      ) : state.loading && !state.data ? (
        <SaLoadingBlock label="Loading platform settings…" />
      ) : (
        <>
          <section className="sa-mgmt-kpis" aria-label="Platform overview">
            <div className="sa-card sa-mgmt-kpi">
              <span>SUPER ADMINS</span>
              <strong>{overview.superAdminCount ?? 0}</strong>
              <small>Full platform rights</small>
            </div>
            <div className="sa-card sa-mgmt-kpi">
              <span>RELATIONSHIP MANAGERS</span>
              <strong>{overview.rmCount ?? 0}</strong>
              <small>Under Super Admin</small>
            </div>
            <div className="sa-card sa-mgmt-kpi">
              <span>PARTNERS &amp; PROPERTIES</span>
              <strong>{overview.partnerCount ?? 0} / {overview.propertyCount ?? 0}</strong>
              <small>Partners / total properties</small>
            </div>
          </section>

          <form className="sa-mgmt-settings-grid" onSubmit={handleSave} noValidate>
            <section className="sa-card sa-mgmt-card">
              <div className="sa-mgmt-section-head">
                <Users size={18} aria-hidden="true" />
                <div>
                  <h2>RM Capacity &amp; Rights</h2>
                  <p>Control how many property partners each RM can handle and what actions RMs are allowed to take.</p>
                </div>
              </div>

              <div className="sa-mgmt-form">
                <label className="sa-mgmt-field">
                  <span>Default Max Partners per RM <span className="req-mark" aria-hidden="true">*</span></span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={form.defaultMaxPartnersPerRm}
                    onChange={(e) => setForm((f) => ({ ...f, defaultMaxPartnersPerRm: e.target.value }))}
                  />
                  <small>New RMs start with this limit. You can still override individual RM caps on the Relationship Managers page.</small>
                </label>

                <label className="sa-mgmt-check">
                  <input
                    type="checkbox"
                    checked={form.applyMaxPartnersToAllRms}
                    onChange={(e) => setForm((f) => ({ ...f, applyMaxPartnersToAllRms: e.target.checked }))}
                  />
                  <span>Also update max partner limit for all existing RMs (where current load fits)</span>
                </label>

                <label className="sa-mgmt-check">
                  <input
                    type="checkbox"
                    checked={form.allowRmApproveProperties}
                    onChange={(e) => setForm((f) => ({ ...f, allowRmApproveProperties: e.target.checked }))}
                  />
                  <span>Allow RMs to approve property submissions by default</span>
                </label>

                <label className="sa-mgmt-check">
                  <input
                    type="checkbox"
                    checked={form.allowRmRejectProperties}
                    onChange={(e) => setForm((f) => ({ ...f, allowRmRejectProperties: e.target.checked }))}
                  />
                  <span>Allow RMs to reject / request changes on properties by default</span>
                </label>

                <label className="sa-mgmt-check">
                  <input
                    type="checkbox"
                    checked={form.autoAssignPartnersToRm}
                    onChange={(e) => setForm((f) => ({ ...f, autoAssignPartnersToRm: e.target.checked }))}
                  />
                  <span>Auto-assign newly registered partners to the active RM with the lowest partner load</span>
                </label>
              </div>
            </section>

            <section className="sa-card sa-mgmt-card">
              <div className="sa-mgmt-section-head">
                <Sliders size={18} aria-hidden="true" />
                <div>
                  <h2>Platform &amp; Review Governance</h2>
                  <p>Default OTA commission rate and approval SLA rules across all properties.</p>
                </div>
              </div>

              <div className="sa-mgmt-form">
                <label className="sa-mgmt-field">
                  <span>Default OTA Commission Rate (%) <span className="req-mark" aria-hidden="true">*</span></span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.1"
                    value={form.defaultCommissionPercent}
                    onChange={(e) => setForm((f) => ({ ...f, defaultCommissionPercent: e.target.value }))}
                  />
                  <small>Applied to new properties (0% to 50%). Individual properties can be overridden in Properties.</small>
                </label>

                <label className="sa-mgmt-field">
                  <span>Property Review SLA Target (hours) <span className="req-mark" aria-hidden="true">*</span></span>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={form.reviewSlaHours}
                    onChange={(e) => setForm((f) => ({ ...f, reviewSlaHours: e.target.value }))}
                  />
                  <small>Submissions waiting longer than this are highlighted as SLA at risk.</small>
                </label>

                <label className="sa-mgmt-check">
                  <input
                    type="checkbox"
                    checked={form.requireSecondAdminOnFakeDocs}
                    onChange={(e) => setForm((f) => ({ ...f, requireSecondAdminOnFakeDocs: e.target.checked }))}
                  />
                  <span>Require second Super Admin approval when rejecting for fake documents</span>
                </label>

                <div className="sa-mgmt-rights-banner">
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>
                    <strong>Super Admin Rights:</strong> Full unrestricted control over Relationship Managers, Partners, Properties, Approvals, Change Requests, and Platform Settings.
                  </span>
                </div>
              </div>
            </section>

            <div className="sa-mgmt-settings-foot">
              <button type="submit" className="sa-primary-cta sa-inline-cta" disabled={saving}>
                <Check size={15} aria-hidden="true" />
                {saving ? 'Saving settings…' : 'Save Platform Settings'}
              </button>
            </div>
          </form>
        </>
      )}
    </SuperAdminShell>
  );
}
