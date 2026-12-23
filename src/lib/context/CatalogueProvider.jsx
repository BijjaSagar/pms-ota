// Loads the hotel catalogue once for the whole app, and quietly re-syncs when
// returning to the tab so Partner Hub edits (check-in/out times, rates, photos)
// show up immediately without a manual hard refresh.
// hotels = approved Partner Hub properties from the API (newest first). Only real listings are shown:
// the old demo hotels are no longer mixed in, so an unreachable API shows an empty list with `error` set.
// refresh() loads it again (checkout uses it when the server says a price changed).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { fetchHotels } from '../api/catalogue.js';
import { CatalogueContext } from './catalogue-context.js';

const FOCUS_REFRESH_COOLDOWN_MS = 10_000;
const isAdminRoute = (pathname = '') => pathname === '/admin' || pathname.startsWith('/admin/');

export function CatalogueProvider({ children }) {
  const { pathname } = useLocation();
  const skipOnAdmin = isAdminRoute(pathname);
  const [live, setLive] = useState([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const lastFetchedAt = useRef(0);

  useEffect(() => {
    if (skipOnAdmin) return undefined;
    const controller = new AbortController();
    // Only show initial loading state on the first load; background refreshes stay flicker-free.
    if (version === 0 && lastFetchedAt.current === 0) setReady(false);
    // A refresh() (version > 0) must not get the browser's cached copy back.
    fetchHotels(controller.signal, { fresh: version > 0 })
      .then((found) => {
        lastFetchedAt.current = Date.now();
        setLive(found);
        setError('');
      })
      .catch((problem) => {
        if (problem?.name !== 'AbortError') setError(problem.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, [skipOnAdmin, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (skipOnAdmin) return undefined;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchedAt.current < FOCUS_REFRESH_COOLDOWN_MS) return;
      setVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [skipOnAdmin]);

  const hotels = live;
  const getHotelBySlug = useCallback((slug) => hotels.find((hotel) => hotel.slug === slug), [hotels]);
  const getHotelById = useCallback((id) => hotels.find((hotel) => hotel.id === id), [hotels]);

  const value = useMemo(
    () => ({ hotels, liveHotels: live, ready, error, getHotelBySlug, getHotelById, refresh }),
    [hotels, live, ready, error, getHotelBySlug, getHotelById, refresh],
  );
  return <CatalogueContext.Provider value={value}>{children}</CatalogueContext.Provider>;
}
