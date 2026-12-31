// Bookings API.
//   Traveller ("My trips"):  POST/GET /me/bookings, POST /me/bookings/:reference/cancel
//   Partner Hub (Bookings):  GET /partner/properties/:id/bookings, POST …/:reference/:action
//
// A booking for an approved Partner Hub property is checked and priced by the server: if the total the
// guest saw no longer matches (price changed, coupon expired …) it answers 409, and a sold-out room is
// also 409. "Pay now" bookings stay "pending_payment" until a real payment gateway confirms them.
import { partnerApi, travellerApi } from '../context/AuthProvider.jsx';
import { API_BASE } from './client.js';
import { displayName } from '../utils/displayName.js';

// ---------- traveller ----------

/** What a booking keeps of the hotel: only what My trips / confirmation / calendar show (stays small). */
export const hotelSnapshot = (hotel) => ({
  id: hotel.id,
  slug: hotel.slug,
  ...(hotel.hotelCode ? { hotelCode: String(hotel.hotelCode) } : {}),
  name: hotel.name,
  propertyType: hotel.propertyType,
  stars: hotel.stars,
  rating: hotel.rating,
  reviewCount: hotel.reviewCount,
  location: hotel.location,
  address: hotel.address,
  coordinates: hotel.coordinates ?? null,
  images: (hotel.images ?? []).slice(0, 3),
  policies: hotel.policies,
  propertyDiscountRate: hotel.propertyDiscountRate ?? 0,
});

// Idempotency-Key lets the server spot a retried POST (double click, network drop) and return the first booking.
// A cross-origin API must list the header in its CORS allowedHeaders, so there it is sent only when enabled.
const SEND_IDEMPOTENCY_KEY = API_BASE.startsWith('/') || import.meta.env.VITE_SEND_IDEMPOTENCY_KEY === 'true';

/** A fresh key for one checkout attempt (reuse it when retrying the same attempt). */
export const newIdempotencyKey = () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);

/** 409 because the total the guest saw no longer matches the server's price. */
export const isPriceChanged = (error) => error?.status === 409 && Boolean(error?.fieldErrors?.['price.total']);

/**
 * Saves a booking built by the checkout and returns the booking to show: the local object merged with what
 * the server stored (reference, status, payment status, server price and names). The server re-prices the
 * stay; the price sent is only what the guest saw (a mismatch answers 409, see isPriceChanged).
 */
export async function saveBooking(local, { idempotencyKey } = {}) {
  const headers = idempotencyKey && SEND_IDEMPOTENCY_KEY ? { 'Idempotency-Key': idempotencyKey } : undefined;
  const saved = await travellerApi.post('/me/bookings', toBookingBody({ ...local, hotel: hotelSnapshot(local.hotel) }), { headers });
  // The server's price wins over the one computed in the browser.
  return fromApi({
    ...local,
    ...saved,
    price: saved?.price ? { ...local.price, ...saved.price } : local.price,
    hotel: { ...local.hotel, ...saved.hotel },
    room: { ...local.room, ...saved.room },
  });
}

/** A booking from the API as the screens use it (search.guests is derived, not stored). */
export const fromApi = (booking) => ({
  ...booking,
  hotel: booking.hotel ? { ...booking.hotel, name: displayName(booking.hotel.name) } : booking.hotel,
  room: booking.room ? { ...booking.room, name: displayName(booking.room.name) } : booking.room,
  search: { ...booking.search, guests: (booking.search?.adults ?? 0) + (booking.search?.kids ?? 0) },
});

// The API rejects unknown guest fields: send only these (phone is required, 10-digit Indian mobile).
const GUEST_FIELDS = ['title', 'firstName', 'lastName', 'guestType', 'email', 'phone', 'country', 'specialRequests', 'arrivalTime', 'gstNumber', 'gstBusinessName'];
function guestBody(guest = {}) {
  const body = Object.fromEntries(GUEST_FIELDS.filter((k) => guest[k] !== undefined && guest[k] !== null).map((k) => [k, guest[k]]));
  if (typeof body.phone === 'string') body.phone = body.phone.replace(/\D/g, '').slice(-10);
  if (typeof body.specialRequests === 'string') body.specialRequests = body.specialRequests.slice(0, 500);
  body.additionalGuests = (guest.additionalGuests ?? []).slice(0, 29)
    .map(({ id, title, firstName, lastName }) => ({ ...(id ? { id: String(id).slice(0, 64) } : {}), ...(title ? { title } : {}), firstName, lastName }));
  return body;
}

/** The body POST /me/bookings expects, from the booking object the checkout builds. */
function toBookingBody({
  hotel,
  room,
  search,
  guest,
  price,
  paymentLast4,
  addons,
  earlyCheckIn,
  lateCheckOut,
  addBreakfast,
  addLunch,
  addDinner,
  freeMealChoice,
  tripSecure,
  extraBedsAdults,
  extraBedsChildren,
  redeemRewards,
  termsAccepted,
  couponCode,
  paymentMode,
}) {
  return {
    paymentMode,
    // The rate plan chosen on the hotel page (Luxe design); room only (EP) when not set.
    ...(room?.ratePlan ? { ratePlan: room.ratePlan } : {}),
    search: {
      checkIn: search.checkIn,
      checkOut: search.checkOut,
      rooms: search.rooms,
      adults: search.adults,
      kids: search.kids,
    },
    hotel,
    room,
    guest: guestBody(guest),
    price,
    addons: (addons ?? []).map(({ id, name, price: amount }) => ({ id, name, price: amount })),
    earlyCheckIn: Boolean(earlyCheckIn),
    lateCheckOut: Boolean(lateCheckOut),
    ...(addBreakfast ? { addBreakfast: true } : {}),
    ...(addLunch ? { addLunch: true } : {}),
    ...(addDinner ? { addDinner: true } : {}),
    ...(freeMealChoice ? { freeMealChoice } : {}),
    ...(tripSecure ? { tripSecure: true } : {}),
    ...(extraBedsAdults > 0 ? { extraBedsAdults } : {}),
    ...(extraBedsChildren > 0 ? { extraBedsChildren } : {}),
    ...(redeemRewards > 0 ? { redeemRewards: Math.round(redeemRewards) } : {}),
    ...(termsAccepted !== undefined ? { termsAccepted: Boolean(termsAccepted) } : {}),
    ...(couponCode ? { couponCode } : {}),
    ...(paymentMode === 'now' && paymentLast4 ? { paymentLast4 } : {}),
  };
}

export const listMyBookings = async () => (await travellerApi.get('/me/bookings')).map(fromApi);
/** Resolves to the cancelled booking (status "cancelled", refund amount). */
export const cancelMyBooking = async (reference) =>
  fromApi(await travellerApi.post(`/me/bookings/${encodeURIComponent(reference)}/cancel`));

// ---------- partner ----------

const partnerBase = (propertyId) => `/partner/properties/${encodeURIComponent(propertyId)}/bookings`;

/** { bookings, stats } for one of the partner's properties. */
export const listPropertyBookings = (propertyId, opts) => partnerApi.get(partnerBase(propertyId), opts);

/** action: 'check-in' | 'check-out' | 'no-show' | 'cancel' (cancel needs a reason). Returns the updated booking. */
export const bookingAction = (propertyId, reference, action, reason) =>
  partnerApi.post(`${partnerBase(propertyId)}/${encodeURIComponent(reference)}/${encodeURIComponent(action)}`, reason ? { reason } : {});
