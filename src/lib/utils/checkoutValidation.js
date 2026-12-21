// Checkout guest-form rules, shared by the Classic and Luxe checkout pages.
// validateCheckout(form) -> { field: message } (empty when everything is fine).
// Keys: firstName, lastName, email, phone, gstNumber, gstBusinessName, specialRequests,
//       `guest:<id>:firstName` / `guest:<id>:lastName` for each additional guest,
//       additionalGuests (one summary line, for the Classic page).
import {
  EMAIL_MAX, GSTIN_RE, MOBILE_ERROR, NAME_ERROR, isValidEmail, isValidIndianMobile, isValidPersonName,
} from './validation.js';

export const SPECIAL_REQUESTS_MAX = 500;

const COMMON_DOMAINS = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'rediffmail.com', 'yahoo.co.in', 'live.com', 'proton.me'];

/** Edit distance, small strings only. */
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/** "name@gmial.com" -> "name@gmail.com"; null when the domain looks fine. */
export function suggestEmail(value) {
  const v = String(value ?? '').trim().toLowerCase();
  const at = v.lastIndexOf('@');
  if (at < 1) return null;
  const domain = v.slice(at + 1);
  if (!domain || COMMON_DOMAINS.includes(domain)) return null;
  let best = null;
  for (const known of COMMON_DOMAINS) {
    const d = distance(domain, known);
    if (d > 0 && d <= 2 && (!best || d < best.d)) best = { known, d };
  }
  return best ? `${v.slice(0, at)}@${best.known}` : null;
}

function nameError(value, which) {
  const v = String(value ?? '').trim();
  if (!v) return `Please enter the ${which} name.`;
  if (v.length < 2 && which === 'first') return 'First name needs at least 2 letters.';
  if (!isValidPersonName(v)) return NAME_ERROR;
  return undefined;
}

/** One field's message (for live checks while typing / on blur). */
export function fieldError(key, form) {
  switch (key) {
    case 'firstName': return nameError(form.firstName, 'first');
    case 'lastName': return nameError(form.lastName, 'last');
    case 'email': {
      const v = String(form.email ?? '').trim();
      if (!v) return 'Please enter an email address.';
      if (v.length > EMAIL_MAX || !isValidEmail(v)) return 'Please enter a valid email, like name@example.com.';
      return undefined;
    }
    case 'phone': {
      const v = String(form.phone ?? '').trim();
      if (!v) return 'Please enter a mobile number.';
      if (v.length < 10) return `Mobile number needs 10 digits (${v.length} entered).`;
      if (!isValidIndianMobile(v)) return MOBILE_ERROR;
      return undefined;
    }
    case 'gstNumber': {
      const v = String(form.gstNumber ?? '').trim();
      if (!v) return form.wantsGst ? 'Enter your 15-character GSTIN.' : undefined;
      if (v.length !== 15) return `GSTIN has 15 characters (${v.length} entered).`;
      if (!GSTIN_RE.test(v)) return 'This doesn’t look like a valid GSTIN, e.g. 22AAAAA0000A1Z5.';
      return undefined;
    }
    case 'gstBusinessName': {
      const needs = form.wantsGst || String(form.gstNumber ?? '').trim();
      if (needs && String(form.gstBusinessName ?? '').trim().length < 2) return 'Enter the registered business name.';
      return undefined;
    }
    case 'specialRequests':
      return String(form.specialRequests ?? '').length > SPECIAL_REQUESTS_MAX ? `Keep the note under ${SPECIAL_REQUESTS_MAX} characters.` : undefined;
    default: {
      const m = /^guest:(.+):(firstName|lastName)$/.exec(key);
      if (!m) return undefined;
      const g = (form.additionalGuests ?? []).find((x) => String(x.id) === m[1]);
      return g ? nameError(g[m[2]], m[2] === 'firstName' ? 'first' : 'last') : undefined;
    }
  }
}

/** Every key the form checks, in page order. */
export function fieldKeys(form) {
  return [
    'firstName', 'lastName', 'phone', 'email',
    ...(form.additionalGuests ?? []).flatMap((g) => [`guest:${g.id}:firstName`, `guest:${g.id}:lastName`]),
    'gstNumber', 'gstBusinessName', 'specialRequests',
  ];
}

export function validateCheckout(form) {
  const errors = {};
  for (const key of fieldKeys(form)) {
    const message = fieldError(key, form);
    if (message) errors[key] = message;
  }
  const guestProblems = Object.keys(errors).filter((k) => k.startsWith('guest:'));
  if (guestProblems.length) errors.additionalGuests = 'Add a valid first and last name for every additional guest.';
  return errors;
}

/** Friendly field names for the error summary. */
export function fieldLabel(key, form) {
  const labels = {
    firstName: 'First name', lastName: 'Last name', email: 'Email', phone: 'Mobile number', gstNumber: 'GSTIN',
    gstBusinessName: 'Business name', specialRequests: 'Note to the hotel',
  };
  if (labels[key]) return labels[key];
  const m = /^guest:(.+):(firstName|lastName)$/.exec(key);
  if (m) {
    const i = (form.additionalGuests ?? []).findIndex((x) => String(x.id) === m[1]);
    return `Guest ${i + 2} ${m[2] === 'firstName' ? 'first' : 'last'} name`;
  }
  return key;
}
