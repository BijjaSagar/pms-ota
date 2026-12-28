// HTTP client for the TriponX NestJS API (/api/v1).
//
// Sign-in model (same for travellers and Partner Hub, each with its own session):
//   - a short-lived access token (15 min) is kept IN MEMORY only (never localStorage: XSS-safe), sent as Bearer;
//   - the long-lived refresh token is an httpOnly cookie the browser sends to /auth/refresh by itself;
//   - before the token runs out, or after a 401, we call /refresh once and retry the request.
// The backend ends a session when an old refresh cookie is reused, so refreshes are single-flight.

import { legacyGuestIdForMigration } from '../analytics/guestId.js';

const BASE = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');
/** The API root, for building URLs of public files (e.g. hotel photos). */
export const API_BASE = BASE;
const REFRESH_EARLY_MS = 30 * 1000; // renew a little before expiry

// Error contract (new API):  { statusCode, code, message, errors:[{field, code, message}], fieldErrors:{field: message},
//                              requestId, retryAfterSeconds? }
// Older bodies are still read: message may be an array, fieldErrors may be missing (built from `errors`).
// Client-side codes: NETWORK (no connection / server unreachable), TIMEOUT (request took too long).
// What a visitor sees is decided by toUserMessage() in ./userMessage.js — never show err.message directly.
export class ApiError extends Error {
  constructor(status, body = {}) {
    const safeBody = body && typeof body === 'object' ? body : {};
    super(serverMessage(safeBody) || defaultMessage(status, safeBody.code));
    this.name = 'ApiError';
    this.status = status;
    this.body = safeBody;
    this.code = typeof safeBody.code === 'string' ? safeBody.code : (status === 0 ? 'NETWORK' : undefined);
    this.requestId = typeof safeBody.requestId === 'string' ? safeBody.requestId : undefined;
    this.errors = Array.isArray(safeBody.errors) ? safeBody.errors.filter((e) => e && typeof e === 'object') : [];
    // { email: 'must be a valid email address', ... } — for showing under the right input
    this.fieldErrors = buildFieldErrors(safeBody, this.errors);
    this.retryAfterSeconds = toSeconds(safeBody.retryAfterSeconds);
    if (safeBody.alreadyPaid === true) this.alreadyPaid = true;
  }
}

function serverMessage(body) {
  const raw = body.message;
  if (typeof raw === 'string') return raw.trim();
  // Last resort for old validation bodies: join the list into one sentence.
  if (Array.isArray(raw)) {
    const parts = raw.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim().replace(/[.\s]+$/, ''));
    return parts.length ? `${parts.join('. ')}.` : '';
  }
  return '';
}

function buildFieldErrors(body, errors) {
  const out = {};
  if (body.fieldErrors && typeof body.fieldErrors === 'object' && !Array.isArray(body.fieldErrors)) {
    Object.entries(body.fieldErrors).forEach(([field, msg]) => {
      if (typeof msg === 'string' && msg) out[field] = msg;
    });
  }
  errors.forEach((e) => {
    if (typeof e.field === 'string' && e.field && typeof e.message === 'string' && !(e.field in out)) out[e.field] = e.message;
  });
  return out;
}

function toSeconds(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : undefined;
}

function defaultMessage(status, code) {
  if (code === 'TIMEOUT') return 'This is taking too long. Please try again.';
  if (status === 0) return 'You’re offline. Check your connection and try again.';
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.';
  if (status === 401) return 'Your session has ended. Please sign in again.';
  if (status === 403) return 'You don’t have access to this.';
  if (status === 404) return 'We couldn’t find that. It may have been removed.';
  if (status >= 500) return 'Something went wrong on our side. Please try again in a moment.';
  return 'Something went wrong. Please try again.';
}

/** A field message from the API reads "must be …"; prefix a label so it stands alone under an input. */
export function fieldMessage(error, field, label) {
  const msg = error?.fieldErrors?.[field];
  if (!msg) return '';
  return /^[A-Z]/.test(msg) ? msg : `${label} ${msg}`.replace(/\s+/g, ' ');
}

// Request timeouts: 15 s by default; 30 s for uploads and payment POSTs. Callers may pass `timeoutMs`.
const DEFAULT_TIMEOUT_MS = 15_000;
const SLOW_TIMEOUT_MS = 30_000;
const MAX_503_WAIT_MS = 5_000;
const PAYMENT_PATH = /\/(payments?|pay)(\/|$|\?)/;

function timeoutFor(path, method, form, timeoutMs) {
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) return timeoutMs;
  if (form) return SLOW_TIMEOUT_MS;
  if (method === 'POST' && PAYMENT_PATH.test(path)) return SLOW_TIMEOUT_MS;
  return DEFAULT_TIMEOUT_MS;
}

/** One signal that aborts when the caller aborts or the timeout passes. `timedOut()` tells which. */
function withTimeout(callerSignal, ms) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(typeof DOMException === 'function' ? new DOMException('Request timed out', 'TimeoutError') : undefined);
  }, ms);
  const onAbort = () => controller.abort(callerSignal.reason);
  if (callerSignal) {
    if (callerSignal.aborted) onAbort();
    else callerSignal.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    timedOut: () => timedOut && !callerSignal?.aborted,
    done: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener?.('abort', onAbort);
    },
  };
}

function abortError() {
  return typeof DOMException === 'function' ? new DOMException('Aborted', 'AbortError') : Object.assign(new Error('Aborted'), { name: 'AbortError' });
}

/** Waits `ms`, or rejects with AbortError when the caller cancels first. */
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    function onAbort() { clearTimeout(timer); reject(abortError()); }
    const timer = setTimeout(() => { signal?.removeEventListener?.('abort', onAbort); resolve(); }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Random id of this browser tab (memory only; a reload gets a new one). */
export const TAB_ID = (typeof crypto !== 'undefined' && crypto.randomUUID)
  ? crypto.randomUUID()
  : `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// `cache: 'no-store'` skips the browser's HTTP cache (e.g. a re-check after the server said a price changed).
// The anonymous guest id is an httpOnly cookie (tpx_gid) the API sets; `credentials: 'include'` sends it.
// `guest: true` only forwards a pre-cookie id from older builds (memory, once) so the API can adopt it.
// Traveller / partner / public calls only — never admin.
// GET only: a 503 is retried once after Retry-After (max 5 s). POST / PATCH / PUT / DELETE are never retried here.
async function send(path, opts = {}) {
  const method = opts.method ?? 'GET';
  try {
    return await sendOnce(path, opts);
  } catch (error) {
    if (method !== 'GET' || !(error instanceof ApiError) || error.status !== 503) throw error;
    const waitMs = Math.min(Math.max((error.retryAfterSeconds ?? 1) * 1000, 250), MAX_503_WAIT_MS);
    await wait(waitMs, opts.signal);
    return sendOnce(path, opts);
  }
}

async function sendOnce(path, { method = 'GET', body, token, form, signal, cache, headers: extraHeaders, guest = false, timeoutMs } = {}) {
  const headers = { ...(extraHeaders ?? {}), Accept: 'application/json' };
  // Live page refresh: a change saved from this tab must not reload this tab (lib/live/LiveRefresh.jsx).
  if (method !== 'GET') headers['X-Tab-Id'] = TAB_ID;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (guest) {
    const legacyGuestId = legacyGuestIdForMigration();
    if (legacyGuestId) headers['X-Guest-Id'] = legacyGuestId;
  }
  let payload;
  if (form) payload = form; // FormData: the browser sets the multipart boundary
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  const timer = withTimeout(signal, timeoutFor(path, method, form, timeoutMs));
  try {
    let response;
    try {
      response = await fetch(`${BASE}${path}`, { method, headers, body: payload, credentials: 'include', signal: timer.signal, ...(cache ? { cache } : {}) });
    } catch (error) {
      if (timer.timedOut()) throw new ApiError(0, { code: 'TIMEOUT' });
      if (signal?.aborted || error?.name === 'AbortError') throw error;
      throw new ApiError(0, { code: 'NETWORK', ...(isOffline() ? { offline: true } : {}) });
    }
    // A saved change (not a sign-in refresh): edits on screen are stored now (lib/live/useLiveRefresh.js).
    if (response.ok && method !== 'GET' && !/\/(auth|monitoring)\//.test(path) && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('tpx:saved'));
    }
    if (response.status === 204) return null;
    const type = response.headers.get('content-type') ?? '';
    let data = null;
    if (type.includes('application/json')) {
      data = await response.json().catch(() => {
        if (timer.timedOut()) throw new ApiError(0, { code: 'TIMEOUT' });
        if (signal?.aborted) throw abortError();
        return {};
      });
    }
    if (!response.ok) {
      const err = new ApiError(response.status, data ?? {});
      const retry = Number(response.headers.get('Retry-After'));
      if (!err.retryAfterSeconds && Number.isFinite(retry) && retry > 0) err.retryAfterSeconds = Math.ceil(retry);
      const requestId = response.headers.get('X-Request-Id');
      if (!err.requestId && requestId) err.requestId = requestId;
      throw err;
    }
    return data ?? response;
  } finally {
    timer.done();
  }
}

/** Calls that need no sign-in (sign-up, login, OTP …). */
export const publicApi = {
  get: (path, opts) => send(path, { guest: true, ...opts, method: 'GET' }),
  post: (path, body, opts) => send(path, { guest: true, ...opts, method: 'POST', body }),
};

/**
 * One signed-in session (traveller or partner).
 * refreshPath: '/auth/refresh' or '/partner/auth/refresh'.
 * onRefreshed(body): the refresh response (partner refresh also returns the partner).
 * onLost(): the session can't be renewed any more (signed out elsewhere, expired …).
 */
/** Runs `task` while holding a browser-wide lock (Web Locks API); just runs it where that API is missing. */
function oneTabAtATime(name, task) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks?.request ? locks.request(name, task) : task();
}

export function createSession({ refreshPath, onRefreshed, onLost, sendGuestId = false }) {
  let token = null;
  let expiresAt = 0;
  let refreshing = null;

  const set = (data) => {
    token = data?.accessToken ?? null;
    expiresAt = data?.expiresAt ? Date.parse(data.expiresAt) : 0;
  };
  const clear = () => { token = null; expiresAt = 0; };

  // Single-flight: every caller in this tab waits for the same /refresh. Across tabs, a Web Lock (in memory,
  // nothing stored) makes tabs refresh one after another, so each sends the newest refresh cookie. The server
  // also accepts the just-replaced cookie for a moment, so a tab that still races is never signed out.
  const refresh = () => {
    if (!refreshing) {
      refreshing = oneTabAtATime(`triponx-refresh:${refreshPath}`, () => send(refreshPath, { method: 'POST', guest: sendGuestId }))
        .then((data) => { set(data); onRefreshed?.(data); return data; })
        .catch((error) => { clear(); throw error; })
        .finally(() => { refreshing = null; });
    }
    return refreshing;
  };

  const ensureToken = async () => {
    if (refreshing) await refreshing.catch(() => {});
    if (token && Date.now() < expiresAt - REFRESH_EARLY_MS) return token;
    await refresh();
    return token;
  };

  const lost = (error) => {
    clear();
    onLost?.(error);
  };

  async function request(path, opts = {}) {
    let current;
    try {
      current = await ensureToken();
    } catch (error) {
      if (error.status === 401 || error.status === 403) lost(error);
      throw error.status === 401 ? new ApiError(401) : error;
    }
    try {
      return await send(path, { guest: sendGuestId, ...opts, token: current });
    } catch (error) {
      if (error.status !== 401) throw error;
      // Token revoked or expired early: renew once and retry.
      try {
        await refresh();
      } catch (refreshError) {
        // Only the server saying "this session is over" ends it. A network error,
        // timeout, 429 or 5xx (e.g. a deploy restarting the API) keeps the session.
        if (refreshError?.status === 401 || refreshError?.status === 403) {
          lost(refreshError);
          throw new ApiError(401);
        }
        throw refreshError;
      }
      return send(path, { guest: sendGuestId, ...opts, token });
    }
  }

  return {
    set,
    clear,
    refresh,
    hasToken: () => Boolean(token),
    /** A valid access token (refreshed first when needed), e.g. for a fetch-read SSE stream. */
    ensureToken,
    getToken: () => (token && Date.now() < expiresAt ? token : null),
    get: (path, opts) => request(path, { ...opts, method: 'GET' }),
    post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
    patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
    put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
    del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
    upload: (path, form, opts) => request(path, { ...opts, method: 'PUT', form }),
    /** For binary responses (profile photo). Returns the raw Response. */
    raw: (path, opts) => request(path, { ...opts, method: 'GET' }),
  };
}
