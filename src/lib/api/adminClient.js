// Isolated HTTP client for Super Admin Monitoring (/api/v1/admin/*).
// Uses its own refresh endpoint (/admin/auth/refresh with httpOnly tpx_admin_rt cookie)
// and in-memory access token — completely separated from Traveller and Partner auth.
// Built on createSession(), so it shares the error contract (ApiError: code, requestId, fieldErrors),
// request timeouts (15 s default, `timeoutMs` per call), the GET-only 503 retry and the 401 refresh + retry.
import { createSession } from './client.js';
import { provideAdminToken } from './adminTokenSlot.js';

const REFRESH_EARLY_MS = 30 * 1000;

let currentAccessToken = null;
let currentExpiresAt = 0;

const sessionListeners = new Set();
const emitSessionEvent = (event) => {
  sessionListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Never allow one subscriber failure to break session notifications.
    }
  });
};

const baseSession = createSession({
  refreshPath: '/admin/auth/refresh',
  onRefreshed: (data) => {
    currentAccessToken = data?.accessToken ?? null;
    currentExpiresAt = data?.expiresAt ? Date.parse(data.expiresAt) : 0;
    emitSessionEvent({ type: 'refreshed', data });
  },
  onLost: (error) => {
    currentAccessToken = null;
    currentExpiresAt = 0;
    emitSessionEvent({ type: 'lost', error });
  },
});

export const adminApi = {
  ...baseSession,
  set(data) {
    currentAccessToken = data?.accessToken ?? null;
    currentExpiresAt = data?.expiresAt ? Date.parse(data.expiresAt) : 0;
    baseSession.set(data);
  },
  clear() {
    currentAccessToken = null;
    currentExpiresAt = 0;
    baseSession.clear();
  },
};

/**
 * Returns the current in-memory Super Admin access token if present and not expired,
 * without triggering a network refresh (safe for synchronous telemetry headers).
 */
export function getAdminAccessToken() {
  if (!currentAccessToken) return null;
  if (currentExpiresAt && Date.now() >= currentExpiresAt) return null;
  return currentAccessToken;
}

// Let site-wide code (activity tracking) read the token without importing this module.
provideAdminToken(getAdminAccessToken);

/**
 * Ensures a fresh Super Admin access token is available (refreshing if nearing expiry).
 * Used by authenticated file export downloads.
 */
export async function ensureAdminAccessToken() {
  if (currentAccessToken && (!currentExpiresAt || Date.now() < currentExpiresAt - REFRESH_EARLY_MS)) {
    return currentAccessToken;
  }
  const refreshed = await adminApi.refresh();
  return refreshed?.accessToken ?? currentAccessToken;
}

/**
 * Subscribe to Super Admin session lifecycle events ('refreshed' | 'lost').
 * Returns an unsubscribe callback.
 */
export function subscribeAdminSession(listener) {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}
