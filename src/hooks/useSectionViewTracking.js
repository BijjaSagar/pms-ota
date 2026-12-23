import { useEffect, useRef } from 'react';
import { trackEvent } from '../lib/analytics/monitoringTracker.js';

/**
 * Logs SECTION_VIEWED once per section per page load, when a section is at least
 * `threshold` visible for `minVisibleMs`. Sections are the elements inside `rootRef`
 * (or the whole document when no ref is given) with `data-section="<slug>"` (optional `data-section-name` for the description);
 * order is their position on the page (1-based).
 * No IntersectionObserver (SSR / old browsers) → does nothing. Never throws.
 */
export function useSectionViewTracking(rootRef, { moduleName = 'HOME', threshold = 0.4, minVisibleMs = 1000, deps = [] } = {}) {
  // Slugs already logged during this mount (= this page view), kept when sections re-render.
  const seenRef = useRef(new Set());
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.IntersectionObserver !== 'function') return undefined;
    const root = rootRef ? rootRef.current : document;
    if (!root || typeof root.querySelectorAll !== 'function') return undefined;

    let observer;
    const timers = new Map();
    const seen = seenRef.current;
    try {
      const sections = Array.from(root.querySelectorAll('[data-section]'));
      const orderOf = new Map(sections.map((el, i) => [el, i + 1]));

      const fire = (el) => {
        timers.delete(el);
        const slug = el.getAttribute('data-section');
        if (!slug || seen.has(slug)) return;
        seen.add(slug);
        observer?.unobserve(el);
        const name = el.getAttribute('data-section-name') || slug;
        trackEvent({ actionName: 'SECTION_VIEWED', moduleName, description: `Viewed ${name}`, metadata: { section: slug, order: orderOf.get(el) } });
      };

      observer = new window.IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const el = entry.target;
          if (entry.isIntersecting && entry.intersectionRatio >= threshold) {
            if (!timers.has(el)) timers.set(el, window.setTimeout(() => fire(el), minVisibleMs));
          } else if (timers.has(el)) {
            window.clearTimeout(timers.get(el));
            timers.delete(el);
          }
        });
      }, { threshold: [0, threshold] });

      sections.forEach((el) => {
        if (!seen.has(el.getAttribute('data-section'))) observer.observe(el);
      });
    } catch {
      // Telemetry must never break the UI.
    }

    return () => {
      try {
        timers.forEach((t) => window.clearTimeout(t));
        timers.clear();
        observer?.disconnect();
      } catch { /* ignore */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
