// Public hotel catalogue: approved Partner Hub properties (GET /hotels). No sign-in needed.
// Photo fields arrive as API paths and are turned into full URLs here.
import { API_BASE, publicApi } from './client.js';

const toUrl = (path) => (path ? `${API_BASE}${path}` : null);

function withUrls(hotel) {
  const images = hotel.images.map(toUrl);
  return {
    ...hotel,
    images,
    // The same photos with their category (room name / tag) for the guest gallery.
    photos: (hotel.photos ?? hotel.images.map((url) => ({ url, category: 'Property', caption: null })))
      .map((photo) => ({ ...photo, url: toUrl(photo.url) })),
    rooms: hotel.rooms.map((room) => ({
      ...room,
      image: toUrl(room.image) ?? images[0] ?? null,
      images: (room.images ?? []).map(toUrl),
    })),
  };
}

/** fresh: skip the browser's 60 s HTTP cache (after a price change or a new offer). */
export async function fetchHotels(signal, { fresh = false } = {}) {
  const hotels = await publicApi.get('/hotels', { signal, ...(fresh ? { cache: 'no-store' } : {}) });
  return hotels.map(withUrls);
}

export async function fetchHotel(slug, signal) {
  return withUrls(await publicApi.get(`/hotels/${encodeURIComponent(slug)}`, { signal }));
}
