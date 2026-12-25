// Guest "Stay voucher & receipt" in the TriponX Luxe style, plus a full-screen preview with Print and
// Download PDF. Print prints only the sheet (styles/guest-voucher.css); the PDF is drawn by guestVoucherPdf.js
// from the same view model (lib/utils/guestVoucher.js), so screen, paper and PDF match.
import { Download, Loader2, Mail, MapPin, Phone, Printer, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildGuestVoucher } from '../../lib/utils/guestVoucher.js';
import { formatCurrency } from '../../lib/utils/pricing.js';
import '../../styles/guest-voucher.css';

export function GuestVoucherSheet({ voucher: v }) {
  return (
    <article className={`gv-sheet is-${v.payment.tone}${v.cancelled ? ' is-cancelled' : ''}`} aria-label={`Stay voucher ${v.reference}`}>
      {/* Band: brand + document name */}
      <header className="gv-band">
        <div className="gv-brand">
          <span className="gv-brand-mark" aria-hidden="true">T</span>
          <span className="gv-brand-name">Tripon<span>X</span></span>
        </div>
        <div className="gv-doc">
          <span className="gv-doc-title">Stay voucher &amp; receipt</span>
          <span className="gv-doc-sub">Issued {v.issuedOn}</span>
        </div>
      </header>

      {/* ID strip */}
      <div className="gv-idstrip">
        <div><span>Booking ID</span><strong>{v.reference}</strong></div>
        {v.hotelCode && <div><span>Hotel ID</span><strong>{v.hotelCode}</strong></div>}
        {v.bookedOn && <div><span>Booked on</span><strong className="is-text">{v.bookedOn}</strong></div>}
        <div className="gv-status"><span className={`gv-tag is-${v.cancelled ? 'void' : v.status === 'pending_payment' ? 'due' : 'ok'}`}>{v.statusLabel}</span></div>
      </div>

      {/* Hotel */}
      <section className="gv-hotel">
        {v.hotel.kind && <p className="gv-eyebrow">{v.hotel.kind}</p>}
        <h2 className="gv-hotel-name">{v.hotel.name}</h2>
        {v.hotel.city && <p className="gv-hotel-city">{v.hotel.city}</p>}
        <ul className="gv-contact">
          {v.hotel.address && <li><MapPin size={13} aria-hidden="true" />{v.hotel.address}</li>}
          {v.hotel.phone && <li><Phone size={13} aria-hidden="true" />{v.hotel.phone}</li>}
          {v.hotel.email && <li><Mail size={13} aria-hidden="true" />{v.hotel.email}</li>}
        </ul>
      </section>

      {/* Stay strip */}
      <section className="gv-stay" aria-label="Stay dates">
        <div className="gv-stay-cell">
          <span className="gv-k">Check-in</span>
          <strong>{v.stay.checkIn || '—'}</strong>
          {v.stay.checkInTime && <span className="gv-t">{v.stay.checkInTime}</span>}
        </div>
        <div className="gv-stay-nights">
          <strong>{v.stay.nights || '—'}</strong>
          <span>{v.stay.nights === 1 ? 'night' : 'nights'}</span>
        </div>
        <div className="gv-stay-cell is-end">
          <span className="gv-k">Check-out</span>
          <strong>{v.stay.checkOut || '—'}</strong>
          {v.stay.checkOutTime && <span className="gv-t">{v.stay.checkOutTime}</span>}
        </div>
      </section>

      {/* Guest + room */}
      <section className="gv-two">
        <div className="gv-block">
          <h3 className="gv-h">Guest</h3>
          <dl className="gv-dl">
            {v.guest.lead && <div><dt>Lead guest</dt><dd>{v.guest.lead}</dd></div>}
            {v.guest.others.length > 0 && <div><dt>Also staying</dt><dd>{v.guest.others.join(', ')}</dd></div>}
            {v.guest.email && <div><dt>Email</dt><dd>{v.guest.email}</dd></div>}
            {v.guest.phone && <div><dt>Mobile</dt><dd>{v.guest.phone}</dd></div>}
            {v.guest.arrival && <div><dt>Arriving</dt><dd>{v.guest.arrival}</dd></div>}
            {v.guest.gst && <div><dt>GST</dt><dd>{v.guest.gst}</dd></div>}
          </dl>
        </div>
        <div className="gv-block">
          <h3 className="gv-h">Room</h3>
          <dl className="gv-dl">
            <div><dt>Room</dt><dd>{v.room.name}{v.room.count > 1 ? ` × ${v.room.count}` : ''}</dd></div>
            {v.room.occupancy && <div><dt>Guests</dt><dd>{v.room.occupancy}</dd></div>}
            <div><dt>Meal plan</dt><dd>{v.room.meal}</dd></div>
            {(v.room.bed || v.room.view || v.room.size) && <div><dt>Features</dt><dd>{[v.room.bed, v.room.size, v.room.view].filter(Boolean).join(' · ')}</dd></div>}
            {v.room.extras.length > 0 && <div><dt>Extras</dt><dd>{v.room.extras.join(', ')}</dd></div>}
            {v.guest.requests && <div><dt>Requests</dt><dd>{v.guest.requests}</dd></div>}
          </dl>
        </div>
      </section>

      {/* Receipt */}
      <section className="gv-receipt" aria-label="Receipt">
        <h3 className="gv-h">Receipt</h3>
        <table className="gv-table">
          <thead><tr><th scope="col">Description</th><th scope="col">Amount</th></tr></thead>
          <tbody>
            {v.lines.map((l, i) => (
              <tr key={`${l.label}-${i}`} className={l.kind === 'discount' ? 'is-discount' : ''}>
                <td>{l.label}</td>
                <td>{l.kind === 'discount' ? '−' : ''}{formatCurrency(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Booking total</th><td>{formatCurrency(v.total)}</td></tr></tfoot>
        </table>
        <div className={`gv-pay is-${v.payment.tone}`}>
          <div className="gv-pay-main">
            <span className="gv-pay-label">{v.payment.label}</span>
            <strong className="gv-pay-amount">{formatCurrency(v.payment.amount)}</strong>
          </div>
          <p className="gv-pay-words">{v.amountWords}</p>
          <p className="gv-pay-note">{v.payment.note}{v.savings > 0 ? ` You saved ${formatCurrency(v.savings)}.` : ''}</p>
        </div>
      </section>

      {/* Policies + good to know */}
      <section className="gv-two gv-fine">
        <div className="gv-block">
          <h3 className="gv-h">Hotel policies</h3>
          <dl className="gv-dl is-stack">
            {v.policies.cancellation && <div><dt>Cancellation</dt><dd>{v.policies.cancellation}</dd></div>}
            {v.policies.children && <div><dt>Children</dt><dd>{v.policies.children}</dd></div>}
            {v.policies.pets && <div><dt>Pets</dt><dd>{v.policies.pets}</dd></div>}
            {v.policies.houseRules.length > 0 && <div><dt>House rules</dt><dd>{v.policies.houseRules.join(' · ')}</dd></div>}
          </dl>
        </div>
        <div className="gv-block">
          <h3 className="gv-h">Good to know</h3>
          <ul className="gv-notes">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      </section>

      <footer className="gv-foot">
        <span>Need help? Open <strong>My trips</strong> or <strong>Help &amp; Support</strong> on TriponX and quote Booking ID <strong>{v.reference}</strong>.</span>
        <span className="gv-foot-sign">TriponX · curated stays</span>
      </footer>
    </article>
  );
}

/** Full-screen preview: the sheet, with Print and Download PDF. */
export function GuestVoucherPreview({ booking, onClose }) {
  const voucher = useMemo(() => buildGuestVoucher(booking), [booking]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const closeRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  const download = async () => {
    setBusy(true);
    setProblem('');
    try {
      const { downloadGuestVoucherPdf } = await import('../../lib/utils/guestVoucherPdf.js');
      await downloadGuestVoucherPdf(booking);
    } catch {
      setProblem('We couldn’t create the PDF. Please try again, or use Print → Save as PDF.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="gv-overlay" role="dialog" aria-modal="true" aria-label={`Stay voucher ${voucher.reference}`}>
      <div className="gv-toolbar">
        <div className="gv-toolbar-title">
          <strong>Stay voucher</strong>
          <span>{voucher.reference}</span>
        </div>
        <div className="gv-toolbar-actions">
          <button type="button" className="gv-tbtn" onClick={() => window.print()} data-track-action="PRINT_VOUCHER" data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={voucher.reference}>
            <Printer size={16} aria-hidden="true" /><span>Print</span>
          </button>
          <button type="button" className="gv-tbtn is-primary" onClick={download} disabled={busy} data-track-action="DOWNLOAD_VOUCHER" data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={voucher.reference}>
            {busy ? <Loader2 size={16} className="gv-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
            <span>{busy ? 'Preparing…' : 'Download PDF'}</span>
          </button>
          <button type="button" ref={closeRef} className="gv-tbtn is-icon" onClick={onClose} aria-label="Close voucher">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      {problem && <p className="gv-problem" role="alert">{problem}</p>}
      <div className="gv-scroll" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <GuestVoucherSheet voucher={voucher} />
      </div>
    </div>,
    document.body,
  );
}
