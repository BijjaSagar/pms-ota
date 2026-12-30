// PL19 — Points and gift cards:
// 1. Rules of points (Earned %, min, max per booking; Welcome points [0 switches off]; End of points in months; Largest share of a booking %)
// 2. Gift cards table (Card last 4, Value, Balance, Bought by, Ends on, State + Block card modal requiring reason)
// 3. Correct points of a traveller (Traveller, Amount +/-, Reason -> new immutable entry, never edits an existing one)
import { useState } from 'react';
import { Award, Ban, Gift, PlusCircle, Save, X } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const INITIAL_CARDS = [
  { id: 'gc-1', last4: '4821', value: '₹10,000', balance: '₹6,500', boughtBy: 'ananya.sharma@gmail.com', endsOn: '2027-06-30', state: 'ACTIVE' },
  { id: 'gc-2', last4: '9104', value: '₹5,000', balance: '₹5,000', boughtBy: 'rohit.mehta@gmail.com', endsOn: '2027-09-15', state: 'ACTIVE' },
  { id: 'gc-3', last4: '3379', value: '₹25,000', balance: '₹0', boughtBy: 'corporate@nexgen.in', endsOn: '2026-12-31', state: 'REDEEMED' },
  { id: 'gc-4', last4: '7742', value: '₹15,000', balance: '₹15,000', boughtBy: 'vikram.nair@outlook.com', endsOn: '2027-04-01', state: 'BLOCKED', blockReason: 'Reported unauthorized purchase' },
];

const INITIAL_LEDGER = [
  { id: 'pt-102', at: '2026-12-29 14:20', traveller: 'rohit.mehta@gmail.com', amount: '+500', reason: 'Goodwill credit for delayed check-in on TX-88412', by: 'Priya Menon' },
  { id: 'pt-101', at: '2026-12-27 11:05', traveller: 'kiran.desai@gmail.com', amount: '-250', reason: 'Reversal of duplicate promotional credit', by: 'Super Admin' },
];

export default function SuperAdminLoyaltyPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('rules');

  const [rules, setRules] = useState({
    earnPercent: '10',
    minPerBooking: '50',
    maxPerBooking: '1500',
    welcomePoints: '2000',
    expiryMonths: '12',
    maxSharePercent: '25',
  });
  const [rulesError, setRulesError] = useState('');

  const [cards, setCards] = useState(INITIAL_CARDS);
  const [blockModal, setBlockModal] = useState(null);
  const [blockReason, setBlockReason] = useState('');

  const [ledger, setLedger] = useState(INITIAL_LEDGER);
  const [adjForm, setAdjForm] = useState({ traveller: '', amount: '', reason: '' });
  const [adjError, setAdjError] = useState('');

  const adminName = admin?.fullName || admin?.name || 'Super Admin';

  const handleSaveRules = (e) => {
    e.preventDefault();
    setRulesError('');
    const pct = Number(rules.earnPercent);
    const minP = Number(rules.minPerBooking);
    const maxP = Number(rules.maxPerBooking);
    const welcome = Number(rules.welcomePoints);
    const months = Number(rules.expiryMonths);
    const share = Number(rules.maxSharePercent);

    if (!Number.isFinite(pct) || pct < 0 || pct > 100) { setRulesError('Earned percent must be between 0 and 100.'); return; }
    if (!Number.isInteger(minP) || minP < 0 || !Number.isInteger(maxP) || maxP < minP) { setRulesError('Least and most points per booking must be valid integers (most ≥ least).'); return; }
    if (!Number.isInteger(welcome) || welcome < 0) { setRulesError('Welcome points must be 0 (off) or a positive whole number.'); return; }
    if (!Number.isInteger(months) || months < 1 || months > 120) { setRulesError('End of points must be between 1 and 120 months.'); return; }
    if (!Number.isFinite(share) || share < 0 || share > 100) { setRulesError('Largest share of a booking must be between 0% and 100%.'); return; }

    setToast('Points rules saved. New rules apply to upcoming bookings.');
  };

  const handleConfirmBlock = (e) => {
    e.preventDefault();
    if (blockReason.trim().length < 5) {
      setToast('Enter a reason (at least 5 characters) to block this gift card.', 'error');
      return;
    }
    setCards((prev) =>
      prev.map((c) => (c.id === blockModal.id ? { ...c, state: 'BLOCKED', blockReason: blockReason.trim() } : c)),
    );
    setToast(`Gift card •••• ${blockModal.last4} blocked.`);
    setBlockModal(null);
    setBlockReason('');
  };

  const handleAdjustPoints = (e) => {
    e.preventDefault();
    setAdjError('');
    const amt = Number(adjForm.amount);
    if (!adjForm.traveller.trim()) { setAdjError('Enter the traveller email or ID.'); return; }
    if (!Number.isInteger(amt) || amt === 0) { setAdjError('Amount must be a non-zero whole number (+ to add, - to deduct).'); return; }
    if (adjForm.reason.trim().length < 10) { setAdjError('Reason must be at least 10 characters.'); return; }

    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setLedger((prev) => [
      {
        id: `pt-${Date.now()}`,
        at: nowStr,
        traveller: adjForm.traveller.trim(),
        amount: amt > 0 ? `+${amt}` : String(amt),
        reason: adjForm.reason.trim(),
        by: adminName,
      },
      ...prev,
    ]);
    setAdjForm({ traveller: '', amount: '', reason: '' });
    setToast('Immutable points adjustment entry recorded.');
  };

  const filteredCards = cards.filter((c) =>
    `${c.last4} ${c.boughtBy} ${c.state}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <SuperAdminShell
      active="loyalty"
      crumbs={[{ label: 'Super Admin' }, { label: 'Points & Gift Cards' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search card last 4 or buyer email…"
      helpText="Configure loyalty points rules, manage gift cards, and record immutable traveller point corrections."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Points &amp; Gift Cards</h1>
          <p className="sa-queue-sub">Loyalty earn/burn rules, gift card controls, and immutable traveller point adjustments.</p>
        </div>
        <div className="sa-filter-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'rules'} className={`sa-filter-tab ${tab === 'rules' ? 'is-active' : ''}`} onClick={() => setTab('rules')}>
            <Award size={13} aria-hidden="true" /> Rules of Points
          </button>
          <button type="button" role="tab" aria-selected={tab === 'cards'} className={`sa-filter-tab ${tab === 'cards' ? 'is-active' : ''}`} onClick={() => setTab('cards')}>
            <Gift size={13} aria-hidden="true" /> Gift Cards ({cards.length})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'adjust'} className={`sa-filter-tab ${tab === 'adjust' ? 'is-active' : ''}`} onClick={() => setTab('adjust')}>
            <PlusCircle size={13} aria-hidden="true" /> Correct Points
          </button>
        </div>
      </section>

      {tab === 'rules' && (
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2>Rules of Points</h2>
            <p>Set welcome bonus, earning bounds, expiry window, and maximum redeemable share per booking.</p>
          </div>
          {rulesError && <div className="sa-form-error" role="alert">{rulesError}</div>}
          <form onSubmit={handleSaveRules} className="sa-form-grid" noValidate>
            <label className="sa-field">
              <span>Earned (% of booking) <strong className="sa-req">*</strong></span>
              <input type="number" min="0" max="100" step="0.5" value={rules.earnPercent} onChange={(e) => setRules((r) => ({ ...r, earnPercent: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Least points per booking <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={rules.minPerBooking} onChange={(e) => setRules((r) => ({ ...r, minPerBooking: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Most points per booking <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={rules.maxPerBooking} onChange={(e) => setRules((r) => ({ ...r, maxPerBooking: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Welcome points (0 switches off) <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={rules.welcomePoints} onChange={(e) => setRules((r) => ({ ...r, welcomePoints: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>End of points (months from earned) <strong className="sa-req">*</strong></span>
              <input type="number" min="1" max="120" value={rules.expiryMonths} onChange={(e) => setRules((r) => ({ ...r, expiryMonths: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Largest share of a booking (%) <strong className="sa-req">*</strong></span>
              <input type="number" min="0" max="100" step="1" value={rules.maxSharePercent} onChange={(e) => setRules((r) => ({ ...r, maxSharePercent: e.target.value }))} />
            </label>
            <div className="sa-form-actions sa-field-full">
              <button type="submit" className="sa-primary-btn"><Save size={14} aria-hidden="true" /> Save Points Rules</button>
            </div>
          </form>
        </section>
      )}

      {tab === 'cards' && (
        <section className="sa-card sa-table-card">
          <div className="sa-card-head">
            <h2>Gift Cards</h2>
            <p>Track issued gift cards and block compromised cards with a mandatory audit reason.</p>
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Card (last 4)</th>
                  <th>Value</th>
                  <th>Balance</th>
                  <th>Bought by</th>
                  <th>Ends on</th>
                  <th>State</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCards.map((c) => (
                  <tr key={c.id}>
                    <td className="sa-mono">•••• {c.last4}</td>
                    <td className="sa-mono">{c.value}</td>
                    <td className="sa-mono">{c.balance}</td>
                    <td>{c.boughtBy}</td>
                    <td className="sa-mono">{c.endsOn}</td>
                    <td>
                      <span className={`sa-pill ${c.state === 'ACTIVE' ? 'sa-pill-green' : c.state === 'BLOCKED' ? 'sa-pill-red' : 'sa-pill-muted'}`}>
                        {c.state}
                      </span>
                    </td>
                    <td>
                      {c.state === 'ACTIVE' ? (
                        <button type="button" className="sa-danger-btn" onClick={() => { setBlockModal(c); setBlockReason(''); }}>
                          <Ban size={13} aria-hidden="true" /> Block card
                        </button>
                      ) : (
                        <span className="sa-muted-text">{c.blockReason || '—'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'adjust' && (
        <div className="sa-split-layout">
          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2>Correct Points of a Traveller</h2>
              <p>Creates a new immutable entry in the points ledger. Existing entries can never be edited or deleted.</p>
            </div>
            {adjError && <div className="sa-form-error" role="alert">{adjError}</div>}
            <form onSubmit={handleAdjustPoints} className="sa-form-grid" noValidate>
              <label className="sa-field sa-field-full">
                <span>Traveller (email or ID) <strong className="sa-req">*</strong></span>
                <input type="text" value={adjForm.traveller} onChange={(e) => setAdjForm((f) => ({ ...f, traveller: e.target.value }))} placeholder="traveller@email.com" />
              </label>
              <label className="sa-field sa-field-full">
                <span>Amount (+/- points) <strong className="sa-req">*</strong></span>
                <input type="number" value={adjForm.amount} onChange={(e) => setAdjForm((f) => ({ ...f, amount: e.target.value }))} placeholder="e.g. 500 or -250" />
              </label>
              <label className="sa-field sa-field-full">
                <span>Reason <strong className="sa-req">*</strong></span>
                <textarea rows={3} value={adjForm.reason} onChange={(e) => setAdjForm((f) => ({ ...f, reason: e.target.value }))} placeholder="Explain why this adjustment is needed…" />
              </label>
              <div className="sa-form-actions sa-field-full">
                <button type="submit" className="sa-primary-btn"><PlusCircle size={14} aria-hidden="true" /> Record New Entry</button>
              </div>
            </form>
          </section>

          <section className="sa-card sa-table-card">
            <div className="sa-card-head">
              <h2>Immutable Points Adjustment Ledger</h2>
              <p>Append-only audit trail of all manual corrections.</p>
            </div>
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Traveller</th>
                    <th>Amount</th>
                    <th>Reason</th>
                    <th>By</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row) => (
                    <tr key={row.id}>
                      <td className="sa-mono">{row.at}</td>
                      <td>{row.traveller}</td>
                      <td className="sa-mono">
                        <span className={`sa-pill ${row.amount.startsWith('+') ? 'sa-pill-green' : 'sa-pill-red'}`}>{row.amount}</span>
                      </td>
                      <td>{row.reason}</td>
                      <td>{row.by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {blockModal && (
        <div className="sa-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sa-block-gc-title">
          <div className="sa-modal">
            <div className="sa-modal-head">
              <h2 id="sa-block-gc-title">Block Gift Card •••• {blockModal.last4}</h2>
              <button type="button" className="sa-icon-btn" aria-label="Close" onClick={() => setBlockModal(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleConfirmBlock} className="sa-form-grid">
              <p className="sa-field-full sa-muted-text">
                Remaining balance {blockModal.balance} (bought by {blockModal.boughtBy}) will be frozen immediately.
              </p>
              <label className="sa-field sa-field-full">
                <span>Reason for blocking <strong className="sa-req">*</strong></span>
                <textarea rows={3} value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="State fraud, chargeback, or customer request details…" />
              </label>
              <div className="sa-form-actions sa-field-full">
                <button type="button" className="sa-secondary-btn" onClick={() => setBlockModal(null)}>Cancel</button>
                <button type="submit" className="sa-danger-btn"><Ban size={14} aria-hidden="true" /> Confirm Block</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
