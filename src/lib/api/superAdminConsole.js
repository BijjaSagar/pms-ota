// PL03 Console Frame APIs (/api/v1/super-admin/console/*):
// Live bell notifications, own account (profile, devices signed in, message switches), and global search.
import { superAdminApi } from './superAdminAuth.js';

export function getConsoleNotifications(opts) {
  return superAdminApi.get('/super-admin/console/notifications', opts);
}

export function markConsoleNotificationsRead(opts) {
  return superAdminApi.post('/super-admin/console/notifications/read', {}, opts);
}

export function getConsoleAccount(opts) {
  return superAdminApi.get('/super-admin/console/account', opts);
}

export function updateConsoleNotificationPreferences(preferences, opts) {
  return superAdminApi.patch('/super-admin/console/account/preferences', preferences, opts);
}

export function revokeConsoleSession(sessionId, opts) {
  return superAdminApi.del(`/super-admin/console/account/sessions/${encodeURIComponent(sessionId)}`, opts);
}

export function revokeOtherConsoleSessions(opts) {
  return superAdminApi.post('/super-admin/console/account/sessions/revoke-others', {}, opts);
}

export function searchConsoleGlobal(q, opts) {
  const query = encodeURIComponent(String(q ?? '').trim().slice(0, 100));
  return superAdminApi.get(`/super-admin/console/search?q=${query}`, opts);
}

// PL04 — Live Super Admin Dashboard
export function getSuperAdminDashboard(opts) {
  return superAdminApi.get('/super-admin/dashboard', opts);
}
