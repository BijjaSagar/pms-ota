// Wishlists live on the traveller's account (synced across devices), never in browser storage.
// Signed in: loaded from /me/wishlists; hearts update at once (optimistic) and roll back with a
// short message if the server says no. Signed out: a heart opens Sign in, and the stay is saved
// right after the guest signs in. Public API unchanged for the hotel cards, home, details and header.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WishlistContext } from './wishlist-context';
import { useCatalogue } from './useCatalogue.js';
import { useAuth } from './useAuth.js';
import * as api from '../api/wishlists.js';
import { searchHotels } from '../api/catalogue.js';
import { toUserMessage } from '../api/userMessage.js';

// Keys of the old browser-only wishlist; removed once so existing browsers are cleaned.
const LEGACY_KEYS = ['triponx.wishlist.v1', 'triponx.wishlists.v1'];
const TOAST_MS = 4000;
const SIGN_IN_MESSAGE = 'Sign in to save stays to your wishlist. They’ll be there on all your devices.';

function cityMatchesHotelName(cityName, hotel) {
  const target = cityName.trim().toLowerCase();
  if (!target) return false;
  const hotelCity = String(hotel.location?.city ?? '').toLowerCase();
  const hotelCountry = String(hotel.location?.country ?? '').toLowerCase();
  const hotelName = String(hotel.name ?? '').toLowerCase();
  return hotelCity.includes(target) || hotelCountry.includes(target) || hotelName.includes(target);
}

const errorText = (error, fallback) => toUserMessage(error, { fallback });

/** Apply a saved / not-saved change for one stay to the default list. */
function withSaved(lists, hotelId, saved) {
  return lists.map((list) => {
    if (!list.isDefault) return list;
    const rest = list.hotelIds.filter((id) => id !== hotelId);
    return { ...list, hotelIds: saved ? [hotelId, ...rest] : rest };
  });
}

const toastStyle = {
  position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 1200,
  maxWidth: 'calc(100vw - 32px)', width: 'max-content', padding: '12px 18px', borderRadius: 14,
  background: '#1c1917', color: '#fff', fontSize: 14, lineHeight: 1.4, boxShadow: '0 12px 32px rgba(0,0,0,.22)',
};

function WishlistProvider({ children }) {
  const { getHotelById } = useCatalogue();
  const { travellerId, authOpen, openAuth } = useAuth();
  const [lists, setLists] = useState([]);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState(null);
  const pending = useRef(null); // stay to save once the guest has signed in
  const chains = useRef(new Map()); // per-stay request queue, so quick taps reach the server in order
  const account = useRef(null); // ignore answers that arrive after the account changed

  const notify = useCallback((message, tone = 'error') => setToast({ message, tone, at: Date.now() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // Clean the old browser-only copy once.
  useEffect(() => {
    try { LEGACY_KEYS.forEach((key) => window.localStorage.removeItem(key)); } catch { /* storage blocked */ }
  }, []);

  // hotel id -> public hotel code / slug: from the saved lists, else from any card or hotel loaded on screen.
  const knownRefs = useRef(new Map());
  const hotelRef = useCallback((hotelId) => {
    const known = knownRefs.current.get(hotelId);
    if (known) return known;
    const hotel = getHotelById(hotelId);
    const ref = hotel?.hotelCode || hotel?.slug || null;
    if (ref) knownRefs.current.set(hotelId, ref);
    return ref;
  }, [getHotelById]);

  /** Server call for one stay, queued behind earlier taps on the same stay; rolls back on failure. */
  const sendSaved = useCallback((hotelId, saved) => {
    const ref = hotelRef(hotelId);
    if (!ref) {
      setLists((current) => withSaved(current, hotelId, !saved));
      notify('This stay can’t be saved right now. Please try again in a moment.');
      return Promise.resolve(false);
    }
    const owner = account.current;
    const previous = chains.current.get(hotelId) ?? Promise.resolve();
    const next = previous
      .then(() => (saved ? api.saveStay(ref) : api.removeStay(ref)))
      .then(() => true)
      .catch((error) => {
        if (account.current !== owner) return false;
        setLists((current) => withSaved(current, hotelId, !saved));
        notify(errorText(error, saved
          ? 'We couldn’t save this stay. Check your connection and try again.'
          : 'We couldn’t remove this stay. Check your connection and try again.'));
        return false;
      });
    chains.current.set(hotelId, next);
    next.finally(() => { if (chains.current.get(hotelId) === next) chains.current.delete(hotelId); });
    return next;
  }, [hotelRef, notify]);

  // Load on sign-in, clear on sign-out. Finishes a save the guest asked for before signing in.
  useEffect(() => {
    account.current = travellerId;
    chains.current = new Map();
    setLists([]);
    if (!travellerId) { setReady(true); return undefined; }
    setReady(false);
    let live = true;
    api.listWishlists()
      .then((found) => {
        if (!live) return;
        found.forEach((list) => Object.entries(list.refs ?? {}).forEach(([id, ref]) => knownRefs.current.set(id, ref)));
        setLists(found);
        const hotelId = pending.current;
        pending.current = null;
        if (hotelId) {
          const already = found.some((list) => list.isDefault && list.hotelIds.includes(hotelId));
          if (!already) {
            setLists((current) => withSaved(current, hotelId, true));
            sendSaved(hotelId, true).then((ok) => { if (ok) notify('Saved to your wishlist.', 'info'); });
          }
        }
      })
      .catch((error) => {
        if (!live) return;
        pending.current = null;
        notify(errorText(error, 'We couldn’t load your wishlist. Please refresh the page to try again.'));
      })
      .finally(() => { if (live) setReady(true); });
    return () => { live = false; };
    // sendSaved / notify are stable enough; reloading only follows the signed-in account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travellerId]);

  // Sign-in closed without signing in: forget the pending save.
  useEffect(() => {
    if (!authOpen && !travellerId) pending.current = null;
  }, [authOpen, travellerId]);

  const defaultList = lists.find((list) => list.isDefault);
  const ids = useMemo(() => defaultList?.hotelIds ?? [], [defaultList]);
  const idSet = useMemo(() => new Set(ids), [ids]);
  const wishlists = useMemo(
    () => lists.filter((list) => !list.isDefault).map(({ id, name, hotelIds }) => ({ id, name, hotelIds })),
    [lists],
  );

  const isSaved = useCallback((hotelId) => idSet.has(hotelId), [idSet]);
  /** Public hotel code / slug of a saved stay (for GET /hotels/cards), or null. */
  const refOf = useCallback((hotelId) => hotelRef(hotelId), [hotelRef]);

  const askToSignIn = useCallback((hotelId) => {
    pending.current = hotelId;
    openAuth('login', SIGN_IN_MESSAGE);
  }, [openAuth]);

  const toggleWishlist = useCallback((hotelId) => {
    if (!hotelId) return;
    if (!travellerId) { askToSignIn(hotelId); return; }
    const saved = !idSet.has(hotelId);
    setLists((current) => withSaved(current, hotelId, saved));
    sendSaved(hotelId, saved);
  }, [travellerId, idSet, askToSignIn, sendSaved]);

  const removeFromWishlist = useCallback((hotelId) => {
    if (!travellerId || !idSet.has(hotelId)) return;
    setLists((current) => withSaved(current, hotelId, false));
    sendSaved(hotelId, false);
  }, [travellerId, idSet, sendSaved]);

  const clearWishlist = useCallback(() => {
    if (!travellerId) return;
    const before = lists;
    const owner = account.current;
    setLists((current) => current.map((list) => (list.isDefault ? { ...list, hotelIds: [] } : list)));
    api.clearList().catch((error) => {
      if (account.current !== owner) return;
      setLists(before);
      notify(errorText(error, 'We couldn’t clear your wishlist. Please try again.'));
    });
  }, [travellerId, lists, notify]);

  /** Resolves to the new list ({ id, name, hotelIds }); rejects with the server's message. */
  const createWishlist = useCallback(async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    if (!travellerId) { openAuth('login', 'Sign in to create a wishlist.'); return null; }
    // Same behaviour as before: a list named after a place starts with the stays there (one search, best effort).
    const found = await searchHotels({ searchText: trimmed, sort: 'popularity', limit: 40 })
      .then((data) => data.items)
      .catch(() => []);
    const matching = found.filter((hotel) => cityMatchesHotelName(trimmed, hotel));
    matching.forEach((hotel) => { if (hotel.id) knownRefs.current.set(hotel.id, hotel.hotelCode || hotel.slug); });
    const hotelRefs = matching.map((hotel) => hotel.hotelCode || hotel.slug).filter(Boolean);
    const created = await api.createWishlist(trimmed, [...new Set(hotelRefs)].slice(0, 200));
    Object.entries(created.refs ?? {}).forEach(([id, ref]) => knownRefs.current.set(id, ref));
    setLists((current) => {
      const [first, ...rest] = current;
      return first?.isDefault ? [first, created, ...rest] : [created, ...current];
    });
    return { id: created.id, name: created.name, hotelIds: created.hotelIds };
  }, [travellerId, openAuth]);

  const deleteWishlist = useCallback((wishlistId) => {
    if (!travellerId) return;
    const before = lists;
    const owner = account.current;
    setLists((current) => current.filter((list) => list.id !== wishlistId || list.isDefault));
    api.deleteWishlist(wishlistId).catch((error) => {
      if (account.current !== owner) return;
      // Already gone (e.g. deleted on another device) is fine.
      if (error?.status === 404) return;
      setLists(before);
      notify(errorText(error, 'We couldn’t delete this wishlist. Please try again.'));
    });
  }, [travellerId, lists, notify]);

  const value = useMemo(
    () => ({
      ids,
      wishlists,
      count: ids.length,
      ready,
      signedIn: Boolean(travellerId),
      isSaved,
      refOf,
      toggleWishlist,
      removeFromWishlist,
      clearWishlist,
      createWishlist,
      deleteWishlist,
    }),
    [ids, wishlists, ready, travellerId, isSaved, refOf, toggleWishlist, removeFromWishlist, clearWishlist, createWishlist, deleteWishlist],
  );

  return (
    <WishlistContext.Provider value={value}>
      {children}
      {toast ? (
        <div key={toast.at} className="wl-toast" role={toast.tone === 'error' ? 'alert' : 'status'} aria-live={toast.tone === 'error' ? 'assertive' : 'polite'} style={toastStyle}>
          {toast.message}
        </div>
      ) : null}
    </WishlistContext.Provider>
  );
}

export { WishlistProvider };
