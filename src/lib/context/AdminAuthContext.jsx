// Isolated Super Admin Authentication Context.
// Strictly separate from Traveller and Partner AuthProvider:
//   - Own API client & httpOnly refresh cookie (tpx_admin_rt via /admin/auth/refresh)
//   - Own BroadcastChannel ('triponx-admin-auth') for multi-tab admin sign-in/out sync
//   - Never touches localStorage, sessionStorage, or Traveller/Partner sessions
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  adminLogin,
  adminLogout,
  adminLogoutAll,
  adminMe,
  adminRefresh,
} from '../api/adminAuth.js';
import {
  adminApi,
  getAdminAccessToken,
  subscribeAdminSession,
} from '../api/adminClient.js';

const AdminAuthContext = createContext(null);

const adminChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('triponx-admin-auth') : null;
const announceAdmin = (type) => {
  try {
    adminChannel?.postMessage({ type });
  } catch {
    // Ignore channel errors in restricted browsing contexts.
  }
};

// Module-level single-flight restore so React 18 StrictMode double-effects never race on /refresh.
let pendingAdminRestore = null;
function restoreAdminSession() {
  pendingAdminRestore ??= adminRefresh()
    .then(async (data) => {
      if (data?.admin) return data.admin;
      const profile = await adminMe();
      return profile?.admin ?? profile ?? null;
    })
    .catch(() => null)
    .finally(() => {
      setTimeout(() => {
        pendingAdminRestore = null;
      }, 0);
    });
  return pendingAdminRestore;
}

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const restoringRef = useRef(false);

  const restore = useCallback(async () => {
    if (restoringRef.current) return;
    restoringRef.current = true;
    const found = await restoreAdminSession();
    setAdmin(found);
    setAuthReady(true);
    restoringRef.current = false;
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  useEffect(() => {
    return subscribeAdminSession((event) => {
      if (event.type === 'lost') {
        setAdmin(null);
      } else if (event.type === 'refreshed' && event.data?.admin) {
        setAdmin(event.data.admin);
      }
    });
  }, []);

  useEffect(() => {
    if (!adminChannel) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type === 'logout') {
        adminApi.clear();
        setAdmin(null);
      } else if (data?.type === 'login') {
        restore();
      }
    };
    adminChannel.addEventListener('message', onMessage);
    return () => adminChannel.removeEventListener('message', onMessage);
  }, [restore]);

  const login = useCallback(async ({ email, password }) => {
    const result = await adminLogin({ email, password });
    const profile = result?.admin ?? (await adminMe().catch(() => null));
    setAdmin(profile);
    setAuthReady(true);
    announceAdmin('login');
    return profile;
  }, []);

  const logout = useCallback(async () => {
    await adminLogout();
    setAdmin(null);
    announceAdmin('logout');
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await adminLogoutAll();
    } finally {
      setAdmin(null);
      announceAdmin('logout');
    }
  }, []);

  const refreshAdmin = useCallback(async () => {
    const profile = await adminMe();
    const resolved = profile?.admin ?? profile ?? null;
    setAdmin(resolved);
    return resolved;
  }, []);

  const value = useMemo(
    () => ({
      admin,
      authReady,
      isAuthenticated: Boolean(admin),
      login,
      logout,
      logoutAll,
      refreshAdmin,
      getAccessToken: getAdminAccessToken,
    }),
    [admin, authReady, login, logout, logoutAll, refreshAdmin],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside <AdminAuthProvider>');
  }
  return ctx;
}
