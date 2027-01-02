// RM01 Portfolio (/rm): the Relationship Manager's home. Cards (partners x of N, properties by status,
// bookings / revenue / room nights for 7 and 30 days against the period before, attention needed),
// calls due from notes, and the partner list. Looks only.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, BedDouble, Building2, CalendarClock, CheckCircle2, IndianRupee, LifeBuoy, PhoneCall, Star, Wallet,
} from 'lucide-react';
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import { change, day, getPortfolio, inr, num } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import RmTargetCard from './RmTargetCard.jsx';
import { Empty, ErrorState, Loading, Notice, PageHead, Stat, useRmData } from './rmUi.jsx';

function Trend({ now, before }) {
  const text = change(now, before);
  if (!text) return <span className="rm-trend">same as before</span>;
  const up = text === 'new' || text.startsWith('+');
  return <span className={`rm-trend ${text === '+0%' ? '' : up ? 'is-up' : 'is-down'}`}>{text} vs period before</span>;
}

export default function RmHomePage() {
  const { admin } = useRmAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [justChanged, setJustChanged] = useState(Boolean(location.state?.passwordChanged));
  const [period, setPeriod] = useState('d30');
  const { data, error, loading, reload } = useRmData((signal) => getPortfolio({ signal }));

  // Show the "password set" note once, not again after a reload.
  useEffect(() => {
    if (location.state?.passwordChanged) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const first = admin?.fullName?.split(' ')[0] || 'there';
  const prev = period === 'd30' ? 'prev30' : 'prev7';
  const fig = data?.figures?.[period];
  const before = data?.figures?.[prev];
  // The RM's limit is Max Properties (properties of their city routed to them), not partners.
  const cap = data?.capacity ?? { properties: 0, max: 0 };
  const free = Math.max(0, cap.max - cap.properties);

  return (
    <RmShell title="Portfolio">
      {justChanged && (
        <Notice onClose={() => setJustChanged(false)}>
          <CheckCircle2 size={15} aria-hidden="true" /> Your password is set. The temporary password no longer works, and other devices were signed out.
        </Notice>
      )}

      <PageHead eyebrow="RM01 · Portfolio" title={`Good to see you, ${first}`}>
        Your partners at a glance: what they sell, and what needs a call today.
      </PageHead>

      {!data && loading && <Loading label="Loading your portfolio…" />}
      {error && !data && <ErrorState error={error} onRetry={reload} />}

      {data && (
        <>
          <section className="rm-stats">
            <Stat
              icon={Building2}
              label="Properties"
              value={<>{cap.properties}<small> of {cap.max}</small></>}
              hint={`${free ? `${free} free place${free === 1 ? '' : 's'}` : 'Full'} · ${data.partners.count} partner${data.partners.count === 1 ? '' : 's'}`}
            />
            <Stat icon={CalendarClock} label={`Bookings · ${period === 'd30' ? '30' : '7'} days`} value={num(fig.bookings)} hint={<Trend now={fig.bookings} before={before.bookings} />} />
            <Stat icon={IndianRupee} label={`Revenue · ${period === 'd30' ? '30' : '7'} days`} value={inr(fig.revenue)} hint={<Trend now={fig.revenue} before={before.revenue} />} />
            <Stat icon={BedDouble} label={`Room nights · ${period === 'd30' ? '30' : '7'} days`} value={num(fig.roomNights)} hint={<Trend now={fig.roomNights} before={before.roomNights} />} />
          </section>
          <div className="rm-seg" role="group" aria-label="Period">
            <button type="button" className={period === 'd7' ? 'is-on' : ''} onClick={() => setPeriod('d7')}>Last 7 days</button>
            <button type="button" className={period === 'd30' ? 'is-on' : ''} onClick={() => setPeriod('d30')}>Last 30 days</button>
          </div>

          <div className="rm-grid">
            <section className="rm-card">
              <h3>Properties by status</h3>
              <ul className="rm-status-row">
                {[
                  ['Draft', data.properties.draft, 'muted'],
                  ['Under review', data.properties.underReview, 'info'],
                  ['Changes requested', data.properties.changesRequested, 'warn'],
                  ['Live', data.properties.live, 'ok'],
                  ['Off sale', data.properties.offSale, 'bad'],
                  ...(data.properties.rejected ? [['Rejected', data.properties.rejected, 'bad']] : []),
                ].map(([label, value, tone]) => (
                  <li key={label} className={`is-${tone}`}><strong>{value}</strong><span>{label}</span></li>
                ))}
              </ul>
            </section>
            <section className="rm-card">
              <h3>Attention needed</h3>
              <ul className="rm-attention">
                <li className={data.attention.roomGaps ? 'is-hot' : ''}><BedDouble size={15} aria-hidden="true" /><span>Gaps in rooms (next 30 days)</span><strong>{data.attention.roomGaps}</strong></li>
                <li className={data.attention.lowScores ? 'is-hot' : ''}><Star size={15} aria-hidden="true" /><span>Content score under 70</span><strong>{data.attention.lowScores}</strong></li>
                <li className={data.attention.openTickets ? 'is-hot' : ''}><LifeBuoy size={15} aria-hidden="true" /><span>Open tickets</span><strong>{data.attention.openTickets}</strong></li>
                <li className={data.attention.payoutsOnHold ? 'is-hot' : ''}><Wallet size={15} aria-hidden="true" /><span>Bookings with payout on hold</span><strong>{data.attention.payoutsOnHold}</strong></li>
              </ul>
              <Link to="/rm/alerts" className="rm-link">Open alerts <ArrowRight size={13} aria-hidden="true" /></Link>
            </section>
          </div>

          <RmTargetCard hideWhenNone linkToReport />

          {data.reminders.length > 0 && (
            <section className="rm-card">
              <h3><PhoneCall size={15} aria-hidden="true" /> Calls due this week</h3>
              <ul className="rm-reminders">
                {data.reminders.map((r) => (
                  <li key={r.id} className={r.overdue ? 'is-overdue' : ''}>
                    <span className="rm-reminder-day">{r.overdue ? 'Overdue · ' : ''}{day(r.due, false)}</span>
                    <Link to={`/rm/partners/${r.partner.id}`}>{r.partner.name}</Link>
                    <span className="rm-muted-text">with {r.spokenWith} · {r.text}</span>
                  </li>
                ))}
              </ul>
              <Link to="/rm/notes" className="rm-link">All notes and reminders <ArrowRight size={13} aria-hidden="true" /></Link>
            </section>
          )}

          <section className="rm-card is-flush">
            <div className="rm-card-head">
              <h3>Your partners</h3>
              <Link to="/rm/partners" className="rm-link">Search and filter <ArrowRight size={13} aria-hidden="true" /></Link>
            </div>
            {data.list.length === 0 ? (
              <Empty title="No partners assigned yet">
                Your Super Admin assigns partners to you. You can also <Link to="/rm/onboarding">register a partner</Link> yourself.
              </Empty>
            ) : (
              <div className="rm-table-wrap">
                <table className="rm-table">
                  <thead>
                    <tr>
                      <th>Partner</th><th className="num">Live properties</th><th className="num">Bookings 30 days</th>
                      <th className="num">Content score</th><th className="num">Review score</th><th>Rooms loaded until</th><th>Last contact</th><th aria-label="Open" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.list.map((p) => (
                      <tr key={p.id}>
                        <td data-label="Partner"><strong>{p.company}</strong><small>{p.owner}</small></td>
                        <td data-label="Live properties" className="num">{p.liveProperties}</td>
                        <td data-label="Bookings 30 days" className="num">{p.bookings30}</td>
                        <td data-label="Content score" className="num">
                          {p.contentScore === null ? '—' : <span className={p.contentScore < 70 ? 'rm-bad-text' : ''}>{Math.round(p.contentScore)}</span>}
                        </td>
                        <td data-label="Review score" className="num">{p.reviewScore === null ? '—' : `${p.reviewScore} / 5`}</td>
                        <td data-label="Rooms loaded until">
                          {p.liveProperties === 0 ? '—' : p.roomsLoadedOpen ? 'A year or more' : p.roomsLoadedUntil ? day(p.roomsLoadedUntil) : <span className="rm-bad-text"><AlertTriangle size={12} aria-hidden="true" /> No rooms</span>}
                        </td>
                        <td data-label="Last contact">{p.lastContact ? day(p.lastContact) : 'Never'}</td>
                        <td className="rm-row-action"><Link className="rm-btn is-small" to={`/rm/partners/${p.id}`}>Open</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </RmShell>
  );
}
