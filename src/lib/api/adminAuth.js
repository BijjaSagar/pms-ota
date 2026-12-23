// Super Admin Authentication API (/api/v1/admin/auth/*).
// Strictly isolated from Traveller (/auth/*) and Partner (/partner/auth/*) auth.
import { publicApi } from './client.js';
import { adminApi } from './adminClient.js';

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
