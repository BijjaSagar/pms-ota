// Super Admin Authentication API (/api/v1/admin/auth/*).
// Strictly isolated from Traveller (/auth/*) and Partner (/partner/auth/*) auth.
import { publicApi } from './client.js';
import { adminApi } from './adminClient.js';

// Step 1: email + password. Normally answers with a 2FA challenge
// ({ twoFactorRequired, challengeId, destination, expiresInSeconds, resendAfterSeconds });
// only automated test backends answer with a session straight away.
export async function adminLogin({ email, password }) {
  const data = await publicApi.post('/admin/auth/login', {
    email: String(email ?? '').trim().toLowerCase(),
    password: String(password ?? ''),
  }, { guest: false });
  if (data?.accessToken) {
    adminApi.set(data);
  }
  return data;
}

// Step 2: the 6-digit code emailed to the admin. Sets the refresh cookie and returns the session.
export async function adminVerifyLogin({ challengeId, code }) {
  const data = await publicApi.post('/admin/auth/login/verify', {
    challengeId: String(challengeId ?? ''),
    code: String(code ?? '').replace(/\D/g, ''),
  }, { guest: false });
  if (data?.accessToken) {
    adminApi.set(data);
  }
  return data;
}

export function adminResendLoginCode({ challengeId }) {
  return publicApi.post('/admin/auth/login/resend', {
    challengeId: String(challengeId ?? ''),
  }, { guest: false });
}

export function adminRefresh() {
  return adminApi.refresh();
}

export async function adminLogout() {
  try {
    if (adminApi.hasToken()) {
      await adminApi.post('/admin/auth/logout', {});
    } else {
      await publicApi.post('/admin/auth/logout', {}, { guest: false });
    }
  } catch {
    // Even if the server session already expired, always clear local memory state.
  } finally {
    adminApi.clear();
  }
}

export async function adminLogoutAll() {
  try {
    await adminApi.post('/admin/auth/logout-all', {});
  } finally {
    adminApi.clear();
  }
}

export function adminMe(opts) {
  return adminApi.get('/admin/auth/me', opts);
}
