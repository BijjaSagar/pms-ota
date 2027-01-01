// PL03 Console frame > Bell: messages of the last 30 days with time, text and link; unread ones are counted.
// The server works the messages out from the RM's own partners and hotels (no table of its own). Checked every
// 60 seconds while the tab is open, and again when the RM comes back to the tab.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  BellRing,
  Building2,
  CheckCheck,
  CheckCircle2,
  FilePenLine,
  FileSignature,
  KeyRound,
  Loader2,
  RefreshCw,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { getBell, markBellSeen } from '../../lib/api/rmFeed.js';
import { dateTime } from '../../lib/api/rmConsole.js';
import { errorText } from './rmUi.jsx';
import './rmFeed.css';

const POLL_MS = 60_000;

const KIND = {
  HOTEL_ROUTED: { Icon: Building2, tone: 'info', label: 'New hotel' },
  SUBMISSION: { Icon: BadgeCheck, tone: 'gold', label: 'Submission' },
  RESUBMISSION: { Icon: RefreshCw, tone: 'gold', label: 'Resubmission' },
  CHANGE_REQUEST: { Icon: FilePenLine, tone: 'warn', label: 'Change request' },
  PERMISSION_GRANTED: { Icon: KeyRound, tone: 'ok', label: 'Permission granted' },
  PERMISSION_DECLINED: { Icon: XCircle, tone: 'bad', label: 'Permission declined' },
  TASK_DONE: { Icon: CheckCircle2, tone: 'ok', label: 'Task done' },
  INVITE_CONFIRMED: { Icon: UserCheck, tone: 'ok', label: 'Invitation confirmed' },
  AGREEMENT_ACCEPTED: { Icon: FileSignature, tone: 'ok', label: 'Agreement accepted' },
  NEW_ALERT: { Icon: AlertTriangle, tone: 'warn', label: 'New alert' },
};

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function ago(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`;
  return dateTime(iso);
}

export default function RmBell() {
  const [open, setOpen] = useState(false);
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState('');
  const boxRef = useRef(null);
  const seq = useRef(0);
  const location = useLocation();

  const load = useCallback(() => {
    const id = ++seq.current;
    const controller = new AbortController();
    setLoading(true);
    getBell({ signal: controller.signal })
      .then((data) => {
        if (id !== seq.current) return;
        setFeed(data);
        setError(null);
      })
      .catch((e) => {
        if (e?.name === 'AbortError' || id !== seq.current) return;
        setError(e);
      })
      .finally(() => { if (id === seq.current) setLoading(false); });
    return () => controller.abort();
  }, []);

  // First load, then every 60 seconds while the tab is visible; at once when the RM comes back.
  useEffect(() => {
    let cancel = load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') { cancel?.(); cancel = load(); }
    }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') { cancel?.(); cancel = load(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); cancel?.(); };
  }, [load]);

  useEffect(() => { setOpen(false); }, [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = () => {
    setOpen((v) => !v);
    setMarkError('');
    if (!open) load();
  };

  const markAll = async () => {
    const newest = feed?.items?.[0]?.at;
    setMarking(true);
    setMarkError('');
    try {
      const data = await markBellSeen(newest);
      seq.current += 1; // a poll still on its way must not bring the old counts back
      setFeed(data);
      setLoading(false);
    } catch (e) {
      setMarkError(errorText(e));
    } finally {
      setMarking(false);
    }
  };

  const unread = feed?.unread ?? 0;
  const items = feed?.items ?? [];
  const BellIcon = unread ? BellRing : Bell;

  return (
    <div className="rm-bell" ref={boxRef}>
      <button
        type="button"
        className={`rm-icon-btn rm-bell-btn ${unread ? 'has-unread' : ''}`}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Messages, ${unread} unread` : 'Messages'}
        title={unread ? `${unread} unread message${unread === 1 ? '' : 's'}` : 'Messages'}
      >
        <BellIcon size={17} aria-hidden="true" />
        {unread > 0 && <span className="rm-bell-count" aria-hidden="true">{unread >= 50 ? '50+' : unread}</span>}
      </button>

      {open && (
        <div className="rm-bell-panel" role="dialog" aria-label="Messages">
          <header className="rm-bell-head">
            <div>
              <strong>Messages</strong>
              <span>{unread ? `${unread} unread` : 'All read'} · last {feed?.windowDays ?? 30} days</span>
            </div>
            <button
              type="button"
              className="rm-btn is-ghost is-small"
              onClick={markAll}
              disabled={marking || !unread}
            >
              {marking ? <Loader2 size={13} className="rm-spin" aria-hidden="true" /> : <CheckCheck size={13} aria-hidden="true" />}
              Mark all as read
            </button>
          </header>
          {markError && <p className="rm-bell-error" role="alert">{markError}</p>}

          <div className="rm-bell-body">
            {!feed && loading && (
              <div className="rm-bell-state" role="status"><Loader2 size={16} className="rm-spin" aria-hidden="true" /> Loading messages…</div>
            )}
            {!feed && error && (
              <div className="rm-bell-state is-error" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{errorText(error)}</span>
                <button type="button" className="rm-btn is-small" onClick={load}><RefreshCw size={12} aria-hidden="true" /> Try again</button>
              </div>
            )}
            {feed && items.length === 0 && (
              <div className="rm-bell-empty">
                <span className="rm-empty-icon" aria-hidden="true"><Bell size={18} /></span>
                <strong>No messages yet</strong>
                <p>New hotels, submissions, change requests and partner answers of the last 30 days show up here.</p>
              </div>
            )}
            {feed && items.length > 0 && (
              <ul className="rm-bell-list">
                {items.map((m) => {
                  const k = KIND[m.kind] ?? KIND.NEW_ALERT;
                  return (
                    <li key={m.id} className={m.unread ? 'is-unread' : ''}>
                      <Link to={m.link} className="rm-bell-item">
                        <span className={`rm-bell-icon is-${k.tone}`} aria-hidden="true"><k.Icon size={15} /></span>
                        <span className="rm-bell-text">
                          <span className="rm-bell-kind">{k.label}</span>
                          <span>{m.text}</span>
                          <time dateTime={m.at} title={dateTime(m.at)}>{ago(m.at)}</time>
                        </span>
                        {m.unread && <span className="rm-bell-dot" aria-label="Unread" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {feed && error && (
              <p className="rm-bell-error" role="alert">Could not refresh: {errorText(error)}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
