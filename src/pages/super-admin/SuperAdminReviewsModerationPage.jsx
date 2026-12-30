// PL21 — Reviews Moderation:
// Tabs: Reported, Stopped by check, Decided.
// Table: Review, Score, Property, Reason, Reported by, Due (5 working days), Owner.
// Decision panel: Full review, scores, stay dates, earlier reviews of the person;
// Decision (Keep / Remove / Ask the traveller to change); Reason (Insult / Personal data / Advertising / Not a real stay / Other)
// with explicit policy note ("A low score alone is no reason") + text; Decide button (notifies both sides).
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, MessageSquareWarning, Star } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const INITIAL_REVIEWS = [
  {
    id: 'rev-1',
    status: 'REPORTED',
    snippet: 'Staff refused late check-out and called me at 98201XXXXX after checkout…',
    fullText: 'The room was clean but staff refused late check-out and the front desk manager (phone 98201XXXXX) called repeatedly after we left.',
    score: '2.5 / 5',
    subScores: { cleanliness: 4, service: 1, location: 3, value: 2 },
    property: 'Hotel Grand Sapphire',
    stayDates: '2026-12-18 → 2026-12-20',
    traveller: 'siddharth.k@gmail.com',
    earlierReviews: '2 prior verified stays · avg score 4.3 / 5',
    reason: 'Personal data',
    reportedBy: 'Partner (Sapphire Hotels)',
    due: '2 working days left',
    owner: 'Neha Shah',
    decision: null,
  },
  {
    id: 'rev-2',
    status: 'STOPPED',
    snippet: 'Book directly at www.cheap-goa-villas.example for 40% discount instead!',
    fullText: 'Average stay. Book directly at www.cheap-goa-villas.example for 40% discount instead of paying commission here!',
    score: '3.0 / 5',
    subScores: { cleanliness: 3, service: 3, location: 3, value: 3 },
    property: 'Coral Bay Villas',
    stayDates: '2026-12-22 → 2026-12-24',
    traveller: 'promo.hunter@mail.com',
    earlierReviews: '0 prior reviews',
    reason: 'Advertising',
    reportedBy: 'Automated check',
    due: '4 working days left',
    owner: 'Unassigned',
    decision: null,
  },
  {
    id: 'rev-3',
    status: 'REPORTED',
    snippet: 'Overpriced breakfast and noisy AC all night. Would not return.',
    fullText: 'Overpriced breakfast and noisy AC all night. Pool was under maintenance without prior notice. Would not return.',
    score: '1.5 / 5',
    subScores: { cleanliness: 2, service: 2, location: 3, value: 1 },
    property: 'The Banyan Courtyard Resort',
    stayDates: '2026-12-14 → 2026-12-16',
    traveller: 'meera.iyer@gmail.com',
    earlierReviews: '5 prior verified stays · avg score 4.1 / 5',
    reason: 'Low score dispute',
    reportedBy: 'Partner (Aarav Hospitality)',
    due: '1 working day left',
    owner: 'Priya Menon',
    decision: null,
  },
  {
    id: 'rev-4',
    status: 'DECIDED',
    snippet: 'Great location near the beach, helpful reception.',
    fullText: 'Great location near the beach, helpful reception. Rooms are slightly compact.',
    score: '4.2 / 5',
    subScores: { cleanliness: 4, service: 5, location: 5, value: 4 },
    property: 'Sea Shell Homestay',
    stayDates: '2026-12-01 → 2026-12-03',
    traveller: 'arjun.b@gmail.com',
    earlierReviews: '3 prior verified stays · avg score 4.4 / 5',
    reason: 'Not a real stay',
    reportedBy: 'Partner (Maria D\'Souza)',
    due: 'Closed',
    owner: 'Super Admin',
    decision: { action: 'KEEP', reasonType: 'Other', note: 'Verified check-in confirmed in booking ledger.' },
  },
];

const REASON_OPTIONS = [
  'Insult',
  'Personal data',
  'Advertising',
  'Not a real stay',
  'Other',
];

export default function SuperAdminReviewsModerationPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [tab, setTab] = useState('REPORTED');
  const [search, setSearch] = useState('');
  const [reviews, setReviews] = useState(INITIAL_REVIEWS);
  const [selectedId, setSelectedId] = useState(INITIAL_REVIEWS[0].id);

  const [action, setAction] = useState('KEEP');
  const [reasonType, setReasonType] = useState('Personal data');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const adminName = admin?.fullName || admin?.name || 'Super Admin';

  const counts = {
    REPORTED: reviews.filter((r) => r.status === 'REPORTED').length,
    STOPPED: reviews.filter((r) => r.status === 'STOPPED').length,
    DECIDED: reviews.filter((r) => r.status === 'DECIDED').length,
  };

  const filtered = reviews.filter((r) => {
    if (r.status !== tab) return false;
    if (!search.trim()) return true;
    return `${r.snippet} ${r.property} ${r.reason} ${r.reportedBy} ${r.owner}`.toLowerCase().includes(search.trim().toLowerCase());
  });

  const selected = reviews.find((r) => r.id === selectedId) || filtered[0] || null;

  const handleDecide = (e) => {
    e.preventDefault();
    setError('');
    if (!selected) return;
    if (note.trim().length < 10) {
      setError('Enter a clear decision explanation (at least 10 characters) for both sides.');
      return;
    }

    setReviews((prev) =>
      prev.map((r) =>
        r.id === selected.id
          ? {
              ...r,
              status: 'DECIDED',
              due: 'Closed',
              owner: adminName,
              decision: { action, reasonType, note: note.trim() },
            }
          : r,
      ),
    );
    setNote('');
    setToast(`Decision (${action}) recorded — both traveller and partner notified.`);
  };

  return (
    <SuperAdminShell
      active="reviews-moderation"
      crumbs={[{ label: 'Super Admin' }, { label: 'Reviews Moderation' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search review, property, or owner…"
      helpText="Moderate reported and auto-stopped reviews within 5 working days. A low score alone is never grounds for removal."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Reviews Moderation</h1>
          <p className="sa-queue-sub">Review reported or auto-flagged guest feedback within the 5 working day SLA.</p>
        </div>
        <div className="sa-filter-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'REPORTED'} className={`sa-filter-tab ${tab === 'REPORTED' ? 'is-active' : ''}`} onClick={() => setTab('REPORTED')}>
            <Flag size={13} aria-hidden="true" /> Reported ({counts.REPORTED})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'STOPPED'} className={`sa-filter-tab ${tab === 'STOPPED' ? 'is-active' : ''}`} onClick={() => setTab('STOPPED')}>
            <MessageSquareWarning size={13} aria-hidden="true" /> Stopped by check ({counts.STOPPED})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'DECIDED'} className={`sa-filter-tab ${tab === 'DECIDED' ? 'is-active' : ''}`} onClick={() => setTab('DECIDED')}>
            <CheckCircle2 size={13} aria-hidden="true" /> Decided ({counts.DECIDED})
          </button>
        </div>
      </section>

      <div className="sa-split-layout">
        <section className="sa-card sa-table-card">
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Review</th>
                  <th>Score</th>
                  <th>Property</th>
                  <th>Reason</th>
                  <th>Reported by</th>
                  <th>Due (5 working days)</th>
                  <th>Owner</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={7} className="sa-empty-cell">No reviews in this queue.</td></tr>
                ) : (
                  filtered.map((r) => (
                    <tr
                      key={r.id}
                      className={selected?.id === r.id ? 'is-selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => { setSelectedId(r.id); setError(''); }}
                    >
                      <td>{r.snippet}</td>
                      <td className="sa-mono"><Star size={12} aria-hidden="true" /> {r.score}</td>
                      <td>{r.property}</td>
                      <td><span className="sa-pill sa-pill-warm">{r.reason}</span></td>
                      <td>{r.reportedBy}</td>
                      <td className="sa-mono">{r.due}</td>
                      <td>{r.owner}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="sa-card sa-form-card">
          {!selected ? (
            <p className="sa-muted-text">Select a review from the list to inspect details and decide.</p>
          ) : (
            <>
              <div className="sa-card-head">
                <h2>Decision Panel · {selected.property}</h2>
                <p>Stay: {selected.stayDates} · {selected.traveller}</p>
              </div>

              <div className="sa-review-detail-box">
                <p className="sa-review-quote">“{selected.fullText}”</p>
                <div className="sa-review-meta-row">
                  <span>Overall: <strong>{selected.score}</strong></span>
                  <span>Cleanliness: {selected.subScores.cleanliness}</span>
                  <span>Service: {selected.subScores.service}</span>
                  <span>Location: {selected.subScores.location}</span>
                  <span>Value: {selected.subScores.value}</span>
                </div>
                <p className="sa-muted-text">Earlier reviews of this person: {selected.earlierReviews}</p>
              </div>

              <div className="sa-impact-box">
                <AlertTriangle size={15} aria-hidden="true" />
                <div>
                  <strong>Moderation policy</strong>
                  <p>A low score alone is no reason to remove a review. Only remove or ask to edit when a listed rule is breached.</p>
                </div>
              </div>

              {selected.status === 'DECIDED' && selected.decision ? (
                <div className="sa-decision-summary">
                  <span className="sa-pill sa-pill-green">Decided: {selected.decision.action}</span>
                  <p><strong>Reason:</strong> {selected.decision.reasonType} — {selected.decision.note}</p>
                </div>
              ) : (
                <form onSubmit={handleDecide} className="sa-form-grid" noValidate>
                  {error && <div className="sa-form-error sa-field-full" role="alert">{error}</div>}
                  <label className="sa-field sa-field-full">
                    <span>Decision <strong className="sa-req">*</strong></span>
                    <select value={action} onChange={(e) => setAction(e.target.value)}>
                      <option value="KEEP">Keep review published</option>
                      <option value="REMOVE">Remove review</option>
                      <option value="ASK_TO_CHANGE">Ask the traveller to change</option>
                    </select>
                  </label>
                  <label className="sa-field sa-field-full">
                    <span>Reason category <strong className="sa-req">*</strong></span>
                    <select value={reasonType} onChange={(e) => setReasonType(e.target.value)}>
                      {REASON_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </label>
                  <label className="sa-field sa-field-full">
                    <span>Explanation (sent to both sides) <strong className="sa-req">*</strong></span>
                    <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="State the reason clearly for both traveller and partner…" />
                  </label>
                  <div className="sa-form-actions sa-field-full">
                    <button type="submit" className="sa-primary-btn"><CheckCircle2 size={14} aria-hidden="true" /> Decide &amp; Notify Both Sides</button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </SuperAdminShell>
  );
}
