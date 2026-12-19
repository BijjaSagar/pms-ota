// Loads the hotel catalogue once for the whole app.
// hotels = approved Partner Hub properties from the API (newest first). Only real listings are shown:
// the old demo hotels are no longer mixed in, so an unreachable API shows an empty list with `error` set.
// refresh() loads it again (checkout uses it when the server says a price changed).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchHotels } from '../api/catalogue.js';
import { CatalogueContext } from './catalogue-context.js';

export function CatalogueProvider({ children }) {
  const [live, setLive] = useState([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setReady(false);
    // A refresh() (version > 0) must not get the browser's cached copy back.
    fetchHotels(controller.signal, { fresh: version > 0 })
      .then((found) => { setLive(found); setError(''); })
      .catch((problem) => {
        if (problem?.name !== 'AbortError') setError(problem.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, [version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const hotels = live;
  const getHotelBySlug = useCallback((slug) => hotels.find((hotel) => hotel.slug === slug), [hotels]);
  const getHotelById = useCallback((id) => hotels.find((hotel) => hotel.id === id), [hotels]);

  const value = useMemo(
    () => ({ hotels, liveHotels: live, ready, error, getHotelBySlug, getHotelById, refresh }),
    [hotels, live, ready, error, getHotelBySlug, getHotelById, refresh],
  );
  return <CatalogueContext.Provider value={value}>{children}</CatalogueContext.Provider>;
}
