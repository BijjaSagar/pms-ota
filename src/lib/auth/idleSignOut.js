// Sign-out after inactivity, for all three sign-ins: traveller (main site), partner (Partner Hub) and
// Super Admin. The last time the person moved the mouse, typed, touched or scrolled is kept per area in
// localStorage, so activity in any open tab keeps every tab of that area signed in, and a page opened
// after the laptop slept (or the browser was closed) sees how long it has really been.
//
// The server has a matching backstop (pms-ota-backend/src/common/idle-timeout.ts): it refuses to renew a
// sign-in that has not been used for the idle time plus one access-token lifetime.
import { useEffect, useRef } from 'react';

const minutes = (raw, fallback) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Minutes without activity before each area signs out (keep in step with the backend's *_IDLE_MINUTES). */
export const IDLE_MINUTES = {
  traveller: minutes(import.meta.env.VITE_USER_IDLE_MINUTES, 60),
  partner: minutes(import.meta.env.VITE_PARTNER_IDLE_MINUTES, 30),
  admin: minutes(import.meta.env.VITE_ADMIN_IDLE_MINUTES, 15),
};

const ACTIVE_KEY = (area) => `triponx.lastActive.${area}`;
const NOTICE_KEY = (area) => `triponx.idleSignedOut.${area}`;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'];
const WRITE_EVERY_MS = 10_000; // activity is saved at most this often
const CHECK_EVERY_MS = 15_000;

const read = (key, store = window.localStorage) => { try { return store.getItem(key); } catch { return null; } };
const write = (key, value, store = window.localStorage) => { try { store.setItem(key, value); } catch { /* storage blocked */ } };
const remove = (key, store = window.localStorage) => { try { store.removeItem(key); } catch { /* storage blocked */ } };

/** Call on a real sign-in (not a restore): the idle clock starts now. */
export function markActive(area) { write(ACTIVE_KEY(area), String(Date.now())); }

/** Call on every sign-out: a later sign-in starts a fresh clock. */
export function clearActive(area) { remove(ACTIVE_KEY(area)); }

/** True when this area has been idle past its limit. No saved time yet means "not idle". */
export function isIdle(area, now = Date.now()) {
  const last = Number(read(ACTIVE_KEY(area)));
  if (!last) return false;
  return now - last > IDLE_MINUTES[area] * 60_000;
}

/** Remembers (this tab, until shown) why the person was signed out, for the sign-in screen. */
export function noteIdleSignOut(area) { write(NOTICE_KEY(area), '1', window.sessionStorage); }

/** The "signed out after inactivity" line, if any, without using it up (safe in render). */
export function readIdleNotice(area) {
  return read(NOTICE_KEY(area), window.sessionStorage) === '1' ? idleMessage(area) : '';
}

/** Forget the note once a screen has shown it. */
export function dismissIdleNotice(area) { remove(NOTICE_KEY(area), window.sessionStorage); }

/** The "signed out after inactivity" line, once; '' when there is nothing to say. */
export function takeIdleNotice(area) {
  if (read(NOTICE_KEY(area), window.sessionStorage) !== '1') return '';
  remove(NOTICE_KEY(area), window.sessionStorage);
  return idleMessage(area);
}

export function idleMessage(area) {
  const m = IDLE_MINUTES[area];
  const span = m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`;
  return `You were signed out after ${span} of inactivity. Please sign in again.`;
}

/**
 * While `signedIn`, signs the area out (via onIdle) once it has been idle past its limit.
 * onIdle must end the session (server + memory) and should call clearActive(area).
 */
export function useIdleSignOut(area, signedIn, onIdle) {
  const onIdleRef = useRef(onIdle);
  useEffect(() => { onIdleRef.current = onIdle; }, [onIdle]);

  useEffect(() => {
    if (!signedIn) return undefined;
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      noteIdleSignOut(area);
      clearActive(area);
      onIdleRef.current?.();
    };
    // Restored with an old activity time (slept laptop, closed browser): sign out now.
    if (isIdle(area)) { fire(); return undefined; }
    if (!read(ACTIVE_KEY(area))) markActive(area);

    let lastWrite = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite < WRITE_EVERY_MS) return;
      // Coming back after the limit (timer paused in a background tab): sign out, don't refresh the clock.
      if (isIdle(area, now)) { fire(); return; }
      lastWrite = now;
      markActive(area);
    };
    const check = () => { if (isIdle(area)) fire(); };
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };

    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, onActivity, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, onActivity, { capture: true }));
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      window.clearInterval(timer);
    };
  }, [area, signedIn]);
}
