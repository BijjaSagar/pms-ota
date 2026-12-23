// Mounts the singleton Frontend Activity & Page-Visit Tracking Engine inside <BrowserRouter>.
// Automatically tracks SPA route transitions and forwards the active in-memory Bearer token
// via the provided tokenProvider callback (falling back to the Super Admin token on /admin/*).
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { monitoringTracker } from '../../lib/analytics/monitoringTracker.js';
import { getAdminAccessToken } from '../../lib/api/adminClient.js';

export function MonitoringTrackerBridge({ tokenProvider, enabled = true, heartbeatIntervalMs }) {
  const { pathname, search } = useLocation();
  const providerRef = useRef(tokenProvider);
  providerRef.current = tokenProvider;

  useEffect(() => {
    if (!enabled) return undefined;

    monitoringTracker.start({
      heartbeatIntervalMs,
      tokenProvider: () => {
        const provided = providerRef.current?.();
        if (provided) return provided;
        if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
          return getAdminAccessToken();
        }
        return null;
      },
    });

    return () => {
      monitoringTracker.stop();
    };
  }, [enabled, heartbeatIntervalMs]);

  useEffect(() => {
    if (!enabled) return;
    monitoringTracker.trackRouteChange(pathname, search);
  }, [enabled, pathname, search]);

  return null;
}

export default MonitoringTrackerBridge;
