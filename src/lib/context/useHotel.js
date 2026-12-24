// On-demand catalogue hooks (see CatalogueProvider).
import { useEffect, useMemo } from 'react';
import { useCatalogue } from './useCatalogue.js';

/** One hotel's full details by slug or public hotel code: { hotel, loading, error, notFound, retry }. */
export function useHotel(slugOrCode) {
  const { store, version } = useCatalogue();
  const key = String(slugOrCode ?? '').trim();
  useEffect(() => {
    if (!key) return undefined;
    store.loadHotel(key);
    return store.retainHotel(key);
  }, [key, store]);
  return useMemo(() => {
    if (!key) return { hotel: undefined, loading: false, error: '', notFound: true, retry: () => {} };
    const state = store.hotelState(key);
    return {
      hotel: state?.hotel,
      loading: !state || state.status === 'loading',
      error: state?.status === 'error' ? state.error : '',
      notFound: state?.status === 'notfound',
      retry: () => store.loadHotel(key, { fresh: true }),
    };
    // version: re-read the store after each load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, store, version]);
}

/**
 * Hotel cards for hotel codes / slugs / ids, in the order asked. Refs already known (from a listing or a
 * loaded hotel) are not requested again. -> { items, loading, error, missing: refs that are no longer listed }
 */
export function useHotelCards(refs) {
  const { store, version } = useCatalogue();
  const list = useMemo(() => (refs ?? []).filter(Boolean).map(String), [refs]);
  const signature = list.join(',');
  useEffect(() => {
    if (!list.length) return undefined;
    store.loadCards(list);
    return store.retainCards(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, store]);
  return useMemo(() => {
    const items = [];
    const missing = [];
    let loading = false;
    let failed = false;
    list.forEach((ref) => {
      const card = store.cardFor(ref);
      if (card) items.push(card);
      else if (store.cardMissing(ref)) missing.push(ref);
      else if (store.cardFailed(ref)) failed = true;
      else loading = true;
    });
    return { items, loading, error: failed ? store.cardsError() : '', missing };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, store, version]);
}
