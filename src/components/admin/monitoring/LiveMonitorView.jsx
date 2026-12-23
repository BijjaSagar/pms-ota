// View: Live feed — security events, alerts and business activity the moment they happen.
// Reads the single shared stream from liveMonitorStore; this view never opens its own connection.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Database,
  Gauge,
  History,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react';
import { getMonitoringHealth } from '../../../lib/api/monitoring.js';
import { RecordHistoryDrawer } from './ChangesPanel.jsx';
import { ActorPill, EmptyState, SeverityPill, formatNumber, formatTimeOnly, resolveActor } from './monitoringUtils.jsx';
import {
  LIVE_MAX_EVENTS,
  clearLiveEvents,
  getEventsPerMinute,
  isHighSeverity,
  reconnectLiveFeed,
  setLiveViewActive,
  useLiveMonitor,
} from './liveMonitorStore.js';
import { LIVE_OFFLINE_REASONS, LIVE_STATUS_LABELS } from './LiveWidgets.jsx';

const KIND_OPTIONS = [
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'security', label: 'Security', icon: ShieldAlert },
  { id: 'alert', label: 'Alerts', icon: AlertTriangle },
];
const KIND_LABEL = { activity: 'Activity', security: 'Security', alert: 'Alert' };
const COUNTER_KEY = { activity: 'activity', security: 'security', alert: 'alerts' };

const HEALTH_POLL_MS = 60000;
const RATE_TICK_MS = 5000;

function shortId(id) {
  const text = String(id || '');
  return text.length > 10 ? `${text.slice(0, 8)}…` : text;
}

function usePipelineHealth() {
  const [health, setHealth] = useState({ state: 'loading', queued: 0, dead: 0 });

  useEffect(() => {
    let controller = null;
    let timer = null;
    let disposed = false;

    const poll = async () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden') return; // resumes on visibilitychange
      controller?.abort();
      controller = new AbortController();
      try {
        const res = await getMonitoringHealth({ signal: controller.signal });
        if (disposed) return;
        const queued = Number(res?.outbox?.queued ?? 0) || 0;
        const dead = Number(res?.outbox?.dead ?? 0) || 0;
        setHealth({ state: dead > 0 ? 'error' : queued > 0 || res?.status === 'degraded' ? 'warn' : 'ok', queued, dead });
      } catch (err) {
        if (disposed || err?.name === 'AbortError') return;
        setHealth((prev) => ({ ...prev, state: 'unknown' }));
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') poll();
    };

    poll();
    timer = setInterval(poll, HEALTH_POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      clearInterval(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return health;
}

function HealthBadge({ health }) {
  let text;
  if (health.state === 'ok') text = 'Audit pipeline OK';
  else if (health.state === 'warn')
    text = `${formatNumber(health.queued)} log row${health.queued === 1 ? '' : 's'} waiting to be written`;
  else if (health.state === 'error')
    text = `${formatNumber(health.dead)} log row${health.dead === 1 ? '' : 's'} failed to write${
      health.queued ? ` · ${formatNumber(health.queued)} waiting` : ''
    }`;
  else if (health.state === 'loading') text = 'Checking audit pipeline…';
  else text = 'Audit pipeline status unavailable';
  return (
    <span className={`adm-live-health is-${health.state}`} title="Audit log write pipeline (checked every minute)">
      <Database size={13} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

function LiveRow({ event, onViewChanges, onOpenTimeline }) {
  const high = isHighSeverity(event);
  const canViewChanges = Boolean(event.recordType && event.recordId && event.hasChanges);
  const actor = resolveActor(event);
  return (
    <li className={`adm-live-row is-${event.kind} ${high ? 'is-high' : ''}`}>
      <time className="adm-live-time" dateTime={event.createdAt}>
        {formatTimeOnly(event.createdAt)}
      </time>
      <span className="adm-live-badges">
        <span className={`adm-live-kind is-${event.kind}`}>{KIND_LABEL[event.kind] || event.kind}</span>
        {event.severity ? <SeverityPill severity={event.severity} /> : null}
      </span>
      <span className="adm-live-main">
        <strong className="adm-mono-sm" title={event.type}>
          {event.type || '—'}
        </strong>
        <span className="adm-live-desc">
          {event.description || (event.recordType ? `${event.recordType} ${shortId(event.recordId)}` : '—')}
        </span>
        {event.module && <span className="adm-live-module">{event.module}</span>}
      </span>
      <span className="adm-live-actor">
        <ActorPill type={event.actorType} />
        {actor.isGuest ? (
          <span className="adm-live-guest" title={[actor.primary, actor.guestId].filter(Boolean).join(' · ')}>
            {actor.primary.replace(/^Guest · /, '')}
            {actor.secondary && <small>{actor.secondary}</small>}
          </span>
        ) : (
          event.actorId && (
            <code className="adm-mono-xs" title={event.actorId}>
              {shortId(event.actorId)}
            </code>
          )
        )}
      </span>
      <code className="adm-live-ip adm-mono-xs">{event.ipAddress || '—'}</code>
      <span className="adm-live-actions">
        {canViewChanges && (
          <button
            type="button"
            className="adm-btn adm-btn-sm adm-btn-secondary"
            onClick={() => onViewChanges({ recordType: event.recordType, recordId: event.recordId })}
            aria-label={`View changes of ${event.recordType} ${event.recordId}`}
          >
            <History size={13} aria-hidden="true" />
            <span>View changes</span>
          </button>
        )}
        {actor.timeline && onOpenTimeline && (
          <button
            type="button"
            className="adm-icon-btn"
            title="View actor timeline"
            aria-label={`View timeline for ${actor.primary}`}
            onClick={() => onOpenTimeline(actor.timeline)}
          >
            <Clock size={14} />
          </button>
        )}
      </span>
    </li>
  );
}

export function LiveMonitorView({ onOpenTimeline }) {
  const live = useLiveMonitor({ enabled: true });
  const health = usePipelineHealth();

  const [kinds, setKinds] = useState(() => new Set(KIND_OPTIONS.map((k) => k.id)));
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [paused, setPaused] = useState(null); // { events, seq } snapshot while paused
  const [historyTarget, setHistoryTarget] = useState(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    setLiveViewActive(true);
    return () => setLiveViewActive(false);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), RATE_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const toggleKind = (id) => {
    setKinds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size === 1) return prev; // keep at least one kind visible
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const togglePause = () => {
    setPaused((prev) => (prev ? null : { events: live.events, seq: live.seq }));
  };

  const handleClear = () => {
    clearLiveEvents();
    if (paused) setPaused({ events: [], seq: live.seq });
  };

  const closeHistory = useCallback(() => setHistoryTarget(null), []);

  const source = paused ? paused.events : live.events;
  const visible = useMemo(
    () => source.filter((e) => kinds.has(e.kind) && (!onlyChanges || e.hasChanges)),
    [source, kinds, onlyChanges],
  );
  const newWhilePaused = paused ? Math.max(0, live.seq - paused.seq) : 0;

  const statusLabel = LIVE_STATUS_LABELS[live.status] || 'Offline';
  const offlineReason = live.status === 'offline' ? LIVE_OFFLINE_REASONS[live.statusDetail] : '';
  const perMinute = getEventsPerMinute();

  const counters = [
    { key: 'rate', label: 'Events / min', value: perMinute, icon: Gauge, tone: '' },
    { key: 'security', label: 'Security events', value: live.counters.security, icon: ShieldAlert, tone: 'is-cobalt' },
    { key: 'high', label: 'High + critical', value: live.counters.highCritical, icon: Zap, tone: 'is-danger' },
    { key: 'alerts', label: 'Alerts', value: live.counters.alerts, icon: AlertTriangle, tone: 'is-warn' },
  ];

  return (
    <div className="adm-view adm-live-view">
      <section className="adm-card adm-live-head">
        <div className="adm-live-status-row">
          <span className={`adm-live-pill is-${live.status}`} role="status">
            <span className="adm-live-dot" aria-hidden="true" />
            <strong>{statusLabel}</strong>
          </span>
          <span className="adm-live-last">
            {live.lastEventAt ? (
              <>
                Last event <time dateTime={live.lastEventAt}>{formatTimeOnly(live.lastEventAt)}</time>
              </>
            ) : (
              'Waiting for the first event…'
            )}
          </span>
          {live.status === 'offline' && (
            <button type="button" className="adm-btn adm-btn-sm adm-btn-secondary" onClick={reconnectLiveFeed}>
              <RefreshCw size={13} aria-hidden="true" />
              <span>Reconnect</span>
            </button>
          )}
          <HealthBadge health={health} />
        </div>
        {offlineReason && <p className="adm-live-note">{offlineReason}</p>}

        <div className="adm-live-counters">
          {counters.map(({ key, label, value, icon: Icon, tone }) => (
            <div key={key} className={`adm-live-counter ${tone}`}>
              <span className="adm-live-counter-icon" aria-hidden="true">
                <Icon size={15} />
              </span>
              <span className="adm-live-counter-text">
                <strong>{formatNumber(value)}</strong>
                <small>{label}</small>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="adm-card adm-live-controls" aria-label="Live feed controls">
        <div className="adm-live-chips" role="group" aria-label="Show event kinds">
          {KIND_OPTIONS.map(({ id, label, icon: Icon }) => {
            const on = kinds.has(id);
            return (
              <button
                key={id}
                type="button"
                className={`adm-chip adm-live-chip ${on ? 'is-active' : ''}`}
                aria-pressed={on}
                onClick={() => toggleKind(id)}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{label}</span>
                <span className="adm-live-chip-count">{formatNumber(live.counters[COUNTER_KEY[id]])}</span>
              </button>
            );
          })}
        </div>

        <label className="adm-live-toggle">
          <input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} />
          <span className="adm-live-switch" aria-hidden="true" />
          <span>Only data changes (old → new)</span>
        </label>

        <div className="adm-live-buttons">
          <button
            type="button"
            className={`adm-btn adm-btn-sm ${paused ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
            aria-pressed={Boolean(paused)}
            onClick={togglePause}
          >
            {paused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
            <span>{paused ? 'Resume' : 'Pause'}</span>
            {paused && newWhilePaused > 0 && (
              <span className="adm-live-new">{formatNumber(newWhilePaused)} new</span>
            )}
          </button>
          <button
            type="button"
            className="adm-btn adm-btn-sm adm-btn-ghost"
            onClick={handleClear}
            disabled={source.length === 0}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </section>

      <section className="adm-card adm-live-list-card">
        <div className="adm-live-list-head" aria-hidden={visible.length === 0}>
          <span>Time</span>
          <span>Kind · Severity</span>
          <span>Event</span>
          <span>Actor</span>
          <span>IP</span>
          <span />
        </div>
        {visible.length === 0 ? (
          <EmptyState
            title={source.length ? 'Nothing matches these filters' : 'No live events yet'}
            message={
              source.length
                ? 'Turn on more kinds or switch off "Only data changes".'
                : 'New activity, security events and alerts appear here the moment they happen.'
            }
          />
        ) : (
          <ul className="adm-live-list" aria-label="Live events, newest first">
            {visible.map((event) => (
              <LiveRow
                key={event._key}
                event={event}
                onViewChanges={setHistoryTarget}
                onOpenTimeline={onOpenTimeline}
              />
            ))}
          </ul>
        )}
        <p className="adm-live-foot">
          Showing {formatNumber(visible.length)} of the last {formatNumber(Math.min(source.length, LIVE_MAX_EVENTS))}{' '}
          events (keeps the newest {LIVE_MAX_EVENTS}). {paused ? 'Paused — new events are buffered.' : ''}
        </p>
      </section>

      <RecordHistoryDrawer target={historyTarget} onClose={closeHistory} />
    </div>
  );
}

export default LiveMonitorView;
