// Partner Hub > Reports, built on the server:
//   GET /partner/reports/options?propertyId=            room types, sales categories, limits
//   GET /partner/reports/:category?propertyId=&...      { headers, rows, summary, filters, truncated }
// category: inventory | rates | bookings | earnings | payouts
import { partnerApi } from '../context/AuthProvider.jsx';

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value));
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const getReportOptions = (propertyId, opts) =>
  partnerApi.get(`/partner/reports/options${buildQuery({ propertyId })}`, opts);

// Reports can take a while on the server: allow 60 s instead of the default 15 s.
export const getReport = (category, params, opts) =>
  partnerApi.get(`/partner/reports/${encodeURIComponent(category)}${buildQuery(params)}`, { timeoutMs: 60_000, ...opts });
