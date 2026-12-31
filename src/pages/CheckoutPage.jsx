// Checkout / "Review your Booking" — two-column dynamic review page powered by
// POST /api/v1/checkout/review (supports both Classic and Luxe themes).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyBookingState } from '../components/booking/EmptyBookingState.jsx';
import { ReviewBookingView } from '../components/checkout/ReviewBookingView.jsx';
import { trackEvent, trackFormSubmit } from '../lib/analytics/monitoringTracker.js';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import { isPriceChanged, newIdempotencyKey, saveBooking } from '../lib/api/bookings.js';
import { useAuth } from '../lib/context/useAuth.js';
import { useBooking } from '../lib/context/useBooking.js';
import { useHotel } from '../lib/context/useHotel.js';
import { AuthLoading } from '../components/auth/RequireAuth.jsx';
import { useResolvedStay } from '../lib/context/useResolvedStay.js';
import { useTrips } from '../lib/context/useTrips.js';
import { createBooking } from '../lib/utils/booking.js';
import { sanitizeSearch } from '../lib/utils/date.js';
import { buildHotelReviewParams, parsePayMode, readSearchFromUrlParams, ratePlanForMtKey, toMmtQuery } from '../lib/utils/hotelUrls.js';
import { isValidCurrency, useLocale } from '../lib/utils/locale.js';
import { roomAtPlan } from '../lib/utils/ratePlans.js';
import { sanitizeMobileInput } from '../lib/utils/validation.js';
import { validateCheckout } from '../lib/utils/checkoutValidation.js';
import { revealFirstError } from '../lib/utils/revealError.js';
import '../styles/checkout.css';
import { toUserMessage } from '../lib/api/userMessage.js';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [locale, setLocale] = useLocale();
  const { search, guest, checkout, selectRoom, updateSearch, updateGuest, updateCheckout, setConfirmation } = useBooking();
  const { hotel: selectedHotel, room: selectedRoom, loading: stayLoading, unavailable, refresh: refreshCatalogue } = useResolvedStay();
  const attemptKeyRef = useRef(null);
  const { addBooking } = useTrips();
  const [design, setDesign] = useDesign();
  const { user } = useAuth();

  const [form, setForm] = useState(() => ({ ...guest, phone: sanitizeMobileInput(guest.phone) }));
  const [errors, setErrors] = useState({});
  const [wantsGst, setWantsGst] = useState(Boolean(guest.gstNumber || guest.gstBusinessName));
  const [paymentMode, setPaymentMode] = useState(() => parsePayMode(searchParams.get('payMode')) ?? (checkout.paymentMode || 'now'));
  const [addBreakfast, setAddBreakfast] = useState(Boolean(checkout.addBreakfast));
  const [addLunch, setAddLunch] = useState(Boolean(checkout.addLunch));
  const [addDinner, setAddDinner] = useState(Boolean(checkout.addDinner));
  const [freeMealChoice, setFreeMealChoice] = useState(checkout.freeMealChoice || 'dinner');
  const handleFreeMealChoice = (choice) => {
    setFreeMealChoice(choice);
    if (choice === 'lunch') setAddLunch(false);
    if (choice === 'dinner') setAddDinner(false);
  };
  // Trip Secure is no longer offered at checkout: always off, even for an older saved checkout.
  const [tripSecure, setTripSecure] = useState(false);
  // Extra beds asked on the review page (the property's Extra Beds answers; one per room).
  const [extraBeds, setExtraBeds] = useState(() => ({
    adults: Number(checkout.extraBedsAdults) || 0,
    children: Number(checkout.extraBedsChildren) || 0,
  }));
  // TriponX Rewards is not offered at checkout: never redeem points (also not from an older saved choice).
  const redeemRewards = false;
  const [termsAccepted, setTermsAccepted] = useState(Boolean(checkout.termsAccepted));
  const [couponCode, setCouponCode] = useState(checkout.couponCode || '');
  const [skipAutoCoupon, setSkipAutoCoupon] = useState(false);
  const [reviewData, setReviewData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  // The booking error itself, so a sold-out room shows the full notice, not one line.
  const [submitProblem, setSubmitProblem] = useState(null);

  // Hydrate hotel, room, dates/guests, and currency when opened via a direct /hotels/hotel-review?hotelId=... link.
  // The hotel in the link is loaded on demand (by hotel code or slug) only when it is not the stay already chosen.
  const urlHotelId = searchParams.get('hotelId') ?? '';
  const [urlStayPending] = useState(() => Boolean(urlHotelId) && !(selectedHotel && selectedRoom
    && (selectedHotel.slug === urlHotelId || selectedHotel.hotelCode === urlHotelId)));
  const urlHotel = useHotel(urlStayPending ? urlHotelId : '');
  const hydratedRef = useRef(false);
  const [hydrated, setHydrated] = useState(!urlStayPending);
  useEffect(() => {
    if (hydratedRef.current) return;
    if (urlStayPending && urlHotel.loading) return;
    hydratedRef.current = true;
    const parsed = readSearchFromUrlParams(searchParams);
    const code = String(parsed.currency ?? '').toUpperCase();
    if (isValidCurrency(code) && code !== locale.currency) setLocale({ currency: code });
    if (!urlHotelId) { setHydrated(true); return; }
    const hasSearchInUrl = Boolean(parsed.checkIn || parsed.checkOut || parsed.rooms || parsed.adults || parsed.kids);
    if (hasSearchInUrl) {
      updateSearch(sanitizeSearch({
        destination: parsed.destination || search.destination,
        checkIn: parsed.checkIn,
        checkOut: parsed.checkOut,
        rooms: parsed.rooms,
        adults: parsed.adults,
        kids: parsed.kids,
      }, search));
    }
    const matchHotel = urlStayPending ? urlHotel.hotel : null;
    if (matchHotel?.rooms?.length) {
      const urlRoomId = parsed.roomId;
      const urlPlan = parsed.ratePlan;
      const baseRoom = (urlRoomId && matchHotel.rooms.find((r) => String(r.id) === urlRoomId || String(r.roomCode ?? '') === urlRoomId))
        || matchHotel.rooms[0];
      // MMT links carry an mtKey for the rate plan; older links carried the plan code.
      const plan = (parsed.mtKey ? ratePlanForMtKey(baseRoom, parsed.mtKey) : null)
        ?? (urlPlan ? baseRoom.ratePlans?.find((p) => p.code === urlPlan) : null);
      selectRoom(matchHotel, plan ? roomAtPlan(baseRoom, plan) : baseRoom);
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlHotel.loading]);

  // Keep the browser URL canonical & shareable in MMT style (/hotels/hotel-review?_uCurrency=...&checkin=...&hotelId=...).
  useEffect(() => {
    if (!selectedHotel?.slug || !selectedRoom?.id) return;
    const desired = buildHotelReviewParams(selectedHotel, selectedRoom, search, {
      currency: locale.currency,
      payMode: paymentMode,
      rank: searchParams.get('rank') ?? undefined,
    });
    if (desired.toString() !== searchParams.toString()) {
      // MMT-style query (sorted keys, literal "~", %20); setSearchParams would re-encode it.
      navigate({ search: `?${toMmtQuery(desired)}` }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedHotel?.slug, selectedRoom?.id, selectedRoom?.ratePlan, search.checkIn, search.checkOut, search.rooms, search.adults, search.kids, search.destination, paymentMode, locale.currency]);

  // "Myself": fill the guest's own details from the signed-in account (only empty fields, never what was typed).
  // "Someone else": clear only the values that came from the account.
  const accountGuest = {
    firstName: String(user?.firstName ?? '').trim(),
    lastName: String(user?.lastName ?? '').trim(),
    email: String(user?.email ?? '').trim(),
    phone: sanitizeMobileInput(user?.mobile ?? user?.phone ?? ''),
  };
  useEffect(() => {
    if (!user) return;
    setForm((c) => {
      const next = { ...c };
      let changed = false;
      Object.entries(accountGuest).forEach(([key, value]) => {
        if (!value) return;
        if (c.guestType === 'self' && !String(c[key] ?? '').trim()) { next[key] = value; changed = true; }
        if (c.guestType !== 'self' && c[key] === value) { next[key] = ''; changed = true; }
      });
      return changed ? next : c;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.firstName, user?.lastName, user?.email, user?.mobile, form.guestType]);

  const handleReviewLoaded = useCallback((data) => {
    setReviewData(data);
  }, []);

  if (!hydrated) return <AuthLoading label="Loading your stay…" />;
  if (urlStayPending && urlHotel.error && !selectedHotel) {
    return (
      <EmptyBookingState
        title="We couldn’t load this stay"
        description={urlHotel.error}
      />
    );
  }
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
    trackEvent({
      actionName: 'COUPON_APPLY_REQUESTED', moduleName: 'BOOKING', description: `Applied coupon ${code}`,
      recordType: 'COUPON', recordId: code, metadata: { propertyId: selectedHotel?.id },
    });
    setSkipAutoCoupon(false);
    setCouponCode(code);
  };
  const handleClearCoupon = () => {
    if (couponCode) {
      trackEvent({ actionName: 'COUPON_REMOVED', moduleName: 'BOOKING', description: `Removed coupon ${couponCode}`, recordType: 'COUPON', recordId: couponCode });
    }
    setCouponCode('');
    setSkipAutoCoupon(true);
  };

  const validate = () => {
    const next = validateCheckout({ ...form, wantsGst });
    if (!termsAccepted) {
      next.terms = 'Please agree to the User Agreement, Terms of Service, and Cancellation Policies to continue.';
    }
    setErrors(next);
    return Object.keys(next).length;
  };
  // Checkout telemetry: form name, outcome and error COUNT only — never guest names, email, phone or GST values.
  const trackCheckout = (success, extra = {}) => trackFormSubmit({
    formName: 'CHECKOUT_REVIEW_BOOKING', moduleName: 'BOOKING', success,
    recordType: 'PROPERTY', recordId: selectedHotel?.id, ...extra,
  });

  const submit = async (event) => {
    event?.preventDefault();
    if (saving || stayLoading) return;
    setSubmitError('');
    setSubmitProblem(null);
    const errorCount = validate();
    if (errorCount > 0) {
      trackCheckout(false, { errorCount, reason: 'VALIDATION' });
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
      addLunch,
      addDinner,
      freeMealChoice: reviewData?.meals?.choicePlan?.enabled ? freeMealChoice : undefined,
      tripSecure,
      extraBedsAdults: reviewData?.extraBeds?.adults?.selected ?? 0,
      extraBedsChildren: reviewData?.extraBeds?.children?.selected ?? 0,
      redeemRewards: effectiveRedeemed,
      termsAccepted,
      couponCode: effectiveCoupon,
      paymentMode,
      serverPrice: activePrice,
    });



    // Pay now and pay at hotel both create the booking first: a pay-now booking
    // holds the room for a short window (server side) while the guest pays on
    // /payment/:reference. Opening /payment without a booking left nothing to pay.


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
      addLunch,
      addDinner,
      freeMealChoice: reviewData?.meals?.choicePlan?.enabled ? freeMealChoice : undefined,
      tripSecure,
      // What the server priced on the review page, so the totals match.
      extraBedsAdults: reviewData?.extraBeds?.adults?.selected ?? 0,
      extraBedsChildren: reviewData?.extraBeds?.children?.selected ?? 0,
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
      trackCheckout(true, { reason: paymentMode === 'now' ? 'PAY_NOW' : 'PAY_AT_PROPERTY', recordType: 'BOOKING', recordId: booking.reference });
      setConfirmation(booking);
      addBooking(booking);
      if (paymentMode === 'now') {
        navigate(`/payment/${encodeURIComponent(booking.reference)}`);
      } else {
        navigate(`/confirmation/${encodeURIComponent(booking.reference)}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (problem) {
      trackCheckout(false, { reason: `API_${problem?.status ?? 'ERROR'}` });
      setSubmitProblem(problem);
      if (problem?.status === 409) {
        attemptKeyRef.current = null;
        refreshCatalogue();
        setSubmitError(
          isPriceChanged(problem)
            ? 'The price of this stay has changed. We have updated the total — please check it and confirm again.'
            : toUserMessage(problem, { fallback: 'This room was just taken. Please choose another room or dates.' }),
        );
      } else {
        setSubmitError(toUserMessage(problem, { fallback: 'Unable to complete booking right now.' }));
      }
    } finally {
      setSaving(false);
    }
  };

  const designSwitch = <DesignSwitch value={design} onChange={setDesign} />;

  return (
    <ReviewBookingView
      design={design}
      onChangeCheckOut={(checkOut) => updateSearch({ checkOut })}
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
      addLunch={addLunch}
      setAddLunch={setAddLunch}
      addDinner={addDinner}
      setAddDinner={setAddDinner}
      freeMealChoice={freeMealChoice}
      setFreeMealChoice={handleFreeMealChoice}
      tripSecure={tripSecure}
      setTripSecure={setTripSecure}
      extraBeds={extraBeds}
      setExtraBeds={setExtraBeds}
      redeemRewards={redeemRewards}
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
      submitProblem={submitProblem}
      onSubmit={submit}
    />
  );
}
