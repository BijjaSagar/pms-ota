// Isolated Super Admin Portal Authentication Context (/super-admin/*).
// Uses /api/v1/super-admin/auth/* with in-memory JWT + HttpOnly refresh cookie (tpx_super_admin_rt).
// Never touches localStorage or sessionStorage.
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

const SuperAdminAuthContext = createContext(null);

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
      if (data?.admin) return data.admin;
      const profile = await superAdminMe();
      return profile?.admin ?? profile ?? null;
    })
    .catch(() => null)
    .finally(() => {
      setTimeout(() => {
        pendingRestore = null;
      }, 0);
    });
  return pendingRestore;
}

export function SuperAdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const restoringRef = useRef(false);

  const restore = useCallback(async () => {
    if (restoringRef.current) return;
    restoringRef.current = true;
    const found = await restoreSession();
    setAdmin(found);
    setAuthReady(true);
    restoringRef.current = false;
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  useEffect(() => {
    return subscribeSuperAdminSession((event) => {
      if (event.type === 'lost') {
        setAdmin(null);
      } else if (event.type === 'refreshed' && event.data?.admin) {
        setAdmin(event.data.admin);
      }
    });
  }, []);

  useEffect(() => {
    if (!superAdminChannel) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type === 'logout') {
        superAdminApi.clear();
        setAdmin(null);
      } else if (data?.type === 'login') {
        restore();
      }
    };
    superAdminChannel.addEventListener('message', onMessage);
    return () => superAdminChannel.removeEventListener('message', onMessage);
  }, [restore]);

  const finishSignIn = useCallback(async (result) => {
    const profile = result?.admin ?? (await superAdminMe().catch(() => null));
    setAdmin(profile);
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

  const logout = useCallback(async () => {
    try {
      await superAdminLogout();
    } finally {
      setAdmin(null);
      announceSuperAdmin('logout');
    }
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
      getAccessToken: getSuperAdminAccessToken,
    }),
    [admin, authReady, login, verifyLogin, resendLoginCode, logout],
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
