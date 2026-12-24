// Keeps the navbar currency / language in step with the signed-in traveller's account
// (PATCH /me/preferences, read from GET /me/profile). Guests only have the tpx_pref cookie (locale.js).
import { useEffect } from 'react';
import { travellerApi } from '../context/AuthProvider.jsx';
import {
  DEFAULT_CURRENCY, DEFAULT_LANGUAGE, getLocale, isValidCurrency, isValidLanguage, setLocale,
} from './locale.js';

let syncedTravellerId = null;

/** A shared hotel URL that names its currency (_uCurrency) keeps it over the account's. */
function urlCurrency() {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('_uCurrency') ?? params.get('currency') ?? '').toUpperCase();
    return isValidCurrency(code) ? code : null;
  } catch { return null; }
}

/** Saves a navbar choice on the account. Never throws: the choice already applies in this browser. */
export async function saveLocaleToAccount({ currency, language }) {
  const body = {};
  if (isValidCurrency(currency)) body.currency = String(currency).toUpperCase();
  if (isValidLanguage(language)) body.language = String(language).toLowerCase();
  if (!Object.keys(body).length) return;
  try { await travellerApi.patch('/me/preferences', body); } catch { /* signed out or offline */ }
}

async function loadAccountLocale(travellerId) {
  let prefs = null;
  try { prefs = (await travellerApi.get('/me/profile'))?.preferences ?? null; } catch { return; }
  if (!prefs || syncedTravellerId !== travellerId) return;
  const accountCurrency = isValidCurrency(prefs.currency) ? prefs.currency : DEFAULT_CURRENCY;
  const accountLanguage = isValidLanguage(prefs.language) ? prefs.language : DEFAULT_LANGUAGE;
  const here = getLocale();
  // A fresh account still has the defaults: keep what this browser chose as a guest and save it.
  const accountUntouched = accountCurrency === DEFAULT_CURRENCY && accountLanguage === DEFAULT_LANGUAGE;
  if (accountUntouched && (here.currency !== DEFAULT_CURRENCY || here.language !== DEFAULT_LANGUAGE)) {
    void saveLocaleToAccount(here);
    return;
  }
  setLocale({ currency: urlCurrency() ?? accountCurrency, language: accountLanguage });
}

/** Call from the navbar: applies the account's saved currency / language once per sign-in. */
export function useAccountLocaleSync(travellerId) {
  useEffect(() => {
    if (!travellerId) { syncedTravellerId = null; return; }
    if (syncedTravellerId === travellerId) return;
    syncedTravellerId = travellerId;
    void loadAccountLocale(travellerId);
  }, [travellerId]);
}
