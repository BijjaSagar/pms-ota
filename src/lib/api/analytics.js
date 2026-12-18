import { partnerApi } from '../context/AuthProvider.jsx';
import { publicApi } from './client.js';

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

const partnerBase = (propertyId) =>
  `/partner/properties/${encodeURIComponent(propertyId)}/analytics`;

export const getPropertyAnalytics = (propertyId, params = {}, opts) =>
  partnerApi.get(`${partnerBase(propertyId)}${buildQuery(params)}`, opts);

export const exportPropertyAnalytics = (propertyId, params = {}, opts) =>
  partnerApi.get(`${partnerBase(propertyId)}/export${buildQuery(params)}`, opts);

/** Partner Hub home cards: today + last 7 days (room nights, revenue, ASP, check-ins, visits, conversion). */
export const getPropertyOverview = (propertyId, opts) =>
  partnerApi.get(`${partnerBase(propertyId)}/overview`, opts);

export const listPropertyCompetitors = (propertyId, opts) =>
  partnerApi.get(`${partnerBase(propertyId)}/competitors`, opts);

export const addPropertyCompetitor = (propertyId, payload) =>
  partnerApi.post(`${partnerBase(propertyId)}/competitors`, payload);

export const removePropertyCompetitor = (propertyId, competitorId) =>
  partnerApi.del(
    `${partnerBase(propertyId)}/competitors/${encodeURIComponent(competitorId)}`,
  );

export const upsertCompetitorRates = (propertyId, competitorId, rates) =>
  partnerApi.put(
    `${partnerBase(propertyId)}/competitors/${encodeURIComponent(competitorId)}/rates`,
    { rates },
  );

export const recordHotelVisit = (slug, payload = {}) =>
  publicApi.post(`/hotels/${encodeURIComponent(slug)}/visit`, payload);
