// Turns any thrown error into a short, safe sentence for the visitor.
// The server's own text is shown only for curated codes (written for people) or, for older bodies without a
// code, for 4xx messages that read like a person wrote them. Everything else uses the fixed table below,
// so framework text ("Cannot GET …", "property x should not exist", stack traces) never reaches the screen.
// Pure: no React, no DOM except an optional navigator.onLine check.

// Codes whose server message is written for end users.
const SAFE_CODES = new Set([
  'ROOM_UNAVAILABLE',
  'PRICE_CHANGED',
  'ALREADY_PAID',
  'HOLD_EXPIRED',
  'DUPLICATE',
  'CONFLICT',
  'VALIDATION_FAILED',
  'STEP_UP_REQUIRED',
  'RATE_LIMITED',
  'FORBIDDEN',
]);

// Text that is a framework / developer message, never a sentence for a visitor.
const TECHNICAL_TEXT = [
  /cannot (get|post|put|patch|delete)\b/i,
  /\bmust be an? (string|number|integer|boolean|array|object|uuid|date|ISO ?8601)/i,
  /\bshould not exist\b/i,
  /\bproperty\s+\S+\s+should\b/i,
  /\b(TypeError|ReferenceError|SyntaxError|RangeError|Prisma|ECONN\w*|ETIMEDOUT|EAI_AGAIN|ENOTFOUND)\b/,
  /\bat\s+\S+\s+\(?[\w./\\-]+:\d+:\d+\)?/, // stack frame
  /^\s*[[{]/, // JSON
  /<\/?[a-z][\s\S]*>/i, // HTML
  /\b(undefined|null|NaN)\b/,
  /\b(internal server error|unexpected token|is not a function|is not defined)\b/i,
  /\b(sql|query failed|constraint|relation\s+"|column\s+")/i,
  /[\w-]+\.(js|ts|jsx|tsx):\d+/,
];

export const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

/**
 * An error whose message was written for the visitor by our own code (e.g. map / location lookups).
 * toUserMessage() shows its text; every other non-API error gets the generic sentence.
 */
export class UserFacingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserFacingError';
    this.userMessage = message;
  }
}

/** True when `text` reads like a human sentence (not a stack, JSON, or validator internals). */
export function looksHuman(text) {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (t.length < 3 || t.length > 300) return false;
  if (!/[a-z]/i.test(t)) return false;
  return !TECHNICAL_TEXT.some((re) => re.test(t));
}

function isApiError(error) {
  return Boolean(error) && typeof error === 'object' && error.name === 'ApiError' && typeof error.status === 'number';
}

/** Seconds to wait before retrying (from the body or Retry-After header), or null. */
export function retryAfter(error) {
  const n = Number(error?.retryAfterSeconds);
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : null;
}

/** True when the error carries per-field messages (show them under the inputs). */
export function isFieldError(error) {
  return isApiError(error) && Boolean(error.fieldErrors) && Object.keys(error.fieldErrors).length > 0;
}

function serverText(error) {
  const raw = error?.body?.message;
  if (typeof raw === 'string') return raw.trim();
  return ''; // validator lists (arrays) and client-made errors: use the table instead
}

function isOffline(error) {
  if (error?.body?.offline) return true;
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function shortRef(error) {
  const id = typeof error?.requestId === 'string' ? error.requestId : error?.body?.requestId;
  return typeof id === 'string' && id ? id.replace(/[^A-Za-z0-9-]/g, '').slice(0, 8) : '';
}

function tableMessage(error, fallback) {
  const { status, code } = error;
  if (code === 'TIMEOUT') return 'This is taking too long. Please try again.';
  if (code === 'NETWORK' || status === 0) {
    return isOffline(error)
      ? 'You’re offline. Check your connection and try again.'
      : 'We couldn’t reach the server. Check your connection and try again.';
  }
  if (status === 401 || code === 'UNAUTHENTICATED') return 'Your session has ended. Please sign in again.';
  if (status === 403 || code === 'FORBIDDEN') return 'You don’t have access to this.';
  if (status === 404 || code === 'NOT_FOUND' || code === 'ROUTE_NOT_FOUND') return 'We couldn’t find that. It may have been removed.';
  if (status === 409) return 'This was changed by someone else. Refresh and try again.';
  if (status === 413 || code === 'PAYLOAD_TOO_LARGE') return 'This file is too large.';
  if (status === 415 || code === 'UNSUPPORTED_MEDIA_TYPE') return 'This file type isn’t supported.';
  if (status === 429 || code === 'RATE_LIMITED') {
    const n = retryAfter(error);
    return n ? `Too many attempts. Please try again in ${n} second${n === 1 ? '' : 's'}.` : 'Too many attempts. Please wait a moment and try again.';
  }
  if (status === 503 || code === 'SERVICE_UNAVAILABLE') return 'The service is busy. Please try again in a moment.';
  if (status >= 500) {
    const ref = shortRef(error);
    return `Something went wrong on our side. Please try again.${ref ? ` (Ref: ${ref})` : ''}`;
  }
  if (status === 400 || status === 422) return fallback || 'Please check the details and try again.';
  return fallback || GENERIC_MESSAGE;
}

// Statuses whose server sentence is the answer on auth screens (see options.context).
const AUTH_STATUSES = new Set([400, 401, 403, 404, 409, 410, 422, 423, 429]);

/**
 * The sentence to show for `error`.
 * options.fallback: the caller's own sentence (e.g. "Could not save the amenities."), used instead of the
 *   generic text for non-API errors and for API errors the table has no specific sentence for.
 * options.context: 'auth' on sign-in / OTP / password screens — there a 401/404/409 carries the answer for the
 *   visitor ("Incorrect email or password.", "No account found with this email."), not "your session has ended".
 */
export function toUserMessage(error, { fallback, context } = {}) {
  if (error && error.name === 'UserFacingError' && typeof error.userMessage === 'string' && error.userMessage) {
    return error.userMessage;
  }
  if (!isApiError(error)) {
    // AbortError, TypeError, anything thrown in JS: never show its .message.
    return fallback || GENERIC_MESSAGE;
  }
  const code = typeof error.code === 'string' ? error.code : undefined;
  const text = serverText(error);

  if (code && SAFE_CODES.has(code) && looksHuman(text)) {
    // A rate-limit sentence without the wait time gets the number from Retry-After.
    if (code === 'RATE_LIMITED' && retryAfter(error) && !/\d/.test(text)) return tableMessage(error, fallback);
    return text;
  }
  if (context === 'auth' && AUTH_STATUSES.has(error.status)) {
    if (looksHuman(text) && !(error.status === 429 && retryAfter(error) && !/\d/.test(text))) return text;
    if (error.status === 401 && fallback) return fallback;
  }
  if (code === 'VALIDATION_FAILED') return 'Please check the highlighted details and try again.';
  if (!code || code === 'BAD_REQUEST' || code === 'CONFLICT' || code === 'DUPLICATE') {
    const status = error.status;
    if (status >= 400 && status < 500 && ![401, 404, 413, 415, 429].includes(status) && looksHuman(text)) {
      return text;
    }
  }
  return tableMessage(error, fallback);
}

export default toUserMessage;
