import { partnerApi, travellerApi } from '../context/AuthProvider.jsx';

const partnerBase = (propertyId) =>
  `/partner/properties/${encodeURIComponent(propertyId)}/reviews`;

export const getPropertyReviews = (propertyId) =>
  partnerApi.get(partnerBase(propertyId));

export const savePropertyReviewReply = (propertyId, reviewId, replyText) =>
  partnerApi.put(
    `${partnerBase(propertyId)}/${encodeURIComponent(reviewId)}/reply`,
    { replyText },
  );

export const deletePropertyReviewReply = (propertyId, reviewId) =>
  partnerApi.delete(
    `${partnerBase(propertyId)}/${encodeURIComponent(reviewId)}/reply`,
  );

export const submitBookingReview = (reference, payload) =>
  travellerApi.post(`/me/bookings/${encodeURIComponent(reference)}/review`, payload);
