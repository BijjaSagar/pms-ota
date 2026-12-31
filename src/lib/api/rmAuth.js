// Relationship Manager console authentication API (/api/v1/rm/auth/*). Completely separate from the Super
// Admin Portal: own tokens (typ 'rm'), own sessions and own HttpOnly refresh cookie (tpx_rm_rt), so being
// signed in as Super Admin in the same browser never affects the RM sign-in (and the other way round).
// Strictly in-memory JWT access token.
// Never writes tokens to localStorage or sessionStorage.
import { createSession, publicApi } from './client.js';

let currentAccessToken = null;
let currentExpiresAt = 0;

const sessionListeners = new Set();
const emitSessionEvent = (event) => {
  sessionListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Ignore subscriber errors
    }
  });
};

const baseSession = createSession({
  refreshPath: '/rm/auth/refresh',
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

export const rmApi = {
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

export function getRmAccessToken() {
  if (!currentAccessToken) return null;
  if (currentExpiresAt && Date.now() >= currentExpiresAt) return null;
  return currentAccessToken;
}

export function subscribeRmSession(listener) {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export async function rmLogin({ email, password }) {
  const data = await publicApi.post(
    '/rm/auth/login',
    {
      email: String(email ?? '').trim().toLowerCase(),
      password: String(password ?? ''),
    },
    { guest: false },
  );
  if (data?.accessToken) {
    rmApi.set(data);
  }
  return data;
}

export async function rmVerifyLogin({ challengeId, code }) {
  const data = await publicApi.post(
    '/rm/auth/login/verify',
    {
      challengeId: String(challengeId ?? ''),
      code: String(code ?? '').replace(/\D/g, ''),
    },
    { guest: false },
  );
  if (data?.accessToken) {
    rmApi.set(data);
  }
  return data;
}

export function rmResendLoginCode({ challengeId }) {
  return publicApi.post(
    '/rm/auth/login/resend',
    { challengeId: String(challengeId ?? '') },
    { guest: false },
  );
}

export function rmRefresh() {
  return rmApi.refresh();
}

export async function rmLogout() {
  try {
    if (rmApi.hasToken()) {
      await rmApi.post('/rm/auth/logout', {});
    } else {
      await publicApi.post('/rm/auth/logout', {}, { guest: false });
    }
  } catch {
    // Always clear local in-memory state even if server session expired.
  } finally {
    rmApi.clear();
  }
}

/** Replaces the temporary (or current) password; the server ends old RM sessions and returns a fresh one. */
export async function rmChangePassword({ currentPassword, newPassword }) {
  const data = await rmApi.post('/rm/auth/change-password', {
    currentPassword: String(currentPassword ?? ''),
    newPassword: String(newPassword ?? ''),
  });
  if (data?.accessToken) rmApi.set(data);
  return data;
}

export function rmMe(opts) {
  return rmApi.get('/rm/auth/me', opts);
}
