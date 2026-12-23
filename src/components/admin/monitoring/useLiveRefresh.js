// Auto-refresh for admin list pages: reloads the moment a matching live event arrives.
//
// - Uses the one shared live connection (liveMonitorStore), so no extra stream per page.
// - Bursts are coalesced: the first event reloads after ~250 ms, more events in that window
//   join the same reload, and reloads never run more often than once per `minIntervalMs`.
// - When `paused` (the admin is on page 2+ or reading something), events are only counted,
//   so rows never jump under the reader; `flush()` loads the latest and clears the count.
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeLiveChanges, useLiveConnection } from './liveMonitorStore.js';

const COALESCE_MS = 250;

export function useLiveRefresh({ kinds, match, onRefresh, paused = false, enabled = true, minIntervalMs = 800 }) {
  useLiveConnection(enabled);
  const [pending, setPending] = useState(0);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const matchRef = useRef(match);
  matchRef.current = match;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const timerRef = useRef(null);
  const lastRunRef = useRef(0);
  const kindsKey = (kinds || []).join(',');

  const run = useCallback(() => {
    timerRef.current = null;
    lastRunRef.current = Date.now();
    try {
      refreshRef.current?.();
    } catch {
      // the page shows its own error banner
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    const wanted = new Set(kindsKey ? kindsKey.split(',') : []);
    const unsubscribe = subscribeLiveChanges((event) => {
      if (wanted.size && !wanted.has(event.kind)) return;
      if (matchRef.current && !matchRef.current(event)) return;
      if (pausedRef.current) {
        setPending((n) => n + 1);
        return;
      }
      if (timerRef.current) return; // already scheduled: this event rides along
      const sinceLast = Date.now() - lastRunRef.current;
      timerRef.current = setTimeout(run, Math.max(COALESCE_MS, minIntervalMs - sinceLast));
    });
    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [enabled, kindsKey, minIntervalMs, run]);

  // Leaving the paused state (e.g. back on page 1) clears the counter: that page loads fresh anyway.
  useEffect(() => {
    if (!paused) setPending(0);
  }, [paused]);

  const flush = useCallback(() => {
    setPending(0);
    run();
  }, [run]);

  return { pending, flush };
}
