// Super Admin Portal Authentication API (/api/v1/super-admin/auth/*).
// Strictly in-memory JWT access token + HttpOnly refresh cookie (tpx_super_admin_rt).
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
  refreshPath: '/super-admin/auth/refresh',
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

export const superAdminApi = {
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

export function getSuperAdminAccessToken() {
  if (!currentAccessToken) return null;
  if (currentExpiresAt && Date.now() >= currentExpiresAt) return null;
  return currentAccessToken;
}

export function subscribeSuperAdminSession(listener) {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export async function superAdminLogin({ email, password }) {
  const data = await publicApi.post(
    '/super-admin/auth/login',
    {
      email: String(email ?? '').trim().toLowerCase(),
      password: String(password ?? ''),
    },
    { guest: false },
  );
  if (data?.accessToken) {
    superAdminApi.set(data);
  }
  return data;
}

export async function superAdminVerifyLogin({ challengeId, code }) {
  const data = await publicApi.post(
    '/super-admin/auth/login/verify',
    {
      challengeId: String(challengeId ?? ''),
      code: String(code ?? '').replace(/\D/g, ''),
    },
    { guest: false },
  );
  if (data?.accessToken) {
    superAdminApi.set(data);
  }
  return data;
}

export function superAdminResendLoginCode({ challengeId }) {
  return publicApi.post(
    '/super-admin/auth/login/resend',
    { challengeId: String(challengeId ?? '') },
    { guest: false },
  );
}

export function superAdminRefresh() {
  return superAdminApi.refresh();
}

export async function superAdminLogout() {
  try {
    if (superAdminApi.hasToken()) {
      await superAdminApi.post('/super-admin/auth/logout', {});
    } else {
      await publicApi.post('/super-admin/auth/logout', {}, { guest: false });
    }
  } catch {
    // Always clear local in-memory state even if server session expired.
  } finally {
    superAdminApi.clear();
  }
}

export function superAdminMe(opts) {
  return superAdminApi.get('/super-admin/auth/me', opts);
}

export function getSuperAdminFirstSignInSetup(opts) {
  return superAdminApi.get('/super-admin/auth/first-signin/setup', opts);
}

export async function completeSuperAdminFirstSignIn(body, opts) {
  const data = await superAdminApi.post('/super-admin/auth/first-signin/complete', body, opts);
  if (data?.accessToken) {
    superAdminApi.set(data);
  }
  return data;
}
