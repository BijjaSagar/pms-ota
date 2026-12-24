// App-wide status pieces: the offline bar (every area: site, Partner Hub, Super Admin) and the page-loading indicator.
// The offline bar shows while navigator.onLine is false and hides again on the `online` event. Nothing is stored.
import { useEffect, useState } from 'react';
import '../styles/app-status.css';

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export function OfflineBanner() {
  const [offline, setOffline] = useState(isOffline);

  useEffect(() => {
    const update = () => setOffline(isOffline());
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // The live region stays mounted so screen readers announce the change.
  return (
    <div role="status" aria-live="polite">
      {offline ? (
        <div className="offline-bar">
          <span className="offline-bar-dot" aria-hidden="true" />
          <span>You’re offline — some things may not work</span>
        </div>
      ) : null}
    </div>
  );
}

/** Shown while a lazy page loads: a thin top bar and a delayed spinner (no blank page). */
export function RouteLoading() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      <div className="route-loading-bar" aria-hidden="true" />
      <div className="route-loading-spinner" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}


