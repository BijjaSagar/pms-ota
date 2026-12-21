import { travellerApi } from '../context/AuthProvider.jsx';
import { publicApi } from './client.js';

export const fetchCheckoutReview = (payload, opts) =>
  travellerApi.post('/checkout/review', payload, opts);

export const fetchCheckoutCoupons = (spend = 0, opts) =>
  publicApi.get(`/checkout/coupons${spend > 0 ? `?spend=${encodeURIComponent(spend)}` : ''}`, opts);

export const fetchMyRewards = (opts) => travellerApi.get('/me/rewards', opts);

