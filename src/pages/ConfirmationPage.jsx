// Confirmation ("Stay pass"): one booking, every detail the guest needs at the hotel.
//   1. Status line (confirmed / payment pending / checked in / completed / no-show / cancelled).
//   2. The pass: photo, hotel name + Hotel ID, address, check-in → check-out timeline, Booking ID,
//      room and guests, then the actions (My trips, calendar, directions, call hotel, print).
//   3. Guest details, room & policies on the left; payment and help on the right (stacked on phones).
// Every field is optional-safe: older bookings or demo hotels may miss photos, policies, codes or a map pin.
import {
  AlertTriangle, BedDouble, CalendarPlus, Check, Clock, Copy, CreditCard, Download, FileText, Hash, Loader2, Mail, MapPin,
  Navigation, Phone, Printer, ShieldCheck, Sparkles, Users, XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AuthLoading } from '../components/auth/RequireAuth.jsx';
import { EmptyBookingState } from '../components/booking/EmptyBookingState.jsx';
import { GuestVoucherPreview } from '../components/booking/GuestVoucher.jsx';
import { PriceBreakdown } from '../components/booking/PriceBreakdown.jsx';
import { useBooking } from '../lib/context/useBooking.js';
import { useTrips } from '../lib/context/useTrips.js';
import { downloadCalendarFile } from '../lib/utils/calendar.js';
import { formatPolicyTime, guestsLabel, nightsLabel } from '../lib/utils/date.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { displayName as niceName } from '../lib/utils/displayName.js';
import '../styles/checkout.css';
import '../styles/confirmation.css';

// "2027-01-07" → "Thu, 7 Jan 2027" (local date, no time-zone shift).
const dayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
function formatDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  const parts = Object.fromEntries(dayFormat.formatToParts(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    .map((p) => [p.type, p.value]));
  return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`;
}
const stampFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
function formatStamp(iso) {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? stampFormat.format(date) : '';
}
const fullName = (p) => [p?.title, p?.firstName, p?.lastName].filter(Boolean).join(' ').trim();
const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;

// Status → chip, heading and the line under it.
function statusView(booking, { hotel, city, room, dates }) {
  const later = booking.paymentMode === 'later';
  const refund = Number(booking.refundAmount ?? 0);
  switch (booking.status) {
    case 'cancelled':
      return {
        tone: 'cancelled', chip: 'Cancelled', Icon: XCircle,
        title: 'This booking is cancelled.',
        lead: `Your ${room} at ${hotel} for ${dates} was cancelled${booking.cancelledAt ? ` on ${formatStamp(booking.cancelledAt)}` : ''}. ${
          refund > 0
            ? `A refund of ${formatCurrency(refund)} goes back to your original payment method, usually within 5–7 working days.`
            : booking.paymentStatus === 'paid' ? 'This booking was not eligible for a refund under its cancellation policy.' : 'Nothing was charged for this booking.'
        }`,
      };
    case 'pending_payment':
      return {
        tone: 'pending', chip: 'Payment pending', Icon: Clock,
        title: 'Almost there — we are confirming your payment.',
        lead: `${hotel} is holding your ${room} for ${dates}. We will email you as soon as the payment is confirmed.`,
      };
    case 'checked_in':
      return { tone: 'ok', chip: 'Checked in', Icon: Check, title: `Enjoy your stay in ${city}.`, lead: `You are checked in at ${hotel} · ${room} · ${dates}.` };
    case 'completed':
      return { tone: 'ok', chip: 'Completed', Icon: Check, title: `Thanks for staying at ${hotel}.`, lead: `Your stay for ${dates} is complete. We hope to welcome you again soon.` };
    case 'no_show':
      return { tone: 'cancelled', chip: 'No-show', Icon: AlertTriangle, title: 'The hotel marked this booking as a no-show.', lead: `${hotel} · ${room} · ${dates}. Contact the hotel or our support team if this is a mistake.` };
    default:
      return {
        tone: 'ok', chip: 'Confirmed', Icon: Check,
        title: city ? `You're going to ${city}.` : 'Your stay is confirmed.',
        lead: `${hotel} has your ${room} booked for ${dates}. ${later ? 'Pay the hotel when you arrive.' : 'Payment received.'}${booking.email ? ` Your confirmation is on its way to ${booking.email}.` : ''}`,
      };
  }
}

function CopyChip({ label, value, track }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="cf-id">
      <span className="cf-id-label">{label}</span>
      <span className="cf-id-row">
        <span className="cf-id-value">{value}</span>
        <button type="button" className="cf-id-copy no-print" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}
          data-track-action={track} data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={value}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </span>
    </div>
  );
}

export default function ConfirmationPage() {
  const { bookingId } = useParams();
  const { confirmation } = useBooking();
  const { getBooking, addBooking, loading, error, reload } = useTrips();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadProblem, setDownloadProblem] = useState('');

  const wanted = String(bookingId ?? '').toUpperCase();
  const fromTrips = wanted ? getBooking(wanted) ?? getBooking(bookingId) : undefined;
  const booking = fromTrips ?? (confirmation && confirmation.reference === wanted ? confirmation : undefined);

  // Pay-later bookings are confirmed straight from checkout; make sure they land in My trips too.
  useEffect(() => {
    if (confirmation && !getBooking(confirmation.reference)) addBooking(confirmation);
  }, [confirmation, getBooking, addBooking]);

  useEffect(() => {
    if (booking?.reference) document.title = `Booking ${booking.reference} · TriponX`;
  }, [booking?.reference]);

  // After a reload the booking comes from My trips (the API): wait for it.
  if (!booking && loading) return <AuthLoading label="Loading your booking…" />;
  if (!booking && error) {
    return (
      <div className="cf cf-state">
        <div className="cf-state-card">
          <span className="cf-state-icon is-warn"><AlertTriangle size={26} aria-hidden="true" /></span>
          <h1>We couldn’t load this booking</h1>
          <p>{error} Your booking is safe — please try again.</p>
          <div className="cf-state-actions">
            <button type="button" className="cf-btn cf-btn-primary" onClick={reload}>Try again</button>
            <Link to="/trips" className="cf-btn cf-btn-ghost">Go to My trips</Link>
          </div>
        </div>
      </div>
    );
  }
  if (!booking) {
    return (
      <EmptyBookingState
        title="We couldn't find that booking"
        description={`No booking ${wanted ? `with reference ${wanted} ` : ''}is linked to this account. Check the reference in your confirmation email, or open My trips.`}
      />
    );
  }

  const hotel = booking.hotel ?? {};
  const room = booking.room ?? {};
  const search = booking.search ?? {};
  const guest = booking.guest ?? {};
  const price = booking.price ?? null;
  const policies = hotel.policies ?? {};
  const reference = booking.reference;
  const city = hotel.location?.city ?? '';
  const nights = Number(price?.nights) || 0;
  const roomName = niceName(room.name) || 'room';
  const hotelName = niceName(hotel.name) || 'Your hotel';
  const checkInDay = formatDay(search.checkIn);
  const checkOutDay = formatDay(search.checkOut);
  const dates = [checkInDay, checkOutDay].filter(Boolean).join(' – ');
  const status = statusView(booking, { hotel: hotelName, city, room: roomName, dates });
  const cancelled = booking.status === 'cancelled' || booking.status === 'no_show';
  const later = booking.paymentMode === 'later';
  const pending = booking.status === 'pending_payment';
  const paid = booking.paymentStatus === 'paid';
  const refunded = booking.paymentStatus === 'refunded';
  const upcoming = booking.status === 'confirmed' || pending;

  const guestCount = Number(search.guests) || (Number(search.adults) || 0) + (Number(search.kids) || 0);
  const guestsText = guestCount ? guestsLabel(guestCount, Number(search.rooms) || 1) : '';
  const guestSplit = [
    search.adults ? `${search.adults} ${search.adults === 1 ? 'adult' : 'adults'}` : '',
    search.kids ? `${search.kids} ${search.kids === 1 ? 'child' : 'children'}` : '',
  ].filter(Boolean).join(' · ');

  const photo = !photoFailed ? (hotel.images?.[0] || room.image || '') : '';
  const directionsUrl = hotel.coordinates?.lat != null && hotel.coordinates?.lng != null
    ? `https://www.openstreetmap.org/?mlat=${hotel.coordinates.lat}&mlon=${hotel.coordinates.lng}#map=16/${hotel.coordinates.lat}/${hotel.coordinates.lng}`
    : (hotel.address || hotelName) ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(hotel.address || `${hotelName} ${city}`)}` : '';
  const hotelPhone = hotel.contactPhone || '';
  const tripsTab = cancelled ? 'cancelled' : booking.status === 'completed' ? 'completed' : 'upcoming';

  const additional = guest.additionalGuests ?? [];
  const addons = booking.addons ?? [];
  const includedMeals = Array.isArray(price?.includedMeals) ? price.includedMeals : [];
  const paidMeals = [
    ...((price?.breakfastTotal ?? 0) > 0 ? ['Breakfast'] : []),
    ...((price?.lunchTotal ?? 0) > 0 ? ['Lunch'] : []),
    ...((price?.dinnerTotal ?? 0) > 0 ? ['Dinner'] : []),
  ];
  const mealSummary = (() => {
    const parts = [];
    if (includedMeals.length > 0) parts.push(`Free ${includedMeals.join(' & ')}`);
    if (paidMeals.length > 0) parts.push(`Paid ${paidMeals.join(' & ')}`);
    if (parts.length > 0) return parts.join(' + ');
    return (price?.breakfastTotal ?? 0) > 0 || room.breakfast ? 'Breakfast included' : 'Room only';
  })();

  const extras = [
    ...(booking.extraBeds?.adults ? [`Extra bed for ${booking.extraBeds.adults === 1 ? 'an adult' : `${booking.extraBeds.adults} adults`}`] : []),
    ...(booking.extraBeds?.children ? [`Extra bed for ${booking.extraBeds.children === 1 ? 'a child' : `${booking.extraBeds.children} children`}`] : []),
    ...((price?.breakfastTotal ?? 0) > 0 ? ['Daily breakfast (paid)'] : []),
    ...((price?.lunchTotal ?? 0) > 0 ? ['Daily lunch (paid)'] : []),
    ...((price?.dinnerTotal ?? 0) > 0 ? ['Daily dinner (paid)'] : []),
    ...addons.map((a) => a.name).filter(Boolean),
    ...(booking.earlyCheckIn ? ['Early check-in'] : []),
    ...(booking.lateCheckOut ? ['Late check-out'] : []),
  ];

  const guestRows = [
    ['Lead guest', fullName(guest)],
    ['Email', guest.email || booking.email],
    ['Mobile', guest.phone ? `${String(guest.phone).startsWith('+') ? '' : '+91 '}${guest.phone}` : ''],
    ['Arriving', guest.arrivalTime],
    ['Also staying', additional.map(fullName).filter(Boolean).join(', ')],
    ['GST invoice', guest.gstNumber ? `${guest.gstNumber}${guest.gstBusinessName ? ` · ${guest.gstBusinessName}` : ''}` : ''],
    ['Meals', mealSummary],
    ['Extras', extras.join(', ') || 'None'],
    ['Offer', booking.couponCode || ''],
    ['Special requests', guest.specialRequests || 'None'],
    ['Booked on', formatStamp(booking.createdAt)],
  ].filter(([, v]) => v);

  const roomFacts = [
    room.bed, room.size ? `${room.size} m²` : '', room.view,
    room.bathrooms ? `${room.bathrooms} ${room.bathrooms === 1 ? 'bathroom' : 'bathrooms'}` : '',
    mealSummary,
  ].filter(Boolean);

  const policyRows = [
    ['Cancellation', policies.cancellation],
    ['Children', policies.children],
    ['Pets', policies.pets],
  ].filter(([, v]) => v);
  const houseRules = Array.isArray(policies.houseRules) ? policies.houseRules.filter(Boolean) : [];

  const paymentChip = refunded ? 'Refunded' : paid ? 'Paid' : cancelled ? 'Not charged' : later ? 'Pay at hotel' : 'Awaiting payment';
  const totalLabel = refunded ? 'Refunded' : paid ? 'Paid' : later ? (cancelled ? 'Total (not charged)' : 'Due at property') : pending ? 'Payment pending' : 'Total';
  const card = booking.paymentLast4 === 'PayPal' ? 'PayPal' : booking.paymentLast4 ? `Card ending ${booking.paymentLast4}` : '';
  const totalNote = later
    ? (cancelled ? 'Nothing is due for a cancelled pay-at-hotel booking.' : 'Pay at the property during your stay — cash, card or UPI as the hotel accepts.')
    : [card, pending ? 'awaiting confirmation from the payment provider' : ''].filter(Boolean).join(' · ');

  const downloadReceipt = async () => {
    setDownloading(true);
    setDownloadProblem('');
    try {
      const { downloadGuestVoucherPdf } = await import('../lib/utils/guestVoucherPdf.js');
      await downloadGuestVoucherPdf(booking);
    } catch {
      setDownloadProblem('We couldn’t create the receipt. Please try again, or open Print voucher and save it as a PDF.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={`cf cf-tone-${status.tone}`}>
      {/* 1. Status */}
      <header className="cf-head">
        <span className={`cf-seal is-${status.tone}`} aria-hidden="true"><status.Icon size={26} strokeWidth={2.4} /></span>
        <div className="cf-head-text">
          <span className={`cf-chip is-${status.tone}`}>{status.chip}</span>
          <h1 className="cf-title">{status.title}</h1>
          <p className="cf-lead">{status.lead}</p>
        </div>
      </header>

      {/* 2. The stay pass */}
      <article className="cf-pass" aria-label="Your stay">
        <div className={`cf-pass-photo${photo ? '' : ' is-empty'}`}>
          {photo
            ? <img src={photo} alt={hotelName} loading="eager" decoding="async" onError={() => setPhotoFailed(true)} />
            : <BedDouble size={40} aria-hidden="true" />}
          {(hotel.propertyType || hotel.stars) && (
            <span className="cf-pass-badge">{[hotel.propertyType, hotel.stars ? `${hotel.stars}★` : ''].filter(Boolean).join(' · ')}</span>
          )}
        </div>

        <div className="cf-pass-main">
          <div className="cf-pass-hotel">
            <h2 className="cf-hotel-name">
              {hotel.slug ? <Link to={`/hotels/${hotel.slug}`}>{hotelName}</Link> : hotelName}
            </h2>
            {[city, hotel.location?.region].filter(Boolean).length > 0 && (
              <p className="cf-hotel-city">{[city, hotel.location?.region, hotel.location?.country].filter(Boolean).join(', ')}</p>
            )}
            {hotel.address && (
              <p className="cf-hotel-address"><MapPin size={14} aria-hidden="true" /><span>{hotel.address}</span></p>
            )}
          </div>

          {/* Check-in → nights → check-out */}
          <div className="cf-timeline" aria-label="Stay dates">
            <div className="cf-tl-point">
              <span className="cf-tl-label">Check-in</span>
              <strong className="cf-tl-day">{checkInDay || '—'}</strong>
              {policies.checkIn && <span className="cf-tl-time">{formatPolicyTime(policies.checkIn)}</span>}
            </div>
            <div className="cf-tl-span" aria-hidden={!nights}>
              <span className="cf-tl-line" />
              {nights > 0 && <span className="cf-tl-nights">{nightsLabel(nights)}</span>}
              <span className="cf-tl-line" />
            </div>
            <div className="cf-tl-point is-end">
              <span className="cf-tl-label">Check-out</span>
              <strong className="cf-tl-day">{checkOutDay || '—'}</strong>
              {policies.checkOut && <span className="cf-tl-time">{formatPolicyTime(policies.checkOut)}</span>}
            </div>
          </div>

          <div className="cf-perf" aria-hidden="true" />

          <div className="cf-ids">
            <CopyChip label="Booking ID" value={reference} track="COPY_BOOKING_REFERENCE" />
            {hotel.hotelCode && <CopyChip label="Hotel ID" value={hotel.hotelCode} track="COPY_HOTEL_CODE" />}
            <div className="cf-id">
              <span className="cf-id-label">Room</span>
              <span className="cf-id-value is-text">{roomName}{Number(search.rooms) > 1 ? ` × ${search.rooms}` : ''}</span>
            </div>
            {guestsText && (
              <div className="cf-id">
                <span className="cf-id-label">Guests</span>
                <span className="cf-id-value is-text">{guestSplit || guestsText}{Number(search.rooms) ? ` · ${search.rooms} ${Number(search.rooms) === 1 ? 'room' : 'rooms'}` : ''}</span>
              </div>
            )}
          </div>
        </div>
      </article>

      <div className="cf-actions no-print">
        <Link to={`/trips?tab=${tripsTab}`} className="cf-btn cf-btn-primary" data-track-action="VIEW_MY_TRIP" data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={reference}>View in My trips</Link>
        {pending && (
          <Link to={`/payment/${encodeURIComponent(reference)}`} className="cf-btn cf-btn-gold">
            <CreditCard size={16} aria-hidden="true" />Complete payment
          </Link>
        )}
        {upcoming && (
          <button type="button" className="cf-btn cf-btn-ghost" data-track-action="ADD_TO_CALENDAR" data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={reference} onClick={() => downloadCalendarFile(booking)}>
            <CalendarPlus size={16} aria-hidden="true" />Add to calendar
          </button>
        )}
        {directionsUrl && !cancelled && (
          <a href={directionsUrl} target="_blank" rel="noreferrer" className="cf-btn cf-btn-ghost" data-track-action="OPEN_DIRECTIONS" data-track-module="BOOKING">
            <Navigation size={16} aria-hidden="true" />Directions
          </a>
        )}
        {hotelPhone && !cancelled && (
          <a href={telHref(hotelPhone)} className="cf-btn cf-btn-ghost" data-track-action="CALL_HOTEL" data-track-module="BOOKING">
            <Phone size={16} aria-hidden="true" />Call hotel
          </a>
        )}
        <button type="button" className="cf-btn cf-btn-ghost" data-track-action="VIEW_VOUCHER" data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={reference} onClick={() => setVoucherOpen(true)}>
          <Printer size={16} aria-hidden="true" />Print voucher
        </button>
        <button type="button" className="cf-btn cf-btn-ghost" disabled={downloading} data-track-action="DOWNLOAD_RECEIPT" data-track-module="BOOKING" data-track-record-type="BOOKING" data-track-record-id={reference} onClick={downloadReceipt}>
          {downloading ? <Loader2 size={16} className="cf-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          {downloading ? 'Preparing…' : 'Download receipt'}
        </button>
      </div>
      {downloadProblem && <p className="cf-problem no-print" role="alert">{downloadProblem}</p>}
      {voucherOpen && <GuestVoucherPreview booking={booking} onClose={() => setVoucherOpen(false)} />}

      {/* 3. Details */}
      <div className="cf-grid">
        <div className="cf-col">
          <section className="cf-card" aria-labelledby="cf-guest-h">
            <h3 id="cf-guest-h" className="cf-card-title"><Users size={17} aria-hidden="true" />Guest details</h3>
            <dl className="cf-dl">
              {guestRows.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </section>

          <section className="cf-card" aria-labelledby="cf-room-h">
            <h3 id="cf-room-h" className="cf-card-title"><BedDouble size={17} aria-hidden="true" />{roomName}</h3>
            {roomFacts.length > 0 && (
              <ul className="cf-tags">{roomFacts.map((f) => <li key={f}>{f}</li>)}</ul>
            )}
            {room.refundable != null && !cancelled && (
              <p className={`cf-note ${room.refundable ? 'is-good' : ''}`}>
                <ShieldCheck size={15} aria-hidden="true" />
                {room.refundable ? (policies.cancellation || 'Refundable booking') : 'Non-refundable booking'}
              </p>
            )}
          </section>

          {(policyRows.length > 0 || houseRules.length > 0) && (
            <section className="cf-card" aria-labelledby="cf-policy-h">
              <h3 id="cf-policy-h" className="cf-card-title"><ShieldCheck size={17} aria-hidden="true" />Hotel policies</h3>
              {policyRows.length > 0 && (
                <dl className="cf-dl is-stacked">
                  {policyRows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              )}
              {houseRules.length > 0 && (
                <>
                  <p className="cf-sub">House rules</p>
                  <ul className="cf-tags is-soft">{houseRules.map((r) => <li key={r}>{r}</li>)}</ul>
                </>
              )}
            </section>
          )}
        </div>

        <aside className="cf-col cf-side">
          <section className="cf-card cf-pay" aria-labelledby="cf-pay-h">
            <div className="cf-card-row">
              <h3 id="cf-pay-h" className="cf-card-title"><CreditCard size={17} aria-hidden="true" />Payment</h3>
              <span className={`cf-chip is-small ${paid ? 'is-ok' : refunded ? 'is-pending' : cancelled ? 'is-cancelled' : 'is-gold'}`}>{paymentChip}</span>
            </div>
            {price ? (
              <PriceBreakdown price={price} addons={addons} extraBeds={booking.extraBeds} totalLabel={totalLabel} totalNote={totalNote} />
            ) : (
              <p className="cf-muted">The price for this booking is not available. Please contact support with your Booking ID.</p>
            )}
            {refunded || (cancelled && Number(booking.refundAmount) > 0) ? (
              <p className="cf-note is-good"><Check size={15} aria-hidden="true" />Refund {formatCurrency(Number(booking.refundAmount) || 0)} to your original payment method.</p>
            ) : null}
          </section>

          <section className="cf-card cf-help" aria-labelledby="cf-help-h">
            <h3 id="cf-help-h" className="cf-card-title"><Sparkles size={17} aria-hidden="true" />Need help?</h3>
            <ul className="cf-help-list">
              {hotelPhone && (
                <li><Phone size={15} aria-hidden="true" /><span>Hotel · <a href={telHref(hotelPhone)}>{hotelPhone}</a></span></li>
              )}
              {hotel.contactEmail && (
                <li><Mail size={15} aria-hidden="true" /><span>Hotel · <a href={`mailto:${hotel.contactEmail}`}>{hotel.contactEmail}</a></span></li>
              )}
              <li><Hash size={15} aria-hidden="true" /><span>Quote Booking ID <strong>{reference}</strong>{hotel.hotelCode ? <> and Hotel ID <strong>{hotel.hotelCode}</strong></> : null} for any change.</span></li>
              <li><FileText size={15} aria-hidden="true" /><span>Show your <button type="button" className="cf-linkbtn" onClick={() => setVoucherOpen(true)}>stay voucher</button> at the front desk.</span></li>
              {upcoming && <li><Clock size={15} aria-hidden="true" /><span>Change or cancel any time from <Link to={`/trips?tab=${tripsTab}`}>My trips</Link>.</span></li>}
            </ul>
          </section>
        </aside>
      </div>

      <Link to="/hotels" className="cf-more no-print" data-track-action="EXPLORE_MORE_STAYS" data-track-module="BOOKING">Explore more stays →</Link>
    </div>
  );
}
