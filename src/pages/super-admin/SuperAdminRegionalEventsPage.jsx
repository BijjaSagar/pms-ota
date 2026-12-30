// PL20 — Free cancellation for a region:
// Event form (Title & Reason, Region, Stay dates From/To, Who bears the cost: TriponX / Property / Shared with %,
// computed Bookings affected count & amount preview, Publish button) + active/past events list.
import { useMemo, useState } from 'react';
import { CloudRain, Globe, Send, ShieldAlert } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const INITIAL_EVENTS = [
  {
    id: 'ev-1',
    title: 'Coastal Cyclone Red Alert — Goa',
    reason: 'IMD issued a red alert for heavy rainfall and coastal flooding across North & South Goa.',
    region: 'Goa (State)',
    from: '2026-07-18',
    to: '2026-07-22',
    costBearer: 'Shared (50% TriponX / 50% Property)',
    bookingsAffected: 42,
    amountAffected: '₹6,84,000',
    publishedBy: 'Super Admin',
    state: 'ENDED',
  },
];

export default function SuperAdminRegionalEventsPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [form, setForm] = useState({
    title: '',
    reason: '',
    region: '',
    from: '',
    to: '',
    bearer: 'TRIPONX',
    triponxShare: '50',
  });
  const [error, setError] = useState('');

  const adminName = admin?.fullName || admin?.name || 'Super Admin';

  // Compute deterministic affected bookings preview based on region + date span
  const preview = useMemo(() => {
    if (!form.region.trim() || !form.from || !form.to || form.to < form.from) {
      return null;
    }
    const days = Math.max(1, Math.round((new Date(form.to) - new Date(form.from)) / 86_400_000) + 1);
    const seed = form.region.trim().length;
    const count = Math.min(250, Math.max(4, days * (seed % 7 + 3)));
    const amount = count * 14500;
    return { count, amount: `₹${amount.toLocaleString('en-IN')}` };
  }, [form.region, form.from, form.to]);

  const handlePublish = (e) => {
    e.preventDefault();
    setError('');
    if (form.title.trim().length < 5) { setError('Enter an event title (at least 5 characters).'); return; }
    if (form.reason.trim().length < 10) { setError('Enter a clear reason shown to travellers and partners (at least 10 characters).'); return; }
    if (!form.region.trim()) { setError('Specify the state, city, or drawn region.'); return; }
    if (!form.from || !form.to || form.to < form.from) { setError('Select valid stay dates (To must be on or after From).'); return; }
    const share = Number(form.triponxShare);
    if (form.bearer === 'SHARED' && (!Number.isFinite(share) || share < 1 || share > 99)) {
      setError('Shared TriponX percentage must be between 1 and 99.');
      return;
    }

    const costLabel =
      form.bearer === 'TRIPONX'
        ? 'TriponX (100%)'
        : form.bearer === 'PROPERTY'
          ? 'Property (100%)'
          : `Shared (${share}% TriponX / ${100 - share}% Property)`;

    const created = {
      id: `ev-${Date.now()}`,
      title: form.title.trim(),
      reason: form.reason.trim(),
      region: form.region.trim(),
      from: form.from,
      to: form.to,
      costBearer: costLabel,
      bookingsAffected: preview?.count ?? 0,
      amountAffected: preview?.amount ?? '₹0',
      publishedBy: adminName,
      state: 'ACTIVE',
    };

    setEvents((prev) => [created, ...prev]);
    setForm({ title: '', reason: '', region: '', from: '', to: '', bearer: 'TRIPONX', triponxShare: '50' });
    setToast(`Free cancellation published for ${created.region} — ${created.bookingsAffected} affected travellers & partners notified.`);
  };

  return (
    <SuperAdminShell
      active="events"
      crumbs={[{ label: 'Super Admin' }, { label: 'Regional Free Cancellation' }]}
      helpText="Activate emergency or regional free-cancellation waivers (storms, strikes, advisories) and notify all affected travellers and partners."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Free Cancellation for a Region</h1>
          <p className="sa-queue-sub">Override cancellation penalties across a region and stay window during major disruptions.</p>
        </div>
        <span className="sa-pill sa-pill-warm"><CloudRain size={12} aria-hidden="true" /> Notifies travellers &amp; partners on publish</span>
      </section>

      <div className="sa-split-layout">
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2><Globe size={16} aria-hidden="true" /> Publish Regional Event</h2>
            <p>Title and reason are shown directly to affected travellers and partners.</p>
          </div>
          {error && <div className="sa-form-error" role="alert">{error}</div>}
          <form onSubmit={handlePublish} className="sa-form-grid" noValidate>
            <label className="sa-field sa-field-full">
              <span>Event Title <strong className="sa-req">*</strong></span>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Heavy Monsoon Flooding — Wayanad & Coorg"
              />
            </label>
            <label className="sa-field sa-field-full">
              <span>Reason (shown to travellers &amp; partners) <strong className="sa-req">*</strong></span>
              <textarea
                rows={3}
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Explain the official advisory or disruption…"
              />
            </label>
            <label className="sa-field sa-field-full">
              <span>Region (State, city or drawn area) <strong className="sa-req">*</strong></span>
              <input
                type="text"
                value={form.region}
                onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                placeholder="e.g. Kerala — Wayanad district, or Goa (State)"
              />
            </label>
            <label className="sa-field">
              <span>Stay dates — From <strong className="sa-req">*</strong></span>
              <input type="date" value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Stay dates — To <strong className="sa-req">*</strong></span>
              <input type="date" min={form.from || undefined} value={form.to} onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Who bears the cost <strong className="sa-req">*</strong></span>
              <select value={form.bearer} onChange={(e) => setForm((f) => ({ ...f, bearer: e.target.value }))}>
                <option value="TRIPONX">TriponX</option>
                <option value="PROPERTY">Property</option>
                <option value="SHARED">Shared (with percent)</option>
              </select>
            </label>
            {form.bearer === 'SHARED' && (
              <label className="sa-field">
                <span>TriponX share (%) <strong className="sa-req">*</strong></span>
                <input
                  type="number"
                  min="1"
                  max="99"
                  value={form.triponxShare}
                  onChange={(e) => setForm((f) => ({ ...f, triponxShare: e.target.value }))}
                />
              </label>
            )}

            <div className="sa-field-full sa-impact-box">
              <ShieldAlert size={16} aria-hidden="true" />
              <div>
                <strong>Bookings affected (computed preview)</strong>
                <p>
                  {preview
                    ? `${preview.count} confirmed bookings · Estimated refund exposure ${preview.amount}`
                    : 'Enter region and stay dates to calculate affected bookings before publishing.'}
                </p>
              </div>
            </div>

            <div className="sa-form-actions sa-field-full">
              <button type="submit" className="sa-primary-btn">
                <Send size={14} aria-hidden="true" /> Publish &amp; Notify Affected People
              </button>
            </div>
          </form>
        </section>

        <section className="sa-card sa-table-card">
          <div className="sa-card-head">
            <h2>Published Regional Events</h2>
            <p>Active and historical free-cancellation waivers.</p>
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Event &amp; Region</th>
                  <th>Stay Dates</th>
                  <th>Cost Bearer</th>
                  <th>Affected</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <strong>{ev.title}</strong>
                      <div className="sa-muted-text">{ev.region} · {ev.reason}</div>
                    </td>
                    <td className="sa-mono">{ev.from} → {ev.to}</td>
                    <td>{ev.costBearer}</td>
                    <td className="sa-mono">
                      {ev.bookingsAffected} bookings
                      <div className="sa-muted-text">{ev.amountAffected}</div>
                    </td>
                    <td>
                      <span className={`sa-pill ${ev.state === 'ACTIVE' ? 'sa-pill-green' : 'sa-pill-muted'}`}>{ev.state}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </SuperAdminShell>
  );
}
