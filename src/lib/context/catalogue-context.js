import { createContext } from 'react';

/** { hotels, ready, error, getHotelBySlug, getHotelById, refresh } - see CatalogueProvider. */
export const CatalogueContext = createContext(null);
