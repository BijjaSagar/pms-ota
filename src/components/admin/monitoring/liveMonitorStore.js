// One live-feed connection per browser tab, shared by every consumer (header indicator, Live page, toasts).
//
// Module-level singleton with reference counting: the first useLiveMonitor() opens the stream, the last
// one to unmount closes it after a short grace period (so StrictMode double-mounts and route switches
// never open a second stream). State is exposed through useSyncExternalStore.
import { useEffect, useSyncExternalStore } from 'react';
import { connectLiveFeed, LIVE_KINDS } from '../../../lib/api/liveFeed.js';
import { subscribeAdminSession } from '../../../lib/api/adminClient.js';

export const LIVE_MAX_EVENTS = 300;
const MAX_TOASTS = 4;
const TOAST_MS = 8000;
const RELEASE_GRACE_MS = 3000;
const EMIT_THROTTLE_MS = 120; // coalesce bursts of events into one React render
const DEDUP_WINDOW = 1000;
const RATE_WINDOW_MS = 60000;
const TITLE_PREFIX = /^\(\d+\)\s/;

const HIGH_SEVERITIES = new Set(['HIGH', 'CRITICAL']);

/** Alerts and HIGH/CRITICAL security events need the admin's attention (toast, title, badge). */
export function isCriticalLiveEvent(event) {
  if (!event) return false;
  if (event.kind === 'alert') return true;
  return event.kind === 'security' && HIGH_SEVERITIES.has(String(event.severity || '').toUpperCase());
}

export function isHighSeverity(event) {
  return HIGH_SEVERITIES.has(String(event?.severity || '').toUpperCase());
}

const EMPTY_COUNTERS = Object.freeze({ total: 0, activity: 0, security: 0, highCritical: 0, alerts: 0 });

function initialState() {
  return {
    status: 'offline',
    statusDetail: '',
    connectedSince: null,
    events: [],
    seq: 0, // total events received this session (not capped)
    lastEventAt: null,
    counters: EMPTY_COUNTERS,
    unseenCritical: 0,
    toasts: [],
    announcement: null, // { id, text } for the polite screen-reader region
  };
}

let state = initialState();
const listeners = new Set();
let emitTimer = null;

let refCount = 0;
let closeFeed = null;
let releaseTimer = null;
let unsubscribeSession = null;
let liveViewActive = 0;
let hiddenUnseen = 0;

const seenIds = new Set();
const seenOrder = [];
const receiveTimes = [];
const toastTimers = new Map();

function emitNow() {
  if (emitTimer) {
    clearTimeout(emitTimer);
    emitTimer = null;
  }
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // one broken subscriber must not starve the rest
    }
  });
}

function scheduleEmit() {
  if (emitTimer) return;
  emitTimer = setTimeout(emitNow, EMIT_THROTTLE_MS);
}

function setState(patch, immediate = false) {
  state = { ...state, ...patch };
  if (immediate) emitNow();
  else scheduleEmit();
}

const isDocHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

function syncTitle() {
  if (typeof document === 'undefined') return;
  const base = document.title.replace(TITLE_PREFIX, '');
  const next = hiddenUnseen > 0 ? `(${hiddenUnseen > 99 ? '99+' : hiddenUnseen}) ${base}` : base;
  if (next !== document.title) document.title = next;
}

function markSeenIfWatching() {
  if (liveViewActive > 0 && !isDocHidden() && state.unseenCritical !== 0) {
    setState({ unseenCritical: 0 });
  }
}

function onVisibilityChange() {
  if (!isDocHidden()) {
    hiddenUnseen = 0;
    syncTitle();
    markSeenIfWatching();
  }
}

function rememberId(key) {
  if (seenIds.has(key)) return false;
  seenIds.add(key);
  seenOrder.push(key);
  if (seenOrder.length > DEDUP_WINDOW) seenIds.delete(seenOrder.shift());
  return true;
}

function pruneRate(now = Date.now()) {
  while (receiveTimes.length && now - receiveTimes[0] > RATE_WINDOW_MS) receiveTimes.shift();
}

/** Events received in the last 60 seconds. */
export function getEventsPerMinute() {
  pruneRate();
  return receiveTimes.length;
}

function describeForToast(event) {
  const label = event.kind === 'alert' ? 'Suspicious alert' : 'Security event';
  const severity = event.severity ? String(event.severity).toUpperCase() : '';
  return {
    title: `${label}${severity ? ` · ${severity}` : ''}`,
    body: event.description || event.type || 'New event',
  };
}

export function dismissLiveToast(toastId) {
  const timer = toastTimers.get(toastId);
  if (timer) clearTimeout(timer);
  toastTimers.delete(toastId);
  if (!state.toasts.some((t) => t.id === toastId)) return;
  setState({ toasts: state.toasts.filter((t) => t.id !== toastId) }, true);
}

function pushToast(event) {
  const toastId = `${event.kind}:${event.id}`;
  const { title, body } = describeForToast(event);
  const toast = { id: toastId, kind: event.kind, severity: event.severity || '', title, body, at: Date.now() };
  const next = [toast, ...state.toasts.filter((t) => t.id !== toastId)];
  next.slice(MAX_TOASTS).forEach((t) => {
    clearTimeout(toastTimers.get(t.id));
    toastTimers.delete(t.id);
  });
  toastTimers.set(toastId, setTimeout(() => dismissLiveToast(toastId), TOAST_MS));
  return next.slice(0, MAX_TOASTS);
}

// Pages that reload themselves when something happens (Activity Logs, Timeline, Page Visits).
const changeListeners = new Set();

function notifyChange(event) {
  changeListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // a broken page must not stop the feed
    }
  });
}

/** Calls `listener(event)` for every live event (all kinds, page visits included). Returns unsubscribe. */
export function subscribeLiveChanges(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

function handleEvent(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !LIVE_KINDS.includes(raw.kind)) return;
  if (!rememberId(`${raw.kind}:${raw.id}`)) return; // replay after reconnect / duplicate frame
  notifyChange(raw);
  // Page-visit heartbeats only drive page refreshes; the Live feed lists actions and security events.
  if (raw.kind === 'visit') return;

  const now = Date.now();
  receiveTimes.push(now);
  pruneRate(now);

  const seq = state.seq + 1;
  const event = {
    ...raw,
    severity: raw.severity ? String(raw.severity).toUpperCase() : null,
    _key: `${raw.kind}:${raw.id}`,
    _seq: seq,
    _receivedAt: now,
  };
  const events = [event, ...state.events];
  if (events.length > LIVE_MAX_EVENTS) events.length = LIVE_MAX_EVENTS;

  const c = state.counters;
  const high = isHighSeverity(event);
  const counters = {
    total: c.total + 1,
    activity: c.activity + (event.kind === 'activity' ? 1 : 0),
    security: c.security + (event.kind === 'security' ? 1 : 0),
    alerts: c.alerts + (event.kind === 'alert' ? 1 : 0),
    highCritical: c.highCritical + (high ? 1 : 0),
  };

  const patch = { events, seq, counters, lastEventAt: event.createdAt || new Date(now).toISOString() };

  if (isCriticalLiveEvent(event)) {
    const watching = liveViewActive > 0 && !isDocHidden();
    patch.unseenCritical = watching ? 0 : state.unseenCritical + 1;
    patch.toasts = pushToast(event);
    const { title, body } = describeForToast(event);
    patch.announcement = { id: event._key, text: `${title}: ${body}` };
    if (isDocHidden()) {
      hiddenUnseen += 1;
      syncTitle();
    }
  }
  setState(patch);
}

function handleStatus(status, detail) {
  const patch = { status, statusDetail: detail || '' };
  if (status === 'live' && state.status !== 'live') patch.connectedSince = Date.now();
  if (status !== 'live') patch.connectedSince = null;
  setState(patch, true);
}

function start() {
  if (closeFeed) return;
  closeFeed = connectLiveFeed({ kinds: LIVE_KINDS, onEvent: handleEvent, onStatus: handleStatus });
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
  unsubscribeSession = subscribeAdminSession((event) => {
    if (event?.type === 'lost') stop(true); // signed out: drop the stream and everything it showed
  });
}

function stop(resetData = true) {
  if (releaseTimer) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  const close = closeFeed;
  closeFeed = null;
  close?.();
  unsubscribeSession?.();
  unsubscribeSession = null;
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
  hiddenUnseen = 0;
  syncTitle();
  if (resetData) {
    toastTimers.forEach((timer) => clearTimeout(timer));
    toastTimers.clear();
    seenIds.clear();
    seenOrder.length = 0;
    receiveTimes.length = 0;
    state = initialState();
  } else {
    state = { ...state, status: 'offline', statusDetail: 'closed', connectedSince: null };
  }
  emitNow();
}

/** Takes a reference on the shared connection; returns the release function. */
function acquire() {
  refCount += 1;
  if (releaseTimer) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  // A stream that stopped for good (403 / signed out) is retried when a new consumer appears.
  if (closeFeed && state.status === 'offline') stop(false);
  start();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    refCount = Math.max(0, refCount - 1);
    if (refCount === 0 && !releaseTimer) {
      releaseTimer = setTimeout(() => {
        releaseTimer = null;
        if (refCount === 0) stop(true);
      }, RELEASE_GRACE_MS);
    }
  };
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;

/** Clears the event list (counters for the session are kept). */
export function clearLiveEvents() {
  setState({ events: [] }, true);
}

/** The Live page tells the store it is on screen so critical items count as seen. */
export function setLiveViewActive(active) {
  liveViewActive = Math.max(0, liveViewActive + (active ? 1 : -1));
  markSeenIfWatching();
}

/**
 * Subscribes to the shared live feed. `enabled` should be the admin's signed-in state, so the stream
 * opens only for an authenticated admin.
 */
export function useLiveMonitor({ enabled = true } = {}) {
  useEffect(() => (enabled ? acquire() : undefined), [enabled]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Holds the shared stream open without re-rendering on every event (for pages that refresh themselves). */
export function useLiveConnection(enabled = true) {
  useEffect(() => (enabled ? acquire() : undefined), [enabled]);
}

/** Re-opens the shared stream (e.g. "Retry" after it stopped as offline). */
export function reconnectLiveFeed() {
  if (refCount === 0) return;
  if (closeFeed) stop(false);
  start();
}
