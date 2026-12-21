// Home page helpers. Everything is derived from the live catalogue (approved Partner Hub properties,
// GET /hotels); nothing here is sample data.

export const formatINR = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

export const placeOf = (hotel) => [hotel.location?.city, hotel.location?.country].filter(Boolean).join(', ');

// ---------- Home ----------
export const intents = ['Honeymoon', 'Family', 'Wellness', 'Private pool', 'Sea view', 'Culture'];

/** Ratings need a few verified reviews before a "Top rated" badge means anything. */
const TOP_RATED_MIN_REVIEWS = 3;
const badgeOf = (h) => {
  if (h.reviewCount >= TOP_RATED_MIN_REVIEWS && h.rating >= 4.5) return 'Top rated';
  if (!h.reviewCount) return 'New on TriponX';
  return '';
};

const toFeatured = (h) => ({
  id: h.slug,
  name: h.name,
  place: [placeOf(h), h.distance].filter(Boolean).join(' · '),
  // A newly approved property has no reviews yet.
  score: h.reviewCount > 0 ? h.rating.toFixed(1) : 'New',
  badge: badgeOf(h),
  tags: (h.tags ?? []).slice(0, 2),
  nightly: h.pricePerNight,
  cancel: (h.rooms ?? []).some((r) => r.refundable) ? 'free cancellation on some rooms' : 'non-refundable',
  image: h.images?.[0],
});

/** Home's "featured" rail: featured listings first, then the best rated. */
export const featuredFrom = (catalogue) => [...catalogue]
  .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || b.rating - a.rating || b.reviewCount - a.reviewCount)
  .slice(0, 12)
  .map(toFeatured);

/** Destination cards: cities that really have stays, with their real count. */
export function collectionsFrom(catalogue) {
  const byCity = new Map();
  catalogue.forEach((h) => {
    const city = h.location?.city;
    if (!city) return;
    const entry = byCity.get(city) ?? { city, country: h.location.country, region: h.location.region, count: 0, image: null };
    entry.count += 1;
    entry.image ??= h.images?.[0] ?? null;
    byCity.set(city, entry);
  });
  return [...byCity.values()]
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city))
    .map((d) => ({
      title: d.city,
      sub: [d.region, d.country].filter(Boolean).join(' · '),
      count: `${d.count} ${d.count === 1 ? 'stay' : 'stays'}`,
      image: d.image,
      to: `/hotels?destination=${encodeURIComponent(d.city)}`,
    }));
}

/** Guest stories: the best recent verified reviews across live listings (with written feedback). */
export function topReviewsFrom(catalogue, limit = 3) {
  return catalogue
    .flatMap((h) => (h.reviews ?? []).map((r) => ({ ...r, hotelName: h.name, hotelSlug: h.slug })))
    .filter((r) => r.rating >= 4 && String(r.body ?? '').trim().length > 0)
    .sort((a, b) => b.rating - a.rating || String(b.date).localeCompare(String(a.date)))
    .slice(0, limit);
}
