// Checkout — TriponX's one-page "Almost there" flow, running pms-ota's checkout logic
// (guest validation, add-ons, early/late check, coupons, pay now vs pay later, booking creation).
import { Check, LockKeyhole, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stepper } from '../components/Layout.jsx';
import { EmptyBookingState } from '../components/booking/EmptyBookingState.jsx';
import { StaySideCard } from '../components/booking/StaySideCard.jsx';
import { ExtrasCard } from '../components/checkout/ExtrasCard.jsx';
import { GuestCard } from '../components/checkout/GuestCard.jsx';
import { PolicyCard } from '../components/checkout/PolicyCard.jsx';
import { computeCheckoutPrice } from '../components/checkout/useCheckoutPrice.js';
import { isPriceChanged, newIdempotencyKey, saveBooking } from '../lib/api/bookings.js';
import { useBooking } from '../lib/context/useBooking.js';
import { useResolvedStay } from '../lib/context/useResolvedStay.js';
import { useTrips } from '../lib/context/useTrips.js';
import { findCoupon } from '../lib/data/offers.js';
import { createBooking } from '../lib/utils/booking.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { sanitizeMobileInput } from '../lib/utils/validation.js';
import { validateCheckout } from '../lib/utils/checkoutValidation.js';
import { LuxeCheckout } from '../components/checkout/LuxeCheckout.jsx';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import { revealFirstError } from '../lib/utils/revealError.js';
import '../styles/checkout.css';

const STEPS = ['Room', 'Details', 'Payment', 'Confirmed'];

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { search, guest, checkout, updateGuest, updateCheckout, setConfirmation } = useBooking();
  // Hotel + room looked up again in the catalogue (the stored ones are only a snapshot): see useResolvedStay.
  const { hotel: selectedHotel, room: selectedRoom, loading: stayLoading, unavailable, refresh: refreshCatalogue } = useResolvedStay();
  // One key per checkout attempt, reused when the same attempt is retried (network drop, double submit).
  const attemptKeyRef = useRef(null);

  // Older sessions may hold "+91 98765 43210": keep only the 10 digits the form accepts.
  const [form, setForm] = useState(() => ({ ...guest, phone: sanitizeMobileInput(guest.phone) }));
  const [errors, setErrors] = useState({});
  const [addonIds, setAddonIds] = useState(checkout.addons);
  const [earlyCheckIn, setEarlyCheckIn] = useState(checkout.earlyCheckIn);
  const [lateCheckOut, setLateCheckOut] = useState(checkout.lateCheckOut);
  const [paymentMode, setPaymentMode] = useState(checkout.paymentMode);
  const [couponInput, setCouponInput] = useState(checkout.couponCode);
  const [appliedCouponCode, setAppliedCouponCode] = useState(checkout.couponCode);
  const [couponError, setCouponError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const { addBooking } = useTrips();
  const [design, setDesign] = useDesign();
  const [wantsGst, setWantsGst] = useState(Boolean(guest.gstNumber || guest.gstBusinessName));
  const [submitted, setSubmitted] = useState(false);

  if (unavailable) {
    return <EmptyBookingState title="This room is no longer available" description="The stay you picked can no longer be booked at this price. Choose a room again to see the current rates." />;
  }
  if (!selectedHotel || !selectedRoom) return <EmptyBookingState />;

  const { nights, guests, price, bookingAddons, spendForCoupon, foundCoupon } = computeCheckoutPrice({
    hotel: selectedHotel, room: selectedRoom, search, addonIds, earlyCheckIn, lateCheckOut, couponCode: appliedCouponCode,
  });

  const setField = (key, value) => {
    setForm((c) => ({ ...c, [key]: value }));
    setErrors((c) => ({ ...c, [key]: undefined }));
  };
  const updateAdditionalGuest = (id, patch) => {
    setForm((c) => ({ ...c, additionalGuests: c.additionalGuests.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
    setErrors((c) => ({ ...c, additionalGuests: undefined }));
  };
  const addGuest = () => setForm((c) => ({
    ...c,
    additionalGuests: [...c.additionalGuests, {
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `guest-${Date.now()}`,
      title: 'Mr', firstName: '', lastName: '',
    }],
  }));
  const removeGuest = (id) => setForm((c) => ({ ...c, additionalGuests: c.additionalGuests.filter((g) => g.id !== id) }));
  const toggleAddon = (id) => setAddonIds((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const applyCoupon = () => {
    const coupon = findCoupon(couponInput);
    if (!coupon) { setCouponError('That coupon code is not valid.'); return; }
    if (coupon.minSpend && spendForCoupon < coupon.minSpend) {
      setCouponError(`This code needs a minimum spend of ${formatCurrency(coupon.minSpend)}.`);
      return;
    }
    setCouponError('');
    setCouponInput(coupon.code);
    setAppliedCouponCode(coupon.code);
  };
  const removeCoupon = () => { setAppliedCouponCode(''); setCouponInput(''); setCouponError(''); };

  const validate = () => {
    // Same rules on both designs (lib/utils/checkoutValidation.js); Luxe also requires GST fields once ticked.
    const next = validateCheckout({ ...form, wantsGst: design === 'luxe' && wantsGst });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (saving || stayLoading) return;
    setSubmitError('');
    setSubmitted(true);
    if (!validate()) {
      if (design === 'luxe') {
        // The problem list at the top of the form names every field; take the guest there.
        requestAnimationFrame(() => {
          const panel = document.getElementById('lc-problems');
          panel?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          panel?.focus({ preventScroll: true });
        });
      } else {
        revealFirstError(document, { focus: '[aria-invalid="true"]' });
      }
      return;
    }
    updateGuest(form);
    updateCheckout({ addons: addonIds, earlyCheckIn, lateCheckOut, couponCode: appliedCouponCode, paymentMode });

    if (paymentMode === 'now') {
      navigate('/payment');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const local = createBooking({
      hotel: selectedHotel, room: selectedRoom, search, guest: form, price,
      paymentLast4: 'Pay at property', addons: bookingAddons, earlyCheckIn, lateCheckOut,
      couponCode: price.couponCode ?? '', paymentMode: 'later',
    });
    // Saved by the server (priced, availability checked); its reference replaces the local one.
    setSaving(true);
    try {
      attemptKeyRef.current ??= newIdempotencyKey();
      const booking = await saveBooking(local, { idempotencyKey: attemptKeyRef.current });
      attemptKeyRef.current = null;
      setConfirmation(booking);
      addBooking(booking);
      navigate(`/confirmation/${booking.reference}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (problem) {
      if (problem?.status === 409) {
        // The server priced the stay differently (or the room sold out): reload the rates so the total on
        // screen is the current one, and start a new attempt when the guest confirms again.
        attemptKeyRef.current = null;
        refreshCatalogue();
        setSubmitError(isPriceChanged(problem)
          ? 'The price of this stay has changed. We have updated the total — please check it and confirm again.'
          : problem.message);
      } else {
        setSubmitError(problem.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const payOptions = [
    { mode: 'now', title: 'Pay now', sub: 'Card or PayPal on the next, secure step. Instant confirmation.', tag: 'Most popular' },
    { mode: 'later', title: 'Pay at the property', sub: 'Confirm now and settle the full amount when you arrive.', tag: 'Nothing today' },
  ];
  const isNow = paymentMode === 'now';
  const designSwitch = <DesignSwitch value={design} onChange={setDesign} />;

  if (design === 'luxe') {
    return (
      <LuxeCheckout hotel={selectedHotel} room={selectedRoom} search={search} form={form} errors={errors} setErrors={setErrors}
        setField={setField} addGuest={addGuest} removeGuest={removeGuest} updateAdditionalGuest={updateAdditionalGuest}
        wantsGst={wantsGst} setWantsGst={setWantsGst} addonIds={addonIds} toggleAddon={toggleAddon}
        earlyCheckIn={earlyCheckIn} setEarlyCheckIn={setEarlyCheckIn} lateCheckOut={lateCheckOut} setLateCheckOut={setLateCheckOut}
        paymentMode={paymentMode} setPaymentMode={setPaymentMode} couponInput={couponInput} setCouponInput={setCouponInput}
        couponError={couponError} setCouponError={setCouponError} applyCoupon={applyCoupon} removeCoupon={removeCoupon}
        price={price} bookingAddons={bookingAddons} foundCoupon={foundCoupon} nights={nights} guests={guests}
        saving={saving} stayLoading={stayLoading} submitError={submitError} submitted={submitted} onSubmit={submit}
        designSwitch={designSwitch} />
    );
  }

  return (
    <form className="container-narrow checkout-layout co-checkout" onSubmit={submit} noValidate>
      <div className="checkout-main">
        <div className="co-intro">
          <div className="co-design-row">{designSwitch}</div>
          <Stepper steps={STEPS} current={1} />
          <h1 className="h1-lg">Almost there</h1>
          <p className="section-sub">One page, two minutes. We only ask what {selectedHotel.name} needs.</p>
        </div>

        <GuestCard form={form} errors={errors} onChange={setField} onAddGuest={addGuest} onRemoveGuest={removeGuest}
          onChangeGuest={updateAdditionalGuest} maxGuests={selectedRoom.maxGuests} />

        <ExtrasCard addonIds={addonIds} onToggleAddon={toggleAddon} earlyCheckIn={earlyCheckIn} lateCheckOut={lateCheckOut}
          onEarly={setEarlyCheckIn} onLate={setLateCheckOut} nights={nights} guests={guests}
          arrivalTime={form.arrivalTime} specialRequests={form.specialRequests} onChange={setField} />

        <PolicyCard hotel={selectedHotel} room={selectedRoom} checkIn={search.checkIn} />

        <section className="card card-lg">
          <h2 className="h-card-lg">How would you like to pay?</h2>
          <div role="radiogroup" aria-label="Payment option" className="col-gap-10">
            {payOptions.map((p) => (
              <button type="button" role="radio" aria-checked={paymentMode === p.mode} key={p.mode}
                className={`pay-option ${paymentMode === p.mode ? 'is-active' : ''}`} onClick={() => setPaymentMode(p.mode)}>
                <span className="radio-dot" />
                <span className="grow">
                  <span className="pay-title">{p.title}</span>
                  <span className="pay-sub">{p.sub}</span>
                </span>
                <span className="pay-tag">{p.tag}</span>
              </button>
            ))}
          </div>
        </section>

        <p className="co-fine co-inline co-center-sm"><LockKeyhole size={14} className="co-ok" aria-hidden="true" />Your details are encrypted and only shared with the property.</p>
      </div>

      <aside aria-label="Booking summary" className="booking-col">
        <StaySideCard hotel={selectedHotel} room={selectedRoom} search={search} price={price} addons={bookingAddons}
          totalLabel="Total" totalNote={isNow ? 'Paid on the next step. Nothing charged yet.' : 'Nothing charged today. Pay the hotel on arrival.'}>
          <div className="co-promo-wrap">
            {price.couponCode ? (
              <div className="co-coupon-applied">
                <span className="co-inline"><Check size={14} aria-hidden="true" /><strong>{price.couponCode}</strong>
                  {foundCoupon?.label && <span className="co-coupon-label">· {foundCoupon.label}</span>}</span>
                <button type="button" className="co-remove" onClick={removeCoupon}><X size={14} aria-hidden="true" />Remove</button>
              </div>
            ) : (
              <>
                <div className="promo row-gap-8">
                  <label className="sr-only" htmlFor="promo">Promo code</label>
                  <input id="promo" value={couponInput} placeholder="Promo code · try STAY10" autoComplete="off" aria-invalid={Boolean(couponError)}
                    onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (couponInput.trim()) applyCoupon(); } }} />
                  <button type="button" className="btn btn-outline-dark btn-sm" onClick={applyCoupon} disabled={!couponInput.trim()}>Apply</button>
                </div>
                {couponError && <p className="field-error" role="alert">{couponError}</p>}
              </>
            )}
            {price.couponDiscount > 0 && <p className="co-saving">You save {formatCurrency(price.couponDiscount)} with {price.couponCode}</p>}
          </div>
          {submitError && <p className="field-error mb-10" role="alert">{submitError}</p>}
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={saving || stayLoading} aria-busy={saving}>
            {saving ? 'Confirming…' : isNow ? `Continue to payment · ${formatCurrency(price.total)}` : 'Confirm booking · pay at hotel'}
          </button>
          <p className="muted-xs center-text mt-14">
            {selectedRoom.refundable ? 'Free cancellation on this rate.' : 'Non-refundable rate.'} By continuing you agree to the hotel's house rules and TriponX's terms.
          </p>
          <Link to={`/hotels/${selectedHotel.slug}`} className="co-back co-back-center">Change room</Link>
        </StaySideCard>
      </aside>
    </form>
  );
}
