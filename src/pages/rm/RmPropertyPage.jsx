// RM04 Property (view) (/rm/properties/:id): content and sales data of an assigned property, read only.
// Tabs: Content (all fields, PAN / GSTIN / account as last 4, no documents), Calendar (price, rooms,
// stop-sell for 30 days; 365 can be chosen), Bookings (numbers and amounts, no guest names or contacts),
// Content score (what is missing, with points). Assisted editing (RmPropertyEdit.jsx): Edit buttons for the sections the
// partner allowed, until the permission ends.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, KeyRound } from 'lucide-react';
import {
  dateTime, day, getRmCalendar, getRmProperty, inr, num, PROPERTY_STATUS, SECTION_LABEL, todayIst,
} from '../../lib/api/rmConsole.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { rmTestDeleteApi } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import RmEditPanel, { useServerNow } from './RmPropertyEdit.jsx';
import { Empty, ErrorState, Loading, PageHead, Pill, RmImage, Stat, useRmData } from './rmUi.jsx';

const TABS = [
  ['content', 'Content'],
  ['calendar', 'Calendar'],
  ['bookings', 'Bookings'],
  ['score', 'Content score'],
];

function FieldValue({ field }) {
  if (field.kind === 'image' && field.url) return <RmImage url={field.url} alt={field.label} />;
  if (field.kind === 'document') return <span>{field.value}{field.docType ? <small className="rm-muted-text"> · file not shown to managers</small> : null}</span>;
  if (Array.isArray(field.value)) {
    return field.value.length ? <ul className="rm-value-list">{field.value.map((v, i) => <li key={i}>{v}</li>)}</ul> : <span className="rm-muted-text">None</span>;
  }
  return <span>{field.value}</span>;
}

function ContentTab({ sections }) {
  const [open, setOpen] = useState(sections[0]?.id);
  return (
    <div className="rm-sections">
      <nav className="rm-section-nav" aria-label="Sections">
        {sections.map((s) => (
          <button key={s.id} type="button" className={open === s.id ? 'is-on' : ''} onClick={() => setOpen(s.id)}>
            {s.label} <small>{s.fields.length}</small>
          </button>
        ))}
      </nav>
      {sections.filter((s) => s.id === open).map((s) => {
        const photos = s.fields.filter((f) => f.kind === 'image' && f.url);
        const rest = s.fields.filter((f) => !(f.kind === 'image' && f.url));
        let group = null;
        return (
          <div key={s.id} className="rm-section-body">
            {photos.length > 0 && (
              <div className="rm-photo-grid">
                {photos.map((f) => <figure key={f.key}><RmImage url={f.url} alt={f.label} /><figcaption>{f.label}</figcaption></figure>)}
              </div>
            )}
            <dl className="rm-fields">
              {rest.map((f) => {
                const head = f.group && f.group !== group ? ((group = f.group), <dt key={`g-${f.key}`} className="rm-fields-group">{f.group}</dt>) : null;
                return [
                  head,
                  <div key={f.key} className="rm-fields-row">
                    <dt>{f.label}</dt>
                    <dd><FieldValue field={f} /></dd>
                  </div>,
                ];
              })}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

function CalendarTab({ propertyId }) {
  const [days, setDays] = useState(30);
  const [from, setFrom] = useState(todayIst());
  const { data, error, loading, reload } = useRmData(
    (signal) => getRmCalendar(propertyId, { days, from }, { signal }),
    [propertyId, days, from],
  );
  const shift = (n) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    const next = d.toISOString().slice(0, 10);
    setFrom(next < todayIst() ? todayIst() : next);
  };
  return (
    <div>
      <div className="rm-card-head is-wrap">
        <div className="rm-seg" role="group" aria-label="Days">
          <button type="button" className={days === 30 ? 'is-on' : ''} onClick={() => setDays(30)}>30 days</button>
          <button type="button" className={days === 365 ? 'is-on' : ''} onClick={() => setDays(365)}>365 days</button>
        </div>
        <div className="rm-inline-filters">
          <button type="button" className="rm-icon-btn" onClick={() => shift(-days)} disabled={from <= todayIst()} aria-label="Earlier"><ChevronLeft size={16} /></button>
          <span className="rm-muted-text">{data ? `${day(data.from)} – ${day(data.to)}` : ''}</span>
          <button type="button" className="rm-icon-btn" onClick={() => shift(days)} aria-label="Later"><ChevronRight size={16} /></button>
        </div>
      </div>
      {!data && loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (data.rooms.length === 0 ? <Empty title="No rooms yet" /> : (
        <div className="rm-cal-wrap">
          <table className="rm-cal">
            <thead>
              <tr>
                <th className="rm-cal-sticky">Room · plan</th>
                {data.dates.map((d) => (
                  <th key={d.date} className={d.weekend ? 'is-weekend' : ''}>
                    <span>{new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                    {new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rooms.map((room) => [
                <tr key={`${room.id}-rooms`} className="rm-cal-rooms">
                  <th className="rm-cal-sticky">{room.name}<small>Rooms to sell</small></th>
                  {room.inventory.map((n) => (
                    <td key={n.date} className={n.stopSell ? 'is-stop' : n.available === 0 ? 'is-empty' : ''} title={n.stopSell ? 'Stop-sell' : `${n.rooms} to sell, ${n.sold} sold`}>
                      {n.stopSell ? <Ban size={12} aria-label="Stop-sell" /> : n.available}
                    </td>
                  ))}
                </tr>,
                ...room.plans.map((plan) => (
                  <tr key={`${room.id}-${plan.id}`}>
                    <th className="rm-cal-sticky is-plan">{plan.name}</th>
                    {plan.rates.map((r) => <td key={r.date}>{r.rate ? Math.round(r.rate).toLocaleString('en-IN') : '—'}</td>)}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      ))}
      <p className="rm-muted rm-top-gap">Numbers: rooms still to sell · prices in ₹ for the website · <Ban size={11} aria-hidden="true" /> stop-sell.</p>
    </div>
  );
}

function BookingsTab({ bookings, facts }) {
  const [range, setRange] = useState('d30');
  const b = bookings[range];
  return (
    <div>
      <div className="rm-seg" role="group" aria-label="Period">
        {[['d30', '30 days'], ['d90', '90 days'], ['d365', '365 days']].map(([id, label]) => (
          <button key={id} type="button" className={range === id ? 'is-on' : ''} onClick={() => setRange(id)}>{label}</button>
        ))}
      </div>
      <div className="rm-stats rm-top-gap">
        <Stat label="Bookings" value={num(b.bookings)} />
        <Stat label="Revenue" value={inr(b.revenue)} />
        <Stat label="Room nights" value={num(b.roomNights)} />
        <Stat label="Average booking" value={inr(b.averageValue)} />
        <Stat label="Cancelled" value={num(b.cancelled)} tone={b.cancelled ? 'warn' : undefined} />
        <Stat label="No-shows" value={num(b.noShow)} />
      </div>
      {facts && (
        <dl className="rm-kv rm-top-gap">
          <div><dt>Review score</dt><dd>{facts.reviewAvg === null ? 'No reviews yet' : `${facts.reviewAvg} / 5 (${facts.reviewCount} reviews)`}</dd></div>
          <div><dt>Average price next 30 nights</dt><dd>{inr(facts.priceNext30)}</dd></div>
          <div><dt>Competitors' average</dt><dd>{facts.comparisonNext30 === null ? 'No competitors tracked' : inr(facts.comparisonNext30)}</dd></div>
        </dl>
      )}
      <p className="rm-muted rm-top-gap">Numbers and amounts only. Guest names and contacts are never shown to managers.</p>
    </div>
  );
}

function ScoreTab({ score }) {
  return (
    <div>
      <div className="rm-score-head">
        <div className={`rm-score-ring ${score.total < 70 ? 'is-low' : ''}`} style={{ '--p': score.total }}>
          <strong>{Math.round(score.total)}</strong><span>of 100</span>
        </div>
        <div>
          <strong className="rm-score-level">{score.level}</strong>
          <p className="rm-muted-text">
            {score.comparison.average !== null
              ? `Live properties in ${score.comparison.city} average ${Math.round(score.comparison.average)}.`
              : 'Not enough live properties in the city to compare yet.'}
          </p>
        </div>
      </div>
      <div className="rm-score-areas">
        {score.areas.map((area) => (
          <section key={area.id} className="rm-score-area">
            <header><strong>{area.label}</strong><span>{Math.round(area.earned * 10) / 10} / {area.maximum}</span></header>
            <ul>
              {area.checks.map((check) => (
                <li key={check.id} className={check.earned >= check.points ? 'is-done' : ''}>
                  {check.earned >= check.points ? <CheckCircle2 size={13} aria-hidden="true" /> : <CircleDashed size={13} aria-hidden="true" />}
                  <span>{check.label}</span>
                  <small>{Math.round(check.earned * 10) / 10} / {check.points}</small>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function RmPropertyPage() {
  const { propertyId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState('content');
  const { data, error, loading, reload } = useRmData((signal) => getRmProperty(propertyId, { signal }), [propertyId]);
  // Only permissions this manager asked for: after a hotel moves to a new RM the
  // previous RM's permission must not show here (the server gives it no access either).
  const allowed = (data?.permissions ?? []).filter((p) => p.mine && p.status === 'GRANTED' && p.validUntil);
  const ends = allowed.map((p) => p.validUntil).sort();
  // Re-renders the moment the next permission ends, so the banner goes away with it.
  const now = useServerNow(undefined, ends.find((t) => Date.parse(t) > Date.now()));
  const granted = allowed.filter((p) => Date.parse(p.validUntil) > now);

  return (
    <RmShell title="Property">
      {data && (
        <div className="rm-back-row">
          <Link to={`/rm/partners/${data.property.partnerId}`} className="rm-back"><ArrowLeft size={14} aria-hidden="true" /> Partner</Link>
          <TestDeleteButton
            api={rmTestDeleteApi}
            path={`properties/${propertyId}`}
            property={propertyId}
            what="this hotel"
            label="Delete hotel"
            small={false}
            onDeleted={() => navigate(`/rm/partners/${data.property.partnerId}`)}
          />
        </div>
      )}
      {!data && loading && <Loading />}
      {error && !data && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      {data && (
        <>
          <PageHead eyebrow="RM04 · Property (view)" title={data.property.name} actions={<Pill status={data.property.status}>{PROPERTY_STATUS[data.property.status]}</Pill>}>
            {[data.property.type, data.property.starRating ? `${data.property.starRating}★` : null, [data.property.city, data.property.state].filter(Boolean).join(', '), data.property.reference].filter(Boolean).join(' · ')}
          </PageHead>

          {granted.length > 0 && (
            <div className="rm-banner is-info">
              <KeyRound size={15} aria-hidden="true" />
              <span>
                The partner allowed edits of {granted.map((g) => `${g.sections.map((s) => SECTION_LABEL[s] ?? s).join(', ')} until ${dateTime(g.validUntil)}`).join('; ')}.
              </span>
            </div>
          )}

          <RmEditPanel propertyId={propertyId} onSaved={reload} />

          <div className="rm-tabs" role="tablist">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          <section className="rm-card">
            {tab === 'content' && <ContentTab sections={data.sections} />}
            {tab === 'calendar' && <CalendarTab propertyId={propertyId} />}
            {tab === 'bookings' && <BookingsTab bookings={data.bookings} facts={data.facts} />}
            {tab === 'score' && <ScoreTab score={data.score} />}
          </section>
        </>
      )}
    </RmShell>
  );
}
