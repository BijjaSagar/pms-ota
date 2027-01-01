// RM09 Targets card: the manager's own target of the current month (set by the Super Admin) against what was
// reached so far: new live hotels, bookings, revenue. On RM01 it shows only when a target is set (`hideWhenNone`).
import { ArrowRight, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getMyTarget, inr, num } from '../../lib/api/rmConsole.js';
import { useRmData } from './rmUi.jsx';
import './rmTargets.css';

const monthLabel = (key) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const ROWS = [
  { key: 'newLiveHotels', label: 'New live hotels', fmt: num },
  { key: 'bookings', label: 'Bookings', fmt: num },
  { key: 'revenue', label: 'Revenue', fmt: inr },
];

export default function RmTargetCard({ hideWhenNone = false, linkToReport = false }) {
  const { data, error, loading, reload } = useRmData((signal) => getMyTarget({ signal }));

  if (hideWhenNone && (!data || !data.target)) return null;
  if (!data && loading) {
    return (
      <section className="rm-card rm-tg-card" aria-busy="true">
        <div className="rm-tg-skeleton" aria-hidden="true"><span /><span /><span /></div>
      </section>
    );
  }
  if (error && !data) {
    return (
      <section className="rm-card rm-tg-card">
        <div className="rm-tg-head"><h3><Target size={15} aria-hidden="true" /> Target this month</h3></div>
        <div className="rm-state is-error" role="alert">
          Could not load your target. <button type="button" className="rm-btn" onClick={reload}>Try again</button>
        </div>
      </section>
    );
  }
  if (!data) return null;

  return (
    <section className="rm-card rm-tg-card" aria-label="Target this month">
      <div className="rm-tg-head">
        <div>
          <span className="rm-tg-eyebrow">Target · {monthLabel(data.month)}</span>
          <h3><Target size={15} aria-hidden="true" /> Target this month</h3>
        </div>
        {linkToReport && data.target && (
          <Link to="/rm/reports" className="rm-link">All months <ArrowRight size={13} aria-hidden="true" /></Link>
        )}
      </div>
      {!data.target ? (
        <div className="rm-tg-empty">
          <strong>No target for {monthLabel(data.month)} yet</strong>
          <span>Your Super Admin sets monthly targets. So far this month: {num(data.actual.newLiveHotels)} new live hotel{data.actual.newLiveHotels === 1 ? '' : 's'}, {num(data.actual.bookings)} booking{data.actual.bookings === 1 ? '' : 's'}, {inr(data.actual.revenue)}.</span>
        </div>
      ) : (
        <ul className="rm-tg-list">
          {ROWS.map((r) => {
            const target = data.target[r.key];
            const actual = data.actual[r.key];
            const pct = data.achieved[r.key];
            const met = pct !== null && pct >= 100;
            return (
              <li key={r.key} className={met ? 'is-met' : ''}>
                <span className="rm-tg-label">{r.label}</span>
                <span className="rm-tg-value">
                  <strong>{r.fmt(actual)}</strong>
                  {target !== null ? <small> of {r.fmt(target)}</small> : <small> · no target</small>}
                </span>
                {target !== null && (
                  <>
                    <span className="rm-tg-bar" role="progressbar" aria-label={`${r.label}: ${pct}% of the target`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)}>
                      <span style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                    </span>
                    <span className="rm-tg-pct">{pct}%{met ? ' · reached' : ''}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {data.target && data.setByName && <p className="rm-tg-by">Set by {data.setByName}.</p>}
    </section>
  );
}
