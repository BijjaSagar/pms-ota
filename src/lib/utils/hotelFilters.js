// Hotels list filters. The server filters and counts (GET /hotels/search, facets); this file only holds the
// filter model the page keeps in the URL (see readListingFilters / appendListingFilters in hotelUrls.js),
// the chips for active filters, and the budget slider's steps.
//
// Server rules: within star category and property type a stay may match ANY ticked option; every other
// ticked option must ALL hold (e.g. Free WiFi AND Parking).

export const EMPTY_FILTERS = {
  minPrice: null, // null = no limit
  maxPrice: null,
  minRating: 0,
  starCategories: [],
  propertyTypes: [],
  amenities: [],
  deals: false, // only stays with a live offer / discount
};

export const RATING_STEPS = [3.5, 4, 4.5];

export function activeFilterCount(f) {
  return (f.minPrice !== null ? 1 : 0) + (f.maxPrice !== null ? 1 : 0) + (f.minRating > 0 ? 1 : 0) + (f.deals ? 1 : 0)
    + f.starCategories.length + f.propertyTypes.length + f.amenities.length;
}

/** The filters as /hotels/search params. */
export function filtersToQuery(f) {
  return {
    minPrice: f.minPrice ?? undefined,
    maxPrice: f.maxPrice ?? undefined,
    stars: f.starCategories.length ? f.starCategories : undefined,
    types: f.propertyTypes.length ? f.propertyTypes : undefined,
    amenities: f.amenities.length ? f.amenities : undefined,
    rating: f.minRating > 0 ? f.minRating : undefined,
    deals: f.deals ? 'true' : undefined,
  };
}

/**
 * Every active filter as a removable chip: [{ key, label, remove(filters) -> filters }].
 * `money` formats a price; `labelOf(group, value)` gives the display label (facets carry labels).
 */
export function activeFilterChips(f, money = (n) => String(n), labelOf = (_group, value) => value) {
  const chips = [];
  const without = (field, value) => (current) => ({ ...current, [field]: current[field].filter((v) => v !== value) });
  if (f.minPrice !== null) chips.push({ key: 'minPrice', label: `From ${money(f.minPrice)}`, remove: (c) => ({ ...c, minPrice: null }) });
  if (f.maxPrice !== null) chips.push({ key: 'maxPrice', label: `Up to ${money(f.maxPrice)}`, remove: (c) => ({ ...c, maxPrice: null }) });
  if (f.minRating > 0) chips.push({ key: 'minRating', label: `Rated ${f.minRating}+`, remove: (c) => ({ ...c, minRating: 0 }) });
  if (f.deals) chips.push({ key: 'deals', label: 'Deals only', remove: (c) => ({ ...c, deals: false }) });
  for (const s of f.starCategories) chips.push({ key: `star-${s}`, label: `${s}-star`, remove: without('starCategories', s) });
  for (const t of f.propertyTypes) chips.push({ key: `type-${t}`, label: labelOf('types', t), remove: without('propertyTypes', t) });
  for (const a of f.amenities) chips.push({ key: `amenity-${a}`, label: labelOf('amenities', a), remove: without('amenities', a) });
  return chips;
}

/** A price step that suits the range: ₹50 for small ranges, up to ₹500. */
export function priceStep(min, max) {
  const span = Math.max(1, max - min);
  return span <= 2000 ? 50 : span <= 10000 ? 100 : span <= 40000 ? 250 : 500;
}
/** Bounds rounded outward to the step, so the ends are clean numbers. */
export function priceBounds(min, max) {
  const step = priceStep(min, max);
  const lo = Math.floor(min / step) * step;
  const hi = Math.max(lo + step, Math.ceil(max / step) * step);
  return { lo, hi, step };
}
