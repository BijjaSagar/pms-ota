// Public hotel catalogue (no sign-in). Everything is loaded on demand:
//   GET /hotels/search   one page of hotel cards + filter facets for a listing
//   GET /hotels/suggest  destination / hotel suggestions while typing
//   GET /hotels/cards    cards for a list of hotel codes or slugs (wishlist)
//   GET /hotels/:slugOrCode  one hotel's full details (rooms, photos, policies)
// Photo fields arrive as API paths and are turned into full URLs here.
// The whole catalogue is never downloaded: every page asks only for what it shows.
import { API_BASE, publicApi } from './client.js';
import { displayName } from '../utils/displayName.js';

const toUrl = (path) => {
  if (!path) return null;
  if (/^(https?:|data:|blob:)/.test(path) || path.startsWith(`${API_BASE}/`)) return path;
  return `${API_BASE}${path}`;
};

/** Full hotel details with absolute photo URLs. */
export function withUrls(hotel) {
  const images = (hotel.images ?? []).map(toUrl).filter(Boolean);
  return {
    ...hotel,
    name: displayName(hotel.name),
    images,
    // The same photos with their category (room name / tag) for the guest gallery.
    photos: (hotel.photos ?? images.map((url) => ({ url, category: 'Property', caption: null })))
      .map((photo) => ({ ...photo, url: toUrl(photo.url), category: displayName(photo.category) || photo.category })),
    rooms: (hotel.rooms ?? []).map((room) => ({
      ...room,
      name: displayName(room.name),
      image: toUrl(room.image) ?? images[0] ?? null,
      images: (room.images ?? []).map(toUrl),
    })),
  };
}

/**
 * A hotel card (search / cards endpoints) with absolute photo URLs, plus `pricePerNight`
 * so code written for full hotels (price sorts, map pins) keeps reading one field.
 */
export function cardWithUrls(card) {
  const images = (card.images ?? []).map(toUrl).filter(Boolean);
  const image = toUrl(card.image) ?? images[0] ?? null;
  return {
    ...card,
    name: displayName(card.name),
    isCard: true,
    image,
    images: images.length ? images : (image ? [image] : []),
    popularAmenities: card.popularAmenities ?? [],
    tags: card.tags ?? [],
    location: card.location ?? { city: '', region: '', country: '' },
    pricePerNight: card.price?.perNight ?? null,
    soldOut: Boolean(card.soldOut),
  };
}

// ---------- public calls ----------

const toQueryString = (params) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === false) return;
    qs.set(key, Array.isArray(value) ? value.join(',') : String(value));
  });
  return qs.toString();
};

/**
 * One page of listing results. `query` uses the API's names:
 * { checkIn, checkOut, rooms, adults, kids, searchText, locusId, sort, minPrice, maxPrice, stars[], types[],
 *   amenities[], rating, deals, page, limit }. Dates are ISO here and sent MMT-style (MMDDYYYY).
 */
export async function searchHotels(query, { signal, fresh = false } = {}) {
  const mmt = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '') ? `${iso.slice(5, 7)}${iso.slice(8, 10)}${iso.slice(0, 4)}` : undefined);
  const { checkIn, checkOut, rooms = 1, adults = 2, kids = 0, ...rest } = query;
  const qs = toQueryString({
    ...rest,
    checkin: mmt(checkIn),
    checkout: mmt(checkOut),
    rsc: `${rooms}e${adults}e${kids}e`,
    roomStayQualifier: `${adults}e${kids}e`,
  });
  const data = await publicApi.get(`/hotels/search?${qs}`, { signal, ...(fresh ? { cache: 'no-store' } : {}) });
  return { ...data, items: (data?.items ?? []).map(cardWithUrls) };
}

/** Suggestions for 2+ typed characters: [{ type: 'city'|'area'|'hotel', label, sublabel, locusId, city, country, hotelCode?, slug? }]. */
export async function suggestDestinations(q, { signal } = {}) {
  const text = String(q ?? '').trim();
  if (text.length < 2) return [];
  const data = await publicApi.get(`/hotels/suggest?${toQueryString({ q: text.slice(0, 60) })}`, { signal });
  return data?.items ?? [];
}

/** Cards for hotel codes or slugs (max 50 per call; longer lists are split). */
export async function fetchHotelCards(ids, { signal } = {}) {
  const refs = [...new Set((ids ?? []).filter(Boolean).map(String))];
  if (!refs.length) return [];
  const chunks = [];
  for (let i = 0; i < refs.length; i += 50) chunks.push(refs.slice(i, i + 50));
  const pages = await Promise.all(chunks.map((chunk) => publicApi.get(`/hotels/cards?${toQueryString({ ids: chunk })}`, { signal })));
  return pages.flatMap((data) => (data?.items ?? []).map(cardWithUrls));
}

/** One hotel's full details by slug or public 18-digit hotel code. fresh: skip the 60 s HTTP cache. */
export async function fetchHotel(slugOrCode, { signal, fresh = false } = {}) {
  const key = String(slugOrCode ?? '').trim();
  return withUrls(await publicApi.get(`/hotels/${encodeURIComponent(key)}`, { signal, ...(fresh ? { cache: 'no-store' } : {}) }));
}

/**
 * The server's price of a stay (POST /hotels/:slug/quote): night by night, so
 * weekend and calendar rates, extra guests, offers and taxes match checkout.
 */
export async function fetchStayQuote(slug, body, { signal } = {}) {
  return publicApi.post(`/hotels/${encodeURIComponent(slug)}/quote`, body, { signal });
}
