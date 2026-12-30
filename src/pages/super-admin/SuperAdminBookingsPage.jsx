// PL15 — Bookings (5 filters: search, status, payment mode, check-in from, check-in to).
// Enforces platform privacy rules:
// - Guest contact data is masked by default and shown ONLY after a logged reveal with a reason.
// - Money entries & reveal audit logs are immutable (read-only).
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const BOOKINGS_DATA = [
  {
    id: 'TPX-884210',
    hotel: 'The Banyan Courtyard Resort',
    city: 'Lonavala',
    room: 'Garden Pool Villa',
    guestName: 'Rohan Kulkarni',
    guestEmailMasked: 'r***@gmail.com',
    guestEmailFull: 'rohan.kulkarni@gmail.com',
    guestPhoneMasked: '******4821',
    guestPhoneFull: '+91 98230 14821',
    checkIn: '2026-12-30',
    checkOut: '2027-01-01',
    guests: '2 Adults',
    paymentMode: 'PAY_NOW',
    status: 'CONFIRMED',
    amount: 14850,
  },
  {
    id: 'TPX-884198',
    hotel: 'Hotel Grand Sapphire',
    city: 'Pune',
    room: 'Executive King',
    guestName: 'Ananya Deshmukh',
    guestEmailMasked: 'a***@outlook.com',
    guestEmailFull: 'ananya.deshmukh@outlook.com',
    guestPhoneMasked: '******9104',
    guestPhoneFull: '+91 97654 29104',
    checkIn: '2026-12-31',
    checkOut: '2027-01-02',
    guests: '2 Adults, 1 Child',
    paymentMode: 'PAY_LATER',
    status: 'CONFIRMED',
    amount: 9240,
  },
  {
    id: 'TPX-884175',
    hotel: 'Sea Shell Homestay',
    city: 'Goa',
    room: 'Ocean Balcony Suite',
    guestName: 'Vikram Nair',
    guestEmailMasked: 'v***@yahoo.in',
    guestEmailFull: 'vikram.nair@yahoo.in',
    guestPhoneMasked: '******7730',
    guestPhoneFull: '+91 98450 87730',
    checkIn: '2026-12-28',
    checkOut: '2026-12-30',
    guests: '2 Adults',
    paymentMode: 'PAY_NOW',
    status: 'CHECKED_IN',
    amount: 11600,
  },
  {
    id: 'TPX-884140',
    hotel: 'Pine Ridge Cottages',
    city: 'Manali',
    room: 'Cedar Attic Cottage',
    guestName: 'Meera Iyer',
    guestEmailMasked: 'm***@gmail.com',
    guestEmailFull: 'meera.iyer@gmail.com',
    guestPhoneMasked: '******3319',
    guestPhoneFull: '+91 99102 63319',
    checkIn: '2026-12-24',
    checkOut: '2026-12-27',
    guests: '3 Adults',
    paymentMode: 'PAY_NOW',
    status: 'COMPLETED',
    amount: 18400,
  },
  {
    id: 'TPX-884112',
    hotel: 'Hotel Lotus Inn',
    city: 'Nashik',
    room: 'Superior Studio',
    guestName: 'Siddharth Joshi',
    guestEmailMasked: 's***@gmail.com',
    guestEmailFull: 'siddharth.joshi@gmail.com',
    guestPhoneMasked: '******6512',
    guestPhoneFull: '+91 98220 76512',
    checkIn: '2026-12-29',
    checkOut: '2026-12-30',
    guests: '1 Adult',
    paymentMode: 'PAY_NOW',
    status: 'CANCELLED',
    amount: 4200,
  },
];

const REVEAL_REASONS = [
  'Guest support escalation',
  'Payment or refund dispute',
  'Property check-in issue',
  'Fraud / safety investigation',
  'Legal or compliance request',
];

const STATUS_PILL = {
  CONFIRMED: 'sa-pill-green',
  CHECKED_IN: 'sa-pill-blue',
  COMPLETED: 'sa-pill-green',
  PENDING_PAYMENT: 'sa-pill-amber',
  CANCELLED: 'sa-pill-red',
};

export default function SuperAdminBookingsPage() {
  const navigate = useNavigate();
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();

  // 5 Filters (PL15 spec)
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Logged guest contact reveals
  const [revealedIds, setRevealedIds] = useState(() => new Set());
  const [revealLogs, setRevealLogs] = useState([]);
  const [revealModalBooking, setRevealModalBooking] = useState(null);
  const [revealCategory, setRevealCategory] = useState(REVEAL_REASONS[0]);
  const [revealNote, setRevealNote] = useState('');
  const [revealError, setRevealError] = useState('');

  const adminName = admin?.fullName || admin?.name || admin?.email || 'Super Admin';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BOOKINGS_DATA.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (paymentFilter !== 'ALL' && b.paymentMode !== paymentFilter) return false;
      if (fromDate && b.checkIn < fromDate) return false;
      if (toDate && b.checkIn > toDate) return false;
      if (!q) return true;
      return `${b.id} ${b.hotel} ${b.city} ${b.guestName} ${b.room}`.toLowerCase().includes(q);
    });
  }, [search, statusFilter, paymentFilter, fromDate, toDate]);

  const totalVolume = filtered.reduce((sum, b) => sum + (b.status === 'CANCELLED' ? 0 : b.amount), 0);

  const openRevealModal = (booking) => {
    if (revealedIds.has(booking.id)) {
      setRevealedIds((prev) => {
        const next = new Set(prev);
        next.delete(booking.id);
        return next;
      });
      return;
    }
    setRevealModalBooking(booking);
    setRevealCategory(REVEAL_REASONS[0]);
    setRevealNote('');
    setRevealError('');
  };

  const handleConfirmReveal = (e) => {
    e.preventDefault();
    if (!revealModalBooking) return;
    if (revealNote.trim().length < 8) {
      setRevealError('Enter a specific reason (at least 8 characters) for the audit log.');
      return;
    }
    const at = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    setRevealedIds((prev) => new Set(prev).add(revealModalBooking.id));
    setRevealLogs((prev) => [
      {
        id: `REV-${Date.now().toString().slice(-5)}`,
        bookingId: revealModalBooking.id,
        admin: adminName,
        reason: `${revealCategory}: ${revealNote.trim()}`,
        at,
      },
      ...prev,
    ]);
    setToast(`Guest contact revealed for ${revealModalBooking.id} and logged immutably.`);
    setRevealModalBooking(null);
  };

  return (
    <SuperAdminShell
      active="bookings"
      crumbs={[{ label: 'Super Admin' }, { label: 'Bookings' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search booking ref, hotel, city or guest…"
      helpText="Platform bookings monitor. Guest email & phone are masked by default and can only be revealed after logging a reason."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Platform Bookings</h1>
          <p className="sa-queue-sub">
            Monitor reservations across all properties. Guest contact details require a logged reveal reason; money &amp; log entries are read-only.
          </p>
        </div>
        <span className="sa-pill sa-pill-green">
          <Lock size={12} aria-hidden="true" /> {filtered.length} bookings · ₹{totalVolume.toLocaleString('en-IN')} active volume
        </span>
      </section>

      {/* 5 Filters (PL15) */}
      <section className="sa-card sa-bookings-filters">
        <label className="sa-field">
          <span>Search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ref, hotel, city, guest…"
          />
        </label>
        <label className="sa-field">
          <span>Booking status</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CHECKED_IN">Checked in</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING_PAYMENT">Pending payment</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>
        <label className="sa-field">
          <span>Payment mode</span>
          <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
            <option value="ALL">All modes</option>
            <option value="PAY_NOW">Pay now</option>
            <option value="PAY_LATER">Pay at hotel</option>
          </select>
        </label>
        <label className="sa-field">
          <span>Check-in from</span>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </label>
        <label className="sa-field">
          <span>Check-in to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </label>
      </section>

      {/* Bookings Table */}
      <section className="sa-card sa-tabs-card">
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Booking</th>
                <th>Property &amp; Room</th>
                <th>Stay</th>
                <th>Guest &amp; Contact</th>
                <th>Amount (Read-only)</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="sa-empty-cell">No bookings match your filters.</td></tr>
              ) : filtered.map((b) => {
                const isRevealed = revealedIds.has(b.id);
                return (
                  <tr key={b.id}>
                    <td>
                      <strong><code>{b.id}</code></strong>
                      <div className="sa-cell-sub">{b.paymentMode === 'PAY_NOW' ? 'Pay now' : 'Pay at hotel'}</div>
                    </td>
                    <td>
                      <strong>{b.hotel}</strong>
                      <div className="sa-cell-sub">{b.room} · {b.city}</div>
                    </td>
                    <td>
                      <div className="sa-inline-meta"><Calendar size={12} aria-hidden="true" /> {b.checkIn} → {b.checkOut}</div>
                      <div className="sa-cell-sub">{b.guests}</div>
                    </td>
                    <td>
                      <strong>{b.guestName}</strong>
                      <div className="sa-contact-cell">
                        <span>{isRevealed ? b.guestEmailFull : b.guestEmailMasked}</span>
                        <span>{isRevealed ? b.guestPhoneFull : b.guestPhoneMasked}</span>
                      </div>
                      <button
                        type="button"
                        className="sa-link-btn sa-reveal-btn"
                        onClick={() => openRevealModal(b)}
                      >
                        {isRevealed
                          ? <><EyeOff size={12} aria-hidden="true" /> Hide contact</>
                          : <><Eye size={12} aria-hidden="true" /> Reveal contact (logged)</>}
                      </button>
                    </td>
                    <td>
                      <strong>₹{b.amount.toLocaleString('en-IN')}</strong>
                      <div className="sa-cell-sub">Immutable entry</div>
                    </td>
                    <td>
                      <span className={`sa-pill ${STATUS_PILL[b.status] || 'sa-pill-blue'}`}>
                        {b.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="sa-outline-btn sa-btn-sm"
                        onClick={() => navigate(`/super-admin/bookings/${b.id}`)}
                      >
                        Open <ArrowRight size={12} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Logged Reveal Audit Trail */}
      <section className="sa-card sa-form-card">
        <div className="sa-card-head">
          <h2><ShieldCheck size={16} aria-hidden="true" /> Guest Contact Reveal Audit Log (Read-only)</h2>
          <p>Every contact reveal is permanently recorded with admin identity, timestamp, and reason.</p>
        </div>
        {revealLogs.length === 0 ? (
          <p className="sa-muted-sm">No guest contact reveals recorded in this session yet.</p>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Log ID</th>
                  <th>Booking</th>
                  <th>Revealed by</th>
                  <th>Reason</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {revealLogs.map((log) => (
                  <tr key={log.id}>
                    <td><code>{log.id}</code></td>
                    <td><code>{log.bookingId}</code></td>
                    <td><strong>{log.admin}</strong></td>
                    <td>{log.reason}</td>
                    <td>{log.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Logged Reveal Reason Modal */}
      {revealModalBooking && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => setRevealModalBooking(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-reveal-title" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2 id="sa-reveal-title">Reveal guest contact ({revealModalBooking.id})</h2>
                <p>Platform policy requires a logged reason before viewing guest email or phone.</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" onClick={() => setRevealModalBooking(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleConfirmReveal} noValidate>
              <div className="sa-modal-body sa-mgmt-form">
                {revealError && <div className="sa-form-error" role="alert">{revealError}</div>}
                <label className="sa-field sa-field-full">
                  <span>Reason category <strong className="sa-req">*</strong></span>
                  <select value={revealCategory} onChange={(e) => setRevealCategory(e.target.value)}>
                    {REVEAL_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
                <label className="sa-field sa-field-full">
                  <span>Specific note for audit log <strong className="sa-req">*</strong></span>
                  <textarea
                    rows={3}
                    value={revealNote}
                    onChange={(e) => setRevealNote(e.target.value)}
                    placeholder="e.g. Guest reported check-in mismatch under ticket #TKT-439…"
                  />
                </label>
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" onClick={() => setRevealModalBooking(null)}>
                  Cancel
                </button>
                <button type="submit" className="sa-primary-btn">
                  <Eye size={14} aria-hidden="true" /> Log &amp; reveal contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
