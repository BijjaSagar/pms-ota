// Partner Hub > a property > Overview. Live figures only:
//   - today's operations from GET /partner/properties/:id/bookings (stats + bookings)
//   - last-30-day performance from GET /partner/properties/:id/analytics
//   - tracked competitors from /partner/properties/:id/analytics/competitors (server-side, not localStorage)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, BedDouble, CalendarCheck, CalendarClock, ExternalLink, Eye, Hourglass, IndianRupee, LogIn, LogOut,
  MapPin, Plus, RefreshCw, Tag, Target, Trash2, Users,
} from 'lucide-react';
import {
  addPropertyCompetitor, getPropertyAnalytics, listPropertyCompetitors, removePropertyCompetitor,
} from '../../lib/api/analytics.js';
import { listPropertyBookings } from '../../lib/api/bookings.js';
import { formatAnalyticsValue, formatGrowth, isMissingFigure } from '../../lib/data/analytics.js';
import { inr } from '../../lib/data/sampleBookings.js';
import { propertyAnalyticsSectionPath, propertyDetailsPath } from './paths.js';
import { nameOf } from '../../lib/utils/propertySummary.js';
import '../../styles/partner-overview.css';
import '../../styles/partner.css';

/** The server keeps at most this many competitors per property. */
const MAX_COMPETITORS = 10;
const ANALYTICS_DAYS = '30';

const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
const isAbort = (error) => error?.name === 'AbortError';

// Competitors used to live in localStorage (triponx.partner.competitors.<id>): the server is the source now,
// so drop the old copies once.
let legacyCompetitorsCleared = false;
function clearLegacyCompetitors() {
  if (legacyCompetitorsCleared) return;
  legacyCompetitorsCleared = true;
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith('triponx.partner.competitors.'))
      .forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // storage blocked: nothing to clean
  }
}

/**
 * Runs `fetcher(signal)` whenever `key` changes or reload() is called; aborts the previous request and
 * ignores answers that are no longer the newest.
 */
function useLiveData(fetcher, key) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const [tick, setTick] = useState(0);
  const requestRef = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestRef.current;
    const stale = () => controller.signal.aborted || requestId !== requestRef.current;
    setState((current) => ({ ...current, loading: true, error: '' }));
    fetcherRef.current(controller.signal)
      .then((data) => { if (!stale()) setState({ data, loading: false, error: '' }); })
      .catch((problem) => {
        if (stale() || isAbort(problem)) return;
        setState((current) => ({ ...current, loading: false, error: problem?.message || 'Unable to load this right now.' }));
      });
    return () => controller.abort();
  }, [key, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { ...state, setData: (updater) => setState((current) => ({ ...current, data: updater(current.data) })), reload };
}

function Metric({ icon: Icon, label, value, desc, to, linkLabel = 'View more', loading }) {
  return (
    <article className="po-metric-card">
      <div className="po-metric-top">
        <span className="po-metric-icon"><Icon size={16} aria-hidden="true" /></span>
        <p className="po-metric-label">{label}</p>
      </div>
      <strong className="po-metric-value">{loading ? '–' : value}</strong>
      <p className="po-metric-desc">{loading ? 'Loading…' : desc}</p>
      {to ? <Link className="po-metric-link" to={to}>{linkLabel}</Link> : null}
    </article>
  );
}

function SectionError({ message, onRetry }) {
  return (
    <div className="pi-notice is-error" role="alert">
      <AlertCircle size={16} aria-hidden="true" />
      <span>{message}</span>
      <button type="button" className="btn btn-light btn-sm" style={{ marginLeft: 'auto' }} onClick={onRetry}>
        <RefreshCw size={14} aria-hidden="true" />Retry
      </button>
    </div>
  );
}

export function PropertyOverview({ property }) {
  const propertyId = property.id;
  useEffect(clearLegacyCompetitors, []);

  const bookings = useLiveData((signal) => listPropertyBookings(propertyId, { signal }), propertyId);
  const analytics = useLiveData(
    (signal) => getPropertyAnalytics(propertyId, { duration: ANALYTICS_DAYS, comparison: 'previous' }, { signal }),
    propertyId,
  );
  const competitorsLoad = useLiveData((signal) => listPropertyCompetitors(propertyId, { signal }), propertyId);

  // ---- today's operations (bookings API, hotel calendar)
  const ops = useMemo(() => {
    const stats = bookings.data?.stats;
    if (!stats) return null;
    const list = bookings.data.bookings ?? [];
    const month = stats.today.slice(0, 7);
    const monthBookings = list.filter((b) => b.status !== 'Cancelled' && String(b.bookedOn).startsWith(month));
    return {
      ...stats,
      pending: list.filter((b) => b.status === 'Pending').length,
      revenueMtd: monthBookings.reduce((sum, b) => sum + (Number(b.amount) || 0), 0),
      bookingsMtd: monthBookings.length,
    };
  }, [bookings.data]);

  // ---- last 30 days (analytics API)
  const kpi = (id) => analytics.data?.kpis?.find((k) => k.id === id) ?? null;
  const kpiValue = (id) => {
    const item = kpi(id);
    return item ? formatAnalyticsValue(id, item.value) : '–';
  };
  const kpiDesc = (id) => {
    const item = kpi(id);
    if (!item) return '';
    const previous = isMissingFigure(item.previousValue) ? null : formatAnalyticsValue(id, item.previousValue);
    return `${formatGrowth(item.growth)} vs previous ${ANALYTICS_DAYS} days${previous !== null ? ` (${previous})` : ''}`;
  };

  // ---- competitors (server)
  const competitors = competitorsLoad.data?.competitors ?? [];
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const query = clean(name);
  const atLimit = competitors.length >= MAX_COMPETITORS;

  const suggestions = useMemo(() => {
    const tracked = new Set(competitors.map((c) => c.competitorPropertyId).filter(Boolean));
    const names = new Set(competitors.map((c) => c.name.toLowerCase()));
    const q = query.toLowerCase();
    return (competitorsLoad.data?.suggestedPeers ?? [])
      .filter((peer) => !tracked.has(peer.id) && !names.has(String(peer.name ?? '').toLowerCase()))
      .filter((peer) => !q || String(peer.name ?? '').toLowerCase().includes(q));
  }, [competitors, competitorsLoad.data, query]);

  const addCompetitor = async (peer) => {
    const nextName = clean(peer?.name ?? name);
    if (nextName.length < 2) { setError('Enter a competitor name (at least 2 characters).'); return; }
    if (nextName.length > 120) { setError('Keep the competitor name under 120 characters.'); return; }
    if (competitors.some((c) => c.name.toLowerCase() === nextName.toLowerCase())) {
      setError('This competitor is already in your list.');
      return;
    }
    if (atLimit) { setError(`You can track at most ${MAX_COMPETITORS} competitors.`); return; }
    setBusy(peer?.id ? `add:${peer.id}` : 'add');
    setError('');
    try {
      const created = await addPropertyCompetitor(propertyId, {
        name: nextName,
        ...(peer?.id ? { competitorPropertyId: peer.id } : {}),
        ...(peer?.city ? { city: String(peer.city).slice(0, 80) } : {}),
        ...(Number.isInteger(peer?.starRating) && peer.starRating >= 1 && peer.starRating <= 5 ? { starRating: peer.starRating } : {}),
      });
      competitorsLoad.setData((current) => ({
        ...(current ?? {}),
        competitors: [...(current?.competitors ?? []), { recentRates: [], ...created }],
      }));
      if (!peer) setName('');
    } catch (problem) {
      setError(problem?.fieldErrors?.name ? `Name ${problem.fieldErrors.name}` : problem?.message || 'Could not add the competitor.');
    } finally {
      setBusy('');
    }
  };

  const removeCompetitor = async (item) => {
    setBusy(`remove:${item.id}`);
    setError('');
    try {
      await removePropertyCompetitor(propertyId, item.id);
      competitorsLoad.setData((current) => ({
        ...(current ?? {}),
        competitors: (current?.competitors ?? []).filter((c) => c.id !== item.id),
      }));
    } catch (problem) {
      setError(problem?.message || 'Could not remove the competitor.');
    } finally {
      setBusy('');
    }
  };

  const opsLoading = bookings.loading && !bookings.data;
  const analyticsLoading = analytics.loading && !analytics.data;

  return (
    <div className="po-page">
      <header className="po-page-head">
        <div>
          <h1 className="po-title">Performance overview</h1>
          <p className="po-sub">How {nameOf(property)} is doing today. Use this to track bookings, visibility, and the competitors you compare against.</p>
        </div>
      </header>

      <section className="po-card po-comp-card" aria-labelledby="po-comp-title">
        <div className="po-card-head">
          <div>
            <h2 id="po-comp-title" className="po-card-title">Manage your competitors</h2>
            <p className="po-card-sub">Add hotels you compete with (up to {MAX_COMPETITORS}). They are used for rate comparisons in Analytics.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open} aria-controls="po-manage-panel"
            disabled={!competitorsLoad.data} onClick={() => setOpen((value) => !value)}>
            {open ? 'Done' : 'Manage'}
          </button>
        </div>

        {competitorsLoad.error ? (
          <SectionError message={competitorsLoad.error} onRetry={competitorsLoad.reload} />
        ) : (
          <div className={`po-comp-status ${competitors.length ? 'is-ok' : 'is-warn'}`} role="status">
            <Users size={15} aria-hidden="true" />
            <span>
              {competitorsLoad.loading && !competitorsLoad.data
                ? 'Loading competitors…'
                : competitors.length ? `${competitors.length} tracked` : 'No competitors tracked yet'}
            </span>
          </div>
        )}

        {open && competitorsLoad.data && (
          <div id="po-manage-panel" className="po-manage-panel">
            <div className="po-comp-add">
              <label className="po-comp-label" htmlFor="po-comp-name">Add a competitor</label>
              <div className="po-comp-add-row">
                <input
                  id="po-comp-name"
                  type="text"
                  value={name}
                  maxLength={120}
                  placeholder="Search suggestions or type a competitor name"
                  disabled={busy !== ''}
                  onChange={(e) => { setName(e.target.value); if (error) setError(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCompetitor(); } }}
                />
                <button type="button" className="btn btn-primary btn-sm" disabled={busy !== '' || atLimit} onClick={() => addCompetitor()}>
                  <Plus size={15} aria-hidden="true" />{busy === 'add' ? 'Adding…' : 'Add'}
                </button>
              </div>
            </div>

            {error && <p className="po-comp-error" role="alert"><AlertCircle size={15} aria-hidden="true" />{error}</p>}

            <div className="po-comp-grid">
              <div className="po-comp-section po-comp-panel">
                <div className="po-comp-section-head">
                  <h3>Your competitors</h3>
                  <span>{competitors.length} of {MAX_COMPETITORS}</span>
                </div>
                {competitors.length === 0 ? (
                  <p className="po-comp-empty">No competitors yet. Add one from the suggestions or by name.</p>
                ) : (
                  <ul className="po-comp-list">
                    {competitors.map((item) => (
                      <li key={item.id} className="po-comp-item">
                        <img className="po-comp-thumb" src="/hotel-placeholder.svg" alt="" loading="lazy" />
                        <div className="po-comp-item-main">
                          <strong>{item.name}</strong>
                          <span>
                            <MapPin size={13} aria-hidden="true" />
                            {[item.city, item.starRating ? `${item.starRating}-star` : null, item.competitorPropertyId ? 'On TriponX' : null].filter(Boolean).join(' · ') || 'Added by you'}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="po-comp-action is-remove"
                          onClick={() => removeCompetitor(item)}
                          aria-label={`Remove ${item.name}`}
                          disabled={busy !== ''}
                        >
                          <Trash2 size={14} aria-hidden="true" />{busy === `remove:${item.id}` ? 'Removing…' : 'Remove'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="po-comp-section po-comp-panel po-comp-suggestions">
                <div className="po-comp-section-head">
                  <h3>Our suggestions</h3>
                  <span>{query ? `Results for "${query}"` : 'Live properties in your city'}</span>
                </div>
                {suggestions.length === 0 ? (
                  <p className="po-comp-empty">{query ? `No suggestions match "${query}". Use Add to track it by name.` : 'No more suggestions right now.'}</p>
                ) : (
                  <ul className="po-comp-list">
                    {suggestions.map((item) => (
                      <li key={item.id} className="po-comp-item">
                        <img className="po-comp-thumb" src="/hotel-placeholder.svg" alt="" loading="lazy" />
                        <div className="po-comp-item-main">
                          <strong>{item.name || 'Unnamed property'}</strong>
                          <span><MapPin size={13} aria-hidden="true" />{[item.city, item.starRating ? `${item.starRating}-star` : null].filter(Boolean).join(' · ') || 'Nearby'}</span>
                        </div>
                        <button type="button" className="po-comp-action is-add" disabled={busy !== '' || atLimit || !item.name}
                          onClick={() => addCompetitor(item)}>
                          <Plus size={14} aria-hidden="true" />{busy === `add:${item.id}` ? 'Adding…' : 'Add'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="po-today-title" className="po-card">
        <div className="po-card-head">
          <div>
            <h2 id="po-today-title" className="po-card-title">Today</h2>
            <p className="po-card-sub">
              {ops ? `Hotel date ${ops.today}. ` : ''}Live from your TriponX bookings.
            </p>
          </div>
          <button type="button" className="btn btn-light btn-sm" disabled={bookings.loading} onClick={bookings.reload}>
            <RefreshCw size={14} aria-hidden="true" />Refresh
          </button>
        </div>
        {bookings.error ? <SectionError message={bookings.error} onRetry={bookings.reload} /> : (
          <div className="po-metrics">
            <Metric icon={LogIn} label="Arrivals today" loading={opsLoading} value={ops?.todayCheckIns ?? 0}
              desc={ops ? `${ops.arrivalsToday} still to check in` : ''} to={propertyDetailsPath(propertyId, 'check-ins')} />
            <Metric icon={BedDouble} label="In-house guests" loading={opsLoading} value={ops?.inHouse ?? 0}
              desc="Bookings checked in right now" to={propertyDetailsPath(propertyId, 'staying')} />
            <Metric icon={LogOut} label="Departures today" loading={opsLoading} value={ops?.todayCheckOuts ?? 0}
              desc={ops ? `${ops.departuresToday} still to check out` : ''} to={propertyDetailsPath(propertyId, 'check-outs')} />
            <Metric icon={Hourglass} label="Pending bookings" loading={opsLoading} value={ops?.pending ?? 0}
              desc="Awaiting payment confirmation" to={propertyDetailsPath(propertyId, 'bookings')} />
            <Metric icon={CalendarCheck} label="Bookings made today" loading={opsLoading} value={ops?.todayBookings ?? 0}
              desc={ops ? `${ops.netBookings} in the last 30 days` : ''} to={propertyDetailsPath(propertyId, 'bookings')} />
            <Metric icon={IndianRupee} label="Booking value this month" loading={opsLoading} value={ops ? inr(ops.revenueMtd) : '–'}
              desc={ops ? `${ops.bookingsMtd} booking${ops.bookingsMtd === 1 ? '' : 's'} made this month (not cancelled)` : ''}
              to={propertyDetailsPath(propertyId, 'earnings')} linkLabel="View earnings" />
          </div>
        )}
      </section>

      <section aria-labelledby="po-perf-title" className="po-card">
        <div className="po-card-head">
          <div>
            <h2 id="po-perf-title" className="po-card-title">Last {ANALYTICS_DAYS} days</h2>
            <p className="po-card-sub">
              {analytics.data?.window?.current ? `${analytics.data.window.current.fromIso} to ${analytics.data.window.current.toIso}, ` : ''}
              compared with the {ANALYTICS_DAYS} days before.
            </p>
          </div>
        </div>
        {analytics.error ? <SectionError message={analytics.error} onRetry={analytics.reload} /> : (
          <div className="po-metrics">
            <Metric icon={CalendarClock} label="Room nights" loading={analyticsLoading} value={kpiValue('room-nights')}
              desc={kpiDesc('room-nights')} to={propertyAnalyticsSectionPath(propertyId, 'room-nights')} />
            <Metric icon={IndianRupee} label="Revenue" loading={analyticsLoading} value={kpiValue('revenue')}
              desc={kpiDesc('revenue')} to={propertyAnalyticsSectionPath(propertyId, 'revenue')} />
            <Metric icon={Tag} label="Average selling price" loading={analyticsLoading} value={kpiValue('asp')}
              desc={kpiDesc('asp')} to={propertyAnalyticsSectionPath(propertyId, 'asp')} />
            <Metric icon={Eye} label="Property visits" loading={analyticsLoading} value={kpiValue('visits')}
              desc={kpiDesc('visits')} to={propertyAnalyticsSectionPath(propertyId, 'visits')} />
            <Metric icon={Target} label="Conversion rate" loading={analyticsLoading} value={kpiValue('conversion')}
              desc={kpiDesc('conversion')} to={propertyAnalyticsSectionPath(propertyId, 'conversion')} />
          </div>
        )}
      </section>

      <hr className="po-divider" />

      <section className="po-contact" aria-labelledby="po-contact-title">
        <h2 id="po-contact-title" className="po-contact-title">Need help? Please reach out to</h2>
        <div className="po-contact-row">
          <div className="po-contact-card po-contact-card-links">
            <p className="po-contact-name">Quick links</p>
            <div className="po-contact-links">
              <a className="po-contact-link" href="https://triponx.com" target="_blank" rel="noopener noreferrer"><ExternalLink size={12} aria-hidden="true" />Visit website</a>
              <a className="po-contact-link" href="https://triponx.com/policies" target="_blank" rel="noopener noreferrer"><ExternalLink size={12} aria-hidden="true" />Policies</a>
            </div>
          </div>

          <article className="po-contact-card">
            <p className="po-contact-kicker">Need help?</p>
            <p className="po-contact-name">TriponX partner support</p>
            <p className="po-contact-role">Your account manager&apos;s details will show here once one is assigned to this property.</p>
          </article>
        </div>
      </section>
    </div>
  );
}
