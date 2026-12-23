// Shared region, currency, and language preference (synced between navbar picker and hotel URLs).
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'triponx.locale.v1';
const DEFAULT_LOCALE = { country: 'IN', currency: 'INR', language: 'en' };
const VALID_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY']);

const listeners = new Set();

function loadInitial() {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOCALE;
    const parsed = JSON.parse(raw);
    return {
      country: typeof parsed?.country === 'string' && parsed.country ? parsed.country : DEFAULT_LOCALE.country,
      currency: VALID_CURRENCIES.has(parsed?.currency) ? parsed.currency : DEFAULT_LOCALE.currency,
      language: typeof parsed?.language === 'string' && parsed.language ? parsed.language : DEFAULT_LOCALE.language,
    };
  } catch {
    return DEFAULT_LOCALE;
  }
}

let currentLocale = loadInitial();

export function getLocale() {
  return currentLocale;
}

export function setLocale(next) {
  const patch = typeof next === 'function' ? next(currentLocale) : next;
  const merged = {
    country: typeof patch?.country === 'string' && patch.country ? patch.country : currentLocale.country,
    currency: VALID_CURRENCIES.has(patch?.currency) ? patch.currency : currentLocale.currency,
    language: typeof patch?.language === 'string' && patch.language ? patch.language : currentLocale.language,
  };
  if (
    merged.country === currentLocale.country
    && merged.currency === currentLocale.currency
    && merged.language === currentLocale.language
  ) return;
  currentLocale = merged;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentLocale));
  } catch { /* ignore quota / private mode */ }
  listeners.forEach((fn) => fn());
}

export function isValidCurrency(code) {
  return VALID_CURRENCIES.has(String(code ?? '').toUpperCase());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLocale() {
  const locale = useSyncExternalStore(subscribe, getLocale, () => DEFAULT_LOCALE);
  return [locale, setLocale];
}
