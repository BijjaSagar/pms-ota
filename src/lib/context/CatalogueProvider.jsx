// The hotel catalogue, loaded on demand (never the whole list):
//   - full hotel details by slug or public hotel code (GET /hotels/:slugOrCode), one request per hotel,
//     shared by every page that asks (in-flight requests are deduplicated);
//   - hotel cards from listings / home / wishlist (search results are handed in with rememberCards, the
//     wishlist asks GET /hotels/cards for the ones it has not seen).
// Same names as before for callers: getHotelBySlug(slugOrCode) / getHotelById(id) return what is cached
// (undefined while loading; getHotelBySlug also starts the request). Hooks in ./useHotel.js:
// useHotel(slugOrCode) -> { hotel, loading, error, notFound } and useHotelCards(refs).
// refresh() re-fetches the hotels on screen, bypassing the HTTP cache (checkout after a 409 price change),
// and bumps `refreshToken` so listings re-run their search. Returning to the tab re-syncs quietly.
// Every hotel and card loaded is registered with hotelUrls so links built from a slug carry the hotelId.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ApiError } from '../api/client.js';
import { fetchHotel, fetchHotelCards } from '../api/catalogue.js';
import { CatalogueContext } from './catalogue-context.js';
import { registerHotelCodes } from '../utils/hotelUrls.js';
import { toUserMessage } from '../api/userMessage.js';

const FOCUS_REFRESH_COOLDOWN_MS = 30_000;
const isAdminRoute = (pathname = '') => pathname === '/admin' || pathname.startsWith('/admin/');
const norm = (key) => {
  const value = String(key ?? '').trim();
  return /^\d+$/.test(value) ? value : value.toLowerCase();
};

function createStore(onChange) {
  const details = new Map(); // key (slug / code / requested key) -> { status, hotel, error, promise }
  const byId = new Map(); // hotel id -> full hotel
  const cards = new Map(); // id / slug / code -> card
  const missingCards = new Set(); // refs the cards endpoint did not return (delisted)
  const cardsInFlight = new Set();
  const failedCards = new Set(); // refs whose last request failed (network / server)
  const activeHotels = new Map(); // key -> mounted useHotel count
  const activeCards = new Map(); // ref -> mounted useHotelCards count
  let cardsError = '';

  const indexHotel = (hotel, entry, requested) => {
    [requested, hotel.slug, hotel.hotelCode].filter(Boolean).forEach((k) => details.set(norm(k), entry));
    if (hotel.id) byId.set(hotel.id, hotel);
  };

  const rememberCards = (list = []) => {
    list.forEach((card) => {
      if (!card) return;
      [card.id, card.slug, card.hotelCode].filter(Boolean).forEach((k) => { cards.set(norm(k), card); missingCards.delete(norm(k)); });
    });
    registerHotelCodes(list);
  };

  const loadHotel = (key, { fresh = false } = {}) => {
    const k = norm(key);
    if (!k) return Promise.resolve(undefined);
    const existing = details.get(k);
    if (existing?.promise) return existing.promise;
    if (existing?.status === 'ready' && !fresh) return Promise.resolve(existing.hotel);
    if (existing?.status === 'notfound' && !fresh) return Promise.resolve(undefined);
    const promise = fetchHotel(k, { fresh })
      .then((hotel) => {
        const entry = { status: 'ready', hotel, error: '' };
        indexHotel(hotel, entry, k);
        registerHotelCodes([hotel]);
        onChange();
        return hotel;
      })
      .catch((error) => {
        const previous = details.get(k);
        if (previous?.hotel) {
          // A background re-sync failed: keep showing what we had.
          details.set(k, { status: 'ready', hotel: previous.hotel, error: '' });
        } else if (error instanceof ApiError && error.status === 404) {
          details.set(k, { status: 'notfound', hotel: undefined, error: '' });
        } else {
          details.set(k, { status: 'error', hotel: undefined, error: toUserMessage(error, { fallback: 'We couldn’t load this stay. Please try again.' }) });
        }
        onChange();
        return undefined;
      });
    details.set(k, { status: existing?.hotel ? 'ready' : 'loading', hotel: existing?.hotel, error: '', promise });
    return promise;
  };

  const loadCards = (refs = [], { fresh = false } = {}) => {
    const wanted = [...new Set(refs.filter(Boolean).map(norm))]
      .filter((r) => !cardsInFlight.has(r) && (fresh || (!cards.has(r) && !missingCards.has(r) && !details.get(r)?.hotel)));
    if (!wanted.length) return Promise.resolve();
    wanted.forEach((r) => cardsInFlight.add(r));
    return fetchHotelCards(wanted)
      .then((list) => {
        rememberCards(list);
        wanted.forEach((r) => { failedCards.delete(r); if (!cards.has(r)) missingCards.add(r); });
        cardsError = '';
      })
      .catch((error) => {
        wanted.forEach((r) => failedCards.add(r));
        cardsError = toUserMessage(error, { fallback: 'We couldn’t load these stays. Please try again.' });
      })
      .finally(() => {
        wanted.forEach((r) => cardsInFlight.delete(r));
        onChange();
      });
  };

  const retain = (map, keys) => {
    const ks = keys.map(norm).filter(Boolean);
    ks.forEach((k) => map.set(k, (map.get(k) ?? 0) + 1));
    return () => ks.forEach((k) => {
      const n = (map.get(k) ?? 1) - 1;
      if (n <= 0) map.delete(k); else map.set(k, n);
    });
  };

  return {
    loadHotel,
    loadCards,
    rememberCards,
    hotelState: (key) => details.get(norm(key)),
    hotelById: (id) => byId.get(id),
    cardFor: (ref) => {
      const k = norm(ref);
      return details.get(k)?.hotel ?? cards.get(k);
    },
    cardMissing: (ref) => missingCards.has(norm(ref)),
    cardFailed: (ref) => failedCards.has(norm(ref)) && !cardsInFlight.has(norm(ref)),
    cardsError: () => cardsError,
    retainHotel: (key) => retain(activeHotels, [key]),
    retainCards: (refs) => retain(activeCards, refs),
    refreshActive: () => {
      [...activeHotels.keys()].forEach((k) => loadHotel(k, { fresh: true }));
      if (activeCards.size) loadCards([...activeCards.keys()], { fresh: true });
    },
  };
}

export function CatalogueProvider({ children }) {
  const { pathname } = useLocation();
  const skipOnAdmin = isAdminRoute(pathname);
  const [version, setVersion] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const lastSync = useRef(Date.now());
  const storeRef = useRef(null);
  if (!storeRef.current) storeRef.current = createStore(() => setVersion((v) => v + 1));
  const store = storeRef.current;

  const refresh = useCallback(() => {
    lastSync.current = Date.now();
    store.refreshActive();
    setRefreshToken((t) => t + 1);
  }, [store]);

  // Back on the tab after a while: re-sync what is on screen (Partner Hub edits show up without a reload).
  useEffect(() => {
    if (skipOnAdmin) return undefined;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSync.current < FOCUS_REFRESH_COOLDOWN_MS) return;
      refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [skipOnAdmin, refresh]);

  // Starts the request during render, but only touches React state once it settles.
  const getHotelBySlug = useCallback((slugOrCode) => {
    if (!slugOrCode) return undefined;
    const state = store.hotelState(slugOrCode);
    if (!state) store.loadHotel(slugOrCode);
    return state?.hotel;
    // version: a new function after each load, so memoised callers re-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const getHotelById = useCallback((id) => store.hotelById(id) ?? store.cardFor(id), [store, version]);

  const value = useMemo(() => ({
    // Kept for older callers: there is no global load any more, so the catalogue itself is always "ready".
    ready: true,
    error: '',
    version,
    refreshToken,
    getHotelBySlug,
    getHotelById,
    refresh,
    store,
  }), [version, refreshToken, getHotelBySlug, getHotelById, refresh, store]);
  return <CatalogueContext.Provider value={value}>{children}</CatalogueContext.Provider>;
}
