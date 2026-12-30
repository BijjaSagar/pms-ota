// PL16 — Booking details: Stay, Masked Guest (logged reveal), Price lines, Terms copied at booking,
// Timeline, Money (Payments, Refunds, Ledger — immutable), and Actions (Cancel, Change, Refund, Resend voucher).
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Eye,
  EyeOff,
  IndianRupee,
  Mail,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const BOOKINGS_MAP = {
  'TPX-884210': {
    id: 'TPX-884210',
    property: 'The Banyan Courtyard Resort',
    city: 'Lonavala',
    room: 'Garden Pool Villa',
    plan: 'CP · Breakfast included',
    checkIn: '30 Dec 2026',
    checkOut: '01 Jan 2027',
    nights: 2,
    guests: '2 Adults',
    arrivalTime: '02:00 PM',
    requests: 'Quiet garden-facing villa requested.',
    status: 'CONFIRMED',
    paymentState: 'PAID',
    guestName: 'Rohan Kulkarni',
    emailMasked: 'r***@gmail.com',
    emailFull: 'rohan.kulkarni@gmail.com',
    phoneMasked: '******4821',
    phoneFull: '+91 98230 14821',
    priceLines: [
      { label: 'Room tariff (2 nights × ₹6,800)', amount: '₹13,600' },
      { label: 'Breakfast upgrade', amount: '₹1,100' },
      { label: 'Coupon WELCOMETRIP (Payer: TriponX)', amount: '−₹1,450' },
      { label: 'Taxes & GST (12%)', amount: '₹1,600' },
      { label: 'Total payable', amount: '₹14,850', bold: true },
    ],
    terms: 'Free cancellation up to 48 hours before check-in (28 Dec 2026, 12:00 PM). 50% refund between 48h and 24h. Non-refundable within 24h.',
    payments: [
      { method: 'UPI QR (GPay)', amount: '₹14,850', state: 'CAPTURED', ref: 'RZP-PAY-99284112' },
    ],
    refunds: [],
    ledger: [
      { label: 'Gross booking value', amount: '₹14,850' },
      { label: 'Taxes (GST)', amount: '₹1,600' },
      { label: 'TriponX commission (20%)', amount: '₹2,650' },
      { label: 'GST on commission (18%)', amount: '₹477' },
      { label: 'TDS u/s 194-O (0.1%)', amount: '₹15' },
      { label: 'Net payable to property', amount: '₹10,108', bold: true },
    ],
    timeline: [
      { time: '28 Dec 2026, 04:12 PM', actor: 'System', event: 'Booking confirmed & voucher emailed to guest' },
      { time: '28 Dec 2026, 04:11 PM', actor: 'Payment Gateway', event: 'UPI payment ₹14,850 captured (RZP-PAY-99284112)' },
      { time: '28 Dec 2026, 04:09 PM', actor: 'Traveller', event: 'Checkout submitted with coupon WELCOMETRIP' },
    ],
  },
};

const REFUND_LIMIT = 10000;

export default function SuperAdminBookingDetailsPage() {
  const { reference } = useParams();
  const navigate = useNavigate();
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();

  const base = BOOKINGS_MAP[reference] || {
    ...BOOKINGS_MAP['TPX-884210'],
    id: reference || 'TPX-884210',
  };

  const [booking, setBooking] = useState(base);
  const [revealed, setRevealed] = useState(false);
  const [modal, setModal] = useState(null); // 'reveal' | 'cancel' | 'refund' | 'change'
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('2500');
  const [newCheckOut, setNewCheckOut] = useState('2027-01-02');
  const [formError, setFormError] = useState('');

  const adminName = admin?.fullName || admin?.name || 'Super Admin';
  const nowStr = () => new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const openModal = (kind) => {
    setModal(kind);
    setReason('');
    setFormError('');
  };

  const submitReveal = (e) => {
    e.preventDefault();
    if (reason.trim().length < 8) { setFormError('Provide a reason of at least 8 characters.'); return; }
    setRevealed(true);
    setBooking((b) => ({
      ...b,
      timeline: [{ time: nowStr(), actor: adminName, event: `Guest contact revealed (Reason: ${reason.trim()})` }, ...b.timeline],
    }));
    setToast('Guest contact revealed and recorded in the immutable timeline.');
    setModal(null);
  };

  const submitCancel = (e) => {
    e.preventDefault();
    if (reason.trim().length < 10) { setFormError('Cancellation reason must be at least 10 characters.'); return; }
    setBooking((b) => ({
      ...b,
      status: 'CANCELLED',
      timeline: [{ time: nowStr(), actor: adminName, event: `Cancelled for guest — ${reason.trim()}` }, ...b.timeline],
    }));
    setToast(`Booking ${booking.id} cancelled for guest.`);
    setModal(null);
  };

  const submitRefund = (e) => {
    e.preventDefault();
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) { setFormError('Enter a valid refund amount.'); return; }
    if (reason.trim().length < 10) { setFormError('Provide a refund reason (at least 10 characters).'); return; }
    const needsSecond = amt > REFUND_LIMIT;
    setBooking((b) => ({
      ...b,
      refunds: [
        { amount: `₹${amt.toLocaleString('en-IN')}`, way: 'Original UPI source', state: needsSecond ? 'WAITING_2ND_APPROVAL' : 'INITIATED', ref: `RF-${Date.now().toString().slice(-6)}` },
        ...b.refunds,
      ],
      timeline: [
        { time: nowStr(), actor: adminName, event: needsSecond ? `Refund ₹${amt.toLocaleString('en-IN')} routed to Second-person Approvals (PL08)` : `Refund ₹${amt.toLocaleString('en-IN')} initiated` },
        ...b.timeline,
      ],
    }));
    setToast(needsSecond ? `Refund exceeds ₹${REFUND_LIMIT.toLocaleString('en-IN')} limit — sent to Second-person Approvals (PL08).` : `Refund of ₹${amt.toLocaleString('en-IN')} initiated.`);
    setModal(null);
  };

  const submitChange = (e) => {
    e.preventDefault();
    setBooking((b) => ({
      ...b,
      checkOut: newCheckOut,
      timeline: [{ time: nowStr(), actor: adminName, event: `Stay dates updated (new check-out: ${newCheckOut})` }, ...b.timeline],
    }));
    setToast('Booking dates updated and new voucher queued.');
    setModal(null);
  };

  return (
    <SuperAdminShell
      active="bookings"
      crumbs={[
        { label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') },
        { label: 'Bookings', onClick: () => navigate('/super-admin/bookings') },
        { label: booking.id },
      ]}
      helpText="Full booking view from quote to payout. Money & log entries are immutable. Refunds above limit route to PL08."
      toast={toast}
      onToast={setToast}
    >
      <div className="sa-back-row">
        <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/bookings')}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to Bookings
        </button>
      </div>

      <section className="sa-card sa-detail-hero">
        <div>
          <div className="sa-inline-badges">
            <h1 className="sa-hero-title">{booking.id}</h1>
            <span className={`sa-pill ${booking.status === 'CANCELLED' ? 'sa-pill-red' : 'sa-pill-green'}`}>{booking.status}</span>
            <span className="sa-pill sa-pill-blue">{booking.paymentState}</span>
          </div>
          <p className="sa-muted-sm">
            {booking.property} ({booking.city}) · {booking.room} · {booking.plan}
          </p>
        </div>
        <div className="sa-inline-actions">
          <button type="button" className="sa-outline-btn" onClick={() => setToast(`Booking voucher re-sent to ${booking.emailMasked}.`)}>
            <Send size={13} aria-hidden="true" /> Send voucher again
          </button>
          <button type="button" className="sa-outline-btn" onClick={() => openModal('change')}>
            <Calendar size={13} aria-hidden="true" /> Change dates / guests
          </button>
          <button type="button" className="sa-outline-btn" onClick={() => openModal('refund')}>
            <RotateCcw size={13} aria-hidden="true" /> Refund
          </button>
          {booking.status !== 'CANCELLED' && (
            <button type="button" className="sa-danger-btn" onClick={() => openModal('cancel')}>
              <XCircle size={13} aria-hidden="true" /> Cancel for guest
            </button>
          )}
        </div>
      </section>

      <div className="sa-two-col-grid">
        {/* Booking & Stay */}
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2>Stay &amp; Guest</h2>
            <p>Masked guest contact requires a logged reason before reveal.</p>
          </div>
          <dl className="sa-kv-grid">
            <div><dt>Property &amp; Room</dt><dd>{booking.property} · {booking.room}</dd></div>
            <div><dt>Rate Plan</dt><dd>{booking.plan}</dd></div>
            <div><dt>Stay Dates</dt><dd>{booking.checkIn} → {booking.checkOut} ({booking.nights} nights)</dd></div>
            <div><dt>Guests &amp; Arrival</dt><dd>{booking.guests} · ETA {booking.arrivalTime}</dd></div>
            <div><dt>Special Requests</dt><dd>{booking.requests}</dd></div>
            <div>
              <dt>Guest Contact</dt>
              <dd>
                <span>{booking.guestName} · {revealed ? booking.emailFull : booking.emailMasked} · {revealed ? booking.phoneFull : booking.phoneMasked}</span>
                <button type="button" className="sa-link-btn" onClick={() => (revealed ? setRevealed(false) : openModal('reveal'))}>
                  {revealed ? <><EyeOff size={12} /> Hide</> : <><Eye size={12} /> Reveal (logged)</>}
                </button>
              </dd>
            </div>
          </dl>
          <div className="sa-info-box">
            <strong>Terms copied at booking</strong>
            <p>{booking.terms}</p>
          </div>
        </section>

        {/* Price lines & Money */}
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2><IndianRupee size={16} aria-hidden="true" /> Price Lines &amp; Ledger (Read-only)</h2>
            <p>Immutable financial records from quote to partner payout.</p>
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <tbody>
                {booking.priceLines.map((line) => (
                  <tr key={line.label}>
                    <td>{line.bold ? <strong>{line.label}</strong> : line.label}</td>
                    <td style={{ textAlign: 'right' }}>{line.bold ? <strong>{line.amount}</strong> : line.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sa-readonly-note">
            <ShieldCheck size={14} aria-hidden="true" /> Payments, refunds, and ledger entries cannot be edited or deleted.
          </div>
          <dl className="sa-kv-grid">
            {booking.ledger.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.bold ? <strong>{item.amount}</strong> : item.amount}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="sa-two-col-grid">
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2>Payments &amp; Refunds</h2>
            <p>Aggregator references and refund history.</p>
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead><tr><th>Type / Method</th><th>Amount</th><th>State</th><th>Reference</th></tr></thead>
              <tbody>
                {booking.payments.map((p) => (
                  <tr key={p.ref}>
                    <td><strong>{p.method}</strong></td>
                    <td>{p.amount}</td>
                    <td><span className="sa-pill sa-pill-green">{p.state}</span></td>
                    <td><code>{p.ref}</code></td>
                  </tr>
                ))}
                {booking.refunds.map((r) => (
                  <tr key={r.ref}>
                    <td>Refund · {r.way}</td>
                    <td>{r.amount}</td>
                    <td><span className="sa-pill sa-pill-amber">{r.state}</span></td>
                    <td><code>{r.ref}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2><Mail size={16} aria-hidden="true" /> Booking Timeline</h2>
            <p>Every event with timestamp and actor (immutable).</p>
          </div>
          <ul className="sa-timeline-list">
            {booking.timeline.map((ev, idx) => (
              <li key={idx}>
                <strong>{ev.event}</strong>
                <span>{ev.actor} · {ev.time}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {modal && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => setModal(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2>
                  {modal === 'reveal' && 'Reveal guest contact (logged)'}
                  {modal === 'cancel' && 'Cancel booking for guest'}
                  {modal === 'refund' && 'Initiate refund'}
                  {modal === 'change' && 'Change stay dates / guests'}
                </h2>
                <p>Booking {booking.id} · {booking.property}</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" onClick={() => setModal(null)}><X size={16} /></button>
            </div>
            <form onSubmit={modal === 'reveal' ? submitReveal : modal === 'cancel' ? submitCancel : modal === 'refund' ? submitRefund : submitChange} noValidate>
              <div className="sa-modal-body sa-mgmt-form">
                {formError && <div className="sa-form-error" role="alert">{formError}</div>}
                {modal === 'cancel' && (
                  <div className="sa-info-box">
                    <strong>Cancellation preview</strong>
                    <p>Cancellation fee: ₹0 (within policy) · Estimated refund to guest: ₹14,850.</p>
                  </div>
                )}
                {modal === 'refund' && (
                  <label className="sa-field sa-field-full">
                    <span>Refund amount (₹) <strong className="sa-req">*</strong></span>
                    <input type="number" min="1" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
                    <small className="sa-cell-sub">Amounts above ₹{REFUND_LIMIT.toLocaleString('en-IN')} automatically require a 2nd Super Admin (PL08).</small>
                  </label>
                )}
                {modal === 'change' && (
                  <label className="sa-field sa-field-full">
                    <span>New check-out date</span>
                    <input type="date" value={newCheckOut} onChange={(e) => setNewCheckOut(e.target.value)} />
                  </label>
                )}
                {modal !== 'change' && (
                  <label className="sa-field sa-field-full">
                    <span>Reason (logged) <strong className="sa-req">*</strong></span>
                    <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Provide a clear audit reason…" />
                  </label>
                )}
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className={modal === 'cancel' ? 'sa-danger-btn' : 'sa-primary-btn'}>Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
