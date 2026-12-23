// Small live-feed pieces used by the admin shell: header status indicator and the alert toaster.
// Both read the ONE shared connection from liveMonitorStore (never their own stream).
import { Link } from 'react-router-dom';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { dismissLiveToast } from './liveMonitorStore.js';

export const LIVE_STATUS_LABELS = {
  live: 'Live',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
};

export const LIVE_OFFLINE_REASONS = {
  forbidden: 'Your role cannot open the live feed.',
  'signed-out': 'Admin session ended. Sign in again.',
  closed: 'Live feed is closed.',
};

/** Status dot + unseen alert count in the top bar; links to the Live page. */
export function LiveIndicator({ status = 'offline', unseen = 0, to = '/admin/monitoring/live', active = false }) {
  const label = LIVE_STATUS_LABELS[status] || 'Offline';
  const count = Number(unseen) || 0;
  const aria = `Live feed: ${label}${count ? `, ${count} unseen alert${count === 1 ? '' : 's'}` : ''}`;
  return (
    <Link
      to={to}
      className={`adm-live-ind is-${status} ${active ? 'is-current' : ''}`}
      aria-label={aria}
      title={aria}
      aria-current={active ? 'page' : undefined}
    >
      <span className="adm-live-dot" aria-hidden="true" />
      <span className="adm-live-ind-label">{label}</span>
      {count > 0 && (
        <span className="adm-live-ind-count" aria-hidden="true">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}

/**
 * Non-blocking toasts for alerts and HIGH/CRITICAL security events, plus the single polite
 * screen-reader announcer for those items (ordinary activity is never announced).
 */
export function LiveToaster({ toasts = [], announcement, onView }) {
  return (
    <>
      <div className="adm-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement?.text || ''}
      </div>
      {toasts.length > 0 && (
        <div className="adm-live-toasts" aria-label="Live alerts">
          {toasts.map((toast) => {
            const Icon = toast.kind === 'alert' ? AlertTriangle : ShieldAlert;
            const sev = String(toast.severity || (toast.kind === 'alert' ? 'HIGH' : 'INFO')).toLowerCase();
            return (
              <div key={toast.id} className={`adm-live-toast is-${sev}`}>
                <span className="adm-live-toast-icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <div className="adm-live-toast-text">
                  <strong>{toast.title}</strong>
                  <span>{toast.body}</span>
                  {onView && (
                    <button
                      type="button"
                      className="adm-link-btn"
                      onClick={() => {
                        dismissLiveToast(toast.id);
                        onView(toast);
                      }}
                    >
                      Open live feed
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="adm-icon-btn is-xs"
                  aria-label={`Dismiss ${toast.title}`}
                  onClick={() => dismissLiveToast(toast.id)}
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
