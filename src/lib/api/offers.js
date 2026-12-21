// Partner Hub > More > Margin Offers (owner only):
//   GET    /partner/properties/:id/offers                  { today, limits, roomTypes, summary, offers[] }
//   POST   /partner/properties/:id/offers                  { name, discountPercent, stayFrom, stayTo, roomTypeIds }
//   PUT    /partner/properties/:id/offers/:offerId         same body
//   PATCH  /partner/properties/:id/offers/:offerId/status  { status: ACTIVE | PAUSED }
//   DELETE /partner/properties/:id/offers/:offerId
// Active offers lower guest prices straight away (server price + hotel page).
import { partnerApi } from '../context/AuthProvider.jsx';

const base = (propertyId) => `/partner/properties/${encodeURIComponent(propertyId)}/offers`;
const one = (propertyId, offerId) => `${base(propertyId)}/${encodeURIComponent(offerId)}`;

export const listOffers = (propertyId, opts) => partnerApi.get(base(propertyId), opts);
export const createOffer = (propertyId, body) => partnerApi.post(base(propertyId), body);
export const updateOffer = (propertyId, offerId, body) => partnerApi.put(one(propertyId, offerId), body);
export const setOfferStatus = (propertyId, offerId, status) => partnerApi.patch(`${one(propertyId, offerId)}/status`, { status });
export const deleteOffer = (propertyId, offerId) => partnerApi.del(one(propertyId, offerId));
