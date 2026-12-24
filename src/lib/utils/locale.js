// Shared region, currency, and language preference (synced between navbar picker and hotel URLs).
//
// Nothing is kept in localStorage / sessionStorage:
//   - the live value is in memory (this module);
//   - guests keep their choice in a tiny first-party cookie `tpx_pref=INR|en|IN` (no personal data);
//   - signed-in travellers also have currency + language saved on their account (see localeSync.js),
//     which is applied after sign-in.
import { useSyncExternalStore } from 'react';

const LEGACY_STORAGE_KEY = 'triponx.locale.v1';
const COOKIE_NAME = 'tpx_pref';
const COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
const DEFAULT_LOCALE = { country: 'IN', currency: 'INR', language: 'en' };
// Same lists as the navbar picker and the account preferences API.
const VALID_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'JPY']);
const VALID_LANGUAGES = new Set(['en', 'hi', 'fr', 'de', 'es', 'it', 'ja']);
const COUNTRY_RE = /^[A-Z]{2}$/;

const listeners = new Set();

const cleanCurrency = (v) => {
  const code = String(v ?? '').trim().toUpperCase();
  return VALID_CURRENCIES.has(code) ? code : null;
};
const cleanLanguage = (v) => {
  const code = String(v ?? '').trim().toLowerCase();
  return VALID_LANGUAGES.has(code) ? code : null;
};
const cleanCountry = (v) => {
  const code = String(v ?? '').trim().toUpperCase();
  return COUNTRY_RE.test(code) ? code : null;
};

function normalize(raw, base = DEFAULT_LOCALE) {
  return {
    country: cleanCountry(raw?.country) ?? base.country,
    currency: cleanCurrency(raw?.currency) ?? base.currency,
    language: cleanLanguage(raw?.language) ?? base.language,
  };
}

/** `INR|en|IN` -> { currency, language, country } (each part validated), or null. */
export function parsePrefCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string' || !cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const at = part.indexOf('=');
    if (at === -1 || part.slice(0, at).trim() !== COOKIE_NAME) continue;
    let value = part.slice(at + 1).trim();
    try { value = decodeURIComponent(value); } catch { return null; }
    if (value.length > 32) return null;
    const [currency, language, country] = value.split('|');
    return normalize({ currency, language, country });
  }
  return null;
}

function writeCookie(locale) {
  if (typeof document === 'undefined') return;
  try {
    const value = encodeURIComponent(`${locale.currency}|${locale.language}|${locale.country}`);
    const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${COOKIE_NAME}=${value}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  } catch { /* cookies blocked: the choice lasts this visit */ }
}

function loadInitial() {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  let fromCookie = null;
  try { fromCookie = parsePrefCookie(document.cookie); } catch { /* cookies blocked */ }
  // One-time migration from older builds: move the localStorage value into the cookie, then drop the key.
  let legacy = null;
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) legacy = normalize(JSON.parse(raw));
  } catch { /* malformed or storage blocked */ }
  try { window.localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* storage blocked */ }
  if (fromCookie) return fromCookie;
  if (legacy) { writeCookie(legacy); return legacy; }
  return DEFAULT_LOCALE;
}

let currentLocale = loadInitial();

export function getLocale() {
  return currentLocale;
}

/** Changes the locale for this browser (memory + guest cookie). Saving it on the account is localeSync.js's job. */
export function setLocale(next) {
  const patch = typeof next === 'function' ? next(currentLocale) : next;
  const merged = normalize(patch, currentLocale);
  if (
    merged.country === currentLocale.country
    && merged.currency === currentLocale.currency
    && merged.language === currentLocale.language
  ) return;
  currentLocale = merged;
  writeCookie(currentLocale);
  listeners.forEach((fn) => fn());
}

export function isValidCurrency(code) {
  return cleanCurrency(code) !== null;
}

export function isValidLanguage(code) {
  return cleanLanguage(code) !== null;
}

export const DEFAULT_CURRENCY = DEFAULT_LOCALE.currency;
export const DEFAULT_LANGUAGE = DEFAULT_LOCALE.language;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLocale() {
  const locale = useSyncExternalStore(subscribe, getLocale, () => DEFAULT_LOCALE);
  return [locale, setLocale];
}
