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
  adminResendLoginCode,
  adminVerifyLogin,
} from '../api/adminAuth.js';
import {
  adminApi,
  getAdminAccessToken,
  subscribeAdminSession,
} from '../api/adminClient.js';
import { clearActive, isIdle, markActive, noteIdleSignOut, useIdleSignOut } from '../auth/idleSignOut.js';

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
// Offline / timeout / 429 / 5xx (e.g. the API restarting during a deploy) say nothing about the
// session: retry a few times before showing the sign-in page.
const isTransient = (error) => !error?.status || error.status === 429 || error.status >= 500;
async function refreshWithRetry() {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await adminRefresh();
    } catch (error) {
      if (!isTransient(error) || attempt >= 2) throw error;
      await new Promise((resolve) => { setTimeout(resolve, 800 * 2 ** attempt); });
    }
  }
}

function restoreAdminSession() {
  pendingAdminRestore ??= refreshWithRetry()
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
    let found = await restoreAdminSession();
    if (found && isIdle('admin')) {
      // Restored, but unused for longer than the idle limit (slept laptop, closed browser): end it.
      noteIdleSignOut('admin');
      await adminLogout();
      announceAdmin('logout');
      found = null;
    }
    if (!found) clearActive('admin');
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
        clearActive('admin');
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

  const finishSignIn = useCallback(async (result) => {
    const profile = result?.admin ?? (await adminMe().catch(() => null));
    if (profile) markActive('admin');
    setAdmin(profile);
    setAuthReady(true);
    announceAdmin('login');
    return profile;
  }, []);

  // Step 1. Returns { twoFactorRequired: true, challengeId, destination, ... } when a code was emailed
  // (the normal case), or { admin } when the backend signed in directly (automated tests only).
  const login = useCallback(async ({ email, password }) => {
    const result = await adminLogin({ email, password });
    if (result?.twoFactorRequired) return result;
    return { admin: await finishSignIn(result) };
  }, [finishSignIn]);

  // Step 2: the emailed 6-digit code.
  const verifyLogin = useCallback(async ({ challengeId, code }) => {
    const result = await adminVerifyLogin({ challengeId, code });
    return finishSignIn(result);
  }, [finishSignIn]);

  const resendLoginCode = useCallback(({ challengeId }) => adminResendLoginCode({ challengeId }), []);

  const logout = useCallback(async () => {
    clearActive('admin');
    try {
      await adminLogout();
    } finally {
      setAdmin(null);
      announceAdmin('logout');
    }
  }, []);

  // Sign out after inactivity (the sign-in page then says why).
  useIdleSignOut('admin', Boolean(admin), logout);

  const logoutAll = useCallback(async () => {
    clearActive('admin');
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
      verifyLogin,
      resendLoginCode,
      logout,
      logoutAll,
      refreshAdmin,
      getAccessToken: getAdminAccessToken,
    }),
    [admin, authReady, login, verifyLogin, resendLoginCode, logout, logoutAll, refreshAdmin],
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
