// Two-column dynamic "Review your Booking" page powered by POST /api/v1/checkout/review.
// Supports both Classic (TriponX eucalyptus) and Luxe (warm ivory/gold/serif) themes.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BedDouble,
  Check,
  Coffee,
  Info,
  LockKeyhole,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import { PortalModal } from '../profile/PortalModal.jsx';
import { isRoomUnavailable, minStayOf, StayUnavailableNotice } from '../booking/StayUnavailableNotice.jsx';
import { fetchCheckoutReview } from '../../lib/api/checkoutReview.js';
import { hotelDetailsUrl } from '../../lib/utils/hotelUrls.js';
import { formatDate, formatPolicyTime, nightsBetween } from '../../lib/utils/date.js';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { displayName } from '../../lib/utils/displayName.js';
import { sanitizeMobileInput, upperAlnum } from '../../lib/utils/validation.js';
import '../../styles/review-booking.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const TITLES = ['Mr', 'Mrs', 'Ms', 'Dr', 'Mx'];

function formatLongDay(iso) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function ReviewBookingView({
  design = 'classic',
  designSwitch,
  hotel,
  room,
  search,
  form,
  errors,
  setField,
  addGuest,
  removeGuest,
  updateAdditionalGuest,
  wantsGst,
  setWantsGst,
  paymentMode,
  setPaymentMode,
  addBreakfast,
  setAddBreakfast,
  addLunch = false,
  setAddLunch,
  addDinner = false,
  setAddDinner,
  freeMealChoice = 'dinner',
  setFreeMealChoice,
  tripSecure,
  setTripSecure,
  extraBeds = { adults: 0, children: 0 },
  setExtraBeds,
  redeemRewards,
  setRedeemRewards,
  termsAccepted,
  setTermsAccepted,
  couponCode,
  skipAutoCoupon,
  onSelectCoupon,
  onClearCoupon,
  onReviewLoaded,
  saving,
  submitError,
  submitProblem,
  onSubmit,
  onChangeCheckOut,
}) {
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewError, setReviewError] = useState('');
  // The whole error, for the "room unavailable" notice (sold out / not on sale).
  const [reviewProblem, setReviewProblem] = useState(null);
  const [couponInput, setCouponInput] = useState(couponCode || '');
  const [showAllCoupons, setShowAllCoupons] = useState(false);
  const [activeModal, setActiveModal] = useState(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (!hotel?.slug || !room?.id) return undefined;
    const controller = new AbortController();
    const id = ++reqIdRef.current;
    setLoading(true);
    setReviewError('');
    setReviewProblem(null);
    fetchCheckoutReview(
      {
        hotelSlug: hotel.slug,
        roomTypeId: room.id,
        ratePlan: room.ratePlan || 'EP',
        checkIn: search.checkIn,
        checkOut: search.checkOut,
        rooms: search.rooms,
        adults: search.adults,
        kids: search.kids ?? 0,
        addBreakfast,
        addLunch,
        addDinner,
        ...(freeMealChoice ? { freeMealChoice } : {}),
        tripSecure,
        ...(extraBeds.adults > 0 ? { extraBedsAdults: extraBeds.adults } : {}),
        ...(extraBeds.children > 0 ? { extraBedsChildren: extraBeds.children } : {}),
        redeemRewards,
        ...(couponCode ? { couponCode } : {}),
        ...(skipAutoCoupon ? { skipAutoCoupon: true } : {}),
      },
      { signal: controller.signal },
    )
      .then((data) => {
        if (controller.signal.aborted || id !== reqIdRef.current) return;
        setReview(data);
        onReviewLoaded?.(data);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError' || id !== reqIdRef.current) return;
        setReviewProblem(err);
        setReviewError(toUserMessage(err, { fallback: 'Unable to refresh booking review right now.' }));
      })
      .finally(() => {
        if (!controller.signal.aborted && id === reqIdRef.current) setLoading(false);
      });
    return () => controller.abort();
  }, [
    hotel?.slug,
    room?.id,
    room?.ratePlan,
    search.checkIn,
    search.checkOut,
    search.rooms,
    search.adults,
    search.kids,
    addBreakfast,
    addLunch,
    addDinner,
    freeMealChoice,
    tripSecure,
    extraBeds.adults,
    extraBeds.children,
    redeemRewards,
    couponCode,
    skipAutoCoupon,
    onReviewLoaded,
  ]);

  const appliedCoupon = useMemo(
    () => (review?.coupons ?? []).find((c) => c.applied) ?? null,
    [review],
  );
  const visibleCoupons = useMemo(() => {
    const all = review?.coupons ?? [];
    return showAllCoupons ? all : all.slice(0, 6);
  }, [review, showAllCoupons]);

  const isLuxe = design === 'luxe';
  const stayNights = review?.stay?.nights ?? Math.max(1, nightsBetween(search.checkIn, search.checkOut));
  const starRating = review?.hotel?.starRating ?? hotel.stars ?? 0;
  // Same 12-hour style as the hotel page and confirmation ("9:30 AM", not "09:30").
  const checkInTime = formatPolicyTime(review?.hotel?.checkInTime || hotel.policies?.checkIn || '');
  const checkOutTime = formatPolicyTime(review?.hotel?.checkOutTime || hotel.policies?.checkOut || '');
  const canAddGuest = form.additionalGuests.length < Math.max(0, (review?.room?.maxOccupancy ?? room.maxGuests ?? 2) - 1);
  const thumbnail = review?.hotel?.thumbnailUrl || hotel.images?.[0] || '/hotel-placeholder.svg';
  const totalPayable = review?.price?.total ?? 0;

  const handleApplyInput = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    onSelectCoupon(code);
  };

  return (
    <form className={`rb-page ${isLuxe ? 'rb-luxe' : ''}`} onSubmit={onSubmit} noValidate>
      <div className="rb-topbar">
        <Link to={hotelDetailsUrl(hotel, search)} className="rb-back" data-track-action="BACK_TO_HOTEL" data-track-module="BOOKING" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to {hotel.name}
        </Link>
        <div className="rb-topbar-right">
          {loading && <span className="rb-hint" role="status">Updating live prices…</span>}
          {designSwitch}
        </div>
      </div>

      <header className="rb-title-bar">
        <h1 className="rb-title">Review your Booking</h1>
        <p className="rb-subtitle">
          Verify your stay details, optional upgrades, guest information, and live pricing before payment.
        </p>
      </header>

      {isRoomUnavailable(reviewProblem) ? (
        <StayUnavailableNotice
          error={reviewProblem}
          roomName={room?.name}
          checkIn={search.checkIn}
          checkOut={search.checkOut}
          changeDatesTo={hotelDetailsUrl(hotel, search)}
          otherRoomsTo={hotelDetailsUrl(hotel, search)}
          onStayNights={onChangeCheckOut}
        />
      ) : reviewError && (
        <div className="rb-card" role="alert" style={{ marginBottom: 16, borderColor: '#fca5a5', background: '#fef2f2', color: '#991b1b' }}>
          <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {reviewError}
        </div>
      )}

      <div className="rb-layout">
        {/* ================= LEFT COLUMN ================= */}
        <div className="rb-left">
          {/* 1. Hotel Booking Details */}
          <section className="rb-card" aria-labelledby="rb-hotel-h">
            <div className="rb-hotel-top">
              <div className="rb-hotel-meta">
                <div className="rb-hotel-name-row">
                  <h2 id="rb-hotel-h" className="rb-hotel-name">
                    {review?.hotel?.name ?? hotel.name}
                  </h2>
                  {starRating > 0 && (
                    <span className="rb-stars" aria-label={`${starRating} star hotel`}>
                      {Array.from({ length: starRating }).map((_, idx) => (
                        <Star key={idx} size={14} fill="currentColor" aria-hidden="true" />
                      ))}
                    </span>
                  )}
                </div>
                <p className="rb-hotel-address">
                  <MapPin size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>{review?.hotel?.address ?? hotel.address ?? `${hotel.location?.city ?? ''}`}</span>
                </p>
              </div>
              <img className="rb-hotel-thumb" src={thumbnail} alt={hotel.name} />
            </div>

            <div className="rb-dates-grid">
              <div className="rb-date-cell">
                <span className="rb-mini-label">Check-in</span>
                <span className="rb-date-val">{formatLongDay(search.checkIn)}</span>
                {checkInTime && <span className="rb-date-sub">Check-in time: {checkInTime}</span>}
              </div>
              <div className="rb-date-cell">
                <span className="rb-mini-label">Check-out</span>
                <span className="rb-date-val">{formatLongDay(search.checkOut)}</span>
                {checkOutTime && <span className="rb-date-sub">Check-out time: {checkOutTime}</span>}
              </div>
              <div className="rb-date-cell">
                <span className="rb-mini-label">Stay summary</span>
                <span className="rb-date-val">
                  {stayNights} {stayNights === 1 ? 'Night' : 'Nights'} · {search.rooms} {search.rooms === 1 ? 'Room' : 'Rooms'}
                </span>
                <span className="rb-date-sub">
                  {search.adults} {search.adults === 1 ? 'Adult' : 'Adults'}
                  {(search.kids ?? 0) > 0 ? `, ${search.kids} ${search.kids === 1 ? 'Child' : 'Children'}` : ''}
                </span>
              </div>
            </div>

            <div className="rb-room-box">
              <div className="rb-room-head">
                <h3 className="rb-room-title">{displayName(review?.room?.name ?? room.name)}</h3>
                <span className={`rb-pill ${(review?.room?.refundable ?? room.refundable) ? 'is-ref' : 'is-nonref'}`}>
                  {review?.room?.cancellationPolicyTitle ?? (room.refundable ? 'Free Cancellation' : 'Non-Refundable')}
                </span>
              </div>

              <div className="rb-pill-row">
                <span className="rb-pill">
                  Occupancy: {search.adults} {search.adults === 1 ? 'Adult' : 'Adults'}
                  {(search.kids ?? 0) > 0 ? ` + ${search.kids} Kids` : ''}
                </span>
                <span className="rb-pill">{review?.room?.mealLabel ?? 'Room Only'}</span>
                <span className="rb-pill">{review?.room?.mealsSummary ?? 'No meals included'}</span>
                {review?.room?.bed && <span className="rb-pill">{review.room.bed}</span>}
              </div>

              <p className="rb-card-sub" style={{ margin: 0 }}>
                {review?.room?.cancellationPolicySummary ??
                  (room.refundable ? 'Free cancellation before the property deadline.' : 'Refund is not applicable for this booking.')}
              </p>

              <div className="rb-link-row">
                <button type="button" className="rb-text-link" onClick={() => setActiveModal('policy')}>
                  Cancellation Policy Details
                </button>
                <button type="button" className="rb-text-link" onClick={() => setActiveModal('inclusions')}>
                  See Inclusions
                </button>
              </div>
            </div>
          </section>

          {/* 2. Meal Plan Selection (Breakfast, Lunch & Dinner checkboxes) */}
          {review && (review.meals || review.breakfast) && (() => {
            const meals = review.meals ?? {
              foodEnjoymentPct: review.breakfast?.foodEnjoymentPct ?? null,
              breakfast: {
                available: Boolean(review.breakfast?.available),
                includedInRoom: Boolean(review.breakfast?.includedInRoom),
                selected: Boolean(addBreakfast),
                pricePerRoomNight: review.breakfast?.pricePerRoomNight ?? 0,
                fullPrice: review.breakfast?.discountedPrice ?? 0,
              },
              lunch: { available: false, includedInRoom: false, selected: false, pricePerRoomNight: 0, fullPrice: 0 },
              dinner: { available: false, includedInRoom: false, selected: false, pricePerRoomNight: 0, fullPrice: 0 },
            };
            const choicePlan = meals.choicePlan?.enabled ? meals.choicePlan : null;
            const selectedChoice = choicePlan?.selectedFreeMeal || freeMealChoice || 'dinner';
            const mealRows = [
              { key: 'breakfast', label: 'Daily Breakfast', checked: Boolean(addBreakfast), setChecked: setAddBreakfast, info: meals.breakfast },
              { key: 'lunch', label: 'Daily Lunch', checked: Boolean(addLunch), setChecked: setAddLunch, info: meals.lunch },
              { key: 'dinner', label: 'Daily Dinner', checked: Boolean(addDinner), setChecked: setAddDinner, info: meals.dinner },
            ].filter(({ info }) => !info?.includedInRoom);

            if (!choicePlan && mealRows.length === 0) return null;

            const includedLabels = [
              ...(meals.breakfast?.includedInRoom ? ['Breakfast'] : []),
              ...(meals.lunch?.includedInRoom ? ['Lunch'] : []),
              ...(meals.dinner?.includedInRoom ? ['Dinner'] : []),
            ];

            return (
              <section className="rb-card" aria-labelledby="rb-meals-h">
                <div className="rb-card-head">
                  <div>
                    <h2 id="rb-meals-h" className="rb-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Coffee size={18} aria-hidden="true" />
                      Select Meal Plans
                    </h2>
                    <p className="rb-card-sub">
                      {choicePlan
                        ? 'Your room includes Free Breakfast plus your choice of Free Lunch or Free Dinner. Choose one complimentary meal below — if you want both, the second meal is added as a paid add-on.'
                        : includedLabels.length > 0
                          ? `${includedLabels.join(' & ')} ${includedLabels.length === 1 ? 'is' : 'are'} already complimentary with this room. Add optional meals below.`
                          : 'Choose any combination of meals, or leave unchecked for room only. Priced per room per night.'}
                    </p>
                  </div>
                  {meals.foodEnjoymentPct !== null && meals.foodEnjoymentPct !== undefined && (
                    <span className="rb-food-pill">
                      {meals.foodEnjoymentPct}% of travellers enjoyed the property&apos;s food
                    </span>
                  )}
                </div>

                {choicePlan && (
                  <div className="rb-radio-list" role="radiogroup" aria-label="Choose complimentary meal" style={{ marginBottom: mealRows.length > 0 ? 14 : 0 }}>
                    {[
                      { value: 'lunch', title: 'Free Breakfast + Free Lunch', desc: 'Complimentary breakfast and lunch included with your room.' },
                      { value: 'dinner', title: 'Free Breakfast + Free Dinner', desc: 'Complimentary breakfast and dinner included with your room.' },
                    ].map((opt) => {
                      const isSelected = selectedChoice === opt.value;
                      return (
                        <label key={opt.value} className={`rb-radio-card ${isSelected ? 'is-selected' : ''}`}>
                          <div className="rb-radio-left">
                            <input
                              type="radio"
                              name="freeMealChoice"
                              value={opt.value}
                              checked={isSelected}
                              onChange={() => setFreeMealChoice?.(opt.value)}
                            />
                            <div>
                              <strong style={{ display: 'block', fontSize: 14 }}>{opt.title}</strong>
                              <span className="rb-hint">{opt.desc}</span>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {mealRows.length > 0 && (
                  <>
                    {choicePlan && (
                      <p className="rb-hint" style={{ margin: '0 0 8px', fontWeight: 600 }}>
                        Want both Lunch and Dinner? Add the second meal below (paid):
                      </p>
                    )}
                    <div className="rb-radio-list" role="group" aria-label="Meal plan options">
                      {mealRows.map(({ key, label, checked, setChecked, info }) => {
                        const available = Boolean(info?.available);
                        const disabled = !available;
                        const isSelected = available && checked;
                        return (
                          <label
                            key={key}
                            className={`rb-radio-card ${isSelected ? 'is-selected' : ''}`}
                            style={disabled ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
                          >
                            <div className="rb-radio-left">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                disabled={disabled}
                                onChange={(e) => {
                                  if (!disabled) setChecked?.(e.target.checked);
                                }}
                              />
                              <div>
                                <strong style={{ display: 'block', fontSize: 14 }}>{label}</strong>
                                {available ? (
                                  <span className="rb-hint">
                                    {formatCurrency(info.pricePerRoomNight)} per room per night
                                    {' · '}
                                    {search.rooms} {search.rooms === 1 ? 'room' : 'rooms'} × {stayNights} {stayNights === 1 ? 'night' : 'nights'}
                                  </span>
                                ) : (
                                  <span className="rb-hint">Not offered by this property</span>
                                )}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              {available ? (
                                <span className="rb-price-strong">+{formatCurrency(info.fullPrice)}</span>
                              ) : (
                                <span className="rb-hint">Unavailable</span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            );
          })()}

          {/* 3. Important Information */}
          <section className="rb-card" aria-labelledby="rb-info-h">
            <div className="rb-card-head">
              <div>
                <h2 id="rb-info-h" className="rb-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Info size={18} aria-hidden="true" />
                  Important Information
                </h2>
                <p className="rb-card-sub">Hotel rules &amp; check-in policies set by {review?.hotel?.name ?? hotel.name}.</p>
              </div>
              <button type="button" className="rb-text-link" onClick={() => setActiveModal('rules')}>
                View More
              </button>
            </div>

            {!review && loading ? (
              <p className="rb-hint" role="status">Loading property rules &amp; policies…</p>
            ) : (
              <div className="rb-info-group">
                {(review?.importantInfo?.coupleBachelorRules?.length ?? 0) > 0 && (
                  <>
                    <h4>Couple / Bachelor Rules</h4>
                    <ul className="rb-info-list">
                      {review.importantInfo.coupleBachelorRules.map((rule) => (
                        <li key={rule}>{rule}</li>
                      ))}
                    </ul>
                  </>
                )}

                {(review?.importantInfo?.generalPolicies?.length ?? 0) > 0 && (
                  <>
                    <h4 style={{ marginTop: 8 }}>Other Property Policies</h4>
                    <ul className="rb-info-list">
                      {review.importantInfo.generalPolicies.slice(0, 4).map((rule) => (
                        <li key={rule}>{rule}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>

          {/* 4. Welcome Offer Banner (shown only when an active WELCOME coupon exists in DB) */}
          {review?.welcomeOffer && (
            <section className="rb-welcome" aria-label="Welcome offer">
              <div className="rb-welcome-copy">
                <p className="rb-welcome-title">
                  <Sparkles size={16} color="var(--accent-dark)" aria-hidden="true" />
                  {review.welcomeOffer.title}
                </p>
                <div className="rb-welcome-meta">
                  <span>Coupon Code: <strong className="rb-code-tag">{review.welcomeOffer.code}</strong></span>
                  <span>·</span>
                  <strong>{review.welcomeOffer.discountLabel}</strong>
                  <button type="button" className="rb-text-link" onClick={() => setActiveModal('welcome')}>
                    View T&amp;C
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline-dark btn-sm"
                data-track-action={review.welcomeOffer.applied ? 'REMOVE_WELCOME_OFFER' : 'APPLY_WELCOME_OFFER'}
                data-track-module="BOOKING" data-track-record-type="COUPON" data-track-record-id={review.welcomeOffer.code}
                onClick={() =>
                  review.welcomeOffer.applied
                    ? onClearCoupon()
                    : onSelectCoupon(review.welcomeOffer.code)
                }
              >
                {review.welcomeOffer.applied ? 'Applied ✓' : 'Apply Offer'}
              </button>
            </section>
          )}

          {/* 5. Guest Details */}
          <section className="rb-card" aria-labelledby="rb-guest-h">
            <div className="rb-card-head">
              <div>
                <h2 id="rb-guest-h" className="rb-card-title">Guest Details</h2>
                <p className="rb-card-sub">Enter guest information exactly as it appears on government ID.</p>
              </div>
            </div>

            <div className="rb-seg-row" role="radiogroup" aria-label="Booking for">
              {[
                { value: 'self', label: 'Myself' },
                { value: 'someone', label: 'Someone Else' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={form.guestType === opt.value}
                  className={`rb-seg-btn ${form.guestType === opt.value ? 'is-active' : ''}`}
                  data-track-action="SELECT_BOOKING_FOR" data-track-module="BOOKING" data-track-label={opt.label}
                  onClick={() => setField('guestType', opt.value)}
                >
                  {form.guestType === opt.value && <Check size={14} aria-hidden="true" />}
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="rb-guest-grid">
              <div className="rb-field">
                <label htmlFor="rb-title">Title</label>
                <select
                  id="rb-title"
                  value={form.title}
                  onChange={(e) => setField('title', e.target.value)}
                >
                  {TITLES.map((t) => (
                    <option key={t} value={t}>{t}.</option>
                  ))}
                </select>
              </div>

              <div className={`rb-field ${errors.firstName ? 'is-error' : ''}`}>
                <label htmlFor="rb-firstName">First Name *</label>
                <input
                  id="rb-firstName"
                  type="text"
                  maxLength={60}
                  value={form.firstName}
                  placeholder="First name"
                  aria-invalid={Boolean(errors.firstName)}
                  onChange={(e) => setField('firstName', e.target.value)}
                />
                {errors.firstName && <span className="rb-err" role="alert">{errors.firstName}</span>}
              </div>

              <div className={`rb-field ${errors.lastName ? 'is-error' : ''}`}>
                <label htmlFor="rb-lastName">Last Name *</label>
                <input
                  id="rb-lastName"
                  type="text"
                  maxLength={60}
                  value={form.lastName}
                  placeholder="Last name"
                  aria-invalid={Boolean(errors.lastName)}
                  onChange={(e) => setField('lastName', e.target.value)}
                />
                {errors.lastName && <span className="rb-err" role="alert">{errors.lastName}</span>}
              </div>
            </div>

            <div className="rb-contact-grid">
              <div className={`rb-field ${errors.email ? 'is-error' : ''}`}>
                <label htmlFor="rb-email">Email Address *</label>
                <input
                  id="rb-email"
                  type="email"
                  maxLength={120}
                  value={form.email}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(errors.email)}
                  onChange={(e) => setField('email', e.target.value)}
                />
                <span className="rb-hint">Your booking voucher will be sent to this email address.</span>
                {errors.email && <span className="rb-err" role="alert">{errors.email}</span>}
              </div>

              <div className={`rb-field ${errors.phone ? 'is-error' : ''}`}>
                <label htmlFor="rb-phone">Mobile Number *</label>
                <div className="rb-phone-row">
                  <span className="rb-phone-prefix">+91</span>
                  <input
                    id="rb-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.phone}
                    placeholder="10-digit mobile"
                    aria-invalid={Boolean(errors.phone)}
                    onChange={(e) => setField('phone', sanitizeMobileInput(e.target.value))}
                  />
                </div>
                {errors.phone && <span className="rb-err" role="alert">{errors.phone}</span>}
              </div>
            </div>

            {/* Additional guests */}
            {form.additionalGuests.map((guestItem, index) => (
              <div key={guestItem.id} className="rb-extra-guest">
                <div className="rb-extra-guest-head">
                  <span>Guest {index + 2}</span>
                  <button
                    type="button"
                    className="rb-text-link"
                    style={{ color: '#B3412F' }}
                    data-track-action="REMOVE_ADDITIONAL_GUEST" data-track-module="BOOKING"
                    onClick={() => removeGuest(guestItem.id)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    Remove
                  </button>
                </div>
                <div className="rb-guest-grid">
                  <div className="rb-field">
                    <label htmlFor={`rb-gt-${guestItem.id}`}>Title</label>
                    <select
                      id={`rb-gt-${guestItem.id}`}
                      value={guestItem.title || 'Mr'}
                      onChange={(e) => updateAdditionalGuest(guestItem.id, { title: e.target.value })}
                    >
                      {TITLES.map((t) => <option key={t} value={t}>{t}.</option>)}
                    </select>
                  </div>
                  <div className="rb-field">
                    <label htmlFor={`rb-gf-${guestItem.id}`}>First Name <span className="req-mark" aria-hidden="true">*</span></label>
                    <input
                      id={`rb-gf-${guestItem.id}`}
                      type="text"
                      maxLength={60}
                      value={guestItem.firstName}
                      placeholder="First name"
                      onChange={(e) => updateAdditionalGuest(guestItem.id, { firstName: e.target.value })}
                    />
                  </div>
                  <div className="rb-field">
                    <label htmlFor={`rb-gl-${guestItem.id}`}>Last Name <span className="req-mark" aria-hidden="true">*</span></label>
                    <input
                      id={`rb-gl-${guestItem.id}`}
                      type="text"
                      maxLength={60}
                      value={guestItem.lastName}
                      placeholder="Last name"
                      onChange={(e) => updateAdditionalGuest(guestItem.id, { lastName: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            ))}

            {canAddGuest && (
              <div style={{ marginTop: 12 }}>
                <button type="button" className="rb-text-link" data-track-action="ADD_ADDITIONAL_GUEST" data-track-module="BOOKING" onClick={addGuest}>
                  <Plus size={14} aria-hidden="true" />
                  Add Guest
                </button>
              </div>
            )}

            {/* Optional GST Details */}
            <div className="rb-gst-box">
              <label className="rb-checkbox">
                <input
                  type="checkbox"
                  checked={wantsGst}
                  onChange={(e) => setWantsGst(e.target.checked)}
                />
                <span><strong>Enter GST Details</strong> (Optional — claim GST credit on business travel)</span>
              </label>
              {wantsGst && (
                <div className="rb-contact-grid" style={{ marginTop: 4 }}>
                  <div className={`rb-field ${errors.gstNumber ? 'is-error' : ''}`}>
                    <label htmlFor="rb-gst">GSTIN <span className="req-mark" aria-hidden="true">*</span></label>
                    <input
                      id="rb-gst"
                      type="text"
                      maxLength={15}
                      value={form.gstNumber}
                      placeholder="22AAAAA0000A1Z5"
                      onChange={(e) => setField('gstNumber', upperAlnum(e.target.value, 15))}
                    />
                    {errors.gstNumber && <span className="rb-err" role="alert">{errors.gstNumber}</span>}
                  </div>
                  <div className={`rb-field ${errors.gstBusinessName ? 'is-error' : ''}`}>
                    <label htmlFor="rb-gst-biz">Company / Business Name <span className="req-mark" aria-hidden="true">*</span></label>
                    <input
                      id="rb-gst-biz"
                      type="text"
                      maxLength={120}
                      value={form.gstBusinessName}
                      placeholder="Registered company name"
                      onChange={(e) => setField('gstBusinessName', e.target.value)}
                    />
                    {errors.gstBusinessName && <span className="rb-err" role="alert">{errors.gstBusinessName}</span>}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 6. Extra beds — capped by both 1/room and remaining room occupancy capacity. */}
          {review?.extraBeds && (review.extraBeds.adults || review.extraBeds.children) ? (
            <section className="rb-card" aria-labelledby="rb-extrabed-h">
              <div className="rb-card-head">
                <div>
                  <h2 id="rb-extrabed-h" className="rb-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <BedDouble size={18} aria-hidden="true" />
                    Do you need an extra bed?
                  </h2>
                  <p className="rb-card-sub">
                    {review.extraBeds.maxBeds === 0
                      ? `Room capacity (${review.extraBeds.totalCapacity ?? (review.room?.maxOccupancy ?? 1) * search.rooms} guests) is already reached with your selected guests.`
                      : `${review.hotel.name} can add ${review.extraBeds.maxBeds === 1 ? 'up to 1 extra bed' : `up to ${review.extraBeds.maxBeds} extra beds`} within your room capacity (${review.extraBeds.totalCapacity ?? (review.room?.maxOccupancy ?? 1) * search.rooms} guests total including room members and extra adult/child).`}
                  </p>
                </div>
              </div>

              <div className="rb-radio-list">
                {[
                  ['adults', 'Extra bed for an adult', review.extraBeds.adults, review.extraBeds.maxAdultBeds ?? review.extraBeds.maxBeds],
                  ['children', 'Extra bed for a child', review.extraBeds.children, review.extraBeds.maxChildBeds ?? review.extraBeds.maxBeds],
                ].filter(([, , kind]) => kind).map(([key, title, kind, kindMax]) => {
                  const count = extraBeds[key] ?? 0;
                  const used = (extraBeds.adults ?? 0) + (extraBeds.children ?? 0);
                  const canAdd = used < review.extraBeds.maxBeds && count < kindMax;
                  const change = (delta) => setExtraBeds?.((cur) => ({ ...cur, [key]: Math.max(0, (cur[key] ?? 0) + delta) }));
                  return (
                    <div key={key} className={`rb-radio-card rb-bed-row ${count > 0 ? 'is-selected' : ''}`}>
                      <div>
                        <strong style={{ display: 'block', fontSize: 14 }}>{title}</strong>
                        <span className="rb-hint">
                          {kind.bedTypeLabel} ·{' '}
                          {kind.pricePerNight > 0
                            ? `${formatCurrency(kind.pricePerNight)} per night`
                            : 'No extra charge'}
                        </span>
                      </div>
                      <div className="rb-bed-stepper" role="group" aria-label={`${title}: ${count}`}>
                        <button type="button" onClick={() => change(-1)} disabled={count === 0 || loading} aria-label={`Remove ${title.toLowerCase()}`}>
                          <Minus size={14} aria-hidden="true" />
                        </button>
                        <span aria-live="polite">{count}</span>
                        <button type="button" onClick={() => change(1)} disabled={!canAdd || loading} aria-label={`Add ${title.toLowerCase()}`}>
                          <Plus size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {review.extraBeds.total > 0 ? (
                <p className="rb-hint" style={{ marginTop: 10 }}>
                  Extra bed charge for {stayNights} {stayNights === 1 ? 'night' : 'nights'}:{' '}
                  <strong>{formatCurrency(review.extraBeds.total)}</strong> (taxes added in the total)
                </p>
              ) : null}
            </section>
          ) : null}

          {/* 7. Terms & Conditions + PAY NOW */}
          <section className="rb-card rb-pay-card" aria-label="Confirm and pay">
            <div className="rb-seg-row" role="radiogroup" aria-label="Payment mode" style={{ marginBottom: 0 }}>
              {[
                { value: 'now', label: 'Pay Now (Instant)' },
                { value: 'later', label: 'Pay at Hotel' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={paymentMode === opt.value}
                  className={`rb-seg-btn ${paymentMode === opt.value ? 'is-active' : ''}`}
                  data-track-action="SELECT_PAYMENT_MODE" data-track-module="PAYMENT" data-track-label={opt.label}
                  onClick={() => setPaymentMode(opt.value)}
                >
                  {paymentMode === opt.value && <Check size={14} aria-hidden="true" />}
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="rb-checkbox">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
              />
              <span>
                By proceeding, I agree to the <strong>TriponX User Agreement</strong>,{' '}
                <strong>Terms of Service</strong>, and{' '}
                <strong>Cancellation &amp; Property Booking Policies</strong>.
              </span>
            </label>
            {errors.terms && <span className="rb-err" role="alert">{errors.terms}</span>}
            {isRoomUnavailable(submitProblem) ? (
              <StayUnavailableNotice
                compact
                error={submitProblem}
                roomName={room?.name}
                checkIn={search.checkIn}
                checkOut={search.checkOut}
                changeDatesTo={hotelDetailsUrl(hotel, search)}
                otherRoomsTo={hotelDetailsUrl(hotel, search)}
                onStayNights={onChangeCheckOut}
              />
            ) : submitError && <span className="rb-err" role="alert">{submitError}</span>}

            <button
              type="submit"
              className="rb-pay-btn"
              data-track-action={paymentMode === 'now' ? 'PROCEED_TO_PAYMENT' : 'CONFIRM_BOOKING'}
              data-track-module="BOOKING" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}
              // Nothing to book while the room is unavailable for these nights.
              disabled={saving || loading || isRoomUnavailable(reviewProblem) || isRoomUnavailable(submitProblem)}
              aria-busy={saving}
            >
              <LockKeyhole size={16} aria-hidden="true" />
              {saving
                ? 'Processing…'
                : isRoomUnavailable(reviewProblem) || isRoomUnavailable(submitProblem)
                  ? (minStayOf(reviewProblem) || minStayOf(submitProblem)
                    ? `MINIMUM STAY ${minStayOf(reviewProblem) || minStayOf(submitProblem)} NIGHTS`
                    : 'NOT AVAILABLE FOR THESE DATES')
                  : paymentMode === 'now'
                  ? `PAY NOW · ${formatCurrency(totalPayable)}`
                  : 'CONFIRM BOOKING · PAY AT HOTEL'}
            </button>
          </section>
        </div>

        {/* ================= RIGHT SIDEBAR ================= */}
        <aside className="rb-right" aria-label="Price summary and offers">
          {/* 8. Price Summary & Rewards */}
          <section className="rb-card" aria-labelledby="rb-price-h">
            {review?.rewards && (
              <div className="rb-rewards-box">
                <div className="rb-rewards-head">
                  <span className="rb-rewards-title">
                    <Award size={16} aria-hidden="true" />
                    {review.rewards.programName}
                  </span>
                  <button type="button" className="rb-text-link" onClick={() => setActiveModal('rewards')}>
                    Know More
                  </button>
                </div>
                <div className="rb-rewards-stats">
                  <span>Available Balance: <strong>{review.rewards.balancePoints.toLocaleString('en-IN')} points</strong></span>
                  <span>Earn: <strong>+{review.rewards.earnPoints.toLocaleString('en-IN')} points</strong></span>
                  <span>1 Point = ₹{review.rewards.pointValueInr}</span>
                </div>
                {review.rewards.maxRedeemPoints > 0 && (
                  <label className="rb-checkbox" style={{ fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={redeemRewards}
                      onChange={(e) => setRedeemRewards(e.target.checked)}
                    />
                    <span>
                      Redeem <strong>{review.rewards.maxRedeemPoints.toLocaleString('en-IN')} points</strong>{' '}
                      (save {formatCurrency(review.rewards.maxRedeemPoints)})
                    </span>
                  </label>
                )}
              </div>
            )}

            <div className="rb-card-head" style={{ marginBottom: 12 }}>
              <h2 id="rb-price-h" className="rb-card-title">Price Summary</h2>
              {review?.price ? (
                <button type="button" className="rb-text-link" onClick={() => setActiveModal('breakup')}>
                  View Price Breakup
                </button>
              ) : null}
            </div>

            {isRoomUnavailable(reviewProblem) ? (
              <p className="rb-price-unavailable">
                {minStayOf(reviewProblem)
                  ? `No price yet: this room needs a minimum stay of ${minStayOf(reviewProblem)} nights. Lengthen your stay or pick another room to see the total.`
                  : 'No price for these dates: the room isn’t available. Change your dates or pick another room to see the total.'}
              </p>
            ) : (<>
            <div className="rb-price-rows">
              <div className="rb-price-row">
                <span>Price + Taxes &amp; Service Fees</span>
                <strong>
                  {formatCurrency(review?.price?.baseAndExtras ?? 0)} + {formatCurrency(review?.price?.taxesAndFees ?? 0)}
                </strong>
              </div>
              {(review?.price?.breakfastTotal ?? 0) > 0 && (
                <div className="rb-price-row">
                  <span>Includes daily breakfast</span>
                  <strong>{formatCurrency(review.price.breakfastTotal)}</strong>
                </div>
              )}
              {(review?.price?.lunchTotal ?? 0) > 0 && (
                <div className="rb-price-row">
                  <span>Includes daily lunch</span>
                  <strong>{formatCurrency(review.price.lunchTotal)}</strong>
                </div>
              )}
              {(review?.price?.dinnerTotal ?? 0) > 0 && (
                <div className="rb-price-row">
                  <span>Includes daily dinner</span>
                  <strong>{formatCurrency(review.price.dinnerTotal)}</strong>
                </div>
              )}
              {(review?.price?.extraBedTotal ?? 0) > 0 && (
                <div className="rb-price-row">
                  <span>Includes extra bed</span>
                  <strong>{formatCurrency(review.price.extraBedTotal)}</strong>
                </div>
              )}
              {(review?.price?.tripSecureTotal ?? 0) > 0 && (
                <div className="rb-price-row">
                  <span>Trip Secure Protection</span>
                  <strong>+{formatCurrency(review.price.tripSecureTotal)}</strong>
                </div>
              )}
              {(review?.price?.couponDiscount ?? 0) > 0 && (
                <div className="rb-price-row is-saving">
                  <span>Coupon ({review.price.couponCode})</span>
                  <strong>−{formatCurrency(review.price.couponDiscount)}</strong>
                </div>
              )}
              {(review?.price?.rewardsDiscount ?? 0) > 0 && (
                <div className="rb-price-row is-saving">
                  <span>TriponX Rewards Redeemed</span>
                  <strong>−{formatCurrency(review.price.rewardsDiscount)}</strong>
                </div>
              )}
            </div>

            <div className="rb-price-total">
              <span>Total Amount to be Paid</span>
              <span>{formatCurrency(totalPayable)}</span>
            </div>
            </>)}
          </section>

          {/* 9. Coupon Codes (100% dynamic from DB) */}
          <section className="rb-card" aria-labelledby="rb-coupons-h">
            <div className="rb-card-head" style={{ marginBottom: 12 }}>
              <div>
                <h2 id="rb-coupons-h" className="rb-card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Tag size={16} aria-hidden="true" />
                  Coupon Codes
                </h2>
                {appliedCoupon && (
                  <p className="rb-card-sub" style={{ color: 'var(--accent-dark)', fontWeight: 700 }}>
                    {appliedCoupon.code} applied · You save {formatCurrency(appliedCoupon.discountAmount)}
                  </p>
                )}
              </div>
              {(review?.coupons?.length ?? 0) > 6 && (
                <button
                  type="button"
                  className="rb-text-link"
                  data-track-action="TOGGLE_ALL_COUPONS" data-track-module="BOOKING"
                  onClick={() => setShowAllCoupons((v) => !v)}
                >
                  {showAllCoupons ? 'Show Less' : 'View All'}
                </button>
              )}
            </div>

            <div className="rb-coupon-input-row">
              <input
                type="text"
                value={couponInput}
                placeholder="Enter coupon code"
                aria-label="Coupon code"
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyInput();
                  }
                }}
              />
              <button type="button" className="btn btn-dark btn-sm" data-track-action="APPLY_COUPON" data-track-module="BOOKING" data-track-label="Apply typed coupon" onClick={handleApplyInput}>
                Apply
              </button>
            </div>
            {review?.couponError && (
              <p className="rb-err" role="alert" style={{ margin: '0 0 10px' }}>
                {review.couponError}
              </p>
            )}

            <div className="rb-coupon-list">
              {visibleCoupons.length === 0 ? (
                <p className="rb-coupon-empty">
                  {loading
                    ? 'Loading available coupons…'
                    : 'No active coupons available right now. Enter a promo code above if you have one.'}
                </p>
              ) : (
                visibleCoupons.map((c) => (
                  <div key={c.code} className={`rb-coupon-item ${c.applied ? 'is-applied' : ''}`}>
                    <div className="rb-coupon-top">
                      <div>
                        <span className="rb-coupon-code">{c.code}</span>
                        {c.discountAmount > 0 && (
                          <span className="rb-coupon-off" style={{ marginLeft: 8 }}>
                            {formatCurrency(c.discountAmount)} off
                          </span>
                        )}
                      </div>
                      {c.applied ? (
                        <button
                          type="button"
                          className="rb-text-link"
                          style={{ color: '#B3412F' }}
                          data-track-action="REMOVE_COUPON" data-track-module="BOOKING" data-track-record-type="COUPON" data-track-record-id={c.code}
                          onClick={onClearCoupon}
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rb-text-link"
                          disabled={!c.eligible}
                          data-track-action="APPLY_COUPON" data-track-module="BOOKING" data-track-record-type="COUPON" data-track-record-id={c.code}
                          onClick={() => {
                            setCouponInput(c.code);
                            onSelectCoupon(c.code);
                          }}
                        >
                          {c.eligible ? 'Apply' : 'Not eligible'}
                        </button>
                      )}
                    </div>
                    <p className="rb-coupon-desc">{c.description}</p>
                    {c.ineligibleReason && (
                      <span className="rb-hint" style={{ color: 'var(--sand-ink)' }}>{c.ineligibleReason}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* ================= MODALS ================= */}
      {activeModal === 'policy' && (
        <PortalModal title="Cancellation Policy Details" onClose={() => setActiveModal(null)}>
          <ul className="rb-modal-list">
            {(review?.room?.cancellationPolicyDetails ?? []).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </PortalModal>
      )}

      {activeModal === 'inclusions' && (
        <PortalModal title="Room Inclusions & Perks" onClose={() => setActiveModal(null)}>
          <ul className="rb-modal-list">
            <li>Meal plan: <strong>{review?.room?.mealLabel}</strong> ({review?.room?.mealsSummary})</li>
            <li>Room configuration: {review?.room?.bed} · {review?.room?.size} {review?.room?.sizeUnit}</li>
            {(review?.room?.inclusions ?? []).map((inc) => (
              <li key={inc.id}>
                <strong>{inc.name}</strong> ({inc.category})
                {inc.price > 0 ? ` · ${formatCurrency(inc.price)}` : ' · Included'}
              </li>
            ))}
          </ul>
        </PortalModal>
      )}

      {activeModal === 'rules' && (
        <PortalModal title="All Property Rules & Policies" onClose={() => setActiveModal(null)}>
          <ul className="rb-modal-list">
            {[...(review?.importantInfo?.coupleBachelorRules ?? []), ...(review?.importantInfo?.generalPolicies ?? [])].map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </PortalModal>
      )}

      {activeModal === 'welcome' && review?.welcomeOffer && (
        <PortalModal title={`Welcome Offer · ${review.welcomeOffer.code}`} onClose={() => setActiveModal(null)}>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>{review.welcomeOffer.terms}</p>
        </PortalModal>
      )}

      {activeModal === 'rewards' && review?.rewards && (
        <PortalModal title={review.rewards.programName} onClose={() => setActiveModal(null)}>
          <ul className="rb-modal-list">
            <li>Current balance: <strong>{review.rewards.balancePoints.toLocaleString('en-IN')} points</strong></li>
            <li>Conversion rate: <strong>1 Point = ₹{review.rewards.pointValueInr}</strong></li>
            <li>You earn <strong>+{review.rewards.earnPoints.toLocaleString('en-IN')} points</strong> on this booking.</li>
            <li>Points are automatically updated in your TriponX Rewards wallet when you confirm your booking.</li>
          </ul>
        </PortalModal>
      )}

      {activeModal === 'breakup' && review?.price && (
        <PortalModal title="Detailed Price Breakup" onClose={() => setActiveModal(null)}>
          <div className="rb-price-rows">
            <div className="rb-price-row">
              <span>
                Room tariff ({formatDate(search.checkIn, 'short')} – {formatDate(search.checkOut, 'short')} · {review.stay.nights}N × {search.rooms}R)
              </span>
              <strong>{formatCurrency(review.price.roomTotal)}</strong>
            </div>
            {(review.price.breakfastTotal ?? 0) > 0 && (
              <div className="rb-price-row">
                <span>Daily Breakfast Upgrade</span>
                <strong>+{formatCurrency(review.price.breakfastTotal)}</strong>
              </div>
            )}
            {(review.price.lunchTotal ?? 0) > 0 && (
              <div className="rb-price-row">
                <span>Daily Lunch Upgrade</span>
                <strong>+{formatCurrency(review.price.lunchTotal)}</strong>
              </div>
            )}
            {(review.price.dinnerTotal ?? 0) > 0 && (
              <div className="rb-price-row">
                <span>Daily Dinner Upgrade</span>
                <strong>+{formatCurrency(review.price.dinnerTotal)}</strong>
              </div>
            )}
            {(review.price.extraBedTotal ?? 0) > 0 && (
              <div className="rb-price-row">
                <span>
                  Extra bed ({[
                    review.extraBeds?.adults?.selected ? `${review.extraBeds.adults.selected} adult` : '',
                    review.extraBeds?.children?.selected ? `${review.extraBeds.children.selected} child` : '',
                  ].filter(Boolean).join(' + ')} · {review.stay.nights}N)
                </span>
                <strong>+{formatCurrency(review.price.extraBedTotal)}</strong>
              </div>
            )}
            <div className="rb-price-row">
              <span>Taxes &amp; GST (12%)</span>
              <strong>+{formatCurrency(review.price.taxesAndFees)}</strong>
            </div>
            {(review.price.tripSecureTotal ?? 0) > 0 && (
              <div className="rb-price-row">
                <span>Trip Secure (18% GST included)</span>
                <strong>+{formatCurrency(review.price.tripSecureTotal)}</strong>
              </div>
            )}
            {(review.price.couponDiscount ?? 0) > 0 && (
              <div className="rb-price-row is-saving">
                <span>Coupon Discount ({review.price.couponCode})</span>
                <strong>−{formatCurrency(review.price.couponDiscount)}</strong>
              </div>
            )}
            {(review.price.rewardsDiscount ?? 0) > 0 && (
              <div className="rb-price-row is-saving">
                <span>TriponX Rewards Redeemed</span>
                <strong>−{formatCurrency(review.price.rewardsDiscount)}</strong>
              </div>
            )}
          </div>
          <div className="rb-price-total">
            <span>Total Payable</span>
            <span>{formatCurrency(review.price.total)}</span>
          </div>
        </PortalModal>
      )}
    </form>
  );
}
