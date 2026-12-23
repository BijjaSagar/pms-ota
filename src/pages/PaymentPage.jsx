// Payment — TriponX Luxe "Stay Pass" design (matching /hotels/:slug and /checkout):
//   left  -> numbered editorial sections: I Payment method · II Card & billing details · III Terms
//   right -> perforated Stay Pass ticket with hotel, dates (AM/PM), guest summary, price breakdown & Pay CTA
//   phone -> pinned bottom bar with total + Pay CTA; all card Luhn/expiry/CVC checks and booking API logic intact.
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, ChevronDown, CreditCard, Loader2, LockKeyhole, ShieldCheck, Users,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { EmptyBookingState } from '../components/booking/EmptyBookingState.jsx';
import { PriceBreakdown } from '../components/booking/PriceBreakdown.jsx';
import { computeCheckoutPrice } from '../components/checkout/useCheckoutPrice.js';
import { isPriceChanged, newIdempotencyKey, saveBooking } from '../lib/api/bookings.js';
import { useBooking } from '../lib/context/useBooking.js';
import { useResolvedStay } from '../lib/context/useResolvedStay.js';
import { useTrips } from '../lib/context/useTrips.js';
import { createBooking } from '../lib/utils/booking.js';
import { formatDate, shortPolicyTime } from '../lib/utils/date.js';
import { hotelReviewUrl } from '../lib/utils/hotelUrls.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { MEAL_LABELS } from '../lib/utils/ratePlans.js';
import {
  PINCODE_RE, cardDigits, detectCardBrand, formatCardNumber, formatExpiry, isValidCardNumber, isValidCvc, isValidExpiry,
  isValidPersonName,
} from '../lib/utils/validation.js';
import { revealFirstError } from '../lib/utils/revealError.js';
import { trackFormSubmit } from '../lib/analytics/monitoringTracker.js';
import '../styles/checkout-luxe.css';

const COUNTRIES = [
  'India', 'United States', 'United Kingdom', 'Canada', 'Australia', 'France', 'Germany', 'Italy', 'Spain',
  'Netherlands', 'Japan', 'Singapore', 'United Arab Emirates', 'Brazil', 'South Africa',
];

const fieldId = (key) => `lp-${key}`;

function Field({ k, label, hint, error, ok, children }) {
  return (
    <div className={`lc-field ${error ? 'is-bad' : ''} ${ok ? 'is-ok' : ''}`}>
      <label htmlFor={fieldId(k)}>{label}</label>
      <div className="lc-control">
        {children}
        {ok ? <Check className="lc-tick" size={16} aria-hidden="true" /> : null}
        {error ? <AlertCircle className="lc-warn" size={16} aria-hidden="true" /> : null}
      </div>
      {error ? <p className="lc-msg" id={`${fieldId(k)}-msg`} role="alert">{error}</p>
        : hint ? <p className="lc-hint" id={`${fieldId(k)}-msg`}>{hint}</p> : null}
    </div>
  );
}

function Section({ no, title, sub, status, children }) {
  return (
    <section className="lc-sec">
      <header className="lc-sec-head">
        <span className="lc-no" aria-hidden="true">{no}</span>
        <div>
          <h2>{title}</h2>
          {sub ? <p>{sub}</p> : null}
        </div>
        {status ? (
          <span className={`lc-status is-${status.tone}`}>
            {status.tone === 'ok' ? <Check size={12} aria-hidden="true" /> : null}
            {status.text}
          </span>
        ) : null}
      </header>
      <div className="lc-sec-body">{children}</div>
    </section>
  );
}

export default function PaymentPage() {
  const navigate = useNavigate();
  const { search, guest, checkout, setConfirmation } = useBooking();
  // Hotel + room looked up again in the catalogue (the stored ones are only a snapshot): see useResolvedStay.
  const { hotel: selectedHotel, room: selectedRoom, loading: stayLoading, unavailable, refresh: refreshCatalogue } = useResolvedStay();
  // One key per checkout attempt, reused when the same attempt is retried (network drop, double submit).
  const attemptKeyRef = useRef(null);
  const { addBooking } = useTrips();
  const [method, setMethod] = useState('card');
  const [processing, setProcessing] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [form, setForm] = useState({
    cardName: '', cardNumber: '', expiry: '', cvc: '',
    billingAddress: '', billingCity: '', billingPostalCode: '',
    billingCountry: guest.country || 'India',
  });

  if (unavailable) {
    return <EmptyBookingState title="This room is no longer available" description="The stay you picked can no longer be booked at this price. Choose a room again to see the current rates." />;
  }
  if (!selectedHotel || !selectedRoom) return <EmptyBookingState />;
  const reviewHref = hotelReviewUrl(selectedHotel, selectedRoom, search, { payMode: checkout.paymentMode || 'now' });
  if (!guest.firstName || !guest.email) return <Navigate to={reviewHref} replace />;

  const { price: computedPrice, bookingAddons } = computeCheckoutPrice({
    hotel: selectedHotel, room: selectedRoom, search, addonIds: checkout.addons,
    earlyCheckIn: checkout.earlyCheckIn, lateCheckOut: checkout.lateCheckOut, couponCode: checkout.couponCode,
  });
  const price = checkout.serverPrice ?? computedPrice;
  const brand = detectCardBrand(form.cardNumber);

  const setField = (key, value) => {
    setForm((c) => ({ ...c, [key]: value }));
    setErrors((c) => ({ ...c, [key]: undefined }));
  };

  const a11y = (k) => ({
    id: fieldId(k),
    'aria-invalid': Boolean(errors[k]),
    'aria-describedby': errors[k] ? `${fieldId(k)}-msg` : undefined,
  });

  const validate = () => {
    const next = {};
    if (method === 'card') {
      if (!form.cardName.trim()) next.cardName = 'Enter the name on the card.';
      else if (!isValidPersonName(form.cardName)) next.cardName = "Use letters, spaces, . ' or - only.";
      if (!isValidCardNumber(form.cardNumber)) next.cardNumber = 'Enter a valid card number.';
      if (!isValidExpiry(form.expiry)) next.expiry = 'Enter a valid future expiry date.';
      if (!isValidCvc(form.cvc)) next.cvc = 'Enter the 3 or 4 digit security code.';
      if (!form.billingAddress.trim()) next.billingAddress = 'Enter your billing address.';
      if (!form.billingCity.trim()) next.billingCity = 'Enter your billing city.';
      if (!form.billingPostalCode.trim()) next.billingPostalCode = 'Enter your postal code.';
      else if (form.billingCountry === 'India' ? !PINCODE_RE.test(form.billingPostalCode.trim()) : !/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(form.billingPostalCode.trim())) {
        next.billingPostalCode = form.billingCountry === 'India' ? 'Enter a valid 6-digit PIN code.' : 'Enter a valid postal code.';
      }
      if (!form.billingCountry) next.billingCountry = 'Choose a billing country.';
    }
    if (!acceptedTerms) next.terms = 'Please accept the booking terms to continue.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      // Count only: card number, CVC, name and billing address are never sent.
      trackFormSubmit({
        formName: 'PAYMENT', moduleName: 'PAYMENT', success: false, errorCount: Object.keys(next).length,
        reason: 'VALIDATION', recordType: 'PROPERTY', recordId: selectedHotel?.id,
      });
      revealFirstError(document, { focus: '[aria-invalid="true"]' });
    }
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (processing || stayLoading || !validate()) return;
    setProcessing(true);
    setSubmitError('');
    const local = createBooking({
      hotel: selectedHotel, room: selectedRoom, search, guest, price,
      paymentLast4: cardDigits(form.cardNumber).slice(-4),
      addons: bookingAddons, earlyCheckIn: checkout.earlyCheckIn, lateCheckOut: checkout.lateCheckOut,
      addBreakfast: checkout.addBreakfast, tripSecure: checkout.tripSecure,
      redeemRewards: checkout.redeemRewards, termsAccepted: checkout.termsAccepted,
      couponCode: price.couponCode ?? checkout.couponCode ?? '', paymentMode: 'now',
    });
    // No payment gateway yet: the server saves the booking as "pending payment" until one confirms it.
    try {
      attemptKeyRef.current ??= newIdempotencyKey();
      const booking = await saveBooking(local, { idempotencyKey: attemptKeyRef.current });
      attemptKeyRef.current = null;
      trackFormSubmit({ formName: 'PAYMENT', moduleName: 'PAYMENT', success: true, recordType: 'BOOKING', recordId: booking.reference });
      setConfirmation(booking);
      addBooking(booking);
      navigate(`/confirmation/${booking.reference}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (problem) {
      trackFormSubmit({
        formName: 'PAYMENT', moduleName: 'PAYMENT', success: false,
        reason: `API_${problem?.status ?? 'ERROR'}`, recordType: 'PROPERTY', recordId: selectedHotel?.id,
      });
      if (problem?.status === 409) {
        // The server priced the stay differently (or the room sold out): reload the rates so the total on
        // screen is the current one, and start a new attempt when the guest confirms again.
        attemptKeyRef.current = null;
        refreshCatalogue();
        setSubmitError(isPriceChanged(problem)
          ? 'The price of this stay has changed. We have updated the total — please check it and pay again.'
          : problem.message);
      } else {
        setSubmitError(problem.message);
      }
    } finally {
      setProcessing(false);
    }
  };

  const cardKeys = ['cardName', 'cardNumber', 'expiry', 'cvc', 'billingAddress', 'billingCity', 'billingPostalCode', 'billingCountry'];
  const cardFilled = cardKeys.filter((k) => String(form[k] ?? '').trim()).length;
  const cardErrCount = cardKeys.filter((k) => errors[k]).length;
  const cardStatus = cardErrCount > 0
    ? { tone: 'bad', text: `${cardErrCount} to fix` }
    : cardFilled === cardKeys.length && isValidCardNumber(form.cardNumber) && isValidExpiry(form.expiry) && isValidCvc(form.cvc)
      ? { tone: 'ok', text: 'Ready' }
      : { tone: 'todo', text: `${cardKeys.length - cardFilled} to fill` };

  const payLabel = processing ? 'Processing…' : `Pay ${formatCurrency(price.total)}`;

  return (
    <form className="lc" onSubmit={handleSubmit} noValidate>
      <div className="lc-top">
        <Link to={reviewHref} className="lc-back"><ArrowLeft size={16} aria-hidden="true" />Back to your details</Link>
      </div>

      <header className="lc-head">
        <p className="lc-eyebrow">Step 3 of 3 · Secure payment</p>
        <h1>Complete your <em>booking</em></h1>
        <ol className="lc-track" aria-label="Booking steps">
          <li className="is-done"><Check size={12} aria-hidden="true" />Room</li>
          <li className="is-done"><Check size={12} aria-hidden="true" />Details</li>
          <li className="is-on" aria-current="step">Payment</li>
        </ol>
      </header>

      <div className="lc-layout">
        <div className="lc-main">
          <Section
            no="I"
            title="Payment method"
            sub="Encrypted and protected. This is a demo — no card is charged."
            status={{ tone: 'ok', text: 'Card' }}
          >
            <div className="lc-pay lc-pay-single" role="radiogroup" aria-label="Payment method">
              <button
                type="button"
                role="radio"
                aria-checked={method === 'card'}
                className={method === 'card' ? 'is-on' : ''}
                onClick={() => { setMethod('card'); setErrors({}); }}
              >
                <span className="lc-pay-tag">{brand !== 'Card' ? brand : 'Visa · Mastercard · RuPay'}</span>
                <CreditCard size={22} aria-hidden="true" />
                <strong>Credit or debit card</strong>
                <small>Instant booking hold. Demo environment — no real payment is processed.</small>
                <span className="lc-radio" aria-hidden="true">{method === 'card' ? <Check size={12} /> : null}</span>
              </button>
            </div>
          </Section>

          {method === 'card' ? (
            <Section
              no="II"
              title="Card & billing details"
              sub="Use the demo card 4242 4242 4242 4242 with any future expiry and 3-digit CVC."
              status={cardStatus}
            >
              <div className="lc-grid">
                <Field
                  k="cardName"
                  label="Name on card"
                  error={errors.cardName}
                  ok={Boolean(form.cardName.trim() && isValidPersonName(form.cardName) && !errors.cardName)}
                >
                  <input
                    {...a11y('cardName')}
                    value={form.cardName}
                    onChange={(e) => setField('cardName', e.target.value)}
                    autoComplete="cc-name"
                    placeholder="As printed on the card"
                    maxLength={60}
                  />
                </Field>

                <Field
                  k="cardNumber"
                  label="Card number"
                  error={errors.cardNumber}
                  ok={Boolean(isValidCardNumber(form.cardNumber) && !errors.cardNumber)}
                  hint={brand === 'Card' ? 'We accept Visa, Mastercard, Amex and RuPay.' : `${brand} detected`}
                >
                  <input
                    {...a11y('cardNumber')}
                    className="is-mono"
                    value={form.cardNumber}
                    onChange={(e) => setField('cardNumber', formatCardNumber(e.target.value))}
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="1234 5678 9012 3456"
                  />
                </Field>

                <div className="lc-grid lc-grid-2">
                  <Field
                    k="expiry"
                    label="Expiry date"
                    error={errors.expiry}
                    ok={Boolean(isValidExpiry(form.expiry) && !errors.expiry)}
                  >
                    <input
                      {...a11y('expiry')}
                      className="is-mono"
                      value={form.expiry}
                      onChange={(e) => setField('expiry', formatExpiry(e.target.value))}
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      placeholder="MM/YY"
                      maxLength={5}
                    />
                  </Field>

                  <Field
                    k="cvc"
                    label="Security code (CVC)"
                    error={errors.cvc}
                    ok={Boolean(isValidCvc(form.cvc) && !errors.cvc)}
                    hint="3 digits, or 4 on Amex."
                  >
                    <input
                      {...a11y('cvc')}
                      className="is-mono"
                      value={form.cvc}
                      onChange={(e) => setField('cvc', e.target.value.replace(/\D/g, '').slice(0, 4))}
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      placeholder="123"
                      maxLength={4}
                    />
                  </Field>
                </div>
              </div>

              <p className="lc-label">Billing address</p>
              <div className="lc-grid">
                <Field
                  k="billingAddress"
                  label="Street address"
                  error={errors.billingAddress}
                  ok={Boolean(form.billingAddress.trim() && !errors.billingAddress)}
                >
                  <input
                    {...a11y('billingAddress')}
                    value={form.billingAddress}
                    onChange={(e) => setField('billingAddress', e.target.value)}
                    autoComplete="billing address-line1"
                    placeholder="House, street, area"
                    maxLength={200}
                  />
                </Field>

                <div className="lc-grid lc-grid-2">
                  <Field
                    k="billingCity"
                    label="City"
                    error={errors.billingCity}
                    ok={Boolean(form.billingCity.trim() && !errors.billingCity)}
                  >
                    <input
                      {...a11y('billingCity')}
                      value={form.billingCity}
                      onChange={(e) => setField('billingCity', e.target.value)}
                      autoComplete="billing address-level2"
                      placeholder="City"
                      maxLength={80}
                    />
                  </Field>

                  <Field
                    k="billingPostalCode"
                    label={form.billingCountry === 'India' ? 'PIN code' : 'Postal code'}
                    error={errors.billingPostalCode}
                    ok={Boolean(form.billingPostalCode.trim() && !errors.billingPostalCode && (
                      form.billingCountry === 'India'
                        ? PINCODE_RE.test(form.billingPostalCode.trim())
                        : /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(form.billingPostalCode.trim())
                    ))}
                  >
                    <input
                      {...a11y('billingPostalCode')}
                      className="is-mono"
                      value={form.billingPostalCode}
                      onChange={(e) => setField('billingPostalCode', form.billingCountry === 'India'
                        ? e.target.value.replace(/\D/g, '').slice(0, 6)
                        : e.target.value.slice(0, 10))}
                      autoComplete="billing postal-code"
                      placeholder={form.billingCountry === 'India' ? '413001' : 'PIN / ZIP'}
                      inputMode={form.billingCountry === 'India' ? 'numeric' : undefined}
                      maxLength={form.billingCountry === 'India' ? 6 : 10}
                    />
                  </Field>
                </div>

                <Field k="billingCountry" label="Country" error={errors.billingCountry}>
                  <select
                    {...a11y('billingCountry')}
                    value={form.billingCountry}
                    onChange={(e) => setField('billingCountry', e.target.value)}
                  >
                    {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <ChevronDown size={16} className="lc-caret" aria-hidden="true" />
                </Field>
              </div>
            </Section>
          ) : null}

          <Section
            no="III"
            title="Confirmation & terms"
            status={acceptedTerms ? { tone: 'ok', text: 'Accepted' } : errors.terms ? { tone: 'bad', text: 'Required' } : { tone: 'todo', text: 'Review' }}
          >
            <label className={`lc-terms-box ${acceptedTerms ? 'is-on' : ''} ${errors.terms ? 'is-bad' : ''}`}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                aria-invalid={Boolean(errors.terms)}
                onChange={(e) => { setAcceptedTerms(e.target.checked); setErrors((c) => ({ ...c, terms: undefined })); }}
              />
              <span>
                I agree to the <Link to="/#help-support" className="lc-inline-link">booking terms</Link> and {selectedHotel.name}&apos;s cancellation policy. I understand this is a demo and no payment will be taken.
              </span>
            </label>
            {errors.terms ? <p className="lc-msg" role="alert">{errors.terms}</p> : null}
            <p className="lc-secure">
              <ShieldCheck size={15} aria-hidden="true" />
              256-bit encryption · PCI-compliant demo · no card details are stored.
            </p>
          </Section>
        </div>

        <aside className="lc-side" aria-label="Your stay pass" id="lc-pass">
          <div className="lc-pass">
            <div className="lc-pass-photo">
              <img src={selectedRoom.image || selectedHotel.images[0]} alt="" loading="lazy" />
              <span>Stay pass</span>
            </div>
            <div className="lc-pass-body">
              <h2>{selectedHotel.name}</h2>
              <p className="lc-pass-room">{selectedRoom.name} · {selectedRoom.ratePlanName ?? MEAL_LABELS[selectedRoom.ratePlan ?? 'EP']}</p>
              <div className="lc-dates">
                <div>
                  <small>Check-in</small>
                  <b>{formatDate(search.checkIn, 'short')}</b>
                  <em>{shortPolicyTime(selectedHotel.policies.checkIn)}</em>
                </div>
                <span className="lc-nights">
                  {price.nights} {price.nights === 1 ? 'night' : 'nights'}
                  <ArrowRight size={14} aria-hidden="true" />
                </span>
                <div>
                  <small>Check-out</small>
                  <b>{formatDate(search.checkOut, 'short')}</b>
                  <em>{shortPolicyTime(selectedHotel.policies.checkOut)}</em>
                </div>
              </div>
              <p className="lc-pass-who">
                <Users size={14} aria-hidden="true" />
                {search.adults} {search.adults === 1 ? 'adult' : 'adults'}
                {search.kids ? ` · ${search.kids} ${search.kids === 1 ? 'child' : 'children'}` : ''} · {search.rooms} {search.rooms === 1 ? 'room' : 'rooms'}
              </p>
              <p className="lc-pass-guest">
                <strong>{guest.title} {guest.firstName} {guest.lastName}</strong>
                <span>{guest.email}</span>
              </p>
            </div>
            <div className="lc-tear" aria-hidden="true" />
            <div className="lc-pass-body">
              <PriceBreakdown
                price={price}
                addons={bookingAddons}
                totalLabel="Due today"
                totalNote="Demo payment · no card will be charged."
              />
              {submitError ? <p className="lc-msg lc-submit-err" role="alert">{submitError}</p> : null}
              <button
                type="submit"
                className="lc-cta"
                disabled={processing || stayLoading}
                data-track-action="SUBMIT_PAYMENT"
                data-track-module="PAYMENT"
                data-track-label="Pay now"
                data-track-record-type="PROPERTY"
                data-track-record-id={selectedHotel.id}
              >
                {processing ? <Loader2 size={17} className="lc-spin" aria-hidden="true" /> : <LockKeyhole size={16} aria-hidden="true" />}
                <span>{payLabel}</span>
              </button>
              <p className="lc-fine">256-bit encryption · Instant booking reference on confirmation.</p>
              <Link to={reviewHref} className="lc-change">Edit guest details</Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Pinned phone/tablet total + Pay CTA */}
      <div className="lc-bar">
        <button
          type="button"
          className="lc-bar-sum"
          onClick={() => document.getElementById('lc-pass')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          <small>Due today · {price.nights} {price.nights === 1 ? 'night' : 'nights'}</small>
          <b>{formatCurrency(price.total)}</b>
          <em>View stay pass</em>
        </button>
        <button type="submit" className="lc-cta" disabled={processing || stayLoading}>
          {processing ? <Loader2 size={16} className="lc-spin" aria-hidden="true" /> : <LockKeyhole size={15} aria-hidden="true" />}
          <span>{processing ? 'Processing…' : 'Pay now'}</span>
        </button>
      </div>

      {processing ? (
        <div className="modal-backdrop" role="status" aria-live="polite">
          <div className="modal lc-proc-modal">
            <Loader2 size={32} className="lc-spin lc-proc-icon" aria-hidden="true" />
            <h3>Confirming your stay</h3>
            <p>We&apos;re securing your room at {selectedHotel.name}. This will only take a moment.</p>
          </div>
        </div>
      ) : null}
    </form>
  );
}
