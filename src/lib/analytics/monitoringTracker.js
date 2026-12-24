// Frontend Activity & Page-Visit Tracking Engine (Singleton).
//
// Design guarantees:
// - Tracks SPA route visits with a unique client visitKey (UUID), separating ACTIVE vs IDLE
//   time (idle after 60s of inactivity OR whenever document.visibilityState === 'hidden').
// - Tracks max scroll depth % (0-100) via a throttled passive scroll listener.
// - Sends periodic heartbeats every 45s (configurable) to POST /api/v1/monitoring/track/page-visit.
// - Flushes reliably on route change, pagehide, and visibilitychange === 'hidden' using
//   fetch(..., { keepalive: true }) so Authorization: Bearer <token> is preserved, falling back
//   to navigator.sendBeacon for anonymous visitors.
// - Uses ONE global delegated click listener for [data-track-action] attributes, batching events
//   every 8s or 10 events to POST /api/v1/monitoring/track/events.
// - Privacy & Security: NEVER reads <input>, <textarea>, <select>, password, OTP, or form values,
//   and NEVER includes userId / partnerId / adminId in payloads (server derives actor from JWT).
import { API_BASE } from '../api/client.js';
// The guest id is an httpOnly cookie (tpx_gid) set by the API and sent with credentials; the tracker
// never stores one. Only a pre-cookie id from an older build is forwarded (memory, this load) for migration.
import { legacyGuestIdForMigration } from './guestId.js';

export const DEFAULT_HEARTBEAT_INTERVAL_MS = 45_000;
// How long a new visit waits for the restored sign-in token before it is sent as a guest visit.
const ENTER_TOKEN_GRACE_MS = 2_500;
const ENTER_TOKEN_POLL_MS = 150;
export const DEFAULT_IDLE_TIMEOUT_MS = 60_000;
export const DEFAULT_EVENT_FLUSH_INTERVAL_MS = 8_000;
export const DEFAULT_EVENT_BATCH_SIZE = 10;
// Events go out shortly after they happen (the admin live pages update in ~1 s), coalesced
// into one request, and never more than once per QUICK_FLUSH_MIN_GAP_MS (the endpoint allows 60/min).
const QUICK_FLUSH_DELAY_MS = 600;
const QUICK_FLUSH_MIN_GAP_MS = 1_500;

const MAX_EVENT_QUEUE_SIZE = 100;
const ACTIVITY_THROTTLE_MS = 1_000;
const SCROLL_THROTTLE_MS = 350;
const PAGE_VISIT_ENDPOINT = `${API_BASE}/monitoring/track/page-visit`;
const EVENTS_ENDPOINT = `${API_BASE}/monitoring/track/events`;

const FORBIDDEN_INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION']);
const SENSITIVE_KEY_PATTERN = /(pass(word)?|otp|token|secret|cvv|card|pan|aadhaar|bank|account|auth|cookie|pin|ssn)/i;
const SENSITIVE_KEY_PATTERN_EXTRA = /(e-?mail|phone|mobile|contact|address|value|query|text|note|remark|message|gstin|(first|last|full|guest|user|holder|traveller|card)_?name|^name$)/i;
// Values that look like PII are dropped even under an innocuous key.
const EMAIL_VALUE_PATTERN = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const LONG_DIGIT_RUN_PATTERN = /(?:\d[\s-]?){10,}/; // phone / card / account-like digit runs (dates have only 8 digits)
const SENSITIVE_QUERY_KEYS = new Set(['token', 'access_token', 'refresh_token', 'otp', 'code', 'password', 'secret', 'key']);

function generateVisitKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC4122-like v4 UUID when crypto.randomUUID is unavailable.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function sanitizePageUrl(pathname, search = '') {
  const path = String(pathname || '/').slice(0, 320);
  if (!search) return path;
  try {
    const raw = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(raw);
    const cleaned = new URLSearchParams();
    params.forEach((value, key) => {
      if (!SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
        cleaned.set(key, String(value).slice(0, 120));
      }
    });
    const qs = cleaned.toString();
    return (qs ? `${path}?${qs}` : path).slice(0, 512);
  } catch {
    return path.slice(0, 512);
  }
}

export function inferRouteMeta(pathname = '/') {
  const cleanPath = String(pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';

  if (cleanPath === '/') return { moduleName: 'HOME', pageName: 'Home' };

  if (cleanPath === '/admin/login') {
    return { moduleName: 'ADMIN_AUTH', pageName: 'Admin Sign In' };
  }
  if (cleanPath.startsWith('/admin/monitoring')) {
    const sub = cleanPath.replace(/^\/admin\/monitoring\/?/, '').split('/')[0] || 'overview';
    const map = {
      overview: 'Admin Overview',
      activities: 'Admin Activity Logs',
      timeline: 'Admin User Timeline',
      logins: 'Admin Login History',
      sessions: 'Admin Sessions',
      'page-visits': 'Admin Page Visits',
      'security-logs': 'Admin Security Audit',
      'ip-devices': 'Admin IP & Devices',
      alerts: 'Admin Suspicious Alerts',
    };
    return { moduleName: 'ADMIN_MONITORING', pageName: map[sub] || 'Admin Monitoring' };
  }

  if (cleanPath.startsWith('/list-property')) {
    if (cleanPath === '/list-property') return { moduleName: 'PARTNER_HUB', pageName: 'Partner Landing' };
    if (cleanPath.includes('/new')) return { moduleName: 'PARTNER_HUB', pageName: 'Partner Property Onboarding' };
    if (cleanPath.includes('/payments')) return { moduleName: 'PARTNER_HUB', pageName: 'Partner Payments' };
    if (cleanPath.includes('/reports')) return { moduleName: 'PARTNER_HUB', pageName: 'Partner Reports' };
    if (cleanPath.includes('/offers')) return { moduleName: 'PARTNER_HUB', pageName: 'Partner Margin Offers' };
    if (cleanPath.includes('/action-center')) return { moduleName: 'PARTNER_HUB', pageName: 'Partner Action Center' };
    if (cleanPath.includes('/properties')) return { moduleName: 'PARTNER_HUB', pageName: 'Partner Property Hub' };
    return { moduleName: 'PARTNER_HUB', pageName: 'Partner Hub' };
  }

  if (cleanPath === '/hotels' || cleanPath === '/hotels/hotel-listing') {
    return { moduleName: 'HOTELS', pageName: 'Hotel Listing' };
  }
  if (cleanPath === '/hotels/hotel-review' || cleanPath === '/checkout') {
    return { moduleName: 'BOOKING', pageName: 'Review Booking' };
  }
  if (cleanPath === '/hotels/hotel-details' || /^\/hotels\/[^/]+$/.test(cleanPath)) {
    return { moduleName: 'HOTELS', pageName: 'Hotel Details' };
  }
  if (/^\/hotels\/[^/]+\/photos$/.test(cleanPath)) {
    return { moduleName: 'HOTELS', pageName: 'Hotel Photo Gallery' };
  }
  if (cleanPath === '/payment' || cleanPath === '/make-a-payment') {
    return { moduleName: 'PAYMENT', pageName: 'Payment' };
  }
  if (cleanPath === '/confirmation') {
    return { moduleName: 'BOOKING', pageName: 'Booking Confirmation' };
  }
  if (cleanPath.startsWith('/trips')) {
    return { moduleName: 'TRIPS', pageName: 'My Trips' };
  }
  if (cleanPath.startsWith('/profile')) {
    return { moduleName: 'PROFILE', pageName: 'Traveller Profile' };
  }
  if (cleanPath.startsWith('/wishlist')) {
    return { moduleName: 'WISHLIST', pageName: 'Wishlist' };
  }

  const fallbackName = cleanPath
    .split('/')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s.replace(/[-_]+/g, ' '))
    .join(' / ')
    .slice(0, 90);
  return {
    moduleName: 'GENERAL',
    pageName: fallbackName || 'Page',
  };
}

/** Path (and #section) only: query strings can carry dates/ids the metadata filter drops. */
function pathOnly(url) {
  const value = String(url || '/');
  const cut = value.search(/[?]/);
  return (cut >= 0 ? value.slice(0, cut) : value).slice(0, 160) || '/';
}

/** `{ targetUrl, targetPage }` for a link inside the app, `{ targetUrl }` (origin + path) for an external one. */
function linkTarget(anchor) {
  if (!anchor || typeof window === 'undefined') return null;
  try {
    const url = new URL(anchor.getAttribute('href'), window.location.href);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (url.origin === window.location.origin) {
      const hash = url.hash && url.hash.length <= 40 ? url.hash : '';
      return { targetUrl: `${url.pathname}${hash}`.slice(0, 160), targetPage: inferRouteMeta(url.pathname).pageName };
    }
    return { targetUrl: `${url.origin}${url.pathname}`.slice(0, 160), external: true };
  } catch {
    return null;
  }
}

function sanitizeMetadata(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return undefined;
  const clean = {};
  let count = 0;
  for (const [key, value] of Object.entries(meta)) {
    if (count >= 12) break;
    if (!key || SENSITIVE_KEY_PATTERN.test(key) || SENSITIVE_KEY_PATTERN_EXTRA.test(key)) continue;
    if (value === null || value === undefined) continue;
    if (typeof value === 'string') {
      if (EMAIL_VALUE_PATTERN.test(value) || LONG_DIGIT_RUN_PATTERN.test(value)) continue;
      clean[key.slice(0, 48)] = value.slice(0, 160);
      count += 1;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key.slice(0, 48)] = value;
      count += 1;
    } else if (typeof value === 'boolean') {
      clean[key.slice(0, 48)] = value;
      count += 1;
    }
  }
  return count > 0 ? clean : undefined;
}

function scrubFreeText(text) {
  if (!text) return '';
  return String(text)
    .replace(new RegExp(EMAIL_VALUE_PATTERN.source, 'g'), '[redacted]')
    .replace(new RegExp(LONG_DIGIT_RUN_PATTERN.source, 'g'), '[redacted]')
    .trim();
}

function computeScrollDepthPct() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  const docEl = document.documentElement;
  const body = document.body;
  const scrollHeight = Math.max(
    docEl?.scrollHeight ?? 0,
    body?.scrollHeight ?? 0,
    window.innerHeight ?? 0,
  );
  if (scrollHeight <= 0) return 0;
  const viewportBottom = (window.scrollY || window.pageYOffset || 0) + (window.innerHeight || 0);
  return Math.max(0, Math.min(100, Math.round((viewportBottom / scrollHeight) * 100)));
}

class MonitoringTracker {
  constructor() {
    this.started = false;
    this.tokenProvider = () => null;
    this.heartbeatIntervalMs = DEFAULT_HEARTBEAT_INTERVAL_MS;
    this.idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS;
    this.eventFlushIntervalMs = DEFAULT_EVENT_FLUSH_INTERVAL_MS;
    this.eventBatchSize = DEFAULT_EVENT_BATCH_SIZE;

    this.currentVisit = null;
    this.eventQueue = [];
    // Visit kept across a sub-250ms stop/start (React StrictMode double mount) so one
    // page load never produces two visit rows.
    this.parkedVisit = null;
    // Last tracked click, so the route change it causes can record where it led.
    this.lastClick = null;
    this.quickFlushTimer = null;
    this.lastEventsFlushAt = 0;
    this.enterTimer = null;

    this.heartbeatTimer = null;
    this.idleCheckTimer = null;
    this.eventFlushTimer = null;

    this.lastActivityMarkMs = 0;
    this.lastScrollSampleMs = 0;
    this.boundHandlers = null;
  }

  configure(options = {}) {
    if (typeof options.tokenProvider === 'function') {
      this.tokenProvider = options.tokenProvider;
    }
    if (Number.isFinite(options.heartbeatIntervalMs) && options.heartbeatIntervalMs >= 5_000) {
      this.heartbeatIntervalMs = options.heartbeatIntervalMs;
    }
    if (Number.isFinite(options.idleTimeoutMs) && options.idleTimeoutMs >= 5_000) {
      this.idleTimeoutMs = options.idleTimeoutMs;
    }
    if (Number.isFinite(options.eventFlushIntervalMs) && options.eventFlushIntervalMs >= 2_000) {
      this.eventFlushIntervalMs = options.eventFlushIntervalMs;
    }
    if (Number.isFinite(options.eventBatchSize) && options.eventBatchSize >= 1) {
      this.eventBatchSize = options.eventBatchSize;
    }
    if (this.started) {
      this.#restartTimers();
    }
  }

  setTokenProvider(fn) {
    this.tokenProvider = typeof fn === 'function' ? fn : () => null;
  }

  start(options = {}) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    this.configure(options);
    if (this.started) return;
    this.started = true;

    const onActivity = () => this.#handleUserActivity();
    const onScroll = () => this.#handleScroll();
    const onVisibilityChange = () => this.#handleVisibilityChange();
    const onPageHide = () => this.#handlePageHide();
    const onClick = (event) => this.#handleDelegatedClick(event);

    this.boundHandlers = { onActivity, onScroll, onVisibilityChange, onPageHide, onClick };

    const activityEvents = ['pointerdown', 'mousemove', 'keydown', 'touchstart', 'wheel'];
    activityEvents.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('click', onClick, true);

    this.#restartTimers();

    const parked = this.parkedVisit;
    this.parkedVisit = null;
    if (
      !this.currentVisit &&
      parked &&
      parked.pageUrl === sanitizePageUrl(window.location.pathname, window.location.search)
    ) {
      this.currentVisit = parked;
      if (!parked.enterSent) this.#scheduleEnter();
      return;
    }

    if (!this.currentVisit) {
      this.trackRouteChange(window.location.pathname, window.location.search);
    }
  }

  stop() {
    if (!this.started) return;
    // Skip synthetic sub-250ms stop flushes (e.g. React 18 StrictMode double-mount)
    // so we don't race an immediate EXIT against an in-flight ENTER for the same visitKey.
    const elapsedMs = this.currentVisit ? Date.now() - this.currentVisit.enteredAtMs : 0;
    if (this.currentVisit && elapsedMs >= 250) {
      this.#flushPageVisit({ eventKind: 'EXIT', useKeepalive: true });
      this.parkedVisit = null;
    } else {
      this.parkedVisit = this.currentVisit;
    }
    this.#clearEnterTimer();
    if (this.eventQueue.length > 0) {
      this.#flushEvents({ useKeepalive: true });
    }
    this.started = false;

    if (this.boundHandlers && typeof window !== 'undefined' && typeof document !== 'undefined') {
      const { onActivity, onScroll, onVisibilityChange, onPageHide, onClick } = this.boundHandlers;
      ['pointerdown', 'mousemove', 'keydown', 'touchstart', 'wheel'].forEach((evt) =>
        window.removeEventListener(evt, onActivity),
      );
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('click', onClick, true);
    }
    this.boundHandlers = null;

    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.idleCheckTimer) clearInterval(this.idleCheckTimer);
    if (this.eventFlushTimer) clearInterval(this.eventFlushTimer);
    this.heartbeatTimer = null;
    this.idleCheckTimer = null;
    this.eventFlushTimer = null;
    this.currentVisit = null;
  }

  trackRouteChange(pathname, search = '') {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const nextUrl = sanitizePageUrl(pathname, search);

    // Avoid resetting the visit if the sanitized URL hasn't actually changed.
    if (this.currentVisit && this.currentVisit.pageUrl === nextUrl) {
      this.currentVisit.pageTitle = (document.title || this.currentVisit.pageName).slice(0, 200);
      return;
    }

    // A tracked click right before this route change is what caused it: record where it led.
    const click = this.lastClick;
    this.lastClick = null;
    if (
      click?.item &&
      Date.now() - click.at < 1_500 &&
      click.fromUrl === this.currentVisit?.pageUrl &&
      this.eventQueue.includes(click.item) &&
      !click.item.metadata?.targetUrl
    ) {
      const meta = { ...(click.item.metadata || {}), targetUrl: pathOnly(nextUrl), targetPage: inferRouteMeta(pathname).pageName };
      click.item.metadata = sanitizeMetadata(meta);
    }

    // Flush the previous page visit as final before starting the new visit.
    if (this.currentVisit) {
      this.#flushPageVisit({ eventKind: 'EXIT', useKeepalive: true });
      this.#flushEvents({ useKeepalive: true });
    }

    const now = Date.now();
    const { moduleName, pageName } = inferRouteMeta(pathname);
    const isHidden = document.visibilityState === 'hidden';

    this.currentVisit = {
      visitKey: generateVisitKey(),
      pageName,
      pageUrl: nextUrl,
      pageTitle: (document.title || pageName).slice(0, 200),
      moduleName,
      enteredAtMs: now,
      enteredAt: new Date(now).toISOString(),
      lastTickMs: now,
      lastUserActivityMs: now,
      isIdle: isHidden,
      activeMs: 0,
      idleMs: 0,
      lastReportedActiveSec: 0,
      lastReportedIdleSec: 0,
      maxScrollDepthPct: computeScrollDepthPct(),
    };

    // Send the visit entry once the signed-in token is available (it is restored
    // asynchronously after a full page load), so the visit is attributed to the right
    // traveller / partner / admin instead of ANONYMOUS. Genuine guests are sent after a
    // short grace period; an earlier EXIT/HEARTBEAT also creates the row.
    this.#scheduleEnter();
  }

  #clearEnterTimer() {
    if (this.enterTimer) clearTimeout(this.enterTimer);
    this.enterTimer = null;
  }

  #scheduleEnter() {
    this.#clearEnterTimer();
    const visit = this.currentVisit;
    if (!visit || visit.enterSent) return;
    const deadline = Date.now() + ENTER_TOKEN_GRACE_MS;
    const attempt = () => {
      this.enterTimer = null;
      if (this.currentVisit !== visit || visit.enterSent) return;
      if (this.#getSafeToken() || Date.now() >= deadline) {
        this.#flushPageVisit({ eventKind: 'ENTER', useKeepalive: false });
        return;
      }
      this.enterTimer = setTimeout(attempt, ENTER_TOKEN_POLL_MS);
    };
    attempt();
  }

  /**
   * Queues an explicit non-sensitive interaction event.
   * Never pass form inputs, passwords, OTPs, or secrets.
   */
  trackEvent({ actionName, moduleName, description, recordType, recordId, metadata, outcome } = {}) {
    if (!actionName || typeof actionName !== 'string') return;
    const visit = this.currentVisit;
    const eventItem = {
      activityType: 'INTERACTION',
      actionName: actionName.trim().replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 80),
      moduleName: String(moduleName || visit?.moduleName || 'GENERAL').trim().replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 60),
      pageUrl: visit?.pageUrl || (typeof window !== 'undefined' ? sanitizePageUrl(window.location.pathname, window.location.search) : '/'),
      pageTitle: (typeof document !== 'undefined' && document.title ? document.title : visit?.pageName || '').slice(0, 200),
      ...(description && scrubFreeText(description) ? { description: scrubFreeText(description).slice(0, 500) } : {}),
      ...(recordType ? { recordType: String(recordType).trim().replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 60) } : {}),
      ...(recordId ? { recordId: String(recordId).trim().slice(0, 120) } : {}),
      outcome: outcome === 'FAILURE' ? 'FAILURE' : 'SUCCESS',
      ...(sanitizeMetadata(metadata) ? { metadata: sanitizeMetadata(metadata) } : {}),
    };

    if (this.eventQueue.length >= MAX_EVENT_QUEUE_SIZE) {
      this.eventQueue.shift();
    }
    this.eventQueue.push(eventItem);

    if (this.eventQueue.length >= this.eventBatchSize) {
      this.#flushEvents({ useKeepalive: false });
      return;
    }
    this.#scheduleQuickFlush();
  }

  #scheduleQuickFlush() {
    if (this.quickFlushTimer || typeof window === 'undefined') return;
    const sinceLast = Date.now() - (this.lastEventsFlushAt || 0);
    const delay = Math.max(QUICK_FLUSH_DELAY_MS, QUICK_FLUSH_MIN_GAP_MS - sinceLast);
    this.quickFlushTimer = setTimeout(() => {
      this.quickFlushTimer = null;
      if (this.eventQueue.length > 0) this.#flushEvents({ useKeepalive: false });
    }, delay);
  }

  flushNow({ isFinal = false, useKeepalive = false } = {}) {
    this.#flushPageVisit({ eventKind: isFinal ? 'EXIT' : 'HEARTBEAT', useKeepalive });
    this.#flushEvents({ useKeepalive });
  }

  getSnapshot() {
    if (!this.currentVisit) return null;
    this.#advanceClock();
    const v = this.currentVisit;
    const activeDurationSec = Math.round(v.activeMs / 1000);
    const idleDurationSec = Math.round(v.idleMs / 1000);
    return {
      visitKey: v.visitKey,
      pageName: v.pageName,
      pageUrl: v.pageUrl,
      moduleName: v.moduleName,
      isIdle: v.isIdle,
      activeDurationSec,
      idleDurationSec,
      totalDurationSec: activeDurationSec + idleDurationSec,
      maxScrollDepthPct: v.maxScrollDepthPct,
      queuedEvents: this.eventQueue.length,
    };
  }

  #restartTimers() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.idleCheckTimer) clearInterval(this.idleCheckTimer);
    if (this.eventFlushTimer) clearInterval(this.eventFlushTimer);

    this.heartbeatTimer = setInterval(() => {
      if (this.currentVisit) {
        this.#flushPageVisit({ eventKind: 'HEARTBEAT', useKeepalive: false });
      }
    }, this.heartbeatIntervalMs);

    // Check idle transition every 5s so active->idle flips close to the 60s mark.
    this.idleCheckTimer = setInterval(() => {
      this.#advanceClock();
    }, 5_000);

    this.eventFlushTimer = setInterval(() => {
      if (this.eventQueue.length > 0) {
        this.#flushEvents({ useKeepalive: false });
      }
    }, this.eventFlushIntervalMs);
  }

  #advanceClock(now = Date.now()) {
    const v = this.currentVisit;
    if (!v) return;
    const delta = Math.max(0, now - v.lastTickMs);
    if (delta === 0) return;

    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    if (v.isIdle || hidden) {
      v.idleMs += delta;
      v.isIdle = true;
    } else {
      const idleCutoff = v.lastUserActivityMs + this.idleTimeoutMs;
      if (now <= idleCutoff) {
        v.activeMs += delta;
      } else {
        const activePortion = Math.max(0, idleCutoff - v.lastTickMs);
        v.activeMs += activePortion;
        v.idleMs += Math.max(0, delta - activePortion);
        v.isIdle = true;
      }
    }
    v.lastTickMs = now;
  }

  #handleUserActivity() {
    if (!this.currentVisit) return;
    const now = Date.now();
    if (now - this.lastActivityMarkMs < ACTIVITY_THROTTLE_MS) return;
    this.lastActivityMarkMs = now;

    this.#advanceClock(now);
    this.currentVisit.lastUserActivityMs = now;
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      this.currentVisit.isIdle = false;
    }
  }

  #handleScroll() {
    this.#handleUserActivity();
    if (!this.currentVisit) return;
    const now = Date.now();
    if (now - this.lastScrollSampleMs < SCROLL_THROTTLE_MS) return;
    this.lastScrollSampleMs = now;

    const depth = computeScrollDepthPct();
    if (depth > this.currentVisit.maxScrollDepthPct) {
      this.currentVisit.maxScrollDepthPct = depth;
    }
  }

  #handleVisibilityChange() {
    if (!this.currentVisit) return;
    const now = Date.now();
    this.#advanceClock(now);

    if (document.visibilityState === 'hidden') {
      this.currentVisit.isIdle = true;
      // Persist accrued active/idle duration immediately in case the tab is closed next.
      this.#flushPageVisit({ eventKind: 'HEARTBEAT', useKeepalive: true });
      this.#flushEvents({ useKeepalive: true });
    } else {
      this.currentVisit.lastUserActivityMs = now;
      this.currentVisit.isIdle = false;
    }
  }

  #handlePageHide() {
    if (!this.currentVisit) return;
    this.#flushPageVisit({ eventKind: 'EXIT', useKeepalive: true });
    this.#flushEvents({ useKeepalive: true });
  }

  #handleDelegatedClick(event) {
    const rawTarget = event?.target;
    if (!rawTarget || typeof rawTarget.closest !== 'function') return;

    // Never inspect form input controls or capture typed values.
    if (FORBIDDEN_INPUT_TAGS.has(rawTarget.tagName)) return;

    const trackedEl = rawTarget.closest('[data-track-action]');
    if (!trackedEl || FORBIDDEN_INPUT_TAGS.has(trackedEl.tagName)) return;

    const actionName = trackedEl.getAttribute('data-track-action');
    if (!actionName) return;

    const moduleName = trackedEl.getAttribute('data-track-module') || this.currentVisit?.moduleName || 'GENERAL';
    const label = trackedEl.getAttribute('data-track-label') || undefined;
    const recordType = trackedEl.getAttribute('data-track-record-type') || undefined;
    const recordId = trackedEl.getAttribute('data-track-record-id') || undefined;

    // Where the click leads: read from the link when there is one; for buttons that
    // navigate in code, the next route change fills it in (see trackRouteChange).
    const target = linkTarget(rawTarget.closest('a[href]') || trackedEl.closest('a[href]'));

    this.trackEvent({
      actionName,
      moduleName,
      description: label,
      recordType,
      recordId,
      ...(target ? { metadata: target } : {}),
    });
    this.lastClick = { at: Date.now(), item: this.eventQueue[this.eventQueue.length - 1], fromUrl: this.currentVisit?.pageUrl };
  }

  #getSafeToken() {
    try {
      const token = this.tokenProvider?.();
      return typeof token === 'string' && token.length > 0 ? token : null;
    } catch {
      return null;
    }
  }

  #flushPageVisit({ eventKind = 'HEARTBEAT', useKeepalive = false } = {}) {
    const v = this.currentVisit;
    if (!v) return;
    const now = Date.now();
    this.#advanceClock(now);
    v.enterSent = true;

    // Refresh document.title in case React updated it asynchronously after route change.
    if (typeof document !== 'undefined' && document.title) {
      v.pageTitle = document.title.slice(0, 200);
    }

    const activeDurationSec = Math.min(86_400, Math.max(0, Math.round(v.activeMs / 1000)));
    const idleDurationSec = Math.min(86_400, Math.max(0, Math.round(v.idleMs / 1000)));
    const totalDurationSec = Math.min(86_400, activeDurationSec + idleDurationSec);
    const activeDeltaSec = Math.max(0, activeDurationSec - (v.lastReportedActiveSec || 0));
    const idleDeltaSec = Math.max(0, idleDurationSec - (v.lastReportedIdleSec || 0));

    v.lastReportedActiveSec = activeDurationSec;
    v.lastReportedIdleSec = idleDurationSec;

    const payload = {
      visitKey: v.visitKey,
      pageName: v.pageName,
      pageUrl: v.pageUrl,
      pageTitle: v.pageTitle,
      moduleName: v.moduleName,
      event: eventKind,
      activeDeltaSec,
      idleDeltaSec,
      totalDurationSec,
      activeDurationSec,
      idleDurationSec,
      maxScrollDepthPct: v.maxScrollDepthPct,
    };
    // The guest cookie goes with signed-in visits too, so the server can link earlier guest visits to
    // the account. A legacy id is in the body only because sendBeacon cannot set headers.
    const legacyGuestId = legacyGuestIdForMigration();
    if (legacyGuestId) payload.guestId = legacyGuestId;

    this.#transmit(PAGE_VISIT_ENDPOINT, payload, { useKeepalive });
  }

  #flushEvents({ useKeepalive = false } = {}) {
    if (this.eventQueue.length === 0) return;
    this.lastEventsFlushAt = Date.now();
    const batch = this.eventQueue.splice(0, this.eventBatchSize * 2);
    const legacyGuestId = legacyGuestIdForMigration();
    this.#transmit(EVENTS_ENDPOINT, legacyGuestId ? { events: batch, guestId: legacyGuestId } : { events: batch }, { useKeepalive });
  }

  #transmit(url, payload, { useKeepalive = false } = {}) {
    const body = JSON.stringify(payload);
    const token = this.#getSafeToken();

    // For anonymous visitors during page unload, sendBeacon with text/plain avoids preflight.
    if (useKeepalive && !token && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const queued = navigator.sendBeacon(url, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
        if (queued) return;
      } catch {
        // Fall through to keepalive fetch.
      }
    }

    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    // The tpx_gid cookie identifies the guest (credentials: 'include'); a legacy id is migration only.
    const legacyGuestId = legacyGuestIdForMigration();
    if (legacyGuestId) headers['X-Guest-Id'] = legacyGuestId;

    try {
      fetch(url, {
        method: 'POST',
        headers,
        body,
        credentials: 'include',
        keepalive: Boolean(useKeepalive),
      }).catch(() => {
        // Telemetry must never interrupt or surface errors to the user.
      });
    } catch {
      if (!token && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
        } catch {
          // Ignore beacon errors.
        }
      }
    }
  }
}

export const monitoringTracker = new MonitoringTracker();

/** Convenience wrapper: queue a non-sensitive interaction event. */
export function trackEvent(event) {
  try {
    monitoringTracker.trackEvent(event);
  } catch {
    // Telemetry must never break the UI.
  }
}

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
}

function toIsoDay(value) {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

/**
 * SEARCH_PERFORMED with sanitized criteria only (destination label, dates, counts, filter/sort keys).
 * Never pass free-typed personal data.
 */
export function trackSearch({ moduleName = 'HOTELS', destination, checkIn, checkOut, adults, children, rooms, sort, filterCount, resultCount, source } = {}) {
  trackEvent({
    actionName: 'SEARCH_PERFORMED',
    moduleName,
    description: destination ? `Searched stays in ${String(destination).slice(0, 80)}` : 'Searched stays',
    metadata: {
      destination: destination ? String(destination).slice(0, 80) : undefined,
      checkIn: toIsoDay(checkIn),
      checkOut: toIsoDay(checkOut),
      adults: toCount(adults),
      children: toCount(children),
      rooms: toCount(rooms),
      sort: sort ? String(sort).slice(0, 40) : undefined,
      filterCount: toCount(filterCount),
      resultCount: toCount(resultCount),
      source: source ? String(source).slice(0, 40) : undefined,
    },
  });
}

/**
 * FORM_SUBMITTED / FORM_SUBMIT_FAILED. Only the form name and the validation-error COUNT are sent —
 * never field names' values.
 */
export function trackFormSubmit({ formName, moduleName, success = true, errorCount = 0, recordType, recordId, reason } = {}) {
  if (!formName) return;
  trackEvent({
    actionName: success ? 'FORM_SUBMITTED' : 'FORM_SUBMIT_FAILED',
    moduleName,
    description: success ? `Submitted ${formName} form` : `${formName} form submit failed`,
    recordType,
    recordId,
    outcome: success ? 'SUCCESS' : 'FAILURE',
    metadata: {
      formName: String(formName).slice(0, 60),
      errorCount: toCount(errorCount) ?? 0,
      reason: reason ? String(reason).slice(0, 40) : undefined,
    },
  });
}

/** FILE_DOWNLOADED with the file type and the record it belongs to. */
export function trackDownload({ fileType, fileKind, moduleName, recordType, recordId } = {}) {
  trackEvent({
    actionName: 'FILE_DOWNLOADED',
    moduleName,
    description: `Downloaded ${fileKind || 'file'}${fileType ? ` (${String(fileType).toUpperCase()})` : ''}`,
    recordType,
    recordId,
    metadata: {
      fileType: fileType ? String(fileType).toLowerCase().slice(0, 12) : undefined,
      fileKind: fileKind ? String(fileKind).slice(0, 40) : undefined,
    },
  });
}
