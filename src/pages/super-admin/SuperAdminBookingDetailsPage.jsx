// PL16 — Booking details: Stay, Masked Guest (logged reveal), Price lines, Terms copied at booking,
// Timeline, Money (Payments, Refunds, Ledger — immutable), and Actions (Cancel, Change, Refund, Resend voucher).
// 100% live from /api/v1/super-admin/bookings/:reference/*.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Eye,
  EyeOff,
  IndianRupee,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  cancelSuperAdminBooking,
  getSuperAdminBookingDetails,
  initiateSuperAdminRefund,
  resendSuperAdminBookingVoucher,
  revealBookingGuestContact,
  updateSuperAdminBookingStay,
} from '../../lib/api/superAdminBookings.js';
import { toUserMessage } from '../../lib/api/userMessage.js';

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SuperAdminBookingDetailsPage() {
  const { reference } = useParams();
  const navigate = useNavigate();
  const [toast, setToast] = useSaToast();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [revealedContact, setRevealedContact] = useState(null); // { email, phone } | null
  const [modal, setModal] = useState(null); // 'reveal' | 'cancel' | 'refund' | 'change'
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [newCheckOut, setNewCheckOut] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!reference) return;
    setLoading(true);
    setError('');
    try {
      const data = await getSuperAdminBookingDetails(reference);
      setBooking(data);
      setNewCheckOut(data.checkOut || '');
      setRefundAmount(String(Math.round(data.estimatedCancelRefund || data.totalAmount || 0)));
    } catch (err) {
      setError(toUserMessage(err, { fallback: 'Could not load booking details.' }));
    } finally {
      setLoading(false);
    }
  }, [reference]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const openModal = (kind) => {
    setModal(kind);
    setReason('');
    setFormError('');
    if (kind === 'change' && booking?.checkOut) setNewCheckOut(booking.checkOut);
    if (kind === 'refund' && booking) {
      setRefundAmount(String(Math.round(booking.estimatedCancelRefund || booking.totalAmount || 0)));
    }
  };

  const submitReveal = async (e) => {
    e.preventDefault();
    if (submitting || !booking) return;
    if (reason.trim().length < 8) {
      setFormError('Provide a reason of at least 8 characters.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const res = await revealBookingGuestContact(booking.id, {
        category: 'Booking detail inspection',
        reason: reason.trim(),
      });
      setRevealedContact({ email: res.email, phone: res.phone });
      setToast('Guest contact revealed and recorded in the immutable timeline.');
      setModal(null);
      loadDetails();
    } catch (err) {
      setFormError(toUserMessage(err, { fallback: 'Could not reveal guest contact.' }));
    } finally {
      setSubmitting(false);
    }
  };

  const submitCancel = async (e) => {
    e.preventDefault();
    if (submitting || !booking) return;
    if (reason.trim().length < 10) {
      setFormError('Cancellation reason must be at least 10 characters.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const updated = await cancelSuperAdminBooking(booking.id, { reason: reason.trim() });
      setBooking(updated);
      setToast(`Booking ${booking.id} cancelled for guest.`);
      setModal(null);
    } catch (err) {
      setFormError(toUserMessage(err, { fallback: 'Could not cancel booking.' }));
    } finally {
      setSubmitting(false);
    }
  };

  const submitRefund = async (e) => {
    e.preventDefault();
    if (submitting || !booking) return;
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid refund amount.');
      return;
    }
    if (reason.trim().length < 10) {
      setFormError('Provide a refund reason (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const res = await initiateSuperAdminRefund(booking.id, {
        amount: amt,
        reason: reason.trim(),
      });
      if (res.booking) setBooking(res.booking);
      const limit = booking.refundLimit ?? 10000;
      setToast(
        res.needsSecondApproval
          ? `Refund exceeds ₹${limit.toLocaleString('en-IN')} limit — sent to Second-person Approvals (PL08).`
          : `Refund of ₹${amt.toLocaleString('en-IN')} initiated (${res.refundReference}).`,
      );
      setModal(null);
    } catch (err) {
      setFormError(toUserMessage(err, { fallback: 'Could not initiate refund.' }));
    } finally {
      setSubmitting(false);
    }
  };

  const submitChange = async (e) => {
    e.preventDefault();
    if (submitting || !booking) return;
    if (!newCheckOut) {
      setFormError('Select a new check-out date.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const updated = await updateSuperAdminBookingStay(booking.id, {
        checkOut: newCheckOut,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setBooking(updated);
      setToast('Booking stay dates updated.');
      setModal(null);
    } catch (err) {
      setFormError(toUserMessage(err, { fallback: 'Could not update stay dates.' }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVoucher = async () => {
    if (!booking || submitting) return;
    setSubmitting(true);
    try {
      const res = await resendSuperAdminBookingVoucher(booking.id);
      if (res.booking) setBooking(res.booking);
      setToast(`Booking voucher re-sent to ${res.emailMasked || booking.emailMasked}.`);
    } catch (err) {
      setToast(toUserMessage(err, { fallback: 'Could not re-send voucher.' }));
    } finally {
      setSubmitting(false);
    }
  };

  const refundLimit = booking?.refundLimit ?? 10000;

  return (
    <SuperAdminShell
      active="bookings"
      crumbs={[
        { label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') },
        { label: 'Bookings', onClick: () => navigate('/super-admin/bookings') },
        { label: booking?.id || reference || 'Details' },
      ]}
      onRefresh={loadDetails}
      helpText="Full booking view from quote to payout. Money & log entries are immutable. Refunds above limit route to PL08."
      toast={toast}
      onToast={setToast}
    >
      <div className="sa-back-row">
        <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/bookings')}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to Bookings
        </button>
      </div>

      {loading && !booking ? (
        <section className="sa-card sa-form-card">
          <p className="sa-muted-sm">Loading booking {reference}…</p>
        </section>
      ) : error && !booking ? (
        <section className="sa-card sa-error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <p>{error}</p>
          <button type="button" className="sa-outline-btn" onClick={loadDetails}>
            <RefreshCw size={13} aria-hidden="true" /> Retry
          </button>
        </section>
      ) : booking ? (
        <>
          <section className="sa-card sa-detail-hero">
            <div>
              <div className="sa-inline-badges">
                <h1 className="sa-hero-title">{booking.id}</h1>
                <span className={`sa-pill ${booking.status === 'CANCELLED' ? 'sa-pill-red' : 'sa-pill-green'}`}>
                  {booking.status.replace(/_/g, ' ')}
                </span>
                <span className="sa-pill sa-pill-blue">{booking.paymentState}</span>
              </div>
              <p className="sa-muted-sm">
                {booking.property} ({booking.city}) · {booking.room} · {booking.plan}
              </p>
            </div>
            <div className="sa-inline-actions">
              <button type="button" className="sa-outline-btn" onClick={handleResendVoucher} disabled={submitting}>
                <Send size={13} aria-hidden="true" /> Send voucher again
              </button>
              {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
                <button type="button" className="sa-outline-btn" onClick={() => openModal('change')}>
                  <Calendar size={13} aria-hidden="true" /> Change dates / guests
                </button>
              )}
              <button type="button" className="sa-outline-btn" onClick={() => openModal('refund')}>
                <RotateCcw size={13} aria-hidden="true" /> Refund
              </button>
              {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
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
                <div><dt>Stay Dates</dt><dd>{booking.checkIn} → {booking.checkOut} ({booking.nights} {booking.nights === 1 ? 'night' : 'nights'})</dd></div>
                <div><dt>Guests &amp; Arrival</dt><dd>{booking.guests} · ETA {booking.arrivalTime}</dd></div>
                <div><dt>Special Requests</dt><dd>{booking.requests}</dd></div>
                <div>
                  <dt>Guest Contact</dt>
                  <dd>
                    <span>
                      {booking.guestName} · {revealedContact ? revealedContact.email : booking.emailMasked} · {revealedContact ? revealedContact.phone : booking.phoneMasked}
                    </span>
                    <button
                      type="button"
                      className="sa-link-btn"
                      onClick={() => (revealedContact ? setRevealedContact(null) : openModal('reveal'))}
                    >
                      {revealedContact ? <><EyeOff size={12} /> Hide</> : <><Eye size={12} /> Reveal (logged)</>}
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
                    {(booking.priceLines ?? []).map((line) => (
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
                {(booking.ledger ?? []).map((item) => (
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
                    {(booking.payments?.length ?? 0) === 0 && (booking.refunds?.length ?? 0) === 0 ? (
                      <tr><td colSpan={4} className="sa-empty-cell">No payment transactions recorded yet.</td></tr>
                    ) : (
                      <>
                        {(booking.payments ?? []).map((p) => (
                          <tr key={p.ref}>
                            <td><strong>{p.method}</strong></td>
                            <td>{p.amount}</td>
                            <td><span className="sa-pill sa-pill-green">{p.state}</span></td>
                            <td><code>{p.ref}</code></td>
                          </tr>
                        ))}
                        {(booking.refunds ?? []).map((r) => (
                          <tr key={r.ref}>
                            <td>Refund · {r.way}</td>
                            <td>{r.amount}</td>
                            <td><span className="sa-pill sa-pill-amber">{r.state.replace(/_/g, ' ')}</span></td>
                            <td><code>{r.ref}</code></td>
                          </tr>
                        ))}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="sa-card sa-form-card">
              <div className="sa-card-head">
                <h2><Mail size={16} aria-hidden="true" /> Booking Timeline</h2>
                <p>Every event with timestamp and actor (immutable).</p>
              </div>
              {(booking.timeline?.length ?? 0) === 0 ? (
                <p className="sa-muted-sm">No events recorded yet.</p>
              ) : (
                <ul className="sa-timeline-list">
                  {booking.timeline.map((ev, idx) => (
                    <li key={ev.id || idx}>
                      <strong>{ev.event}</strong>
                      <span>{ev.actor} · {formatDateTime(ev.time)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}

      {modal && booking && (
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
                    <p>
                      Estimated refund to guest: ₹{Math.round(booking.estimatedCancelRefund || 0).toLocaleString('en-IN')}
                      {booking.paymentState !== 'PAID' ? ' (unpaid booking)' : ''}.
                    </p>
                  </div>
                )}
                {modal === 'refund' && (
                  <label className="sa-field sa-field-full">
                    <span>Refund amount (₹) <strong className="sa-req">*</strong></span>
                    <input type="number" min="1" max={booking.totalAmount || undefined} value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
                    <small className="sa-cell-sub">Amounts above ₹{refundLimit.toLocaleString('en-IN')} automatically require a 2nd Super Admin (PL08).</small>
                  </label>
                )}
                {modal === 'change' && (
                  <label className="sa-field sa-field-full">
                    <span>New check-out date <strong className="sa-req">*</strong></span>
                    <input type="date" min={booking.checkIn} value={newCheckOut} onChange={(e) => setNewCheckOut(e.target.value)} />
                  </label>
                )}
                <label className="sa-field sa-field-full">
                  <span>Reason (logged) {modal !== 'change' && <strong className="sa-req">*</strong>}</span>
                  <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Provide a clear audit reason…" />
                </label>
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" onClick={() => setModal(null)} disabled={submitting}>Cancel</button>
                <button type="submit" className={modal === 'cancel' ? 'sa-danger-btn' : 'sa-primary-btn'} disabled={submitting}>
                  {submitting ? 'Saving…' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
