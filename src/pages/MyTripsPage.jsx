// My trips — features & data from pms-ota (MyTripsPage.tsx); TriponX layout ("trip pass" cards).
import { ArrowRight, Ban, BedDouble, CalendarPlus, CheckCircle2, Clock3, MapPin, Plane, RotateCcw, Star, Users, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ReviewBookingModal } from '../components/booking/ReviewBookingModal.jsx';
import { PortalModal as Modal } from '../components/profile/PortalModal.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { useCatalogue } from '../lib/context/useCatalogue.js';
import { useTrips } from '../lib/context/useTrips.js';
import { downloadCalendarFile } from '../lib/utils/calendar.js';
import { formatDate, guestsLabel, nightsLabel, parseISODate, shortPolicyTime, todayISO } from '../lib/utils/date.js';
import { hotelDetailsUrl } from '../lib/utils/hotelUrls.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { trackEvent } from '../lib/analytics/monitoringTracker.js';
import '../styles/account.css';
import { toUserMessage } from '../lib/api/userMessage.js';
import { SIZES, photoProps } from '../lib/utils/photoSrc.js';

// Status from the server (the property checks guests in and out).
const STATUS_BADGE = {
  pending_payment: ['accent', 'Payment pending'],
  checked_in: ['success', 'Checked in'],
  completed: ['neutral', 'Completed'],
  no_show: ['neutral', 'No-show'],
  cancelled: ['danger', 'Cancelled'],
};
const isCancelled = (booking) => booking.status === 'cancelled';
const isFinished = (booking) => ['completed', 'no_show'].includes(booking.status);
const isUpcoming = (booking) => !isCancelled(booking) && !isFinished(booking) && booking.search.checkOut >= todayISO();
/** Stays that are over (checked out, no-show, or dates passed); never cancelled ones. */
const isCompleted = (booking) => !isCancelled(booking) && !isUpcoming(booking);

const TABS = [
  {
    id: 'upcoming', label: 'Upcoming', Icon: Plane, test: isUpcoming,
    sort: (a, b) => a.search.checkIn.localeCompare(b.search.checkIn),
    empty: ['No upcoming trips', 'Your next stay will appear here as soon as you book it.'],
  },
  {
    id: 'completed', label: 'Completed', Icon: CheckCircle2, test: isCompleted,
    sort: (a, b) => b.search.checkOut.localeCompare(a.search.checkOut),
    empty: ['No completed trips yet', 'Once a stay is over it moves here, so you can review it or book it again.'],
  },
  {
    id: 'cancelled', label: 'Cancelled', Icon: Ban, test: isCancelled,
    sort: (a, b) => (b.cancelledAt ?? b.createdAt).localeCompare(a.cancelledAt ?? a.createdAt),
    empty: ['No cancelled trips', 'Bookings you cancel are kept here with their refund details.'],
  },
];
const TAB_IDS = TABS.map((t) => t.id);
/** The guest can cancel only before the stay starts (the server checks again). */
const canCancel = (booking) => isUpcoming(booking) && ['confirmed', 'pending_payment', undefined].includes(booking.status);
const paymentLabel = (booking) => (booking.paymentMode === 'later'
  ? (booking.paymentStatus === 'paid' ? 'Paid at property' : 'Pay at property')
  : booking.paymentStatus === 'paid' ? 'Paid' : 'Payment pending');
const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });

function DateChip({ iso }) {
  const d = parseISODate(iso);
  return <span className="date-chip"><b>{d.getDate()}</b><span>{monthFmt.format(d)}</span></span>;
}

/** What happened to the money of a cancelled booking. */
function refundLabel(booking) {
  const refund = Number(booking.refundAmount ?? 0);
  if (refund > 0) return `Refund ${formatCurrency(refund)}`;
  return booking.paymentStatus === 'paid' ? 'No refund' : 'No charge';
}

function TripPass({ booking, onCancel, onReview }) {
  const { hotel, room, search, price, reference } = booking;
  const upcoming = isUpcoming(booking);
  const cancelled = isCancelled(booking);
  const [tone, label] = STATUS_BADGE[booking.status] ?? (upcoming ? ['success', 'Upcoming'] : ['neutral', 'Completed']);
  return (
    <article className={`card trip-pass ${cancelled ? 'is-cancelled' : ''}`}>
      <Link to={hotelDetailsUrl(hotel, search)} className="trip-pass-photo" aria-label={`View ${hotel.name}`}>
        <img alt={`${hotel.name} in ${hotel.location.city}`} {...photoProps(hotel.images?.[0] ?? room.image, { sizes: SIZES.card, width: undefined, height: undefined })} />
        <Badge tone={tone}>{cancelled ? <Ban size={12} aria-hidden="true" /> : null}{label}</Badge>
        <span className="trip-pass-price">
          {cancelled
            ? <><s>{formatCurrency(price.total)}</s> · {refundLabel(booking)}</>
            : <>{formatCurrency(price.total)} · {paymentLabel(booking)}</>}
        </span>
      </Link>
      {cancelled ? (
        <p className="trip-cancel-note">
          <Ban size={14} aria-hidden="true" />
          <span>
            Cancelled{booking.cancelledAt ? ` on ${formatDate(booking.cancelledAt.slice(0, 10), 'short')}` : ''}
            {booking.cancelReason && booking.cancelReason !== 'Cancelled by the guest' ? ` · ${booking.cancelReason}` : ''}
          </span>
        </p>
      ) : null}
      <div className="trip-pass-body">
        <div className="trip-dates" aria-label={`${formatDate(search.checkIn)} to ${formatDate(search.checkOut)}`}>
          <DateChip iso={search.checkIn} />
          <span className="date-arrow"><em>{nightsLabel(price.nights)}</em></span>
          <DateChip iso={search.checkOut} />
        </div>
        <div>
          <Link to={hotelDetailsUrl(hotel, search)} className="trip-title">{hotel.name}</Link>
          <p className="trip-sub">
            <span><MapPin size={13} aria-hidden="true" />{hotel.location.city}, {hotel.location.country}</span>
            <span>Ref <span className="ref-code">{reference}</span></span>
          </p>
        </div>
        <div className="trip-facts">
          <span className="fact-pill"><Users size={13} aria-hidden="true" />{guestsLabel(search.guests, search.rooms)}</span>
          <span className="fact-pill"><BedDouble size={13} aria-hidden="true" />{room.name} · {room.bed} · {room.size} m²</span>
          <span className="fact-pill"><Clock3 size={13} aria-hidden="true" />In {shortPolicyTime(hotel.policies.checkIn)} · Out {shortPolicyTime(hotel.policies.checkOut)}</span>
        </div>
        <div className="trip-foot">
          <Link to={`/confirmation/${reference}`} className="btn btn-primary" data-track-action="VIEW_BOOKING_DETAILS" data-track-module="TRIPS" data-track-record-type="BOOKING" data-track-record-id={reference}>Details<ArrowRight size={14} aria-hidden="true" /></Link>
          {upcoming ? <button type="button" className="pill-btn" data-track-action="ADD_TO_CALENDAR" data-track-module="TRIPS" data-track-record-type="BOOKING" data-track-record-id={reference} onClick={() => downloadCalendarFile(booking)}><CalendarPlus size={14} aria-hidden="true" />Calendar</button> : null}
          <Link to={hotelDetailsUrl(hotel, search)} className="pill-btn" data-track-action="BOOK_AGAIN" data-track-module="TRIPS" data-track-record-type="BOOKING" data-track-record-id={reference}><RotateCcw size={14} aria-hidden="true" />Book again</Link>
          {booking.canReview ? (
            <button type="button" className="pill-btn" data-track-action="OPEN_WRITE_REVIEW" data-track-module="TRIPS" data-track-record-type="BOOKING" data-track-record-id={reference} onClick={() => onReview(booking)}>
              <Star size={14} aria-hidden="true" />Write a review
            </button>
          ) : booking.hasReview ? (
            <span className="pill-btn" aria-label="Stay reviewed" style={{ opacity: 0.75, cursor: 'default' }}>
              <CheckCircle2 size={14} aria-hidden="true" />Reviewed
            </span>
          ) : null}
          {canCancel(booking) ? (
            <button type="button" className="pill-btn danger" data-track-action="CANCEL_BOOKING_CLICKED" data-track-module="TRIPS" data-track-record-type="BOOKING" data-track-record-id={reference} onClick={() => onCancel(booking)}><XCircle size={14} aria-hidden="true" />Cancel booking</button>
          ) : null}
        </div>
        {booking.hasReview && booking.review ? (
          <div
            style={{
              marginTop: 10,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--surface-alt, #f4f7f5)',
              fontSize: 13,
              display: 'grid',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <strong>Your review · {Number(booking.review.rating).toFixed(1)} ★</strong>
              <span className="muted-sm">{booking.review.title}</span>
            </div>
            <p style={{ margin: 0 }}>{booking.review.feedback}</p>
            {booking.review.replyText ? (
              <div
                style={{
                  marginTop: 4,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: '#ffffff',
                  border: '1px solid var(--line, #e2e8e4)',
                  fontSize: 12,
                }}
              >
                <strong style={{ display: 'block', marginBottom: 2 }}>Property response</strong>
                <span>{booking.review.replyText}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default function MyTripsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { bookings, cancelBooking, loading, error, reload } = useTrips();
  const { refresh: refreshCatalogue } = useCatalogue();
  // The tab lives in the URL (?tab=cancelled) so it survives a reload and can be linked to.
  const tabParam = searchParams.get('tab');
  const chosenTab = TAB_IDS.includes(tabParam) ? tabParam : null;
  const setFilter = (id) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', id);
    setSearchParams(next, { replace: true });
  };
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const [bookingToReview, setBookingToReview] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const closeCancel = useCallback(() => { setBookingToCancel(null); setCancelError(''); }, []);

  // Support QR code deep link (?reviewProperty=<propertyId>) by opening the matching reviewable stay.
  useEffect(() => {
    const targetProperty = searchParams.get('reviewProperty');
    if (!targetProperty || bookings.length === 0) return;
    const match = bookings.find(
      (b) => b.canReview && (b.hotel?.id === targetProperty || b.propertyId === targetProperty),
    );
    if (match) {
      setBookingToReview(match);
      const next = new URLSearchParams(searchParams);
      next.delete('reviewProperty');
      setSearchParams(next, { replace: true });
    }
  }, [bookings, searchParams, setSearchParams]);

  const confirmCancellation = async () => {
    if (!bookingToCancel || cancelling) return;
    setCancelling(true);
    setCancelError('');
    try {
      await cancelBooking(bookingToCancel.reference);
      setBookingToCancel(null);
      setFilter('cancelled');
    } catch (problem) {
      trackEvent({
        actionName: 'BOOKING_CANCEL_FAILED', moduleName: 'TRIPS', recordType: 'BOOKING', recordId: bookingToCancel.reference,
        outcome: 'FAILURE', metadata: { status: problem?.status },
      });
      setCancelError(toUserMessage(problem, { fallback: 'We couldn’t cancel this booking. Please try again.' }));
    } finally {
      setCancelling(false);
    }
  };

  const counts = Object.fromEntries(TABS.map((t) => [t.id, bookings.filter(t.test).length]));
  // No tab picked: open the first one that has trips (Upcoming when nothing is booked yet).
  const filter = chosenTab ?? TABS.find((t) => counts[t.id] > 0)?.id ?? 'upcoming';
  const tab = TABS.find((t) => t.id === filter);
  const visible = bookings.filter(tab.test).sort(tab.sort);

  return (
    <div className="container acct-page">
      <div className="acct-head">
        <div>
          <span className="acct-kicker">Your journeys</span>
          <h1 className="h1-lg">My trips</h1>
          <p className="section-sub">Every stay you have booked, all in one place. Revisit the details, add a trip to your calendar or start planning the next one.</p>
        </div>
        {bookings.length > 0 ? (
          <div role="tablist" aria-label="Filter trips" className="seg-tabs">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} id={`trips-tab-${id}`} type="button" role="tab" aria-selected={filter === id} aria-controls="trips-panel"
                onClick={() => setFilter(id)}
                data-track-action="FILTER_TRIPS" data-track-module="TRIPS" data-track-label={label}
                className={`seg-tab ${filter === id ? 'is-active' : ''}`}>
                <Icon size={15} aria-hidden="true" />{label}<span className="seg-count">{counts[id]}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {error && (
        <div className="card acct-empty" role="alert">
          <p className="muted-sm">We couldn’t load your trips. {error}</p>
          <button type="button" className="btn btn-outline btn-block" onClick={reload}>Try again</button>
        </div>
      )}

      {loading && bookings.length === 0 ? (
        <div className="card acct-empty" role="status"><p className="muted-sm">Loading your trips…</p></div>
      ) : error && bookings.length === 0 ? null : bookings.length > 0 ? (
        <>
          {visible.length > 0 ? (
            <div className="rail-grid" id="trips-panel" role="tabpanel" aria-labelledby={`trips-tab-${filter}`}>
              {visible.map((b, i) => (
                <div key={b.reference} style={{ animationDelay: `${i * 60}ms` }}>
                  <TripPass booking={b} onCancel={setBookingToCancel} onReview={setBookingToReview} />
                </div>
              ))}
            </div>
          ) : (
            <div className="card acct-empty" id="trips-panel" role="tabpanel" aria-labelledby={`trips-tab-${filter}`}>
              <tab.Icon size={28} className="acct-empty-icon" aria-hidden="true" />
              <p className="h2-sm">{tab.empty[0]}</p>
              <p className="muted-sm mt-12">{tab.empty[1]}</p>
              {filter === 'upcoming'
                ? <Link to="/hotels" className="btn btn-primary btn-block">Find your next stay</Link>
                : <button type="button" className="btn btn-outline btn-block" onClick={() => setFilter('upcoming')}>See upcoming trips</button>}
            </div>
          )}
        </>
      ) : (
        <div className="card acct-empty">
          <img className="acct-empty-art" src="/hotel-staff.svg" alt="Hotel staff welcoming a guest" />
          <h2 className="h2-sm">No stays booked yet</h2>
          <Link to="/hotels" className="btn btn-primary btn-block">Explore stays</Link>
          <Link to="/" className="link-arrow">Back to home</Link>
        </div>
      )}

      {bookingToCancel ? (
        <Modal title="Cancel booking?" onClose={closeCancel}>
          <p className="modal-text">You are cancelling this stay. This cannot be undone.</p>
          <dl className="cancel-summary">
            <div><dt>Hotel</dt><dd>{bookingToCancel.hotel?.name}</dd></div>
            <div><dt>Booking ID</dt><dd className="is-code">{bookingToCancel.reference}</dd></div>
            <div><dt>Dates</dt><dd>{formatDate(bookingToCancel.search?.checkIn, 'short')} – {formatDate(bookingToCancel.search?.checkOut, 'short')} · {nightsLabel(bookingToCancel.price?.nights ?? 0)}</dd></div>
            <div><dt>Room</dt><dd>{bookingToCancel.room?.name}</dd></div>
            <div><dt>Amount</dt><dd>{formatCurrency(bookingToCancel.price?.total ?? 0)} · {bookingToCancel.paymentMode === 'later' ? 'pay at property' : bookingToCancel.paymentStatus === 'paid' ? 'paid online' : 'payment pending'}</dd></div>
          </dl>
          <p className="cancel-note">
            {bookingToCancel.paymentMode === 'later' || bookingToCancel.paymentStatus !== 'paid'
              ? 'Nothing has been charged, so there is nothing to refund.'
              : `Any refund follows the cancellation policy${bookingToCancel.hotel?.policies?.cancellation ? `: ${bookingToCancel.hotel.policies.cancellation}` : ''}.`}
          </p>
          {cancelError && <p className="field-error" role="alert">{cancelError}</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" data-track-action="KEEP_BOOKING" data-track-module="TRIPS" data-track-record-type="BOOKING" data-track-record-id={bookingToCancel.reference} onClick={closeCancel} disabled={cancelling}>Keep booking</button>
            <button type="button" className="btn btn-danger" onClick={confirmCancellation} disabled={cancelling} aria-busy={cancelling}>
              {cancelling ? 'Cancelling…' : 'Cancel booking'}
            </button>
          </div>
        </Modal>
      ) : null}
      {bookingToReview ? (
        <ReviewBookingModal
          booking={bookingToReview}
          onClose={() => setBookingToReview(null)}
          onSubmitted={async () => {
            await reload();
            refreshCatalogue();
          }}
        />
      ) : null}
    </div>
  );
}
