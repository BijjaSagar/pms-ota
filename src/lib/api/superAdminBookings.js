// Super Admin Bookings APIs (PL15 list + PL16 details + logged guest contact reveal).
import { superAdminApi } from './superAdminAuth.js';

const BASE = '/super-admin/bookings';

function query(params) {
  const qs = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || v === 'ALL') return;
    qs.set(k, String(v));
  });
  const text = qs.toString();
  return text ? `?${text}` : '';
}

const enc = (value) => encodeURIComponent(String(value ?? ''));

export function listSuperAdminBookings(params, opts) {
  return superAdminApi.get(`${BASE}${query(params)}`, opts);
}

export function getSuperAdminBookingDetails(reference, opts) {
  return superAdminApi.get(`${BASE}/${enc(reference)}`, opts);
}

export function revealBookingGuestContact(reference, body, opts) {
  return superAdminApi.post(`${BASE}/${enc(reference)}/reveal-contact`, body, opts);
}

export function cancelSuperAdminBooking(reference, body, opts) {
  return superAdminApi.post(`${BASE}/${enc(reference)}/cancel`, body, opts);
}

export function initiateSuperAdminRefund(reference, body, opts) {
  return superAdminApi.post(`${BASE}/${enc(reference)}/refund`, body, opts);
}

export function updateSuperAdminBookingStay(reference, body, opts) {
  return superAdminApi.patch(`${BASE}/${enc(reference)}/stay`, body, opts);
}

export function resendSuperAdminBookingVoucher(reference, opts) {
  return superAdminApi.post(`${BASE}/${enc(reference)}/resend-voucher`, {}, opts);
}
