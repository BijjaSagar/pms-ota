// Partner Hub > a property > Rates & Inventory (owner only). Dates follow the hotel calendar (India);
// past nights are read-only, up to 365 days ahead.
//   GET  /partner/properties/:id/rates/calendar?from&days&channel
//   PUT  /partner/properties/:id/rates/calendar            { channel, rates?, inventory? } (all or nothing)
//   POST /partner/properties/:id/rates/inventory/add       { dates, units, roomTypeIds? }
//   GET  /partner/properties/:id/rates/defaults
//   PUT  /partner/properties/:id/rates/defaults            { rooms }
//   GET  /partner/properties/:id/rates/extras
//   PUT  /partner/properties/:id/rates/extras
//   POST /partner/properties/:id/rates/extras/blackouts    { from, to, reason? }
//   DEL  /partner/properties/:id/rates/extras/blackouts/:blackoutId
import { partnerApi } from '../context/AuthProvider.jsx';
import { toUserMessage } from './userMessage.js';

const base = (propertyId) => `/partner/properties/${encodeURIComponent(propertyId)}/rates`;

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value));
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

/** Highest rupee amount the API accepts for a rate. */
export const MAX_RATE = 10_000_000;
/** Most nights one calendar request can show. */
export const MAX_CALENDAR_DAYS = 31;

export const getRatesCalendar = (propertyId, params, opts) =>
  partnerApi.get(`${base(propertyId)}/calendar${buildQuery(params)}`, opts);

export const saveRatesCalendar = (propertyId, body) =>
  partnerApi.put(`${base(propertyId)}/calendar`, body);

export const addRatesInventory = (propertyId, body) =>
  partnerApi.post(`${base(propertyId)}/inventory/add`, body);

export const getRateDefaults = (propertyId, opts) =>
  partnerApi.get(`${base(propertyId)}/defaults`, opts);

export const saveRateDefaults = (propertyId, body) =>
  partnerApi.put(`${base(propertyId)}/defaults`, body);

export const getRateExtras = (propertyId, opts) =>
  partnerApi.get(`${base(propertyId)}/extras`, opts);

export const saveRateExtras = (propertyId, body) =>
  partnerApi.put(`${base(propertyId)}/extras`, body);

export const addExtrasBlackout = (propertyId, body) =>
  partnerApi.post(`${base(propertyId)}/extras/blackouts`, body);

export const removeExtrasBlackout = (propertyId, blackoutId) =>
  partnerApi.del(`${base(propertyId)}/extras/blackouts/${encodeURIComponent(blackoutId)}`);

/** A message for a failed request; 429 says how long to wait when the API tells us. */
export function apiProblem(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.status === 429) {
    const wait = Number(error.retryAfterSeconds);
    return wait > 0
      ? `Too many changes in a short time. Please wait ${wait} second${wait === 1 ? '' : 's'} and try again.`
      : 'Too many changes in a short time. Please wait a minute and try again.';
  }
  return toUserMessage(error, { fallback });
}
