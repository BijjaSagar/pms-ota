// PL18 — Coupons and campaigns (17 fields across Coupon creator + Campaign page tab).
import { useState } from 'react';
import { Megaphone, Plus, StopCircle, Tag } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';

const INITIAL_COUPONS = [
  { id: 'c1', code: 'WELCOMETRIP', title: 'Welcome Discount', kind: 'Percent', value: '20% (max ₹1,500)', payer: 'TriponX', valid: '01 Dec 2026 – 31 Mar 2027', budgetUsed: '₹1,42,000 / ₹5,00,000', uses: 118, state: 'LIVE' },
  { id: 'c2', code: 'HDFC15', title: 'HDFC Card Instant Off', kind: 'Percent', value: '15% (max ₹2,000)', payer: 'Bank', valid: '15 Dec 2026 – 15 Feb 2027', budgetUsed: '₹86,400 / ₹3,00,000', uses: 64, state: 'LIVE' },
  { id: 'c3', code: 'NEWYEAR500', title: 'Flat ₹500 Off', kind: 'Flat', value: '₹500', payer: 'Shared 50/50', valid: '28 Dec 2026 – 05 Jan 2027', budgetUsed: '₹19,500 / ₹1,00,000', uses: 39, state: 'DRAFT' },
];

export default function SuperAdminPromotionsPage() {
  const [toast, setToast] = useSaToast();
  const [tab, setTab] = useState('coupons');
  const [search, setSearch] = useState('');
  const [coupons, setCoupons] = useState(INITIAL_COUPONS);
  const [form, setForm] = useState({
    code: '', title: '', description: '', badge: '', category: 'Promo', kind: 'Percent',
    value: '', maxDiscount: '', minSpend: '', validFrom: '', validUntil: '',
    payer: 'TriponX', budget: '', totalUses: '', usesPerTraveller: '1',
    scope: '', audience: 'Everybody', paymentMethod: '', autoApply: false, terms: '',
  });
  const [campaign, setCampaign] = useState({
    name: 'Winter Escapes 2026–27', slug: '/offers/winter-escapes', startDate: '2026-12-20',
    endDate: '2027-01-31', bannerUrl: 'https://cdn.triponx.in/campaigns/winter.jpg',
    condition: 'Minimum 15% off on room-only rates; partners opt in from Margin Offers.',
  });
  const [error, setError] = useState('');

  const handleSaveCoupon = (mode) => {
    setError('');
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,30}$/.test(code)) { setError('Code must be 4 to 30 capital letters and digits.'); return; }
    if (!form.title.trim() || !form.value) { setError('Enter title and discount value.'); return; }
    if (!form.validFrom || !form.validUntil || form.validUntil <= form.validFrom) { setError('Valid until must be after valid from.'); return; }
    if (!form.terms.trim()) { setError('Terms & conditions are required (shown under View T&C).'); return; }

    setCoupons((prev) => [
      {
        id: `c-${Date.now()}`,
        code,
        title: form.title.trim(),
        kind: form.kind,
        value: form.kind === 'Percent' ? `${form.value}%${form.maxDiscount ? ` (max ₹${form.maxDiscount})` : ''}` : `₹${form.value}`,
        payer: form.payer,
        valid: `${form.validFrom.slice(0, 10)} – ${form.validUntil.slice(0, 10)}`,
        budgetUsed: `₹0 / ₹${Number(form.budget || 0).toLocaleString('en-IN')}`,
        uses: 0,
        state: mode === 'draft' ? 'DRAFT' : 'WAITING_2ND_PERSON',
      },
      ...prev,
    ]);
    setToast(mode === 'draft' ? `Coupon ${code} saved as draft.` : `Coupon ${code} proposed (high-value limits route to PL08).`);
  };

  const stopCoupon = (id) => {
    setCoupons((prev) => prev.map((c) => (c.id === id ? { ...c, state: 'STOPPED' } : c)));
    setToast('Coupon stopped immediately.');
  };

  const filtered = coupons.filter((c) => `${c.code} ${c.title} ${c.payer}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <SuperAdminShell
      active="promotions"
      crumbs={[{ label: 'Super Admin' }, { label: 'Coupons & Campaigns' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search coupon code, title or payer…"
      helpText="Create platform/bank coupons with strict budget caps and publish home-page campaign landing pages."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Coupons &amp; Campaigns</h1>
          <p className="sa-queue-sub">Discounts funded by TriponX, partner banks, or co-funded shares, plus seasonal campaign pages.</p>
        </div>
      </section>

      <div className="sa-toolbar">
        <div className="sa-filter-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'coupons'} className={`sa-filter-tab ${tab === 'coupons' ? 'is-active' : ''}`} onClick={() => setTab('coupons')}>
            <Tag size={14} aria-hidden="true" /> Coupons ({coupons.length})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'create'} className={`sa-filter-tab ${tab === 'create' ? 'is-active' : ''}`} onClick={() => setTab('create')}>
            <Plus size={14} aria-hidden="true" /> New Coupon
          </button>
          <button type="button" role="tab" aria-selected={tab === 'campaign'} className={`sa-filter-tab ${tab === 'campaign' ? 'is-active' : ''}`} onClick={() => setTab('campaign')}>
            <Megaphone size={14} aria-hidden="true" /> Campaign Page
          </button>
        </div>
      </div>

      {tab === 'coupons' && (
        <section className="sa-card sa-tabs-card">
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Code</th><th>Title</th><th>Kind</th><th>Value</th><th>Payer</th><th>Valid</th><th>Budget used</th><th>Uses</th><th>State</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td><strong><code>{c.code}</code></strong></td>
                    <td>{c.title}</td>
                    <td>{c.kind}</td>
                    <td>{c.value}</td>
                    <td>{c.payer}</td>
                    <td>{c.valid}</td>
                    <td>{c.budgetUsed}</td>
                    <td>{c.uses}</td>
                    <td><span className={`sa-pill ${c.state === 'LIVE' ? 'sa-pill-green' : c.state === 'STOPPED' ? 'sa-pill-red' : 'sa-pill-amber'}`}>{c.state.replace(/_/g, ' ')}</span></td>
                    <td>
                      {c.state === 'LIVE' && (
                        <button type="button" className="sa-danger-btn sa-btn-sm" onClick={() => stopCoupon(c.id)}>
                          <StopCircle size={12} aria-hidden="true" /> Stop now
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'create' && (
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2>Create Coupon</h2>
            <p>Budgets and per-traveller caps are strictly enforced even under concurrent bookings.</p>
          </div>
          {error && <div className="sa-form-error" role="alert">{error}</div>}
          <div className="sa-form-grid">
            <label className="sa-field"><span>Code (4–30 A-Z, 0-9) <strong className="sa-req">*</strong></span><input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 30) }))} placeholder="WINTER20" /></label>
            <label className="sa-field"><span>Category <strong className="sa-req">*</strong></span><select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}><option>Promo</option><option>Bank</option><option>Welcome</option></select></label>
            <label className="sa-field"><span>Title <strong className="sa-req">*</strong></span><input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Shown at checkout" /></label>
            <label className="sa-field"><span>Badge (optional)</span><input value={form.badge} onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))} placeholder="e.g. BEST VALUE" /></label>
            <label className="sa-field sa-field-full"><span>Description</span><input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Short summary shown to travellers" /></label>
            <label className="sa-field"><span>Kind of discount <strong className="sa-req">*</strong></span><select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}><option>Percent</option><option>Flat</option></select></label>
            <label className="sa-field"><span>Value ({form.kind === 'Percent' ? '1–100%' : '₹'}) <strong className="sa-req">*</strong></span><input type="number" min="1" value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))} /></label>
            <label className="sa-field"><span>Highest discount (₹, for %)</span><input type="number" min="0" value={form.maxDiscount} onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))} /></label>
            <label className="sa-field"><span>Smallest spend before tax (₹)</span><input type="number" min="0" value={form.minSpend} onChange={(e) => setForm((f) => ({ ...f, minSpend: e.target.value }))} /></label>
            <label className="sa-field"><span>Valid from <strong className="sa-req">*</strong></span><input type="datetime-local" value={form.validFrom} onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))} /></label>
            <label className="sa-field"><span>Valid until <strong className="sa-req">*</strong></span><input type="datetime-local" value={form.validUntil} onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))} /></label>
            <label className="sa-field"><span>Payer <strong className="sa-req">*</strong></span><select value={form.payer} onChange={(e) => setForm((f) => ({ ...f, payer: e.target.value }))}><option>TriponX</option><option>Bank</option><option>Property</option><option>Shared (sum 100%)</option></select></label>
            <label className="sa-field"><span>Total budget (₹) <strong className="sa-req">*</strong></span><input type="number" min="0" value={form.budget} onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))} /></label>
            <label className="sa-field"><span>Max total uses <strong className="sa-req">*</strong></span><input type="number" min="1" value={form.totalUses} onChange={(e) => setForm((f) => ({ ...f, totalUses: e.target.value }))} /></label>
            <label className="sa-field"><span>Uses per traveller <strong className="sa-req">*</strong></span><input type="number" min="1" value={form.usesPerTraveller} onChange={(e) => setForm((f) => ({ ...f, usesPerTraveller: e.target.value }))} /></label>
            <label className="sa-field"><span>For whom</span><select value={form.audience} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))}><option>Everybody</option><option>New travellers</option><option>Returning travellers</option></select></label>
            <label className="sa-field"><span>Bank / payment method</span><input value={form.paymentMethod} onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))} placeholder="e.g. HDFC Credit Card, UPI" /></label>
            <label className="sa-field sa-field-full"><span>Products, cities or properties (empty = all)</span><input value={form.scope} onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value }))} placeholder="e.g. Hotels · Goa, Lonavala" /></label>
            <label className="sa-field sa-field-full"><span>Terms &amp; Conditions (shown under View T&amp;C) <strong className="sa-req">*</strong></span><textarea rows={3} value={form.terms} onChange={(e) => setForm((f) => ({ ...f, terms: e.target.value }))} /></label>
            <label className="sa-check-row sa-field-full">
              <input type="checkbox" checked={form.autoApply} onChange={(e) => setForm((f) => ({ ...f, autoApply: e.target.checked }))} />
              <span>Apply automatically at checkout (best automatic coupon is applied first)</span>
            </label>
          </div>
          <div className="sa-form-actions">
            <button type="button" className="sa-outline-btn" onClick={() => handleSaveCoupon('draft')}>Save as draft</button>
            <button type="button" className="sa-primary-btn" onClick={() => handleSaveCoupon('propose')}>Propose coupon</button>
          </div>
        </section>
      )}

      {tab === 'campaign' && (
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2>Campaign Page</h2>
            <p>Shown on the home page while active; partners opt in directly when they meet the condition.</p>
          </div>
          <div className="sa-form-grid">
            <label className="sa-field"><span>Campaign name <strong className="sa-req">*</strong></span><input value={campaign.name} onChange={(e) => setCampaign((c) => ({ ...c, name: e.target.value }))} /></label>
            <label className="sa-field"><span>Page address (URL) <strong className="sa-req">*</strong></span><input value={campaign.slug} onChange={(e) => setCampaign((c) => ({ ...c, slug: e.target.value }))} /></label>
            <label className="sa-field"><span>Start date <strong className="sa-req">*</strong></span><input type="date" value={campaign.startDate} onChange={(e) => setCampaign((c) => ({ ...c, startDate: e.target.value }))} /></label>
            <label className="sa-field"><span>End date <strong className="sa-req">*</strong></span><input type="date" value={campaign.endDate} onChange={(e) => setCampaign((c) => ({ ...c, endDate: e.target.value }))} /></label>
            <label className="sa-field sa-field-full"><span>Banner image URL <strong className="sa-req">*</strong></span><input value={campaign.bannerUrl} onChange={(e) => setCampaign((c) => ({ ...c, bannerUrl: e.target.value }))} /></label>
            <label className="sa-field sa-field-full"><span>Condition for properties <strong className="sa-req">*</strong></span><textarea rows={3} value={campaign.condition} onChange={(e) => setCampaign((c) => ({ ...c, condition: e.target.value }))} /></label>
          </div>
          <div className="sa-form-actions">
            <button type="button" className="sa-primary-btn" onClick={() => setToast(`Campaign "${campaign.name}" saved.`)}>Save campaign page</button>
          </div>
        </section>
      )}
    </SuperAdminShell>
  );
}
