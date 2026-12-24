// Traveller Payment Checkout API (/api/v1/me/payments/*).
import { travellerApi } from '../context/AuthProvider.jsx';

/** Fetch or initialize the live payment session for a booking reference (or latest pending booking). */
export const getPaymentSession = (reference) =>
  reference
    ? travellerApi.get(`/me/payments/bookings/${encodeURIComponent(reference)}/session`)
    : travellerApi.get('/me/payments/session');

/** Validate and apply a Gift Card code + PIN to the booking's payment session. */
export const applyPaymentGiftCard = (reference, { code, pin }) =>
  travellerApi.post(`/me/payments/bookings/${encodeURIComponent(reference)}/gift-card`, {
    code,
    pin,
  });

/** Remove an applied Gift Card from the booking's payment session. */
export const removePaymentGiftCard = (reference) =>
  travellerApi.del(`/me/payments/bookings/${encodeURIComponent(reference)}/gift-card`);

/** Generate a 10-minute shareable UPI payment link stored in PostgreSQL. */
export const createUpiShareLink = (reference) =>
  travellerApi.post(`/me/payments/bookings/${encodeURIComponent(reference)}/upi-link`, {});

/**
 * Complete payment for a pending booking and confirm it on the server.
 * `idempotencyKey`: one per payment attempt, reused when the same attempt is retried
 * (lost response, double click), so the server never takes a second payment.
 */
export const completeBookingPayment = (reference, payload, { idempotencyKey } = {}) =>
  travellerApi.post(`/me/payments/bookings/${encodeURIComponent(reference)}/pay`, payload, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });

/** List the signed-in traveller's payment transactions. */
export const listMyPaymentTransactions = () =>
  travellerApi.get('/me/payments/transactions');
