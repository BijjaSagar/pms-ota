// Partner Payments API (Partner Hub > Payments).
//   GET /partner/payments/earnings
//   GET /partner/payments/earnings/export
//   GET /partner/payments/payouts
//   GET /partner/payments/payouts/statement
//   GET /partner/payments/payouts/:reference/report
import { partnerApi } from '../context/AuthProvider.jsx';

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const listPartnerEarnings = (params, opts) =>
  partnerApi.get(`/partner/payments/earnings${buildQuery(params)}`, opts);

// Exports can take a while on the server: allow 60 s instead of the default 15 s.
export const exportPartnerEarnings = (params, opts) =>
  partnerApi.get(`/partner/payments/earnings/export${buildQuery(params)}`, { timeoutMs: 60_000, ...opts });

export const listPartnerPayouts = (params, opts) =>
  partnerApi.get(`/partner/payments/payouts${buildQuery(params)}`, opts);

export const getPartnerPayoutsStatement = (params, opts) =>
  partnerApi.get(`/partner/payments/payouts/statement${buildQuery(params)}`, opts);

export const getPartnerPayoutReport = (reference, opts) =>
  partnerApi.get(`/partner/payments/payouts/${encodeURIComponent(reference)}/report`, opts);
