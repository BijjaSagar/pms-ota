// Live page refresh for the Partner Hub and the Super Admin portal: no manual (force) refresh needed.
//
// The API announces every saved change (GET /partner/live: the partner's own data; GET /super-admin/live: any
// partner property). When one arrives, the page on screen is mounted again, so it loads its data afresh.
//   - A change saved from this tab is skipped (requests carry X-Tab-Id; lib/api/client.js).
//   - Never loses typing: while a text box is focused, or a form has edits not saved yet, the reload waits
//     until the box is left / the next save (lib/api/client.js fires 'tpx:saved'), then runs once.
//   - The scroll position is kept.
import { useEffect, useRef, useState } from 'react';
import { API_BASE, TAB_ID } from '../api/client.js';
import { connectSseFeed } from '../api/liveFeed.js';
import { partnerApi } from '../context/AuthProvider.jsx';
import { superAdminApi } from '../api/superAdminAuth.js';

const AREAS = {
  partner: { url: `${API_BASE}/partner/live`, session: partnerApi },
  'super-admin': { url: `${API_BASE}/super-admin/live`, session: superAdminApi },
};

const TEXT_ENTRY = 'textarea, select, [contenteditable="true"], input:not([type="radio"]):not([type="checkbox"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="range"]):not([type="color"])';
const typing = () => Boolean(document.activeElement?.matches?.(TEXT_ENTRY));
// Search and filter boxes are not unsaved work.
const isWork = (target) => Boolean(target?.closest?.('form')) && target.type !== 'search' && !target.closest('[data-live-ignore]');

/** Returns a number that goes up each time the page should reload (use it in the page's `key`). */
export function useLiveRefresh(area) {
  const [version, setVersion] = useState(0);
  const scrollRef = useRef(null);

  useEffect(() => {
    const config = AREAS[area];
    if (!config) return undefined;
    let pending = false;
    let dirty = false;

    const apply = () => {
      if (!pending || dirty || typing()) return;
      pending = false;
      scrollRef.current = window.scrollY;
      setVersion((n) => n + 1);
    };
    const onEdit = (event) => { if (isWork(event.target)) dirty = true; };
    const onSaved = () => { dirty = false; setTimeout(apply, 0); };
    const onFocusOut = () => setTimeout(apply, 0);

    document.addEventListener('input', onEdit, true);
    document.addEventListener('change', onEdit, true);
    document.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('tpx:saved', onSaved);

    const close = connectSseFeed({
      url: config.url,
      eventNames: new Set(['change']),
      ensureToken: () => config.session.ensureToken(),
      refreshToken: () => config.session.refresh(),
      onEvent: (event) => {
        if (event.originTab === TAB_ID) return;
        pending = true;
        apply();
      },
    });
    return () => {
      close();
      document.removeEventListener('input', onEdit, true);
      document.removeEventListener('change', onEdit, true);
      document.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('tpx:saved', onSaved);
    };
  }, [area]);

  // Back to where the user was once the reloaded page is tall enough again (data arrives a moment later).
  useEffect(() => {
    const top = scrollRef.current;
    if (top == null) return undefined;
    scrollRef.current = null;
    const started = Date.now();
    let frame = 0;
    const tryScroll = () => {
      if (document.documentElement.scrollHeight >= top + window.innerHeight || Date.now() - started > 3000) {
        window.scrollTo({ top, behavior: 'auto' });
        return;
      }
      frame = requestAnimationFrame(tryScroll);
    };
    frame = requestAnimationFrame(tryScroll);
    return () => cancelAnimationFrame(frame);
  }, [version]);

  return version;
}
