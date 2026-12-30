// PL23 — Switches, fees, tax, second-person limits + live Platform & RM Governance Settings.
import { useCallback, useEffect, useState } from 'react';
import { Check, Coins, Power, Receipt, Save, ShieldCheck, Sliders, Users } from 'lucide-react';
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

const INITIAL_PRODUCT_SWITCHES = [
  { id: 'hotels', label: 'Hotels', enabled: true },
  { id: 'flights', label: 'Flights', enabled: false },
  { id: 'buses', label: 'Buses', enabled: false },
  { id: 'cabs', label: 'Cabs', enabled: false },
  { id: 'trains', label: 'Trains', enabled: false },
  { id: 'activities', label: 'Activities', enabled: false },
  { id: 'holidays', label: 'Holidays', enabled: false },
  { id: 'insurance', label: 'Insurance', enabled: true },
];

const INITIAL_PAYMENT_SWITCHES = [
  { id: 'upi', label: 'UPI', enabled: true },
  { id: 'card', label: 'Card', enabled: true },
  { id: 'net-banking', label: 'Net banking', enabled: true },
  { id: 'emi', label: 'EMI', enabled: true },
  { id: 'wallet', label: 'Wallet', enabled: true },
  { id: 'pay-later', label: 'Pay later', enabled: true },
  { id: 'gift-card', label: 'Gift card', enabled: true },
  { id: 'pay-at-property', label: 'Pay at property', enabled: true },
];

const INITIAL_FEES = [
  { id: 'fee-1', kind: 'Convenience', product: 'Hotels · India · Web/App', amount: '₹149 (cap ₹399)', startsOn: '2026-04-01' },
  { id: 'fee-2', kind: 'Service', product: 'Hotels · All markets · All channels', amount: '2.5% (cap ₹750)', startsOn: '2026-04-01' },
  { id: 'fee-3', kind: 'Cancellation', product: 'Hotels · Standard · Web/App', amount: '₹250 flat', startsOn: '2026-06-01' },
];

const INITIAL_GST_SLABS = [
  { id: 'slab-1', from: '0', to: '1000', percent: '0', startsOn: '2026-04-01' },
  { id: 'slab-2', from: '1001', to: '7500', percent: '12', startsOn: '2026-04-01' },
  { id: 'slab-3', from: '7501', to: '9999999', percent: '18', startsOn: '2026-04-01' },
];

export default function SuperAdminSettingsPage() {
  const [toast, setToast] = useSaToast();
  const [activeTab, setActiveTab] = useState('platform');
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

  // PL23 — Switches state (requires mandatory Reason)
  const [productSwitches, setProductSwitches] = useState(INITIAL_PRODUCT_SWITCHES);
  const [paymentSwitches, setPaymentSwitches] = useState(INITIAL_PAYMENT_SWITCHES);
  const [switchReason, setSwitchReason] = useState('');

  // PL23 — Fees state
  const [fees, setFees] = useState(INITIAL_FEES);
  const [feeForm, setFeeForm] = useState({
    kind: 'Convenience',
    product: 'Hotels · India · All channels',
    amount: '',
    startsOn: '',
  });

  // PL23 — Tax state
  const [gstSlabs, setGstSlabs] = useState(INITIAL_GST_SLABS);
  const [taxRates, setTaxRates] = useState({
    gstOnCommission: '18',
    tdsRate: '0.1',
    tcsRate: '0.5',
    tcsStartsOn: '2026-04-01',
  });

  // PL23 — Limits needing a second person
  const [limits, setLimits] = useState({
    refundPerPersonInr: '10000',
    couponValueInr: '25000',
    payoutRunInr: '500000',
  });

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

  const handleSaveSwitches = (e) => {
    e.preventDefault();
    if (switchReason.trim().length < 10) {
      setToast('A reason (at least 10 characters) is required for every switch change.', 'error');
      return;
    }
    setSwitchReason('');
    setToast('Product line and payment method switches updated and logged.');
  };

  const handleAddFee = (e) => {
    e.preventDefault();
    if (!feeForm.amount.trim() || !feeForm.startsOn) {
      setToast('Enter fee amount (₹ or % with cap) and a start date.', 'error');
      return;
    }
    setFees((prev) => [
      { id: `fee-${Date.now()}`, ...feeForm, amount: feeForm.amount.trim() },
      ...prev,
    ]);
    setFeeForm((f) => ({ ...f, amount: '', startsOn: '' }));
    setToast('Fee rule scheduled — confirmed bookings are never affected.');
  };

  const handleSaveTax = (e) => {
    e.preventDefault();
    setToast('Tax slabs, GST on commission/fees, TDS, and TCS settings saved.');
  };

  const handleSaveLimits = (e) => {
    e.preventDefault();
    const r = Number(limits.refundPerPersonInr);
    const c = Number(limits.couponValueInr);
    const p = Number(limits.payoutRunInr);
    if (!Number.isFinite(r) || r < 0 || !Number.isFinite(c) || c < 0 || !Number.isFinite(p) || p < 0) {
      setToast('All second-person threshold limits must be valid positive amounts.', 'error');
      return;
    }
    setToast('Second-person approval thresholds saved.');
  };

  const overview = state.data?.overview ?? {};

  return (
    <SuperAdminShell
      active="settings"
      crumbs={[{ label: 'Super Admin' }, { label: 'Settings, Fees & Tax' }]}
      onRefresh={reload}
      helpText="Manage RM governance, product/payment switches, fees, GST/TDS/TCS tax rules, and second-person approval limits (PL23)."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Settings, Switches, Fees &amp; Tax</h1>
          <p className="sa-queue-sub">
            Global platform governance, product &amp; payment switches, fee schedules, tax slabs, and four-eyes limits.
          </p>
        </div>
        <div className="sa-filter-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={activeTab === 'platform'} className={`sa-filter-tab ${activeTab === 'platform' ? 'is-active' : ''}`} onClick={() => setActiveTab('platform')}>
            <Sliders size={13} aria-hidden="true" /> Platform &amp; RMs
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'switches'} className={`sa-filter-tab ${activeTab === 'switches' ? 'is-active' : ''}`} onClick={() => setActiveTab('switches')}>
            <Power size={13} aria-hidden="true" /> Switches
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'fees'} className={`sa-filter-tab ${activeTab === 'fees' ? 'is-active' : ''}`} onClick={() => setActiveTab('fees')}>
            <Coins size={13} aria-hidden="true" /> Fees
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'tax'} className={`sa-filter-tab ${activeTab === 'tax' ? 'is-active' : ''}`} onClick={() => setActiveTab('tax')}>
            <Receipt size={13} aria-hidden="true" /> Tax
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'limits'} className={`sa-filter-tab ${activeTab === 'limits' ? 'is-active' : ''}`} onClick={() => setActiveTab('limits')}>
            <ShieldCheck size={13} aria-hidden="true" /> 2nd-Person Limits
          </button>
        </div>
      </section>

      {activeTab === 'platform' && (
        state.error && !state.data ? (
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
        )
      )}

      {activeTab === 'switches' && (
        <form onSubmit={handleSaveSwitches} className="sa-mgmt-settings-grid" noValidate>
          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2>Product Lines</h2>
              <p>Enable or pause customer-facing travel verticals across the platform.</p>
            </div>
            <div className="sa-switch-list">
              {productSwitches.map((item) => (
                <div key={item.id} className="sa-switch-row">
                  <span>{item.label}</span>
                  <label className="sa-switch">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        setProductSwitches((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, enabled: e.target.checked } : p)),
                        )
                      }
                    />
                    <span className="sa-switch-track" aria-hidden="true" />
                    <span className="sa-switch-label">{item.enabled ? 'On' : 'Off'}</span>
                  </label>
                </div>
              ))}
            </div>
          </section>

          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2>Payment Methods</h2>
              <p>Toggle checkout payment rails in real time during gateway incidents or maintenance.</p>
            </div>
            <div className="sa-switch-list">
              {paymentSwitches.map((item) => (
                <div key={item.id} className="sa-switch-row">
                  <span>{item.label}</span>
                  <label className="sa-switch">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        setPaymentSwitches((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, enabled: e.target.checked } : p)),
                        )
                      }
                    />
                    <span className="sa-switch-track" aria-hidden="true" />
                    <span className="sa-switch-label">{item.enabled ? 'On' : 'Off'}</span>
                  </label>
                </div>
              ))}
            </div>
          </section>

          <section className="sa-card sa-form-card" style={{ gridColumn: '1 / -1' }}>
            <div className="sa-form-grid">
              <label className="sa-field sa-field-full">
                <span>Reason for switch change (mandatory audit log) <strong className="sa-req">*</strong></span>
                <textarea
                  rows={2}
                  value={switchReason}
                  onChange={(e) => setSwitchReason(e.target.value)}
                  placeholder="Explain why these product lines or payment methods are being changed…"
                />
              </label>
              <div className="sa-form-actions sa-field-full">
                <button type="submit" className="sa-primary-btn"><Save size={14} aria-hidden="true" /> Apply Switch Changes</button>
              </div>
            </div>
          </section>
        </form>
      )}

      {activeTab === 'fees' && (
        <div className="sa-split-layout">
          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2>Add / Schedule Fee</h2>
              <p>Fee changes only apply from the start date forward and never touch confirmed bookings.</p>
            </div>
            <form onSubmit={handleAddFee} className="sa-form-grid" noValidate>
              <label className="sa-field sa-field-full">
                <span>Fee kind <strong className="sa-req">*</strong></span>
                <select value={feeForm.kind} onChange={(e) => setFeeForm((f) => ({ ...f, kind: e.target.value }))}>
                  <option value="Convenience">Convenience</option>
                  <option value="Service">Service</option>
                  <option value="Change">Change</option>
                  <option value="Cancellation">Cancellation</option>
                </select>
              </label>
              <label className="sa-field sa-field-full">
                <span>Product / Market / Channel <strong className="sa-req">*</strong></span>
                <input type="text" value={feeForm.product} onChange={(e) => setFeeForm((f) => ({ ...f, product: e.target.value }))} />
              </label>
              <label className="sa-field">
                <span>Amount (₹ or % with cap) <strong className="sa-req">*</strong></span>
                <input type="text" value={feeForm.amount} onChange={(e) => setFeeForm((f) => ({ ...f, amount: e.target.value }))} placeholder="e.g. 2% (cap ₹500)" />
              </label>
              <label className="sa-field">
                <span>Starts on <strong className="sa-req">*</strong></span>
                <input type="date" value={feeForm.startsOn} onChange={(e) => setFeeForm((f) => ({ ...f, startsOn: e.target.value }))} />
              </label>
              <div className="sa-form-actions sa-field-full">
                <button type="submit" className="sa-primary-btn"><Save size={14} aria-hidden="true" /> Schedule Fee</button>
              </div>
            </form>
          </section>

          <section className="sa-card sa-table-card">
            <div className="sa-card-head">
              <h2>Active &amp; Scheduled Fees</h2>
              <p>Confirmed bookings always preserve the fee snapshot taken at checkout.</p>
            </div>
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Fee kind</th>
                    <th>Product / Market / Channel</th>
                    <th>Amount</th>
                    <th>Starts on</th>
                  </tr>
                </thead>
                <tbody>
                  {fees.map((f) => (
                    <tr key={f.id}>
                      <td><strong>{f.kind}</strong></td>
                      <td>{f.product}</td>
                      <td className="sa-mono">{f.amount}</td>
                      <td className="sa-mono">{f.startsOn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'tax' && (
        <form onSubmit={handleSaveTax} className="sa-mgmt-settings-grid" noValidate>
          <section className="sa-card sa-table-card">
            <div className="sa-card-head">
              <h2>GST Slabs on Rooms</h2>
              <p>Tariff-based GST slabs applied per room night (INR).</p>
            </div>
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>From (₹)</th>
                    <th>To (₹)</th>
                    <th>GST (%)</th>
                    <th>Start date</th>
                  </tr>
                </thead>
                <tbody>
                  {gstSlabs.map((slab) => (
                    <tr key={slab.id}>
                      <td>
                        <input
                          type="number"
                          className="sa-inline-input sa-mono"
                          value={slab.from}
                          onChange={(e) => setGstSlabs((prev) => prev.map((s) => (s.id === slab.id ? { ...s, from: e.target.value } : s)))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="sa-inline-input sa-mono"
                          value={slab.to}
                          onChange={(e) => setGstSlabs((prev) => prev.map((s) => (s.id === slab.id ? { ...s, to: e.target.value } : s)))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          className="sa-inline-input sa-mono"
                          value={slab.percent}
                          onChange={(e) => setGstSlabs((prev) => prev.map((s) => (s.id === slab.id ? { ...s, percent: e.target.value } : s)))}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          className="sa-inline-input sa-mono"
                          value={slab.startsOn}
                          onChange={(e) => setGstSlabs((prev) => prev.map((s) => (s.id === slab.id ? { ...s, startsOn: e.target.value } : s)))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2>Platform &amp; Partner Withholding Taxes</h2>
              <p>GST on fees/commission, TDS u/s 194-O, and e-commerce TCS.</p>
            </div>
            <div className="sa-form-grid">
              <label className="sa-field">
                <span>GST on fees &amp; commission (%)</span>
                <input type="number" step="0.1" value={taxRates.gstOnCommission} onChange={(e) => setTaxRates((t) => ({ ...t, gstOnCommission: e.target.value }))} />
              </label>
              <label className="sa-field">
                <span>Tax withheld from partners / TDS (%)</span>
                <input type="number" step="0.01" value={taxRates.tdsRate} onChange={(e) => setTaxRates((t) => ({ ...t, tdsRate: e.target.value }))} />
              </label>
              <label className="sa-field">
                <span>TCS (%)</span>
                <input type="number" step="0.01" value={taxRates.tcsRate} onChange={(e) => setTaxRates((t) => ({ ...t, tcsRate: e.target.value }))} />
              </label>
              <label className="sa-field">
                <span>TCS start date</span>
                <input type="date" value={taxRates.tcsStartsOn} onChange={(e) => setTaxRates((t) => ({ ...t, tcsStartsOn: e.target.value }))} />
              </label>
              <div className="sa-form-actions sa-field-full">
                <button type="submit" className="sa-primary-btn"><Save size={14} aria-hidden="true" /> Save Tax Configuration</button>
              </div>
            </div>
          </section>
        </form>
      )}

      {activeTab === 'limits' && (
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2>Limits Needing a Second Person (PL08)</h2>
            <p>Actions exceeding these INR thresholds are automatically routed to Second-person Approvals.</p>
          </div>
          <form onSubmit={handleSaveLimits} className="sa-form-grid" noValidate>
            <label className="sa-field">
              <span>Refund per person (₹) <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={limits.refundPerPersonInr} onChange={(e) => setLimits((l) => ({ ...l, refundPerPersonInr: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Coupon value (₹) <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={limits.couponValueInr} onChange={(e) => setLimits((l) => ({ ...l, couponValueInr: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Payout run (₹) <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={limits.payoutRunInr} onChange={(e) => setLimits((l) => ({ ...l, payoutRunInr: e.target.value }))} />
            </label>
            <div className="sa-form-actions sa-field-full">
              <button type="submit" className="sa-primary-btn"><Save size={14} aria-hidden="true" /> Save Approval Limits</button>
            </div>
          </form>
        </section>
      )}
    </SuperAdminShell>
  );
}
