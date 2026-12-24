// Traveller wishlists, saved on the account (/api/v1/me/wishlists) so they sync across devices.
// Nothing is kept in browser storage. `hotel` is the public hotel id (18 digits) or the hotel slug;
// "default" is the heart-button list ("Saved stays").
import { travellerApi } from '../context/AuthProvider.jsx';

export const DEFAULT_LIST = 'default';

const enc = encodeURIComponent;

/**
 * Server list -> { id, name, isDefault, hotelIds, refs } (hotelIds are catalogue hotel ids;
 * refs maps each to its public hotel code or slug, used to load the cards and to save / remove).
 */
export function wishlistFromApi(list) {
  const items = list.items ?? [];
  return {
    id: list.id,
    name: list.name,
    isDefault: Boolean(list.isDefault),
    hotelIds: items.map((item) => item.hotelId),
    refs: Object.fromEntries(items.map((item) => [item.hotelId, item.hotelCode || item.slug]).filter(([, ref]) => ref)),
  };
}

export const listWishlists = async () => (await travellerApi.get('/me/wishlists')).map(wishlistFromApi);

export const createWishlist = async (name, hotels = []) =>
  wishlistFromApi(await travellerApi.post('/me/wishlists', { name, hotels }));

export const renameWishlist = async (id, name) =>
  wishlistFromApi(await travellerApi.patch(`/me/wishlists/${enc(id)}`, { name }));

export const deleteWishlist = (id) => travellerApi.del(`/me/wishlists/${enc(id)}`);

export const saveStay = (hotel, listId = DEFAULT_LIST) =>
  travellerApi.put(`/me/wishlists/${enc(listId)}/items/${enc(hotel)}`);

export const removeStay = (hotel, listId = DEFAULT_LIST) =>
  travellerApi.del(`/me/wishlists/${enc(listId)}/items/${enc(hotel)}`);

export const clearList = (listId = DEFAULT_LIST) => travellerApi.del(`/me/wishlists/${enc(listId)}/items`);
