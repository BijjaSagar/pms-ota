// Partner Hub > a property > Home ("Performance overview").
// Layout and wording follow the original design (shreya branch); the figures are live:
//   - metric cards from GET /partner/properties/:id/analytics/overview (today + last 7 days, IST)
//   - competitors from /partner/properties/:id/analytics/competitors (server-side)
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, BedDouble, CalendarCheck, Check, Copy, ExternalLink, Eye, IndianRupee, Mail, MapPin, Phone, Plus, RefreshCw, Tag, Target, Trash2, Users } from 'lucide-react';
import {
  addPropertyCompetitor, getPropertyOverview, listPropertyCompetitors, removePropertyCompetitor,
} from '../../lib/api/analytics.js';
import { ESCALATION_CONTACT, LEADERSHIP_EMAIL, SUPPORT_CONTACTS } from '../../lib/data/supportContacts.js';
import { inr } from '../../lib/data/sampleBookings.js';
import { nameOf } from '../../lib/utils/propertySummary.js';
import { propertyAnalyticsSectionPath, propertyDetailsPath } from './paths.js';
import '../../styles/partner-overview.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

/** Keep at least this many competitors so comparisons stay useful. */
const MIN_COMPETITORS = 5;
/** The server keeps at most this many competitors per property. */
const MAX_COMPETITORS = 10;
/** Show up to 6 live TriponX hotels at a time in "Our suggestions". */
const SUGGESTION_LIMIT = 6;

const errorText = (err, fallback) => toUserMessage(err, { fallback });
const count = (value) => (Number.isFinite(Number(value)) ? Number(value).toLocaleString('en-IN') : '—');
const percent = (value) => (Number.isFinite(Number(value)) ? `${Number(value).toFixed(1)}%` : '—');

export function PropertyOverview({ property }) {
  const propertyId = property.id;
  const propertyName = nameOf(property);

  // ---- metric cards (today + last 7 days)
  const [metrics, setMetrics] = useState(null);
  const [metricsError, setMetricsError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setMetricsError('');
    getPropertyOverview(propertyId, { signal: controller.signal })
      .then((data) => setMetrics(data))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setMetrics(null);
        setMetricsError(errorText(err, 'We could not load today’s figures.'));
      });
    return () => controller.abort();
  }, [propertyId, reload]);

  // ---- competitors (server)
  const [competitors, setCompetitors] = useState([]);
  const [peers, setPeers] = useState([]);
  const [searchPeers, setSearchPeers] = useState(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setOpen(false);
    setName('');
    setSearchPeers(null);
    setError('');
    setCopied('');
    listPropertyCompetitors(propertyId, { signal: controller.signal })
      .then((data) => {
        setCompetitors(data?.competitors ?? []);
        setPeers(data?.suggestedPeers ?? []);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(errorText(err, 'We could not load your competitors.'));
      });
    return () => controller.abort();
  }, [propertyId]);

  const query = clean(name);
  const needsMore = competitors.length < MIN_COMPETITORS;
  const canRemove = competitors.length > MIN_COMPETITORS;

  // Live server search when typing in the search box so any TriponX hotel can be found.
  useEffect(() => {
    if (!open || !query) {
      setSearchPeers(null);
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      listPropertyCompetitors(propertyId, { search: query }, { signal: controller.signal })
        .then((data) => setSearchPeers(data?.suggestedPeers ?? []))
        .catch((err) => {
          if (err?.name === 'AbortError') return;
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, propertyId, query]);

  const suggestions = useMemo(() => {
    const linked = new Set(competitors.map((c) => c.competitorPropertyId).filter(Boolean));
    const names = new Set(competitors.map((c) => c.name.toLowerCase()));
    const q = query.toLowerCase();
    const pool = query && searchPeers !== null ? searchPeers : peers;
    return pool
      .filter((peer) => !linked.has(peer.id) && !names.has((peer.name || '').toLowerCase()))
      .filter((peer) => !q || (peer.name || '').toLowerCase().includes(q) || (peer.city || '').toLowerCase().includes(q))
      .slice(0, SUGGESTION_LIMIT);
  }, [competitors, peers, searchPeers, query]);

  const refreshCompetitors = () => {
    listPropertyCompetitors(propertyId)
      .then((data) => {
        setCompetitors(data?.competitors ?? []);
        setPeers(data?.suggestedPeers ?? []);
      })
      .catch((err) => setError(errorText(err, 'We could not refresh your competitors. Reload the page to see the latest list.')));
  };

  const copyText = async (key, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? '' : current)), 1600);
    } catch {
      setCopied('');
    }
  };

  const addCompetitor = async (item) => {
    const nextName = clean(item?.name || name);
    if (!nextName) {
      setError('Enter a competitor name.');
      return;
    }
    if (competitors.some((competitor) => competitor.name.toLowerCase() === nextName.toLowerCase())) {
      setError('This competitor is already in your list.');
      return;
    }
    if (competitors.length >= MAX_COMPETITORS) {
      setError(`You can track up to ${MAX_COMPETITORS} competitors.`);
      return;
    }
    setBusy(true);
    try {
      const created = await addPropertyCompetitor(propertyId, {
        name: nextName,
        ...(item?.city ? { city: item.city } : {}),
        ...(item?.starRating ? { starRating: item.starRating } : {}),
        ...(item?.id ? { competitorPropertyId: item.id } : {}),
      });
      setCompetitors((current) => [...current, created]);
      setName('');
      setSearchPeers(null);
      setError('');
      refreshCompetitors();
    } catch (err) {
      setError(errorText(err, 'We could not add this competitor. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const removeCompetitor = async (id) => {
    if (!canRemove) {
      setError(`Keep at least ${MIN_COMPETITORS} competitors selected.`);
      return;
    }
    setBusy(true);
    try {
      await removePropertyCompetitor(propertyId, id);
      setCompetitors((current) => current.filter((item) => item.id !== id));
      setError('');
      refreshCompetitors();
    } catch (err) {
      setError(errorText(err, 'We could not remove this competitor. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const today = metrics?.today;
  const week = metrics?.last7Days;
  const loading = !metrics && !metricsError;
  const show = (value, format) => (loading ? '…' : format(value));

  const cards = [
    {
      key: 'room-nights', icon: BedDouble, label: 'Today’s room nights',
      value: show(today?.roomNights, count), desc: `For last 7 days: ${show(week?.roomNights, count)} room nights`,
      to: propertyAnalyticsSectionPath(propertyId, 'room-nights'),
    },
    {
      key: 'revenue', icon: IndianRupee, label: 'Today’s revenue',
      value: show(today?.revenue, inr), desc: `For last 7 days: ${show(week?.revenue, inr)}`,
      to: propertyAnalyticsSectionPath(propertyId, 'revenue'),
    },
    {
      key: 'asp', icon: Tag, label: 'Today’s average selling price',
      value: show(today?.averageSellingPrice, inr), desc: `For last 7 days: ${show(week?.averageSellingPrice, inr)}`,
      to: propertyAnalyticsSectionPath(propertyId, 'asp'),
    },
    {
      key: 'check-ins', icon: CalendarCheck, label: 'Today’s check-ins',
      value: show(today?.checkIns, count), desc: `For last 7 days: ${show(week?.checkIns, count)} check-ins`,
      to: propertyDetailsPath(propertyId, 'bookings'),
    },
    {
      key: 'visits', icon: Eye, label: 'Property visits',
      value: show(today?.visits, count), desc: `For last 7 days: ${show(week?.visits, count)} visits`,
      to: propertyAnalyticsSectionPath(propertyId, 'visits'),
    },
    {
      key: 'conversion', icon: Target, label: 'Conversion rate',
      value: show(today?.conversion, percent), desc: `For last 7 days: ${show(week?.conversion, percent)}`,
      to: propertyAnalyticsSectionPath(propertyId, 'conversion'),
    },
  ];

  return (
    <div className="po-page">
      <header className="po-page-head">
        <div>
          <h1 className="po-title">Performance overview</h1>
          <p className="po-sub">How {propertyName} is doing today. Use this to track bookings, visibility, and the competitors you compare against.</p>
        </div>
      </header>

      <section className="po-card po-comp-card" aria-labelledby="po-comp-title">
        <div className="po-card-head">
          <div>
            <h2 id="po-comp-title" className="po-card-title">Manage your competitors</h2>
            <p className="po-card-sub">Add hotels you compete with. Keep at least {MIN_COMPETITORS} selected so comparisons stay useful.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open} aria-controls="po-manage-panel" onClick={() => setOpen((value) => !value)}>
            {open ? 'Done' : competitors.length === 0 ? 'Add competitors' : 'Manage'}
          </button>
        </div>

        <div className={`po-comp-status ${needsMore ? 'is-warn' : 'is-ok'}`} role="status">
          <Users size={15} aria-hidden="true" />
          <span>
            {competitors.length === 0
              ? '0 selected - Add competitors'
              : `${competitors.length} selected${needsMore ? ` - Add ${MIN_COMPETITORS - competitors.length} more` : ' - Minimum met'}`}
          </span>
        </div>

        {!open && error && <p className="po-comp-error" role="alert"><AlertCircle size={15} aria-hidden="true" />{error}</p>}

        {open && (
          <div id="po-manage-panel" className="po-manage-panel">
            <div className="po-comp-add">
              <label className="po-comp-label" htmlFor="po-comp-name">Add a competitor</label>
              <div className="po-comp-add-row">
                <input
                  id="po-comp-name"
                  type="text"
                  value={name}
                  maxLength={120}
                  placeholder="Search or type competitor name"
                  onChange={(e) => { setName(e.target.value); if (error) setError(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCompetitor(); } }}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => addCompetitor()} disabled={busy}>
                  <Plus size={15} aria-hidden="true" />Add
                </button>
              </div>
            </div>

            {error && <p className="po-comp-error" role="alert"><AlertCircle size={15} aria-hidden="true" />{error}</p>}

            <div className="po-comp-grid">
              <div className="po-comp-section po-comp-panel">
                <div className="po-comp-section-head">
                  <h3>Your competitors</h3>
                  <span>{competitors.length} selected</span>
                </div>
                {competitors.length === 0 ? (
                  <p className="po-comp-empty">No competitors yet. Add from our suggestions or type a name.</p>
                ) : (
                  <ul className="po-comp-list">
                    {competitors.map((item) => (
                      <li key={item.id} className="po-comp-item">
                        <img className="po-comp-thumb" src="/hotel-placeholder.svg" alt="" loading="lazy" />
                        <div className="po-comp-item-main">
                          <strong>{item.name}</strong>
                          <span><MapPin size={13} aria-hidden="true" />{item.city || 'Nearby'}</span>
                        </div>
                        <button
                          type="button"
                          className="po-comp-action is-remove"
                          onClick={() => removeCompetitor(item.id)}
                          aria-label={`Remove ${item.name}`}
                          disabled={busy || !canRemove}
                        >
                          <Trash2 size={14} aria-hidden="true" />Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="po-comp-section po-comp-panel po-comp-suggestions">
                <div className="po-comp-section-head">
                  <h3>Our suggestions</h3>
                  <span>{query ? `Results for "${query}"` : 'Similar properties nearby'}</span>
                </div>
                {suggestions.length === 0 ? (
                  <p className="po-comp-empty">{query ? `No properties found for "${query}". Press Add to add it by name.` : 'No more suggestions right now.'}</p>
                ) : (
                  <ul className="po-comp-list">
                    {suggestions.map((item) => (
                      <li key={item.id} className="po-comp-item">
                        <img className="po-comp-thumb" src="/hotel-placeholder.svg" alt="" loading="lazy" />
                        <div className="po-comp-item-main">
                          <strong>{item.name}</strong>
                          <span><MapPin size={13} aria-hidden="true" />{item.city || 'Nearby'}</span>
                        </div>
                        <button type="button" className="po-comp-action is-add" onClick={() => addCompetitor(item)} disabled={busy}>
                          <Plus size={14} aria-hidden="true" />Add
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

      {metricsError && (
        <p className="po-comp-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />{metricsError}
          <button type="button" className="po-copy-btn" onClick={() => setReload((n) => n + 1)}>
            <RefreshCw size={12} aria-hidden="true" />Retry
          </button>
        </p>
      )}

      <section className="po-metrics" aria-label="Today's performance" aria-busy={loading}>
        {cards.map(({ key, icon: Icon, label, value, desc, to }) => (
          <article key={key} className="po-metric-card">
            <div className="po-metric-top">
              <span className="po-metric-icon"><Icon size={16} aria-hidden="true" /></span>
              <p className="po-metric-label">{label}</p>
            </div>
            <strong className="po-metric-value">{value}</strong>
            <p className="po-metric-desc">{desc}</p>
            <Link className="po-metric-link" to={to}>View more</Link>
          </article>
        ))}
      </section>

      <hr className="po-divider" />

      <section className="po-contact" aria-labelledby="po-contact-title">
        <h2 id="po-contact-title" className="po-contact-title">Need help? Please reach out to</h2>
        <div className="po-contact-row">
          <div className="po-contact-card po-contact-card-links">
            <p className="po-contact-name">Quick links</p>
            <div className="po-contact-links">
              <a className="po-contact-link" href="https://triponx.com" target="_blank" rel="noopener noreferrer"><ExternalLink size={12} aria-hidden="true" />Visit website</a>
              <a className="po-contact-link" href="https://triponx.com" target="_blank" rel="noopener noreferrer"><ExternalLink size={12} aria-hidden="true" />Website links</a>
              <a className="po-contact-link" href="https://triponx.com/policies" target="_blank" rel="noopener noreferrer"><ExternalLink size={12} aria-hidden="true" />Policies</a>
            </div>
          </div>

          {SUPPORT_CONTACTS.map((contact, index) => (
            <article key={contact.email} className="po-contact-card">
              <p className="po-contact-kicker">Need help?</p>
              <p className="po-contact-name">{contact.name}</p>
              <p className="po-contact-role">{contact.designation}</p>
              <p className="po-contact-line"><Phone size={12} aria-hidden="true" /><span>{contact.phone}</span></p>
              <div className="po-contact-email-row">
                <p className="po-contact-line"><Mail size={12} aria-hidden="true" /><a href={`mailto:${contact.email}`}>{contact.email}</a></p>
                <button type="button" className="po-copy-btn" onClick={() => copyText(`support-${index}`, contact.email)} aria-label={`Copy ${contact.name} email`}>
                  {copied === `support-${index}` ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                  {copied === `support-${index}` ? 'Copied' : 'Copy'}
                </button>
              </div>
            </article>
          ))}

          <article className="po-contact-card">
            <p className="po-contact-kicker">No response? Get further assistance</p>
            <p className="po-contact-name">{ESCALATION_CONTACT.name}</p>
            <p className="po-contact-role">{ESCALATION_CONTACT.designation}</p>
            <div className="po-contact-email-row">
              <p className="po-contact-line"><Mail size={12} aria-hidden="true" /><a href={`mailto:${ESCALATION_CONTACT.email}`}>{ESCALATION_CONTACT.email}</a></p>
              <button type="button" className="po-copy-btn" onClick={() => copyText('escalation', ESCALATION_CONTACT.email)} aria-label="Copy escalation email">
                {copied === 'escalation' ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                {copied === 'escalation' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </article>

          <article className="po-contact-card">
            <p className="po-contact-kicker">Hotel supply leadership</p>
            <p className="po-contact-name">Hotel supply leadership</p>
            <p className="po-contact-role">Leadership support</p>
            <div className="po-contact-email-row">
              <p className="po-contact-line"><Mail size={12} aria-hidden="true" /><a href={`mailto:${LEADERSHIP_EMAIL}`}>{LEADERSHIP_EMAIL}</a></p>
              <button type="button" className="po-copy-btn" onClick={() => copyText('leadership', LEADERSHIP_EMAIL)} aria-label="Copy hotel supply leadership email">
                {copied === 'leadership' ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                {copied === 'leadership' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
