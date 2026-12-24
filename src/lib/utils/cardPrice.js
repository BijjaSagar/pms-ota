// Price facts of a hotel card from GET /hotels/search (or a full hotel, for older callers).
// perNight / total come from the server for the searched dates; taxes are added at checkout.

/** -> { perNight, total, nights, original (struck-through per night) | null, offerPercent } */
export function priceOf(hotel) {
  const p = hotel?.price;
  const perNight = p?.perNight ?? hotel?.pricePerNight ?? null;
  const nights = p?.nights ?? null;
  const total = p?.total ?? null;
  const original = p?.originalPerNight && perNight != null && p.originalPerNight > perNight ? p.originalPerNight : null;
  const rate = Number(hotel?.discountRate ?? hotel?.propertyDiscountRate ?? 0);
  const fromRate = rate > 0 ? Math.round(rate <= 1 ? rate * 100 : rate) : 0;
  const fromOriginal = original ? Math.round((1 - perNight / original) * 100) : 0;
  return { perNight, total, nights, original, offerPercent: Math.max(fromRate, fromOriginal) };
}

/** "₹12,400 total for 2 nights" (null when the server sent no total). */
export function stayTotalText(hotel, money) {
  const { total, nights } = priceOf(hotel);
  if (total == null || !nights) return null;
  return `${money(total)} total for ${nights} ${nights === 1 ? 'night' : 'nights'}`;
}
