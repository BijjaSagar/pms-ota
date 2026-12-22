// Checkout / "Review your Booking" — two-column dynamic review page powered by
// POST /api/v1/checkout/review (supports both Classic and Luxe themes).
import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyBookingState } from '../components/booking/EmptyBookingState.jsx';
import { ReviewBookingView } from '../components/checkout/ReviewBookingView.jsx';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import { isPriceChanged, newIdempotencyKey, saveBooking } from '../lib/api/bookings.js';
import { useBooking } from '../lib/context/useBooking.js';
import { useResolvedStay } from '../lib/context/useResolvedStay.js';
import { useTrips } from '../lib/context/useTrips.js';
import { createBooking } from '../lib/utils/booking.js';
import { sanitizeMobileInput } from '../lib/utils/validation.js';
import { validateCheckout } from '../lib/utils/checkoutValidation.js';
import { revealFirstError } from '../lib/utils/revealError.js';
import '../styles/checkout.css';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { search, guest, checkout, updateGuest, updateCheckout, setConfirmation } = useBooking();
  const { hotel: selectedHotel, room: selectedRoom, loading: stayLoading, unavailable, refresh: refreshCatalogue } = useResolvedStay();
  const attemptKeyRef = useRef(null);
  const { addBooking } = useTrips();
  const [design, setDesign] = useDesign();

  const [form, setForm] = useState(() => ({ ...guest, phone: sanitizeMobileInput(guest.phone) }));
  const [errors, setErrors] = useState({});
  const [wantsGst, setWantsGst] = useState(Boolean(guest.gstNumber || guest.gstBusinessName));
  const [paymentMode, setPaymentMode] = useState(checkout.paymentMode || 'now');
  const [addBreakfast, setAddBreakfast] = useState(Boolean(checkout.addBreakfast));
  const [tripSecure, setTripSecure] = useState(Boolean(checkout.tripSecure));
  const [redeemRewards, setRedeemRewards] = useState(Boolean(checkout.redeemRewards));
  const [termsAccepted, setTermsAccepted] = useState(Boolean(checkout.termsAccepted));
  const [couponCode, setCouponCode] = useState(checkout.couponCode || '');
  const [skipAutoCoupon, setSkipAutoCoupon] = useState(false);
  const [reviewData, setReviewData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleReviewLoaded = useCallback((data) => {
    setReviewData(data);
  }, []);

  if (unavailable) {
    return (
      <EmptyBookingState
        title="This room is no longer available"
        description="The stay you picked can no longer be booked at this price. Choose a room again to see the current rates."
      />
    );
  }
  if (!selectedHotel || !selectedRoom) return <EmptyBookingState />;

  const setField = (key, value) => {
    setForm((c) => ({ ...c, [key]: value }));
    setErrors((c) => ({ ...c, [key]: undefined }));
  };
  const updateAdditionalGuest = (id, patch) => {
    setForm((c) => ({
      ...c,
      additionalGuests: c.additionalGuests.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
    setErrors((c) => ({ ...c, additionalGuests: undefined }));
  };
  const addGuest = () => setForm((c) => ({
    ...c,
    additionalGuests: [
      ...c.additionalGuests,
      {
        id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `guest-${Date.now()}`,
        title: 'Mr',
        firstName: '',
        lastName: '',
      },
    ],
  }));
  const removeGuest = (id) => setForm((c) => ({
    ...c,
    additionalGuests: c.additionalGuests.filter((g) => g.id !== id),
  }));

  const handleSelectCoupon = (code) => {
    setSkipAutoCoupon(false);
    setCouponCode(code);
  };
  const handleClearCoupon = () => {
    setCouponCode('');
    setSkipAutoCoupon(true);
  };

  const validate = () => {
    const next = validateCheckout({ ...form, wantsGst });
    if (!termsAccepted) {
      next.terms = 'Please agree to the User Agreement, Terms of Service, and Cancellation Policies to continue.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (saving || stayLoading) return;
    setSubmitError('');
    if (!validate()) {
      revealFirstError(document, { focus: '[aria-invalid="true"]' });
      return;
    }

    const activePrice = reviewData?.price ?? null;
    const effectiveCoupon = activePrice?.couponCode ?? couponCode ?? '';
    const effectiveRedeemed = reviewData?.rewards?.redeemedPoints ?? 0;

    updateGuest(form);
    updateCheckout({
      addons: checkout.addons ?? [],
      earlyCheckIn: Boolean(checkout.earlyCheckIn),
      lateCheckOut: Boolean(checkout.lateCheckOut),
      addBreakfast,
      tripSecure,
      redeemRewards: effectiveRedeemed,
      termsAccepted,
      couponCode: effectiveCoupon,
      paymentMode,
      serverPrice: activePrice,
    });

    const local = createBooking({
      hotel: selectedHotel,
      room: selectedRoom,
      search,
      guest: form,
      price: activePrice ?? { total: 0, nights: 1 },
      paymentLast4: paymentMode === 'now' ? undefined : 'Pay at property',
      addons: activePrice?.addons ?? [],
      earlyCheckIn: Boolean(checkout.earlyCheckIn),
      lateCheckOut: Boolean(checkout.lateCheckOut),
      addBreakfast,
      tripSecure,
      redeemRewards: effectiveRedeemed,
      termsAccepted,
      couponCode: effectiveCoupon,
      paymentMode: paymentMode === 'now' ? 'now' : 'later',
    });

    setSaving(true);
    try {
      attemptKeyRef.current ??= newIdempotencyKey();
      const booking = await saveBooking(local, { idempotencyKey: attemptKeyRef.current });
      attemptKeyRef.current = null;
      setConfirmation(booking);
      addBooking(booking);
      if (paymentMode === 'now') {
        navigate(`/payment/${encodeURIComponent(booking.reference)}`);
      } else {
        navigate(`/confirmation/${encodeURIComponent(booking.reference)}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (problem) {
      if (problem?.status === 409) {
        attemptKeyRef.current = null;
        refreshCatalogue();
        setSubmitError(
          isPriceChanged(problem)
            ? 'The price of this stay has changed. We have updated the total — please check it and confirm again.'
            : problem.message,
        );
      } else {
        setSubmitError(problem?.message || 'Unable to complete booking right now.');
      }
    } finally {
      setSaving(false);
    }
  };

  const designSwitch = <DesignSwitch value={design} onChange={setDesign} />;

  return (
    <ReviewBookingView
      design={design}
      designSwitch={designSwitch}
      hotel={selectedHotel}
      room={selectedRoom}
      search={search}
      form={form}
      errors={errors}
      setField={setField}
      addGuest={addGuest}
      removeGuest={removeGuest}
      updateAdditionalGuest={updateAdditionalGuest}
      wantsGst={wantsGst}
      setWantsGst={setWantsGst}
      paymentMode={paymentMode}
      setPaymentMode={setPaymentMode}
      addBreakfast={addBreakfast}
      setAddBreakfast={setAddBreakfast}
      tripSecure={tripSecure}
      setTripSecure={setTripSecure}
      redeemRewards={redeemRewards}
      setRedeemRewards={setRedeemRewards}
      termsAccepted={termsAccepted}
      setTermsAccepted={(checked) => {
        setTermsAccepted(checked);
        if (checked) setErrors((c) => ({ ...c, terms: undefined }));
      }}
      couponCode={couponCode}
      skipAutoCoupon={skipAutoCoupon}
      onSelectCoupon={handleSelectCoupon}
      onClearCoupon={handleClearCoupon}
      onReviewLoaded={handleReviewLoaded}
      saving={saving}
      submitError={submitError}
      onSubmit={submit}
    />
  );
}
