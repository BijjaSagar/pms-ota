// Hotels list filters, worked out from the real catalogue data (GET /hotels). One set of rules for
// the results (pages/HotelsPage.jsx) and for the live counts next to each option (FilterPanel), so a
// count always equals the number of stays you get by ticking it.
//
// Groups: within star category and property type a stay may match ANY ticked option; every other
// ticked option must ALL hold (e.g. Free WiFi AND Parking).
import { hotelToday } from './offers.js';
import { parsePolicyHour } from './date.js';

export const EMPTY_FILTERS = {
  minPrice: null, // null = no limit
  maxPrice: null,
  deals: [], // DEALS ids
  minRating: 0,
  starCategories: [],
  propertyTypes: [],
  amenities: [],
  timings: [], // TIMINGS ids
  houseRules: [],
};

// ---------- reading a stay ----------

/** "From 9:30 AM" / "From 09:30" / "Until 12:00 AM" -> hours as a number (midnight check-out = 24). */
const hoursOf = parsePolicyHour;

const hasLiveOffer = (hotel) => {
  const today = hotelToday();
  return (hotel.offers ?? []).some((o) => o.stayTo >= today && (!o.bookTo || o.bookTo >= today));
};
const hasFreeCancellation = (hotel) => (hotel.rooms ?? []).some((r) => r.refundable);
const hasBreakfast = (hotel) => (hotel.rooms ?? []).some((r) => (r.ratePlans ?? []).some((p) => ['CP', 'MAP', 'AP'].includes(p.code)))
  || (hotel.amenities ?? []).includes('Breakfast included');

export const DEALS = [
  { id: 'offer', label: 'Has an offer', test: hasLiveOffer },
  { id: 'free-cancellation', label: 'Free cancellation', test: hasFreeCancellation },
  { id: 'breakfast', label: 'Breakfast available', test: hasBreakfast },
];

export const TIMINGS = [
  { id: 'early-check-in', label: 'Check-in by 12 noon', test: (h) => { const t = hoursOf(h.policies?.checkIn); return t !== null && t <= 12; } },
  { id: 'late-check-out', label: 'Check-out at 12 noon or later', test: (h) => { const t = hoursOf(h.policies?.checkOut, { midnightIs24: true }); return t !== null && t >= 12; } },
];

export const RATING_STEPS = [3.5, 4, 4.5];

// ---------- matching ----------

/** Does a stay pass every filter (destination is applied before, by the page)? */
export function matchesFilters(hotel, f) {
  const price = hotel.pricePerNight;
  if (f.minPrice !== null && price < f.minPrice) return false;
  if (f.maxPrice !== null && price > f.maxPrice) return false;
  if (f.minRating > 0 && !(hotel.reviewCount > 0 && hotel.rating >= f.minRating)) return false;
  if (f.starCategories.length && !f.starCategories.includes(hotel.stars)) return false;
  if (f.propertyTypes.length && !f.propertyTypes.includes(hotel.propertyType)) return false;
  if (!f.deals.every((id) => DEALS.find((d) => d.id === id)?.test(hotel))) return false;
  if (!f.timings.every((id) => TIMINGS.find((t) => t.id === id)?.test(hotel))) return false;
  if (!f.amenities.every((a) => (hotel.amenities ?? []).includes(a))) return false;
  if (!f.houseRules.every((r) => (hotel.policies?.houseRules ?? []).includes(r))) return false;
  return true;
}

export function activeFilterCount(f) {
  return (f.minPrice !== null ? 1 : 0) + (f.maxPrice !== null ? 1 : 0) + (f.minRating > 0 ? 1 : 0)
    + f.deals.length + f.starCategories.length + f.propertyTypes.length + f.amenities.length + f.timings.length + f.houseRules.length;
}

/**
 * Every active filter as a removable chip: [{ key, label, remove(filters) -> filters }].
 * `money` formats a price (passed in so this file stays free of locale code).
 */
export function activeFilterChips(f, money = (n) => String(n)) {
  const chips = [];
  const without = (field, value) => (current) => ({ ...current, [field]: current[field].filter((v) => v !== value) });
  if (f.minPrice !== null) chips.push({ key: 'minPrice', label: `From ${money(f.minPrice)}`, remove: (c) => ({ ...c, minPrice: null }) });
  if (f.maxPrice !== null) chips.push({ key: 'maxPrice', label: `Up to ${money(f.maxPrice)}`, remove: (c) => ({ ...c, maxPrice: null }) });
  if (f.minRating > 0) chips.push({ key: 'minRating', label: `Rated ${f.minRating}+`, remove: (c) => ({ ...c, minRating: 0 }) });
  for (const s of f.starCategories) chips.push({ key: `star-${s}`, label: `${s}-star`, remove: without('starCategories', s) });
  for (const t of f.propertyTypes) chips.push({ key: `type-${t}`, label: t, remove: without('propertyTypes', t) });
  for (const id of f.deals) chips.push({ key: `deal-${id}`, label: DEALS.find((d) => d.id === id)?.label ?? id, remove: without('deals', id) });
  for (const id of f.timings) chips.push({ key: `time-${id}`, label: TIMINGS.find((t) => t.id === id)?.label ?? id, remove: without('timings', id) });
  for (const a of f.amenities) chips.push({ key: `amenity-${a}`, label: a, remove: without('amenities', a) });
  for (const r of f.houseRules) chips.push({ key: `rule-${r}`, label: r, remove: without('houseRules', r) });
  return chips;
}

// ---------- options + live counts ----------

const ANY_OF = new Set(['starCategories', 'propertyTypes']);

/**
 * Every option the stays in `pool` really have, each with the number of stays you would see if you
 * ticked it now (on top of the other filters). Options nobody has are left out.
 */
export function filterFacets(pool, f) {
  const count = (variant) => pool.filter((h) => matchesFilters(h, variant)).length;
  const withOption = (key, value) => {
    const list = f[key];
    if (list.includes(value)) return count(f);
    // "Any of" groups: the count for an option is that option on its own, with everything else kept.
    return count({ ...f, [key]: ANY_OF.has(key) ? [value] : [...list, value] });
  };
  const tally = (values) => [...values.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));

  const amenityTotals = new Map();
  const ruleTotals = new Map();
  const stars = new Map();
  const types = new Map();
  pool.forEach((h) => {
    (h.amenities ?? []).forEach((a) => amenityTotals.set(a, (amenityTotals.get(a) ?? 0) + 1));
    (h.policies?.houseRules ?? []).forEach((r) => ruleTotals.set(r, (ruleTotals.get(r) ?? 0) + 1));
    if (h.stars) stars.set(h.stars, (stars.get(h.stars) ?? 0) + 1);
    if (h.propertyType) types.set(h.propertyType, (types.get(h.propertyType) ?? 0) + 1);
  });

  const prices = pool.map((h) => h.pricePerNight).filter((p) => Number.isFinite(p));
  const rated = pool.filter((h) => h.reviewCount > 0);

  return {
    price: prices.length ? { min: Math.min(...prices), max: Math.max(...prices), all: prices } : null,
    deals: DEALS.filter((d) => pool.some(d.test)).map((d) => ({ id: d.id, label: d.label, count: withOption('deals', d.id) })),
    timings: TIMINGS.filter((t) => pool.some(t.test)).map((t) => ({ id: t.id, label: t.label, count: withOption('timings', t.id) })),
    ratings: rated.length
      ? RATING_STEPS.map((r) => ({ value: r, count: count({ ...f, minRating: r }) }))
      : [],
    stars: [...stars.keys()].sort((a, b) => a - b).map((s) => ({ value: s, count: withOption('starCategories', s) })),
    propertyTypes: tally(types).map(([t]) => ({ value: t, count: withOption('propertyTypes', t) })),
    amenities: tally(amenityTotals).map(([a]) => ({ value: a, count: withOption('amenities', a) })),
    houseRules: tally(ruleTotals).map(([r]) => ({ value: r, count: withOption('houseRules', r) })),
  };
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
