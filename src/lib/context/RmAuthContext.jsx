// Relationship Manager console authentication context (/rm/*), separate from the Super Admin Portal's.
// Uses /api/v1/rm/auth/* with in-memory JWT + HttpOnly refresh cookie (tpx_rm_rt).
// Never touches localStorage or sessionStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRmAccessToken,
  subscribeRmSession,
  rmApi,
  rmChangePassword,
  rmLogin,
  rmLogout,
  rmMe,
  rmRefresh,
  rmResendLoginCode,
  rmVerifyLogin,
} from '../api/rmAuth.js';

const RmAuthContext = createContext(null);

const rmChannel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('triponx-rm-auth')
    : null;

const announceRm = (type) => {
  try {
    rmChannel?.postMessage({ type });
  } catch {
    // Ignore channel errors in restricted browsing contexts.
  }
};

let pendingRestore = null;
const isTransient = (error) => !error?.status || error.status === 429 || error.status >= 500;

async function refreshWithRetry() {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await rmRefresh();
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
      const profile = await rmMe();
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

export function RmAuthProvider({ children }) {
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
    return subscribeRmSession((event) => {
      if (event.type === 'lost') {
        setAdmin(null);
      } else if (event.type === 'refreshed' && event.data?.admin) {
        setAdmin(event.data.admin);
      }
    });
  }, []);

  useEffect(() => {
    if (!rmChannel) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type === 'logout') {
        rmApi.clear();
        setAdmin(null);
      } else if (data?.type === 'login') {
        restore();
      }
    };
    rmChannel.addEventListener('message', onMessage);
    return () => rmChannel.removeEventListener('message', onMessage);
  }, [restore]);

  const finishSignIn = useCallback(async (result) => {
    const profile = result?.admin ?? (await rmMe().catch(() => null));
    setAdmin(profile);
    setAuthReady(true);
    announceRm('login');
    return profile;
  }, []);

  const login = useCallback(
    async ({ email, password }) => {
      const result = await rmLogin({ email, password });
      if (result?.twoFactorRequired) return result;
      return { admin: await finishSignIn(result) };
    },
    [finishSignIn],
  );

  const verifyLogin = useCallback(
    async ({ challengeId, code }) => {
      const result = await rmVerifyLogin({ challengeId, code });
      return finishSignIn(result);
    },
    [finishSignIn],
  );

  const resendLoginCode = useCallback(
    ({ challengeId }) => rmResendLoginCode({ challengeId }),
    [],
  );

  /** First sign-in: replace the temporary password. Returns the fresh profile (mustChangePassword false). */
  const changePassword = useCallback(
    async ({ currentPassword, newPassword }) => {
      const result = await rmChangePassword({ currentPassword, newPassword });
      return finishSignIn(result);
    },
    [finishSignIn],
  );

  const logout = useCallback(async () => {
    try {
      await rmLogout();
    } finally {
      setAdmin(null);
      announceRm('logout');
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
      changePassword,
      logout,
      getAccessToken: getRmAccessToken,
    }),
    [admin, authReady, login, verifyLogin, resendLoginCode, changePassword, logout],
  );

  return (
    <RmAuthContext.Provider value={value}>
      {children}
    </RmAuthContext.Provider>
  );
}

export function useRmAuth() {
  const ctx = useContext(RmAuthContext);
  if (!ctx) {
    throw new Error('useRmAuth must be used inside <RmAuthProvider>');
  }
  return ctx;
}
