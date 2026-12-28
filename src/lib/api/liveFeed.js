// Real-time Super Admin monitoring feed (Server-Sent Events over fetch).
//
// GET /admin/monitoring/live?kinds=activity,security,alert
//   - The admin access token goes in the Authorization header. EventSource cannot send headers and
//     tokens must never be put in a URL, so the stream is read with fetch + ReadableStream.
//   - Frames: `ready`, `activity` | `security` | `alert` (LiveEvent JSON), `reauth` (the server closes
//     the stream when the access token would expire), and `:` heartbeat comments every 25s.
//
// connectLiveFeed() keeps one stream open until close() is called:
//   - network error / stream end  → reconnect with exponential backoff + jitter (1s → 30s)
//   - `reauth` or HTTP 401        → force a token refresh (shared admin refresh path) and reconnect now
//   - HTTP 403 or refresh refused → stop ('offline'); the admin session itself is gone or not allowed
//   - no bytes for 70s            → the connection is treated as dead and re-opened
import { API_BASE } from './client.js';
import { adminApi, ensureAdminAccessToken } from './adminClient.js';
import { createSseParser } from './sseParser.js';

export { createSseParser } from './sseParser.js';

// `visit` (page visit started / heartbeat / ended) only refreshes open admin pages; it is not listed in the Live feed.
export const LIVE_KINDS = ['activity', 'security', 'alert', 'visit'];
const EVENT_NAMES = new Set(LIVE_KINDS);

const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 30000;
const STALL_TIMEOUT_MS = 70000; // heartbeat every 25s → two missed beats + margin
const STALL_CHECK_MS = 10000;
const STABLE_CONNECTION_MS = 15000; // a stream that lived this long resets the backoff

/** Backoff delay for the Nth consecutive failure: 1s, 2s, 4s … 30s, with 50–100% jitter. */
export function backoffDelay(attempt) {
  const ceiling = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempt));
  return Math.round(ceiling * (0.5 + Math.random() * 0.5));
}

class FatalFeedError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

/**
 * Opens the live feed. Returns close(); calling it aborts the request and stops reconnecting.
 *
 * @param {object} options
 * @param {string[]} [options.kinds]   subset of activity | security | alert
 * @param {(event: object) => void} options.onEvent   called with each parsed LiveEvent
 * @param {(status: 'connecting'|'live'|'reconnecting'|'offline', detail?: string) => void} [options.onStatus]
 */
export function connectLiveFeed({ kinds = LIVE_KINDS, onEvent, onStatus } = {}) {
  const wanted = (Array.isArray(kinds) ? kinds : LIVE_KINDS).filter((k) => EVENT_NAMES.has(k));
  const url = `${API_BASE}/admin/monitoring/live?kinds=${encodeURIComponent(
    (wanted.length ? wanted : LIVE_KINDS).join(','),
  )}`;
  return connectSseFeed({
    url,
    eventNames: EVENT_NAMES,
    ensureToken: ensureAdminAccessToken,
    refreshToken: () => adminApi.refresh(),
    onEvent,
    onStatus,
  });
}

/**
 * The same stream reader for any SSE endpoint that takes a bearer token (e.g. the partner's GET /partner/live).
 * ensureToken() → a valid access token; refreshToken() → { accessToken } after a forced refresh.
 */
export function connectSseFeed({ url, eventNames, ensureToken, refreshToken, onEvent, onStatus }) {
  const EVENT_NAMES = eventNames;
  let closed = false;
  let controller = null;
  let wake = null; // resolves the current backoff sleep early
  let lastStatus = null;

  const setStatus = (status, detail) => {
    if (closed && status !== 'offline') return;
    const key = `${status}|${detail ?? ''}`;
    if (key === lastStatus) return;
    lastStatus = key;
    try {
      onStatus?.(status, detail);
    } catch {
      // a broken subscriber must not kill the connection loop
    }
  };

  const sleep = (ms) =>
    new Promise((resolve) => {
      const timer = setTimeout(done, ms);
      function done() {
        clearTimeout(timer);
        if (wake === done) wake = null;
        resolve();
      }
      wake = done;
    });

  // Coming back online should not wait out a 30s backoff.
  const onOnline = () => wake?.();
  if (typeof window !== 'undefined') window.addEventListener('online', onOnline);

  async function getToken(forceRefresh) {
    try {
      if (forceRefresh) {
        const data = await refreshToken();
        return data?.accessToken ?? null;
      }
      return await ensureToken();
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) throw new FatalFeedError('signed-out');
      throw error; // network / 5xx: retry with backoff
    }
  }

  /** One connection. Resolves with { reauth, lived } when the stream ends; throws on failure. */
  async function openOnce(token) {
    controller = new AbortController();
    const { signal } = controller;
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
        credentials: 'include',
        cache: 'no-store',
        signal,
      });
    } catch (error) {
      if (closed) return { reauth: false, lived: 0 };
      throw error;
    }

    if (!response.ok || !response.body) {
      response.body?.cancel().catch(() => {});
      if (response.status === 401) return { unauthorized: true, lived: 0 };
      if (response.status === 403) throw new FatalFeedError('forbidden');
      throw new Error(`Live feed HTTP ${response.status}`);
    }
    if (!(response.headers.get('content-type') || '').includes('text/event-stream')) {
      response.body.cancel().catch(() => {});
      throw new Error('Live feed returned a non-stream response');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const parser = createSseParser();
    const openedAt = Date.now();
    let lastByteAt = openedAt;
    let reauth = false;

    const watchdog = setInterval(() => {
      if (Date.now() - lastByteAt > STALL_TIMEOUT_MS) controller?.abort();
    }, STALL_CHECK_MS);

    try {
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        lastByteAt = Date.now();
        const frames = parser.push(decoder.decode(value, { stream: true }));
        for (const frame of frames) {
          if (frame.event === 'ready') {
            setStatus('live');
          } else if (frame.event === 'reauth') {
            reauth = true;
          } else if (EVENT_NAMES.has(frame.event)) {
            let payload;
            try {
              payload = JSON.parse(frame.data);
            } catch {
              continue; // one malformed frame must not drop the stream
            }
            if (payload && typeof payload === 'object' && payload.id) {
              try {
                onEvent?.({ ...payload, kind: payload.kind || frame.event });
              } catch {
                // subscriber errors are theirs
              }
            }
          }
        }
        if (reauth) break;
      }
    } catch (error) {
      // AbortError from close() or from the stall watchdog; anything else is a dropped connection.
      if (closed) return { reauth: false, lived: Date.now() - openedAt };
      if (error?.name !== 'AbortError') throw error;
      throw new Error('Live feed stalled');
    } finally {
      clearInterval(watchdog);
      try {
        reader.cancel().catch(() => {});
      } catch {
        // already released
      }
      try {
        controller.abort();
      } catch {
        // ignore
      }
    }
    return { reauth, lived: Date.now() - openedAt };
  }

  async function run() {
    let attempt = 0;
    let forceRefresh = false;
    let consecutive401 = 0;
    setStatus('connecting');

    while (!closed) {
      try {
        const token = await getToken(forceRefresh);
        forceRefresh = false;
        if (closed) break;
        if (!token) throw new FatalFeedError('signed-out');

        const result = await openOnce(token);
        if (closed) break;

        if (result.unauthorized) {
          // Token revoked or expired early: refresh once and retry immediately; twice in a row = stop.
          consecutive401 += 1;
          if (consecutive401 > 1) throw new FatalFeedError('signed-out');
          forceRefresh = true;
          continue;
        }
        consecutive401 = 0;

        if (result.reauth) {
          // Planned rotation by the server: fresh token, reconnect right away, keep status 'live'.
          forceRefresh = true;
          attempt = 0;
          continue;
        }
        // Stream ended by the server/proxy without a reason: back off unless it had been stable.
        if (result.lived >= STABLE_CONNECTION_MS) attempt = 0;
      } catch (error) {
        if (closed) break;
        if (error instanceof FatalFeedError) {
          setStatus('offline', error.reason);
          break;
        }
      }

      if (closed) break;
      setStatus('reconnecting');
      const delay = backoffDelay(attempt);
      attempt = Math.min(attempt + 1, 10);
      await sleep(delay);
    }

    if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
  }

  run();

  return function close() {
    if (closed) return;
    closed = true;
    try {
      controller?.abort();
    } catch {
      // ignore
    }
    wake?.();
    if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
    setStatus('offline', 'closed');
  };
}
