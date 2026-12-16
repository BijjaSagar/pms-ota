import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, BedDouble, CalendarCheck, Check, Copy, ExternalLink, Eye, IndianRupee, Mail, MapPin, Phone, Plus, Tag, Target, Trash2, Users } from 'lucide-react';
import { canRemoveCompetitor, getCompetitors, MIN_COMPETITORS, saveCompetitors, suggestCompetitors } from '../../lib/data/competitors.js';
import { propertyAnalyticsSectionPath, propertyDetailsPath } from './paths.js';
import '../../styles/partner-overview.css';

const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

const SUPPORT_CONTACTS = [
  { name: 'Rahul Sharma', designation: 'Area Supply Manager', phone: '+91 98765 43210', email: 'rahul.sharma@triponx.travel' },
  { name: 'Priya Nair', designation: 'Partner Support Executive', phone: '+91 91234 56789', email: 'priya.nair@triponx.travel' },
];
const ESCALATION_CONTACT = { name: 'Ankit Verma', designation: 'Regional Supply Lead', email: 'ankit.verma@triponx.travel' };
const LEADERSHIP_EMAIL = 'hotelsupply.leadership@triponx.travel';

export function PropertyOverview({ property }) {
  const [competitors, setCompetitors] = useState(() => getCompetitors(property.id, property));
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    setCompetitors(getCompetitors(property.id, property));
    setOpen(false);
    setName('');
    setError('');
    setCopied('');
  }, [property.id, property]);

  const query = clean(name);
  const suggestions = useMemo(() => suggestCompetitors(property, competitors, query), [property, competitors, query]);
  const needsMore = competitors.length < MIN_COMPETITORS;

  const copyText = async (key, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? '' : current)), 1600);
    } catch {
      setCopied('');
    }
  };

  const persist = (next) => {
    const saved = saveCompetitors(property.id, next, property);
    setCompetitors(saved);
    return saved;
  };

  const addCompetitor = (item) => {
    const nextName = clean(item?.name || name);
    if (!nextName) {
      setError('Enter a competitor name.');
      return;
    }
    const exists = competitors.some((competitor) => competitor.name.toLowerCase() === nextName.toLowerCase());
    if (exists) {
      setError('This competitor is already in your list.');
      return;
    }
    persist([...competitors, { id: item?.id, name: nextName, location: item?.location, address: item?.address, image: item?.image, source: item?.source || 'manual' }]);
    setName('');
    setError('');
  };

  const removeCompetitor = (id) => {
    if (!canRemoveCompetitor(competitors)) {
      setError(`Keep at least ${MIN_COMPETITORS} competitors selected.`);
      return;
    }
    persist(competitors.filter((item) => item.id !== id));
    setError('');
  };

  return (
    <div className="po-page">
      <header className="po-page-head">
        <div>
          <h1 className="po-title">Performance overview</h1>
          <p className="po-sub">How {property.name} is doing today. Use this to track bookings, visibility, and the competitors you compare against.</p>
        </div>
      </header>

      <section className="po-card po-comp-card" aria-labelledby="po-comp-title">
        <div className="po-card-head">
          <div>
            <h2 id="po-comp-title" className="po-card-title">Manage your competitors</h2>
            <p className="po-card-sub">Add hotels you compete with. Keep at least {MIN_COMPETITORS} selected so comparisons stay useful.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open} aria-controls="po-manage-panel" onClick={() => setOpen((value) => !value)}>
            {open ? 'Done' : 'Manage'}
          </button>
        </div>

        <div className={`po-comp-status ${needsMore ? 'is-warn' : 'is-ok'}`} role="status">
          <Users size={15} aria-hidden="true" />
          <span>{competitors.length} selected{needsMore ? ` - Add ${MIN_COMPETITORS - competitors.length} more` : ' - Minimum met'}</span>
        </div>

        {open && (
          <div id="po-manage-panel" className="po-manage-panel">
            <div className="po-comp-add">
              <label className="po-comp-label" htmlFor="po-comp-name">Add a competitor</label>
              <div className="po-comp-add-row">
                <input
                  id="po-comp-name"
                  type="text"
                  value={name}
                  maxLength={80}
                  placeholder="Search or type competitor name"
                  onChange={(e) => { setName(e.target.value); if (error) setError(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCompetitor(); } }}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => addCompetitor()}>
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
                <ul className="po-comp-list">
                  {competitors.map((item) => (
                    <li key={item.id} className="po-comp-item">
                      <img className="po-comp-thumb" src={item.image || '/hotel-placeholder.svg'} alt="" loading="lazy" />
                      <div className="po-comp-item-main">
                        <strong>{item.name}</strong>
                        <span><MapPin size={13} aria-hidden="true" />{item.address || item.location || 'Nearby'}</span>
                      </div>
                      <button
                        type="button"
                        className="po-comp-action is-remove"
                        onClick={() => removeCompetitor(item.id)}
                        aria-label={`Remove ${item.name}`}
                        disabled={!canRemoveCompetitor(competitors)}
                      >
                        <Trash2 size={14} aria-hidden="true" />Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="po-comp-section po-comp-panel po-comp-suggestions">
                <div className="po-comp-section-head">
                  <h3>Our suggestions</h3>
                  <span>{query ? `Results for "${query}"` : 'Similar properties nearby'}</span>
                </div>
                {suggestions.length === 0 ? (
                  <p className="po-comp-empty">{query ? `No properties found for "${query}".` : 'No more suggestions right now.'}</p>
                ) : (
                  <ul className="po-comp-list">
                    {suggestions.map((item) => (
                      <li key={item.id} className="po-comp-item">
                        <img className="po-comp-thumb" src={item.image || '/hotel-placeholder.svg'} alt="" loading="lazy" />
                        <div className="po-comp-item-main">
                          <strong>{item.name}</strong>
                          <span><MapPin size={13} aria-hidden="true" />{item.address || item.location || 'Nearby'}</span>
                        </div>
                        <button type="button" className="po-comp-action is-add" onClick={() => addCompetitor(item)}>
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

      <section className="po-metrics" aria-label="Today's performance">
        <article className="po-metric-card">
          <div className="po-metric-top">
            <span className="po-metric-icon"><BedDouble size={16} aria-hidden="true" /></span>
            <p className="po-metric-label">Today&apos;s room nights</p>
          </div>
          <strong className="po-metric-value">12</strong>
          <p className="po-metric-desc">For last 7 days: 17 room nights</p>
          <Link className="po-metric-link" to={propertyAnalyticsSectionPath(property.id, 'room-nights')}>View more</Link>
        </article>

        <article className="po-metric-card">
          <div className="po-metric-top">
            <span className="po-metric-icon"><IndianRupee size={16} aria-hidden="true" /></span>
            <p className="po-metric-label">Today&apos;s revenue</p>
          </div>
          <strong className="po-metric-value">₹24,500</strong>
          <p className="po-metric-desc">For last 7 days: ₹1,72,000</p>
          <Link className="po-metric-link" to={propertyAnalyticsSectionPath(property.id, 'revenue')}>View more</Link>
        </article>

        <article className="po-metric-card">
          <div className="po-metric-top">
            <span className="po-metric-icon"><Tag size={16} aria-hidden="true" /></span>
            <p className="po-metric-label">Today&apos;s average selling price</p>
          </div>
          <strong className="po-metric-value">₹3,950</strong>
          <p className="po-metric-desc">For last 7 days: ₹3,880</p>
          <Link className="po-metric-link" to={propertyAnalyticsSectionPath(property.id, 'asp')}>View more</Link>
        </article>

        <article className="po-metric-card">
          <div className="po-metric-top">
            <span className="po-metric-icon" aria-hidden="true"><CalendarCheck size={16} /></span>
            <p className="po-metric-label">Today&apos;s check-ins</p>
          </div>
          <strong className="po-metric-value">2</strong>
          <p className="po-metric-desc">For last 7 days: 28 check-ins</p>
          <Link className="po-metric-link" to={propertyDetailsPath(property.id, 'bookings')}>View more</Link>
        </article>

        <article className="po-metric-card">
          <div className="po-metric-top">
            <span className="po-metric-icon"><Eye size={16} aria-hidden="true" /></span>
            <p className="po-metric-label">Property visits</p>
          </div>
          <strong className="po-metric-value">48</strong>
          <p className="po-metric-desc">For last 7 days: 312 visits</p>
          <Link className="po-metric-link" to={propertyAnalyticsSectionPath(property.id, 'visits')}>View more</Link>
        </article>

        <article className="po-metric-card">
          <div className="po-metric-top">
            <span className="po-metric-icon"><Target size={16} aria-hidden="true" /></span>
            <p className="po-metric-label">Conversion rate</p>
          </div>
          <strong className="po-metric-value">4.2%</strong>
          <p className="po-metric-desc">For last 7 days: 3.8%</p>
          <Link className="po-metric-link" to={propertyAnalyticsSectionPath(property.id, 'conversion')}>View more</Link>
        </article>
      </section>

      <hr className="po-divider" />

      <section className="po-contact" aria-labelledby="po-contact-title">
        <h2 id="po-contact-title" className="po-contact-title">Need help?? Please reach out to</h2>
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
              <p className="po-contact-kicker">Need help??</p>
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
            <p className="po-contact-kicker">No response?? Get further assistance</p>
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
