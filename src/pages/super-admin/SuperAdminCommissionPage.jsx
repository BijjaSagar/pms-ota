// PL17 — Commission: per-property commission list + Propose a change (4 fields: Property, New commission 0-50,
// Starts on tomorrow+, Reason 10-500 chars -> waits for a second person in PL08).
import { useState } from 'react';
import { Percent, Send, ShieldCheck } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const INITIAL_ROWS = [
  { id: 'cm-1', property: 'The Banyan Courtyard Resort', partner: 'Aarav Hospitality LLP', now: '20.00%', next: '18.00%', startsOn: '2027-01-15', proposedBy: 'Neha Shah', state: 'WAITING_2ND_PERSON' },
  { id: 'cm-2', property: 'Hotel Grand Sapphire', partner: 'Sapphire Hotels Pvt Ltd', now: '20.00%', next: '—', startsOn: '—', proposedBy: '—', state: 'ACTIVE' },
  { id: 'cm-3', property: 'Sea Shell Homestay', partner: "Maria D'Souza", now: '18.50%', next: '16.00%', startsOn: '2027-02-01', proposedBy: 'Priya Menon', state: 'SCHEDULED' },
  { id: 'cm-4', property: 'Pine Ridge Cottages', partner: 'Himalaya Stays', now: '20.00%', next: '—', startsOn: '—', proposedBy: '—', state: 'ACTIVE' },
];

export default function SuperAdminCommissionPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState(INITIAL_ROWS);
  const [form, setForm] = useState({ property: '', newCommission: '', startsOn: '', reason: '' });
  const [error, setError] = useState('');

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const adminName = admin?.fullName || admin?.name || 'Super Admin';

  const handlePropose = (e) => {
    e.preventDefault();
    setError('');
    const pct = Number(form.newCommission);
    if (!form.property.trim()) { setError('Select or enter a property.'); return; }
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) { setError('New commission must be between 0 and 50 (up to 4 decimals).'); return; }
    if (!form.startsOn || form.startsOn < tomorrow) { setError('Start date must be tomorrow or later (existing bookings keep the old rate).'); return; }
    if (form.reason.trim().length < 10 || form.reason.trim().length > 500) { setError('Reason must be 10 to 500 characters.'); return; }

    setRows((prev) => [
      {
        id: `cm-${Date.now()}`,
        property: form.property.trim(),
        partner: 'Partner Company',
        now: '20.00%',
        next: `${pct.toFixed(2)}%`,
        startsOn: form.startsOn,
        proposedBy: adminName,
        state: 'WAITING_2ND_PERSON',
      },
      ...prev,
    ]);
    setForm({ property: '', newCommission: '', startsOn: '', reason: '' });
    setToast('Commission change proposed — sent to Second-person Approvals (PL08).');
  };

  const filtered = rows.filter((r) => `${r.property} ${r.partner} ${r.state}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <SuperAdminShell
      active="commission"
      crumbs={[{ label: 'Super Admin' }, { label: 'Commission' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search property or partner…"
      helpText="Manage per-property commission rates. Proposed changes start tomorrow or later and require a second person to approve."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Commission Rules</h1>
          <p className="sa-queue-sub">Per-property commission with scheduled start dates and four-eyes approval.</p>
        </div>
        <span className="sa-pill sa-pill-green"><Percent size={12} aria-hidden="true" /> Platform default: 20%</span>
      </section>

      <div className="sa-split-layout">
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2><Send size={16} aria-hidden="true" /> Propose a Change</h2>
            <p>Existing bookings always retain their original commission rate.</p>
          </div>
          {error && <div className="sa-form-error" role="alert">{error}</div>}
          <form onSubmit={handlePropose} className="sa-form-grid" noValidate>
            <label className="sa-field sa-field-full">
              <span>Property <strong className="sa-req">*</strong></span>
              <input
                type="text"
                list="sa-comm-props"
                value={form.property}
                onChange={(e) => setForm((f) => ({ ...f, property: e.target.value }))}
                placeholder="Search property name…"
              />
              <datalist id="sa-comm-props">
                {INITIAL_ROWS.map((r) => <option key={r.id} value={r.property} />)}
              </datalist>
            </label>
            <label className="sa-field">
              <span>New commission (%) <strong className="sa-req">*</strong></span>
              <input
                type="number"
                min="0"
                max="50"
                step="0.0001"
                value={form.newCommission}
                onChange={(e) => setForm((f) => ({ ...f, newCommission: e.target.value }))}
                placeholder="0 to 50"
              />
            </label>
            <label className="sa-field">
              <span>Starts on <strong className="sa-req">*</strong></span>
              <input
                type="date"
                min={tomorrow}
                value={form.startsOn}
                onChange={(e) => setForm((f) => ({ ...f, startsOn: e.target.value }))}
              />
            </label>
            <label className="sa-field sa-field-full">
              <span>Reason (10–500 chars) <strong className="sa-req">*</strong></span>
              <textarea
                rows={3}
                maxLength={500}
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Explain the commercial agreement or renewal terms…"
              />
            </label>
            <div className="sa-form-actions sa-field-full">
              <button type="submit" className="sa-primary-btn">Propose change</button>
            </div>
          </form>
        </section>

        <section className="sa-card sa-tabs-card">
          <div className="sa-readonly-note" style={{ marginBottom: 12 }}>
            <ShieldCheck size={14} aria-hidden="true" /> Changes proposed here wait for a second Super Admin in Second-person Approvals.
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Partner</th>
                  <th>Now</th>
                  <th>Next</th>
                  <th>Starts on</th>
                  <th>Proposed by</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.property}</strong></td>
                    <td>{r.partner}</td>
                    <td>{r.now}</td>
                    <td><strong>{r.next}</strong></td>
                    <td>{r.startsOn}</td>
                    <td>{r.proposedBy}</td>
                    <td>
                      <span className={`sa-pill ${r.state === 'WAITING_2ND_PERSON' ? 'sa-pill-amber' : r.state === 'SCHEDULED' ? 'sa-pill-blue' : 'sa-pill-green'}`}>
                        {r.state.replace(/_/g, ' ')}
                      </span>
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
