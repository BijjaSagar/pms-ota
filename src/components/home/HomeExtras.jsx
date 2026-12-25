// Home page sections added on 2026-12-25: Stay types, Deals this week, Trip ideas and the
// partner + member band. Everything is built from the home page's one popular search (cards + facets),
// so every count and link is real, and each card opens the hotel list with the matching filter.
import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgePercent, Briefcase, Building, Car, Coffee, Hotel, House, Laptop, Star,
  Tent, TreePalm, Wallet,
} from 'lucide-react';
import { Photo } from '../Layout.jsx';
import { formatINR } from '../../data.js';
import { hotelDetailsUrl, hotelListingUrl } from '../../lib/utils/hotelUrls.js';
import { priceOf } from '../../lib/utils/cardPrice.js';

/** The hotel list with only these filters (no destination, the dates already chosen stay in context). */
const listUrl = (filters) => hotelListingUrl({}, { filters });

const plus = (n, partial) => `${n}${partial ? '+' : ''} ${n === 1 && !partial ? 'stay' : 'stays'}`;

// Codes are the property_types codes the listing filter uses.
const STAY_TYPES = [
  { code: 'hotel', label: 'Hotels', note: 'Front desk, daily housekeeping', Icon: Hotel, tone: 'sage' },
  { code: 'resort', label: 'Resorts', note: 'Pools, dining and space to unwind', Icon: TreePalm, tone: 'leaf' },
  { code: 'villa', label: 'Villas', note: 'A whole home for your group', Icon: House, tone: 'sand' },
  { code: 'homestay', label: 'Homestays', note: 'Hosted by local families', Icon: Coffee, tone: 'mist' },
  { code: 'serviced', label: 'Serviced apartments', note: 'Kitchens for longer stays', Icon: Building, tone: 'lilac' },
  { code: 'camp', label: 'Camps & glamping', note: 'Tents with a proper bed', Icon: Tent, tone: 'leaf' },
];

export function StayTypesSection({ facets, cards, ready }) {
  const counts = new Map((facets?.types ?? []).map((t) => [t.value, t.count]));
  // Without facets (older API), count the cards on hand.
  if (!facets) cards.forEach((h) => { const k = String(h.propertyType ?? '').toLowerCase(); counts.set(k, (counts.get(k) ?? 0) + 1); });
  return (
    <section className="screen" id="stay-types" data-section="stay-types" data-section-name="Stay types">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow eyebrow-sage">Stay types</p>
            <h2 className="h2">However you like to stay</h2>
            <p className="section-sub">Pick a kind of place first; the dates you chose come with you.</p>
          </div>
        </div>
        <div className="hx-types">
          {STAY_TYPES.map(({ code, label, note, Icon, tone }) => {
            const count = counts.get(code) ?? 0;
            const body = (
              <>
                <span className={`hx-type-icon tone-${tone}`}><Icon size={22} aria-hidden="true" /></span>
                <span className="hx-type-text">
                  <span className="hx-type-name">{label}</span>
                  <span className="muted-xs">{note}</span>
                </span>
                <span className={`hx-type-count ${count ? '' : 'is-soon'}`}>
                  {!ready ? '…' : count ? plus(count, false) : 'Coming soon'}
                </span>
              </>
            );
            return count > 0 ? (
              <Link key={code} to={listUrl({ propertyTypes: [code] })} className="hx-type"
                data-track-action="OPEN_STAY_TYPE" data-track-module="HOME" data-track-label={label}>
                {body}
                <ArrowRight size={16} className="hx-type-go" aria-hidden="true" />
              </Link>
            ) : (
              <div key={code} className="hx-type is-empty" aria-disabled="true">{body}</div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Next to the only destination card: that city's stays, so the row is useful instead of one huge photo. */
export function DestinationSpotlight({ city, to, stays }) {
  const list = stays.slice(0, 3);
  return (
    <div className="card hx-spot">
      <div className="hx-spot-head">
        <p className="eyebrow eyebrow-sage">Stays in {city}</p>
        <p className="hx-spot-title">{stays.length} {stays.length === 1 ? 'place' : 'places'} to choose from</p>
      </div>
      <ul className="hx-spot-list">
        {list.map((h) => {
          const { perNight } = priceOf(h);
          return (
            <li key={h.id}>
              <Link to={hotelDetailsUrl(h)} className="hx-spot-row" data-track-action="VIEW_HOTEL" data-track-module="HOME"
                data-track-label={h.name} data-track-record-type="PROPERTY" data-track-record-id={h.id}>
                <Photo src={h.image ?? h.images?.[0]} label={h.name} className="hx-spot-thumb" sizes="72px" />
                <span className="hx-spot-text">
                  <span className="hx-spot-name">{h.name}</span>
                  <span className="muted-xs">{[h.propertyType, h.stars ? `${h.stars}★` : null].filter(Boolean).join(' · ')}</span>
                </span>
                {perNight != null ? <span className="hx-spot-price"><span className="muted-xs">from</span><strong>{formatINR(perNight)}</strong></span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link to={to} className="btn btn-primary btn-sm hx-spot-cta" data-track-action="OPEN_DESTINATION" data-track-module="HOME" data-track-label={city}>
        See all stays in {city} <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
  );
}

const DEAL_COUNT = 4;

export function DealsSection({ cards, ready }) {
  const priced = cards.filter((h) => !h.soldOut && priceOf(h).perNight != null);
  const discounted = priced.filter((h) => priceOf(h).offerPercent > 0)
    .sort((a, b) => priceOf(b).offerPercent - priceOf(a).offerPercent);
  // No price drops this week: show the best prices instead, and say so.
  const hasDeals = discounted.length > 0;
  const list = (hasDeals ? discounted : [...priced].sort((a, b) => priceOf(a).perNight - priceOf(b).perNight)).slice(0, DEAL_COUNT);
  if (ready && list.length === 0) return null;
  return (
    <section className="screen" id="deals" data-section="deals" data-section-name="Deals this week">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow eyebrow-sage">{hasDeals ? 'Deals this week' : 'Best prices right now'}</p>
            <h2 className="h2">{hasDeals ? 'Price drops worth a trip' : 'Great stays, gentle prices'}</h2>
            <p className="section-sub">
              {hasDeals
                ? 'Stays with a lower nightly rate than usual. The discount is already in the price.'
                : 'No price drops this week, so here are the lowest nightly rates on TriponX today.'}
            </p>
          </div>
          <Link to={hasDeals ? listUrl({ deals: true }) : hotelListingUrl({}, { sort: 'price-asc' })} className="link-strong"
            data-track-action={hasDeals ? 'VIEW_ALL_DEALS' : 'VIEW_LOWEST_PRICES'} data-track-module="HOME">
            {hasDeals ? 'See all deals →' : 'See stays by price →'}
          </Link>
        </div>
        {!ready ? <p className="section-sub" role="status">Loading prices…</p> : null}
        <div className={`hx-deals ${list.length === 1 ? 'is-single' : ''}`} style={{ '--n': Math.max(1, list.length) }}>
          {list.map((h) => {
            const { perNight, original, offerPercent } = priceOf(h);
            const city = h.location?.city;
            return (
              <Link key={h.id} to={hotelDetailsUrl(h)} className="hx-deal"
                data-track-action="VIEW_HOTEL" data-track-module="HOME" data-track-label={h.name}
                data-track-record-type="PROPERTY" data-track-record-id={h.id}>
                <Photo src={h.image ?? h.images?.[0]} label={h.name} className="hx-deal-photo" sizes="(max-width: 720px) 80vw, 300px">
                  {offerPercent > 0
                    ? <span className="hx-deal-badge"><BadgePercent size={13} aria-hidden="true" />{offerPercent}% off</span>
                    : null}
                </Photo>
                <span className="hx-deal-body">
                  <span className="hx-deal-name">{h.name}</span>
                  <span className="muted-xs">{[city, h.propertyType].filter(Boolean).join(' · ')}</span>
                  <span className="hx-deal-price">
                    {original ? <s className="muted-xs">{formatINR(original)}</s> : null}
                    <strong>{formatINR(perNight)}</strong>
                    <span className="muted-xs">/ night</span>
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const BUDGET_MAX = 1000;

/** Themes that open a filtered search. Only ideas with at least one matching stay are shown. */
function tripIdeas(facets, cards, partial) {
  const amenity = new Map((facets?.amenities ?? []).map((a) => [a.value, a.count]));
  const budget = cards.filter((h) => { const p = priceOf(h).perNight; return p != null && p <= BUDGET_MAX; }).length;
  const topRated = cards.filter((h) => h.reviewCount > 0 && h.rating >= 4).length;
  return [
    { key: 'workation', title: 'Workation', text: 'Fast Wi-Fi and a proper desk, so a work week feels like a trip.', Icon: Laptop, tone: 'mist',
      count: amenity.get('work-desk') ?? 0, filters: { amenities: ['work-desk'] } },
    { key: 'road-trip', title: 'Road trip stops', text: 'Parking on site: arrive late, unload, sleep well, drive on.', Icon: Car, tone: 'sand',
      count: amenity.get('parking') ?? 0, filters: { amenities: ['parking'] } },
    { key: 'breakfast', title: 'Breakfast included', text: 'Wake up to a meal already in the price.', Icon: Coffee, tone: 'leaf',
      count: amenity.get('breakfast') ?? 0, filters: { amenities: ['breakfast'] } },
    { key: 'budget', title: `Under ${formatINR(BUDGET_MAX)} a night`, text: 'Clean, comfortable rooms for weekend getaways on a budget.', Icon: Wallet, tone: 'sage',
      count: budget, partial, filters: { maxPrice: BUDGET_MAX } },
    { key: 'top-rated', title: 'Loved by guests', text: 'Rated 4 and above by guests who stayed.', Icon: Star, tone: 'lilac',
      count: topRated, partial, filters: { minRating: 4 } },
    { key: 'business', title: 'Business stays', text: 'A business centre and help at the front desk.', Icon: Briefcase, tone: 'mist',
      count: amenity.get('business-center') ?? 0, filters: { amenities: ['business-center'] } },
  ].filter((idea) => idea.count > 0);
}

export function TripIdeasSection({ facets, cards, partial, ready }) {
  const ideas = tripIdeas(facets, cards, partial);
  if (!ready || ideas.length === 0) return null;
  return (
    <section className="screen" id="trip-ideas" data-section="trip-ideas" data-section-name="Trip ideas">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow eyebrow-sage">Trip ideas</p>
            <h2 className="h2">Start with the kind of trip</h2>
            <p className="section-sub">Each idea opens the stays that fit it.</p>
          </div>
        </div>
        <div className="hx-ideas">
          {ideas.map(({ key, title, text, Icon, tone, count, partial: more, filters }) => (
            <Link key={key} to={listUrl(filters)} className={`hx-idea tone-${tone}`}
              data-track-action="OPEN_TRIP_IDEA" data-track-module="HOME" data-track-label={title}>
              <span className="hx-idea-icon"><Icon size={20} aria-hidden="true" /></span>
              <span className="hx-idea-title">{title}</span>
              <span className="hx-idea-text">{text}</span>
              <span className="hx-idea-foot">{plus(count, more)}<ArrowRight size={15} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Property owners -> Partner Hub. */
export function PartnerMemberSection() {
  return (
    <section className="screen" id="partners" data-section="partner-member" data-section-name="List your property">
      <div className="container hx-bands">
        <div className="member-band hx-partner">
          <div className="member-copy">
            <p className="eyebrow eyebrow-light">For property owners</p>
            <h2 className="hx-band-title">Own a hotel, villa or homestay?</h2>
            <p className="hx-band-text">List it on TriponX for free. You set the rooms, rates and rules; we bring guests who are ready to book.</p>
            <ul className="hx-band-points">
              <li>No sign-up fee</li>
              <li>Commission only on completed stays</li>
              <li>Weekly payouts</li>
            </ul>
          </div>
          <Link to="/list-property" target="_blank" rel="noopener" className="btn btn-ghost-light hx-band-btn"
            data-track-action="OPEN_PARTNER_HUB" data-track-module="HOME" data-track-label="List your property">
            List your property <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

      </div>
    </section>
  );
}
