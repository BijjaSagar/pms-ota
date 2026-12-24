// Canonical MakeMyTrip-style hotel URL builders and parsers for listing, details, and review pages.
// Formats:
//   checkin / checkout    -> MMDDYYYY (e.g. 01042027); parser also accepts YYYY-MM-DD
//   roomStayQualifier     -> {adults}e{kids}e (e.g. 2e0e)
//   rsc                   -> {rooms}e{adults}e{kids}e (e.g. 1e2e0e)
//   _uCurrency            -> active navbar currency (INR, USD, EUR, GBP, AED, SGD, JPY)
//   payMode               -> PAS (pay now) | PAH (pay at hotel)
//   hotelId               -> public numeric hotel code (18 digits, e.g. 202611271155581003); slug for demo hotels
//   mtKey                 -> 19-digit opaque key of the chosen room + rate plan (also inside roomCriteria)
//   roomCriteria          -> {roomCode}~|~{mtKey}~|~{roomStayQualifier} (roomCode: 7-digit public room id)
// Query strings are written like MMT: keys in alphabetical order, "~" left as is, spaces as %20.
import { getLocale } from './locale.js';

const COUNTRY_CODE = {
  india: 'IN',
  'united states': 'US',
  'united kingdom': 'GB',
  'united arab emirates': 'AE',
  singapore: 'SG',
  france: 'FR',
  germany: 'DE',
  italy: 'IT',
  spain: 'ES',
  japan: 'JP',
  australia: 'AU',
  canada: 'CA',
};

const COUNTRY_NAME = Object.fromEntries(
  Object.entries(COUNTRY_CODE).map(([name, code]) => [code, name.replace(/\b\w/g, (c) => c.toUpperCase())]),
);

/** "IN" or "india" -> "India" (for searchText "City, Country"). */
function toCountryName(country) {
  const raw = String(country ?? '').trim();
  if (!raw) return '';
  if (/^[A-Z]{2}$/.test(raw)) return COUNTRY_NAME[raw] ?? raw;
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** MMT-style "Solapur, India" (city only when the country is unknown). */
function citySearchText(city, country) {
  const c = String(city ?? '').trim();
  const n = toCountryName(country);
  return c && n ? `${c}, ${n}` : c;
}

/**
 * Serializes params the way MMT links look: keys sorted, "~" kept literal, spaces as %20
 * (URLSearchParams would write %7E and "+"). A literal "+" is already %2B, so this is lossless.
 */
export function toMmtQuery(params) {
  const sorted = new URLSearchParams(params);
  sorted.sort();
  return sorted.toString().replace(/%7E/gi, '~').replace(/\+/g, '%20');
}

/**
 * Opaque 19-digit key for a room + rate plan (MMT's "mtKey"): FNV-1a 64-bit of
 * "{roomId}|{ratePlanCode}". Stable, so the review page can find the plan again by recomputing it.
 */
export function mtKeyFor(roomId, ratePlanCode = 'EP') {
  const input = `${roomId ?? ''}|${ratePlanCode || 'EP'}`;
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return (hash % 10000000000000000000n).toString().padStart(19, '1');
}

/** Public room id used in URLs: the numeric room code, or the internal id for demo rooms. */
export function publicRoomId(room) {
  return room?.roomCode || room?.id || '';
}

// slug -> public numeric hotel code, filled by the catalogue with every hotel / card it loads. Lets links
// built from a slug (home page stays, trip snapshots, reviews) still carry the numeric hotelId.
const hotelCodeOfSlug = new Map();

/** Called by the catalogue with every hotel or card it loads (merged, never cleared). */
export function registerHotelCodes(hotels = []) {
  hotels.forEach((h) => {
    if (h?.slug && h?.hotelCode) hotelCodeOfSlug.set(h.slug, String(h.hotelCode));
  });
}

/** Public hotel id used in URLs: the numeric hotel code (also for a bare slug), else the slug (demo hotels). */
export function publicHotelId(hotelOrSlug) {
  if (!hotelOrSlug) return '';
  if (typeof hotelOrSlug === 'string') return hotelCodeOfSlug.get(hotelOrSlug) || hotelOrSlug;
  return hotelOrSlug.hotelCode || hotelCodeOfSlug.get(hotelOrSlug.slug) || hotelOrSlug.slug || '';
}

/** The rate plan of `room` whose mtKey matches (null when none does). Older keys used the room uuid. */
export function ratePlanForMtKey(room, mtKey) {
  if (!room || !mtKey) return null;
  const key = String(mtKey);
  return (room.ratePlans ?? []).find(
    (plan) => mtKeyFor(publicRoomId(room), plan.code) === key || mtKeyFor(room.id, plan.code) === key,
  ) ?? null;
}

function toCountryCode(country) {
  const raw = String(country ?? '').trim();
  if (!raw) return getLocale().country || 'IN';
  if (/^[A-Z]{2}$/.test(raw)) return raw;
  return COUNTRY_CODE[raw.toLowerCase()] ?? raw;
}

/** Converts ISO "YYYY-MM-DD" -> MMT "MMDDYYYY" (e.g. "2027-01-04" -> "01042027"). */
export function formatMmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? '').trim());
  if (!m) return '';
  return `${m[2]}${m[3]}${m[1]}`;
}

/** Parses either MMT "MMDDYYYY" or ISO "YYYY-MM-DD" into ISO "YYYY-MM-DD". */
export function parseMmtDate(raw) {
  const value = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const m = /^(\d{2})(\d{2})(\d{4})$/.exec(value);
  if (!m) return undefined;
  return `${m[3]}-${m[1]}-${m[2]}`;
}

/** Encodes MMT payMode ("now" -> "PAS", "later" -> "PAH"). */
export function formatPayMode(mode) {
  return mode === 'later' ? 'PAH' : 'PAS';
}

/** Decodes MMT payMode ("PAH" / "later" -> "later", "PAS" / "now" -> "now"). */
export function parsePayMode(raw) {
  const value = String(raw ?? '').trim().toLowerCase();
  if (value === 'pah' || value === 'later') return 'later';
  if (value === 'pas' || value === 'now') return 'now';
  return undefined;
}

/** Builds a compact city locus code like "CTSOL" for "Solapur" (fallback: uppercased slug). */
export function toLocusId(city, type = 'city') {
  const clean = String(city ?? '').trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!clean) return '';
  return type === 'city' ? `CT${clean.slice(0, 3)}` : clean;
}

/** Encodes roomCriteria as "{roomId}~|~{mtKey}~|~{roomStayQualifier}" (MMT layout). */
export function formatRoomCriteria(room, search = {}) {
  if (!room?.id) return '';
  const rsq = `${search.adults ?? 2}e${search.kids ?? 0}e`;
  const roomId = publicRoomId(room);
  return `${roomId}~|~${mtKeyFor(roomId, room.ratePlan || 'EP')}~|~${rsq}`;
}

/**
 * Decodes roomCriteria. The middle part is an mtKey (digits); older links carried the
 * rate plan code there ("EP", "CP"...), which is still understood.
 */
export function parseRoomCriteria(raw) {
  const parts = String(raw ?? '').split('~|~');
  if (parts.length < 2 || !parts[0]) return null;
  const middle = parts[1] || '';
  const isKey = /^\d{10,20}$/.test(middle);
  return {
    roomId: parts[0],
    mtKey: isKey ? middle : null,
    ratePlan: isKey ? null : middle || 'EP',
    qualifier: parts[2] || '',
  };
}

/** Reads MMT-style (and legacy) search params from URLSearchParams into raw search fields. */
export function readSearchFromUrlParams(searchParams) {
  const rsc = /^(\d+)e(\d+)e(\d+)e$/i.exec(String(searchParams.get('rsc') ?? ''));
  const rsq = /^(\d+)e(\d+)e$/i.exec(String(searchParams.get('roomStayQualifier') ?? ''));
  const rooms = rsc ? rsc[1] : searchParams.get('rooms');
  const adults = rsc ? rsc[2] : (rsq ? rsq[1] : searchParams.get('adults'));
  const kids = rsc ? rsc[3] : (rsq ? rsq[2] : searchParams.get('kids'));
  const roomCriteria = parseRoomCriteria(searchParams.get('roomCriteria'));
  // searchText is "City, Country" on detail/review links; the search itself uses the city part.
  const searchText = searchParams.get('searchText');
  return {
    destination: (searchText ? searchText.split(',')[0].trim() : null) ?? searchParams.get('destination') ?? searchParams.get('city') ?? '',
    checkIn: parseMmtDate(searchParams.get('checkin') ?? searchParams.get('checkIn')),
    checkOut: parseMmtDate(searchParams.get('checkout') ?? searchParams.get('checkOut')),
    rooms,
    adults,
    kids,
    currency: searchParams.get('_uCurrency') ?? searchParams.get('currency'),
    roomId: roomCriteria?.roomId ?? searchParams.get('roomId'),
    ratePlan: roomCriteria?.ratePlan ?? searchParams.get('ratePlan'),
    mtKey: roomCriteria?.mtKey ?? searchParams.get('mtKey'),
  };
}

function appendStayQualifiers(params, search) {
  const rooms = search.rooms ?? 1;
  const adults = search.adults ?? 2;
  const kids = search.kids ?? 0;
  params.set('roomStayQualifier', `${adults}e${kids}e`);
  params.set('rsc', `${rooms}e${adults}e${kids}e`);
}

/**
 * Listing filters + page as URL params (on top of the MMT search params). Lists are comma-separated:
 * minPrice, maxPrice, stars=3,4, types=Hotel,Villa, amenities=..., rating=4, deals=true, page=2 (omitted on page 1).
 */
export function appendListingFilters(params, filters = {}, page = 1) {
  if (filters.minPrice != null) params.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice != null) params.set('maxPrice', String(filters.maxPrice));
  if (filters.starCategories?.length) params.set('stars', [...filters.starCategories].sort().join(','));
  if (filters.propertyTypes?.length) params.set('types', filters.propertyTypes.join(','));
  if (filters.amenities?.length) params.set('amenities', filters.amenities.join(','));
  if (filters.minRating > 0) params.set('rating', String(filters.minRating));
  if (filters.deals) params.set('deals', 'true');
  if (Number(page) > 1) params.set('page', String(page));
  return params;
}

const listOf = (raw) => String(raw ?? '').split(',').map((v) => v.trim()).filter(Boolean);
const numberOr = (raw, fallback) => {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/** Reads listing filters + page back from the URL (also the older single `type=` param). */
export function readListingFilters(searchParams) {
  const types = listOf(searchParams.get('types'));
  const legacyType = searchParams.get('type');
  if (legacyType && !types.includes(legacyType)) types.push(legacyType);
  const page = Math.floor(numberOr(searchParams.get('page'), 1));
  return {
    filters: {
      minPrice: numberOr(searchParams.get('minPrice'), null),
      maxPrice: numberOr(searchParams.get('maxPrice'), null),
      starCategories: listOf(searchParams.get('stars')).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 5),
      propertyTypes: types.slice(0, 20),
      amenities: listOf(searchParams.get('amenities')).slice(0, 30),
      minRating: Math.min(5, numberOr(searchParams.get('rating'), 0)),
      deals: searchParams.get('deals') === 'true',
    },
    page: page >= 1 && page <= 500 ? page : 1,
  };
}

export function buildHotelListingParams(search = {}, { sort, type, currency, country, searchType, filters, page } = {}) {
  const locale = getLocale();
  const params = new URLSearchParams();
  const ci = formatMmtDate(search.checkIn);
  const co = formatMmtDate(search.checkOut);
  if (ci) params.set('checkin', ci);
  if (co) params.set('checkout', co);
  const text = String(search.destination ?? '').trim();
  const locusId = text ? toLocusId(text, 'city') : '';
  if (locusId) params.set('city', locusId);
  params.set('country', toCountryCode(country ?? locale.country));
  if (locusId) {
    params.set('locusId', locusId);
    params.set('locusType', 'city');
  }
  appendStayQualifiers(params, search);
  if (text) params.set('searchText', text);
  params.set('searchType', searchType || (text ? 'E' : 'D'));
  params.set('_uCurrency', currency || locale.currency || 'INR');
  params.set('unified', 'true');
  if (sort && sort !== 'recommended') params.set('sort', sort);
  if (type) params.set('type', type);
  if (filters || page) appendListingFilters(params, filters ?? {}, page ?? 1);
  params.sort();
  return params;
}

export function hotelListingUrl(search = {}, opts = {}) {
  const qs = toMmtQuery(buildHotelListingParams(search, opts));
  return qs ? `/hotels/hotel-listing?${qs}` : '/hotels/hotel-listing';
}

export function buildHotelDetailsParams(hotelOrSlug, search = {}, { currency, rank, searchType } = {}) {
  const locale = getLocale();
  const isObj = hotelOrSlug && typeof hotelOrSlug === 'object';
  const slug = publicHotelId(isObj ? hotelOrSlug : String(hotelOrSlug ?? ''));
  const city = isObj ? hotelOrSlug.location?.city : '';
  const country = isObj ? toCountryCode(hotelOrSlug.location?.country) : (locale.country || 'IN');
  const lat = isObj ? hotelOrSlug.coordinates?.lat : undefined;
  const lng = isObj ? hotelOrSlug.coordinates?.lng : undefined;
  const locusId = city ? toLocusId(city, 'city') : '';

  const params = new URLSearchParams();
  const ci = formatMmtDate(search.checkIn);
  const co = formatMmtDate(search.checkOut);
  if (ci) params.set('checkin', ci);
  if (co) params.set('checkout', co);
  if (locusId) params.set('city', locusId);
  if (country) params.set('country', country);
  if (locusId) {
    params.set('locusId', locusId);
    params.set('locusType', 'city');
  }
  appendStayQualifiers(params, search);
  const searchText = citySearchText(city || String(search.destination ?? '').trim(), country);
  if (searchText) params.set('searchText', searchText);
  params.set('searchType', searchType || 'E');
  params.set('unified', 'true');
  if (slug) params.set('hotelId', slug);
  params.set('_uCurrency', currency || locale.currency || 'INR');
  if (typeof lat === 'number' && Number.isFinite(lat)) params.set('lat', String(lat));
  if (typeof lng === 'number' && Number.isFinite(lng)) params.set('lng', String(lng));
  if (rank != null) params.set('rank', String(rank));
  params.sort();
  return params;
}

export function hotelDetailsUrl(hotelOrSlug, search = {}, opts = {}) {
  const qs = toMmtQuery(buildHotelDetailsParams(hotelOrSlug, search, opts));
  return qs ? `/hotels/hotel-details?${qs}` : '/hotels/hotel-details';
}

export function buildHotelReviewParams(hotel, room, search = {}, { currency, payMode = 'now', rank, searchType } = {}) {
  const locale = getLocale();
  const params = new URLSearchParams();
  params.set('_uCurrency', currency || locale.currency || 'INR');
  const ci = formatMmtDate(search.checkIn);
  const co = formatMmtDate(search.checkOut);
  if (ci) params.set('checkin', ci);
  if (co) params.set('checkout', co);
  const city = hotel?.location?.city ?? '';
  const locusId = city ? toLocusId(city, 'city') : '';
  if (locusId) params.set('city', locusId);
  params.set('country', toCountryCode(hotel?.location?.country));
  params.set('detailsunified', 'false');
  if (publicHotelId(hotel)) params.set('hotelId', publicHotelId(hotel));
  const lat = hotel?.coordinates?.lat;
  const lng = hotel?.coordinates?.lng;
  if (typeof lat === 'number' && Number.isFinite(lat)) params.set('lat', String(lat));
  if (typeof lng === 'number' && Number.isFinite(lng)) params.set('lng', String(lng));
  if (locusId) {
    params.set('locusId', locusId);
    params.set('locusType', 'city');
  }
  if (room?.id) params.set('mtKey', mtKeyFor(publicRoomId(room), room.ratePlan || 'EP'));
  params.set('payMode', formatPayMode(payMode));
  if (rank != null) params.set('rank', String(rank));
  params.set('regionNearByExp', '3');
  const criteria = formatRoomCriteria(room, search);
  if (criteria) params.set('roomCriteria', criteria);
  appendStayQualifiers(params, search);
  const searchText = citySearchText(city || String(search.destination ?? '').trim(), hotel?.location?.country);
  if (searchText) params.set('searchText', searchText);
  params.set('searchType', searchType || 'E');
  params.set('suppDetail', '');
  params.set('unified', 'true');
  params.sort();
  return params;
}

export function hotelReviewUrl(hotel, room, search = {}, opts = {}) {
  const qs = toMmtQuery(buildHotelReviewParams(hotel, room, search, opts));
  return qs ? `/hotels/hotel-review?${qs}` : '/hotels/hotel-review';
}
