// Ported from pms-ota/src/utils/validation.ts (types removed, logic unchanged).
function isValidEmail(value) {
  const v = String(value ?? "").trim();
  return v.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}
/** A phone the API accepts as a guest / contact mobile: 10-digit Indian mobile (a +91 / 0 prefix is tolerated). */
function isValidPhone(value) {
  return isValidIndianMobile(sanitizeMobileInput(value)) && String(value ?? "").replace(/\D/g, "").length <= 13;
}
/** A landline / office number: 7-15 digits, may contain + ( ) - and spaces. */
function isValidLandline(value) {
  const v = String(value ?? "").trim();
  const digits = v.replace(/\D/g, "");
  return /^[+\d\s()-]{7,25}$/.test(v) && digits.length >= 7 && digits.length <= 15;
}
function formatCardNumber(value) {
  const digits = value.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(.{4})/g, "$1 ").trim();
}
function cardDigits(value) {
  return value.replace(/\D/g, "");
}
function isValidCardNumber(value) {
  const digits = cardDigits(value);
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}
function formatExpiry(value) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}
function isValidExpiry(value) {
  const match = /^(\d{2})\/(\d{2})$/.exec(value);
  if (!match) return false;
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (month < 1 || month > 12) return false;
  const now = /* @__PURE__ */ new Date();
  const expiry = new Date(2e3 + year, month, 0, 23, 59, 59);
  return expiry.getTime() > now.getTime();
}
function isValidCvc(value) {
  return /^\d{3,4}$/.test(value);
}
function detectCardBrand(value) {
  const digits = cardDigits(value);
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^6(?:011|5)/.test(digits)) return "Discover";
  return "Card";
}
function luhnHint(value) {
  if (!value) return null;
  return isValidCardNumber(value) ? null : "Please enter a valid card number.";
}
function generateReference() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `TPX-${suffix}`;
}

// ---------- shared field rules (one place for every form) ----------
const EMAIL_MAX = 254;

/** Indian mobile: 10 digits starting 6-9 (no +91). */
const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
const MOBILE_ERROR = "Enter a valid 10-digit mobile number starting with 6-9";
function isValidIndianMobile(value) {
  const v = String(value ?? "");
  return INDIAN_MOBILE_RE.test(v) && !/^(\d)\1{9}$/.test(v);
}
/**
 * For an onChange handler: digits only, never more than 10. A pasted country code / trunk zero
 * (+91 98765 43210, 091…, 098765…) is dropped first.
 */
function sanitizeMobileInput(raw) {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 13 && digits.startsWith("091")) digits = digits.slice(3);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}
/** '' when valid; `required` = an empty value is an error too. */
function mobileFieldError(value, { required = true } = {}) {
  const v = String(value ?? "").trim();
  if (!v) return required ? "Enter your mobile number." : "";
  return isValidIndianMobile(v) ? "" : MOBILE_ERROR;
}
/** Spread on a mobile <input>. */
const MOBILE_INPUT_PROPS = { type: "tel", inputMode: "numeric", maxLength: 10, autoComplete: "tel-national", pattern: "[6-9][0-9]{9}" };

/** Letters (any script), spaces and . ' - ; 1-60 characters. */
const PERSON_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,59}$/u;
const isValidPersonName = (value) => PERSON_NAME_RE.test(String(value ?? "").trim());
const NAME_ERROR = "Use letters, spaces, . ' or - only (up to 60).";

const PINCODE_RE = /^[1-9][0-9]{5}$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_ACCOUNT_RE = /^\d{9,18}$/;
const AADHAAR_RE = /^[2-9]\d{11}$/;
const PASSPORT_RE = /^[A-Z][0-9]{7}$/;
const OTP_RE = /^\d{6}$/;

/** Digits only, at most `max` (PIN code, account number, OTP …). */
const digitsOnly = (raw, max = Infinity) => String(raw ?? "").replace(/\D/g, "").slice(0, max);
/** Upper-case letters and digits only, at most `max` (PAN, GSTIN, IFSC, passport). */
const upperAlnum = (raw, max = Infinity) => String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, max);

/** An absolute https:// URL (no other scheme, no credentials). */
function isHttpsUrl(value) {
  try {
    const url = new URL(String(value ?? "").trim());
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}
/** A whole number within [min, max]. */
function isIntInRange(value, min, max) {
  const s = String(value ?? "").trim();
  if (!/^-?\d+$/.test(s)) return false;
  const n = Number(s);
  return n >= min && n <= max;
}
/** An amount ≥ min and ≤ max with at most 2 decimals. */
function isAmountInRange(value, min = 0, max = 10000000) {
  const s = String(value ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return false;
  const n = Number(s);
  return n >= min && n <= max;
}
/** YYYY-MM-DD not after today (DOB, past dates). */
function isPastOrToday(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso ?? ""))) return false;
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d.getTime() <= today.getTime() && d.getFullYear() >= 1900;
}

export {
  AADHAAR_RE,
  BANK_ACCOUNT_RE,
  EMAIL_MAX,
  GSTIN_RE,
  IFSC_RE,
  INDIAN_MOBILE_RE,
  MOBILE_ERROR,
  MOBILE_INPUT_PROPS,
  NAME_ERROR,
  OTP_RE,
  PAN_RE,
  PASSPORT_RE,
  PERSON_NAME_RE,
  PINCODE_RE,
  cardDigits,
  detectCardBrand,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  generateReference,
  isAmountInRange,
  isHttpsUrl,
  isIntInRange,
  isPastOrToday,
  isValidCardNumber,
  isValidCvc,
  isValidEmail,
  isValidExpiry,
  isValidIndianMobile,
  isValidLandline,
  isValidPersonName,
  isValidPhone,
  luhnHint,
  mobileFieldError,
  sanitizeMobileInput,
  upperAlnum
};
