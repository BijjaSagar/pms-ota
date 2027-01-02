// Isolated Super Admin Portal Authentication Context (/super-admin/*).
// Uses /api/v1/super-admin/auth/* with in-memory JWT + HttpOnly refresh cookie (tpx_super_admin_rt).
// PL01 session rules enforced on both client & server:
//   - Ends automatically after 15 minutes without activity (useIdleSignOut('admin')).
//   - Ends automatically after 12 hours at the latest (absolute sessionExpiresAt timer).
// Never stores JWTs or refresh tokens in localStorage or sessionStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getSuperAdminAccessToken,
  subscribeSuperAdminSession,
  superAdminApi,
  superAdminLogin,
  superAdminLogout,
  superAdminMe,
  superAdminRefresh,
  superAdminResendLoginCode,
  superAdminVerifyLogin,
} from '../api/superAdminAuth.js';
import {
  clearActive,
  isIdle,
  markActive,
  noteIdleSignOut,
  useIdleSignOut,
} from '../auth/idleSignOut.js';

const SuperAdminAuthContext = createContext(null);
export const MAX_SESSION_NOTICE_KEY = 'triponx.maxSessionEnded.admin';

const superAdminChannel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('triponx-super-admin-auth')
    : null;

const announceSuperAdmin = (type) => {
  try {
    superAdminChannel?.postMessage({ type });
  } catch {
    // Ignore channel errors in restricted browsing contexts.
  }
};

let pendingRestore = null;
const isTransient = (error) => !error?.status || error.status === 429 || error.status >= 500;

async function refreshWithRetry() {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await superAdminRefresh();
    } catch (error) {
      if (!isTransient(error) || attempt >= 2) throw error;
      await new Promise((resolve) => {
        setTimeout(resolve, 800 * 2 ** attempt);
      });
    }
  }
}

function restoreSession() {
  pendingRestore ??= refreshWithRetry()
    .then(async (data) => {
      if (data?.admin) {
        return {
          admin: data.admin,
          sessionExpiresAt: data.sessionExpiresAt ?? null,
        };
      }
      const profile = await superAdminMe();
      return {
        admin: profile?.admin ?? profile ?? null,
        sessionExpiresAt: data?.sessionExpiresAt ?? null,
      };
    })
    .catch(() => ({ admin: null, sessionExpiresAt: null }))
    .finally(() => {
      setTimeout(() => {
        pendingRestore = null;
      }, 0);
    });
  return pendingRestore;
}

export function SuperAdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const restoringRef = useRef(false);

  const logout = useCallback(async () => {
    try {
      await superAdminLogout();
    } finally {
      clearActive('admin');
      setAdmin(null);
      setSessionExpiresAt(null);
      announceSuperAdmin('logout');
    }
  }, []);

  const restore = useCallback(async () => {
    if (restoringRef.current) return;
    restoringRef.current = true;
    // If the browser was closed or slept for > 15 min, enforce idle sign-out immediately.
    if (isIdle('admin')) {
      noteIdleSignOut('admin');
      clearActive('admin');
      await superAdminLogout().catch(() => {});
      setAdmin(null);
      setSessionExpiresAt(null);
      setAuthReady(true);
      restoringRef.current = false;
      return;
    }
    const found = await restoreSession();
    setAdmin(found?.admin ?? null);
    setSessionExpiresAt(found?.sessionExpiresAt ?? null);
    setAuthReady(true);
    restoringRef.current = false;
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  // 15-minute inactivity sign-out across all open Super Admin tabs.
  useIdleSignOut('admin', Boolean(admin), logout);

  // 12-hour absolute maximum session lifetime enforcement.
  useEffect(() => {
    if (!admin || !sessionExpiresAt) return undefined;
    const expiryMs = Date.parse(sessionExpiresAt);
    if (!Number.isFinite(expiryMs)) return undefined;
    const remaining = expiryMs - Date.now();
    const expireNow = () => {
      try {
        window.sessionStorage?.setItem(MAX_SESSION_NOTICE_KEY, '1');
      } catch { /* ignore */ }
      logout();
    };
    if (remaining <= 0) {
      expireNow();
      return undefined;
    }
    // Cap setTimeout to 24h max safe delay (12h is well within 32-bit signed int limit).
    const timer = window.setTimeout(expireNow, remaining);
    return () => window.clearTimeout(timer);
  }, [admin, sessionExpiresAt, logout]);

  useEffect(() => {
    return subscribeSuperAdminSession((event) => {
      if (event.type === 'lost') {
        clearActive('admin');
        setAdmin(null);
        setSessionExpiresAt(null);
      } else if (event.type === 'refreshed') {
        if (event.data?.admin) setAdmin(event.data.admin);
        if (event.data?.sessionExpiresAt) setSessionExpiresAt(event.data.sessionExpiresAt);
      }
    });
  }, []);

  useEffect(() => {
    if (!superAdminChannel) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type === 'logout') {
        superAdminApi.clear();
        clearActive('admin');
        setAdmin(null);
        setSessionExpiresAt(null);
      } else if (data?.type === 'login') {
        restore();
      }
    };
    superAdminChannel.addEventListener('message', onMessage);
    return () => superAdminChannel.removeEventListener('message', onMessage);
  }, [restore]);

  const finishSignIn = useCallback(async (result) => {
    const profile = result?.admin ?? (await superAdminMe().catch(() => null));
    markActive('admin');
    setAdmin(profile);
    setSessionExpiresAt(result?.sessionExpiresAt ?? null);
    setAuthReady(true);
    announceSuperAdmin('login');
    return profile;
  }, []);

  const login = useCallback(
    async ({ email, password }) => {
      const result = await superAdminLogin({ email, password });
      if (result?.twoFactorRequired) return result;
      return { admin: await finishSignIn(result) };
    },
    [finishSignIn],
  );

  const verifyLogin = useCallback(
    async ({ challengeId, code }) => {
      const result = await superAdminVerifyLogin({ challengeId, code });
      return finishSignIn(result);
    },
    [finishSignIn],
  );

  const resendLoginCode = useCallback(
    ({ challengeId }) => superAdminResendLoginCode({ challengeId }),
    [],
  );

  const value = useMemo(
    () => ({
      admin,
      sessionExpiresAt,
      authReady,
      isAuthenticated: Boolean(admin),
      login,
      verifyLogin,
      resendLoginCode,
      logout,
      getAccessToken: getSuperAdminAccessToken,
    }),
    [admin, sessionExpiresAt, authReady, login, verifyLogin, resendLoginCode, logout],
  );

  return (
    <SuperAdminAuthContext.Provider value={value}>
      {children}
    </SuperAdminAuthContext.Provider>
  );
}

export function useSuperAdminAuth() {
  const ctx = useContext(SuperAdminAuthContext);
  if (!ctx) {
    throw new Error('useSuperAdminAuth must be used inside <SuperAdminAuthProvider>');
  }
  return ctx;
}
