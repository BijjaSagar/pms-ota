import { formatCurrency } from './pricing.js';

/**
 * "₹900 × 3 nights" when every night costs the same, else
 * "3 nights · ₹900–₹1,000 per night" (weekend or calendar rates differ).
 */
export function nightlyRatesLabel(price, nightsText) {
  const rates = Array.isArray(price?.nightlyRates) && price.nightlyRates.length
    ? price.nightlyRates
    : [price?.nightlyRate ?? 0];
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  const roomsText = price?.rooms > 1 ? ` × ${price.rooms} rooms` : '';
  return low === high
    ? `${formatCurrency(low)} × ${nightsText}${roomsText}`
    : `${nightsText}${roomsText} · ${formatCurrency(low)}–${formatCurrency(high)} per night`;
}
