import { createContext } from 'react';

/** { ready, error, version, refreshToken, getHotelBySlug, getHotelById, refresh, store } - see CatalogueProvider. */
export const CatalogueContext = createContext(null);
