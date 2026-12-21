import { partnerApi, travellerApi } from '../context/AuthProvider.jsx';
import { publicApi } from './client.js';

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      qs.set(key, String(value));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

const partnerBase = (propertyId) =>
  `/partner/properties/${encodeURIComponent(propertyId)}/reviews`;

export const getPropertyReviews = (propertyId, params = {}, opts) =>
  partnerApi.get(`${partnerBase(propertyId)}${buildQuery(params)}`, opts);

export const savePropertyReviewReply = (propertyId, reviewId, replyText) =>
  partnerApi.put(
    `${partnerBase(propertyId)}/${encodeURIComponent(reviewId)}/reply`,
    { replyText },
  );

export const deletePropertyReviewReply = (propertyId, reviewId) =>
  partnerApi.del(
    `${partnerBase(propertyId)}/${encodeURIComponent(reviewId)}/reply`,
  );

export const submitBookingReview = (reference, payload) =>
  travellerApi.post(`/me/bookings/${encodeURIComponent(reference)}/review`, payload);

export const getHotelReviews = (slug, opts) =>
  publicApi.get(`/hotels/${encodeURIComponent(slug)}/reviews`, opts);

export const submitHotelReview = (slug, payload) =>
  travellerApi.post(`/hotels/${encodeURIComponent(slug)}/reviews`, payload);

export const getMyReviews = (opts) => travellerApi.get('/me/reviews', opts);
