// Real-time Partner Hub updates (Server-Sent Events over fetch, like the admin live feed).
//
// GET /partner/live — frames: `ready`, `property` ({ id, kind, propertyId, status, at }) when TriponX changes one
// of the partner's properties (e.g. "Request changes"), `reauth`, and heartbeat comments.
// One stream per tab, shared by every open page: it opens with the first subscriber and closes with the last.
import { useEffect, useRef } from 'react';
import { API_BASE } from './client.js';
import { connectSseFeed } from './liveFeed.js';
import { partnerApi } from '../context/AuthProvider.jsx';

const subscribers = new Set();
let close = null;

function open() {
  close = connectSseFeed({
    url: `${API_BASE}/partner/live`,
    eventNames: new Set(['property']),
    ensureToken: () => partnerApi.ensureToken(),
    refreshToken: () => partnerApi.refresh(),
    onEvent: (event) => subscribers.forEach((fn) => {
      try { fn(event); } catch { /* one page's error must not stop the others */ }
    }),
  });
}

/** Calls `handler(event)` for each live event while subscribed. Returns unsubscribe(). */
export function subscribePartnerLive(handler) {
  subscribers.add(handler);
  if (!close) open();
  return () => {
    subscribers.delete(handler);
    if (!subscribers.size && close) {
      close();
      close = null;
    }
  };
}

/** React: run `handler` for every live event (the latest handler is used; no re-subscribe on each render). */
export function usePartnerLive(handler) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  useEffect(() => subscribePartnerLive((event) => ref.current?.(event)), []);
}
