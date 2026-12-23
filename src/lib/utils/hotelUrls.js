// Canonical MakeMyTrip-style hotel URL builders and parsers for listing, details, and review pages.
// Formats:
//   checkin / checkout    -> MMDDYYYY (e.g. 01042027); parser also accepts YYYY-MM-DD
//   roomStayQualifier     -> {adults}e{kids}e (e.g. 2e0e)
//   rsc                   -> {rooms}e{adults}e{kids}e (e.g. 1e2e0e)
//   _uCurrency            -> active navbar currency (INR, USD, EUR, GBP, AED, SGD, JPY)
//   payMode               -> PAS (pay now) | PAH (pay at hotel)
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

/** Encodes roomCriteria as "{roomId}~|~{ratePlan}~|~{roomStayQualifier}". */
export function formatRoomCriteria(room, search = {}) {
  if (!room?.id) return '';
  const plan = room.ratePlan || 'EP';
  const rsq = `${search.adults ?? 2}e${search.kids ?? 0}e`;
  return `${room.id}~|~${plan}~|~${rsq}`;
}

/** Decodes roomCriteria "{roomId}~|~{ratePlan}~|~{roomStayQualifier}" back into parts. */
export function parseRoomCriteria(raw) {
  const parts = String(raw ?? '').split('~|~');
  if (parts.length < 2 || !parts[0]) return null;
  return { roomId: parts[0], ratePlan: parts[1] || 'EP', qualifier: parts[2] || '' };
}

/** Reads MMT-style (and legacy) search params from URLSearchParams into raw search fields. */
export function readSearchFromUrlParams(searchParams) {
  const rsc = /^(\d+)e(\d+)e(\d+)e$/i.exec(String(searchParams.get('rsc') ?? ''));
  const rsq = /^(\d+)e(\d+)e$/i.exec(String(searchParams.get('roomStayQualifier') ?? ''));
  const rooms = rsc ? rsc[1] : searchParams.get('rooms');
  const adults = rsc ? rsc[2] : (rsq ? rsq[1] : searchParams.get('adults'));
  const kids = rsc ? rsc[3] : (rsq ? rsq[2] : searchParams.get('kids'));
  const roomCriteria = parseRoomCriteria(searchParams.get('roomCriteria'));
  return {
    destination: searchParams.get('searchText') ?? searchParams.get('destination') ?? searchParams.get('city') ?? '',
    checkIn: parseMmtDate(searchParams.get('checkin') ?? searchParams.get('checkIn')),
    checkOut: parseMmtDate(searchParams.get('checkout') ?? searchParams.get('checkOut')),
    rooms,
    adults,
    kids,
    currency: searchParams.get('_uCurrency') ?? searchParams.get('currency'),
    roomId: roomCriteria?.roomId ?? searchParams.get('roomId'),
    ratePlan: roomCriteria?.ratePlan ?? searchParams.get('ratePlan'),
  };
}

function appendStayQualifiers(params, search) {
  const rooms = search.rooms ?? 1;
  const adults = search.adults ?? 2;
  const kids = search.kids ?? 0;
  params.set('roomStayQualifier', `${adults}e${kids}e`);
  params.set('rsc', `${rooms}e${adults}e${kids}e`);
}

export function buildHotelListingParams(search = {}, { sort, type, currency, country, searchType } = {}) {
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
  return params;
}

export function hotelListingUrl(search = {}, opts = {}) {
  const qs = buildHotelListingParams(search, opts).toString();
  return qs ? `/hotels/hotel-listing?${qs}` : '/hotels/hotel-listing';
}

export function buildHotelDetailsParams(hotelOrSlug, search = {}, { currency, rank, searchType } = {}) {
  const locale = getLocale();
  const isObj = hotelOrSlug && typeof hotelOrSlug === 'object';
  const slug = isObj ? hotelOrSlug.slug : String(hotelOrSlug ?? '');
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
  const searchText = String(search.destination ?? '').trim() || city;
  if (searchText) params.set('searchText', searchText);
  params.set('searchType', searchType || 'E');
  params.set('unified', 'true');
  if (slug) params.set('hotelId', slug);
  params.set('_uCurrency', currency || locale.currency || 'INR');
  if (typeof lat === 'number' && Number.isFinite(lat)) params.set('lat', String(lat));
  if (typeof lng === 'number' && Number.isFinite(lng)) params.set('lng', String(lng));
  if (rank != null) params.set('rank', String(rank));
  return params;
}

export function hotelDetailsUrl(hotelOrSlug, search = {}, opts = {}) {
  const qs = buildHotelDetailsParams(hotelOrSlug, search, opts).toString();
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
  if (hotel?.slug) params.set('hotelId', hotel.slug);
  const lat = hotel?.coordinates?.lat;
  const lng = hotel?.coordinates?.lng;
  if (typeof lat === 'number' && Number.isFinite(lat)) params.set('lat', String(lat));
  if (typeof lng === 'number' && Number.isFinite(lng)) params.set('lng', String(lng));
  if (locusId) {
    params.set('locusId', locusId);
    params.set('locusType', 'city');
  }
  params.set('payMode', formatPayMode(payMode));
  if (rank != null) params.set('rank', String(rank));
  const criteria = formatRoomCriteria(room, search);
  if (criteria) params.set('roomCriteria', criteria);
  appendStayQualifiers(params, search);
  const searchText = String(search.destination ?? '').trim() || city;
  if (searchText) params.set('searchText', searchText);
  params.set('searchType', searchType || 'E');
  params.set('unified', 'true');
  return params;
}

export function hotelReviewUrl(hotel, room, search = {}, opts = {}) {
  const qs = buildHotelReviewParams(hotel, room, search, opts).toString();
  return qs ? `/hotels/hotel-review?${qs}` : '/hotels/hotel-review';
}
