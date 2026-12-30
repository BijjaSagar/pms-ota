import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { hotelDetailsUrl, hotelListingUrl } from '../lib/utils/hotelUrls.js';
import { Header, Footer, Photo } from '../components/Layout.jsx';
import HeroSlider from '../components/HeroSlider.jsx';
import {
  PinIcon, CalendarIcon, UsersIcon, SearchIcon, PriceIcon,
  CalendarCheckIcon, StarIcon, ChevronLeft, ChevronRight,
} from '../components/Icons.jsx';
import {
  Check as CheckLg, Copy, Heart, Quote, ShieldCheck, Sparkles, Star,
  ChevronDown, Users,
} from 'lucide-react';
import { Counter, formatNumericDate, suggestionAsHotel, trackDateChange, trackDestinationPick } from '../components/hotels/SearchBar.jsx';
import { DestinationCombobox } from '../components/hotels/DestinationCombobox.jsx';
import { searchHotels } from '../lib/api/catalogue.js';
import { getHotelReviews } from '../lib/api/reviews.js';
import { useSectionViewTracking } from '../hooks/useSectionViewTracking.js';
import { collectionsFrom, featuredFrom, formatINR, topReviewsFrom } from '../data.js';
import { useCatalogue } from '../lib/context/useCatalogue.js';
import { fetchCheckoutCoupons } from '../lib/api/checkoutReview.js';
import { useBooking } from '../lib/context/useBooking.js';
import { useWishlist } from '../lib/context/useWishlist.js';
import { addDays, parseISODate, toISODate, todayISO } from '../lib/utils/date.js';
import { trackEvent, trackSearch } from '../lib/analytics/monitoringTracker.js';
import { photoProps } from '../lib/utils/photoSrc.js';
import { DealsSection, DestinationSpotlight, PartnerMemberSection, StayTypesSection, TripIdeasSection } from '../components/home/HomeExtras.jsx';
import '../styles/home-extra.css';

const TABS = ['Hotels', 'Villas & homes', 'Long stays'];
const FEATURED_COUNT = 12;
const HOME_SEARCH_SIZE = 40;

/**
 * The home page's stays: one popular search (cards), plus the written reviews of up to three
 * well-reviewed stays for "Guest stories". -> { cards, total, facets, ready, reviewed: [{ name, slug, reviews }] }
 */
function useHomeStays(store) {
  const [state, setState] = useState({ cards: [], total: 0, facets: null, ready: false, reviewed: [] });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    searchHotels({ sort: 'popularity', limit: HOME_SEARCH_SIZE }, { signal })
      .then(async (data) => {
        store.rememberCards(data.items);
        setState((s) => ({ ...s, cards: data.items, total: data.total ?? data.items.length, facets: data.facets ?? null, ready: true }));
        const withReviews = [...data.items].filter((h) => h.reviewCount > 0)
          .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount).slice(0, 3);
        const found = await Promise.all(withReviews.map((h) => getHotelReviews(h.slug, { signal })
          .then((r) => ({ name: h.name, slug: h.slug, hotelCode: h.hotelCode, reviews: r?.reviews ?? [] }))
          .catch(() => null)));
        if (!signal.aborted) setState((s) => ({ ...s, reviewed: found.filter(Boolean) }));
      })
      .catch(() => { if (!signal.aborted) setState((s) => ({ ...s, ready: true })); });
    return () => controller.abort();
  }, [store]);
  return state;
}

// Content (copy + data) from pms-ota HomePage; layout is TriponX's own.
// Only claims the product actually backs (no made-up stats, guarantees or concierge desk).
const REASONS = [
  { icon: Sparkles, title: 'Real listings only', description: 'Every stay you see is a property listed and approved on TriponX: no placeholder hotels.' },
  { icon: ShieldCheck, title: 'Prices checked by the server', description: 'The total is worked out again when you book, so the price you confirm is the price of the room that night.' },
  { icon: Users, title: 'Reviews from real stays', description: 'Only guests who completed a stay booked on TriponX can leave a review.' },
];
const FAQS = [
  { question: 'Can I cancel or change my booking?', answer: 'Each room shows its cancellation policy before you book. You can cancel an eligible booking from My trips.' },
  { question: 'When will I be charged?', answer: 'Online card payment is not live yet: a booking you choose to pay now stays pending until payment is confirmed, and no card is charged. Stays that offer pay at hotel are paid at the property.' },
  { question: 'Are rates per room or per person?', answer: 'All rates are per room, per night, based on the occupancy shown for each room type. Taxes are shown clearly in your booking summary before you pay.' },
  { question: 'Can the property help with special occasions?', answer: 'Tell the property about birthdays, proposals or dietary needs in the special requests at checkout; they are sent with your booking.' },
];

const offerText = (c) => (c.type === 'percent'
  ? `${c.value}% off selected stays${c.maxDiscount ? ` up to ${formatINR(c.maxDiscount)}` : ''}`
  : `${formatINR(c.value)} off${c.minSpend ? ` stays over ${formatINR(c.minSpend)}` : ' your stay'}`);

// The live coupons — the same list the review page offers — so the home page never shows a code checkout won't take.
function useLiveCoupons() {
  const [state, setState] = useState({ items: [], ready: false });
  useEffect(() => {
    const controller = new AbortController();
    fetchCheckoutCoupons(0, { signal: controller.signal })
      .then((rows) => setState({
        ready: true,
        items: (Array.isArray(rows) ? rows : [])
          .filter((c) => c?.code && Number(c.discountValue) > 0)
          .map((c) => ({
            code: c.code,
            label: c.title || c.description || c.code,
            type: c.discountType === 'FLAT' ? 'flat' : 'percent',
            value: Number(c.discountValue),
            maxDiscount: c.maxDiscount ?? undefined,
            minSpend: c.minSpend ?? undefined,
          })),
      }))
      .catch(() => { if (!controller.signal.aborted) setState({ items: [], ready: true }); });
    return () => controller.abort();
  }, []);
  return state;
}

export default function Home() {
  const navigate = useNavigate();
  const { items: coupons, ready: couponsReady } = useLiveCoupons();
  const { search, updateSearch } = useBooking();
  const { isSaved, toggleWishlist } = useWishlist();
  // Everything below comes from one popular search (approved partner properties), not the whole catalogue.
  const { store } = useCatalogue();
  const { cards, total: cardsTotal, facets, ready: catalogueReady, reviewed } = useHomeStays(store);
  const featured = useMemo(() => featuredFrom(cards).slice(0, FEATURED_COUNT), [cards]);
  const collections = useMemo(() => collectionsFrom(cards, { partial: cardsTotal > cards.length }), [cards, cardsTotal]);
  const testimonials = useMemo(() => topReviewsFrom(reviewed), [reviewed]);
  const [tab, setTab] = useState(0);
  const [where, setWhere] = useState(search.destination ?? '');
  const [checkIn, setCheckIn] = useState(search.checkIn);
  const [checkOut, setCheckOut] = useState(search.checkOut);
  const [guests, setGuests] = useState(search.adults || 2);
  const [rooms, setRooms] = useState(search.rooms || 1);
  const [kids, setKids] = useState(search.kids || 0);
  const [childAges, setChildAges] = useState(() => Array.from({ length: search.kids || 0 }, () => 5));
  const [guestOpen, setGuestOpen] = useState(false);
  const guestRef = useRef(null);
  const [copied, setCopied] = useState('');
  const [story, setStory] = useState(0);
  const [faq, setFaq] = useState(0);
  const rail = useRail();
  // The cards arrive after the first paint: measure again so the arrows know whether they can move.
  const railUpdate = rail.update;
  useEffect(() => { railUpdate(); }, [featured, railUpdate]);
  const destFocusLogged = useRef(false);

  // Which home sections the visitor actually saw (once each per page view).
  useSectionViewTracking(null, { moduleName: 'HOME', deps: [testimonials.length > 0] });

  // Home layout (styles/home-extra.css): wider page, sections sized to their content, no scroll snapping.
  useEffect(() => {
    document.documentElement.classList.add('home-flow');
    return () => document.documentElement.classList.remove('home-flow');
  }, []);

  // Close the guests popover on outside click / Escape (same as the hotels SearchBar).
  useEffect(() => {
    if (!guestOpen) return undefined;
    const onDown = (e) => { if (guestRef.current && !guestRef.current.contains(e.target)) setGuestOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setGuestOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [guestOpen]);

  const updateKids = (next) => {
    const n = Math.min(6, next);
    setKids(n);
    setChildAges((c) => Array.from({ length: n }, (_, i) => c[i] ?? 5));
  };

  const totalGuests = guests + kids;
  const guestsLabel = `${rooms} ${rooms === 1 ? 'Room' : 'Rooms'}, ${totalGuests} ${totalGuests === 1 ? 'Guest' : 'Guests'}`;

  // Keep check-out after check-in, like the pms-ota search bar.
  const onCheckIn = (value) => {
    setCheckIn(value);
    if (value && (!checkOut || checkOut <= value)) setCheckOut(toISODate(addDays(parseISODate(value), 1)));
  };

  // Same flow as pms-ota HomePage: save the search in the booking context, then open the hotel list.
  const onSearch = (e) => {
    e.preventDefault();
    const destination = where.trim();
    setGuestOpen(false);
    trackSearch({ moduleName: 'HOME', destination, checkIn, checkOut, adults: guests, children: kids, rooms, source: 'HOME_HERO' });
    updateSearch({ destination, checkIn, checkOut, adults: guests, kids, rooms, guests: guests + kids });
    navigate(hotelListingUrl({ destination }));
  };

  const copyCode = async (code) => {
    // Track first: the clipboard promise can stay pending (permission prompt, background tab).
    trackEvent({ actionName: 'COUPON_CODE_COPIED', moduleName: 'OFFERS', description: `Copied offer code ${code}`, recordType: 'COUPON', recordId: code });
    try { await navigator.clipboard.writeText(code); } catch { /* clipboard blocked: the code stays visible */ }
    setCopied(code);
    window.setTimeout(() => setCopied((c) => (c === code ? '' : c)), 1800);
  };

  return (
    <>
      <Header overlay />

      {/* Hero slider + search */}
      <HeroSlider>
        <form className="search-panel glass-panel" onSubmit={onSearch}>
          <div role="tablist" aria-label="Stay type" className="tabs">
            {TABS.map((t, i) => (
              <button key={t} type="button" role="tab" aria-selected={tab === i}
                data-track-action="SELECT_STAY_TYPE_TAB" data-track-module="HOME" data-track-label={t}
                className={`tab ${tab === i ? 'is-active' : ''}`} onClick={() => setTab(i)}>{t}</button>
            ))}
          </div>

          <div className="search-fields">
            <label className="field dc-anchor">
              <PinIcon size={22} color="#3F6B5C" />
              <span className="field-body">
                <span className="field-label">Where</span>
                <DestinationCombobox id="home-destination" value={where} onChange={setWhere} placeholder="City, area or property"
                  inputClassName="" placement="up"
                  onPick={(item) => {
                    trackDestinationPick(item, 'HOME');
                    if (item.type === 'hotel' && (item.hotelCode || item.slug)) {
                      const stay = { destination: item.city || '', checkIn, checkOut, adults: guests, kids, rooms, guests: guests + kids };
                      updateSearch(stay);
                      navigate(hotelDetailsUrl(suggestionAsHotel(item), stay));
                      return;
                    }
                    setWhere(item.type === 'city' ? (item.city || item.label) : item.label);
                  }}
                  onFocus={() => {
                    // Field use only (once per page view) — typed text is never logged.
                    if (destFocusLogged.current) return;
                    destFocusLogged.current = true;
                    trackEvent({ actionName: 'DESTINATION_FIELD_FOCUSED', moduleName: 'HOME', description: 'Opened destination field' });
                  }} />
              </span>
            </label>
            <label className="field">
              <CalendarIcon size={22} color="#3F6B5C" />
              <span className="field-body home-date-body">
                <span className="field-label">Check-in</span>
                <span className="home-date-text" aria-hidden="true">{formatNumericDate(checkIn)}</span>
                <input className="home-date-input" type="date" value={checkIn} min={todayISO()} onChange={(e) => { onCheckIn(e.target.value); trackDateChange('HOME', 'checkIn', e.target.value); }} />
              </span>
            </label>
            <label className="field">
              <CalendarIcon size={22} color="#3F6B5C" />
              <span className="field-body home-date-body">
                <span className="field-label">Check-out</span>
                <span className="home-date-text" aria-hidden="true">{formatNumericDate(checkOut)}</span>
                <input className="home-date-input" type="date" value={checkOut} min={checkIn ? toISODate(addDays(parseISODate(checkIn), 1)) : todayISO()} onChange={(e) => { setCheckOut(e.target.value); trackDateChange('HOME', 'checkOut', e.target.value); }} />
              </span>
            </label>
            <div className="field guest-field" ref={guestRef}>
              <button type="button" className="guest-trigger" aria-expanded={guestOpen} aria-haspopup="dialog"
                data-track-action={guestOpen ? 'CLOSE_GUEST_PICKER' : 'OPEN_GUEST_PICKER'} data-track-module="HOME" data-track-label="Guests & rooms"
                onClick={() => setGuestOpen((o) => !o)}>
                <UsersIcon size={22} color="#3F6B5C" />
                <span className="field-body">
                  <span className="field-label">Guests &amp; rooms</span>
                  <span className="guest-value">{guestsLabel}</span>
                </span>
                <ChevronDown size={18} className={`guest-caret ${guestOpen ? 'is-open' : ''}`} aria-hidden="true" />
              </button>

              {guestOpen && (
                <div className="guest-pop glass-pop" role="dialog" aria-label="Guests and rooms">
                  <Counter label="Rooms" trackModule="HOME" value={rooms} min={1} onChange={(v) => setRooms(Math.min(3, v))} />
                  <Counter label="Adults" trackModule="HOME" value={guests} min={1} onChange={(v) => setGuests(Math.min(12, v))} />
                  <Counter label="Children" trackModule="HOME" value={kids} min={0} onChange={updateKids} />
                  {childAges.map((age, index) => (
                    <label key={index} className="sb-child-age">
                      Child {index + 1} age
                      <select value={age} onChange={(e) => {
                        const next = [...childAges];
                        next[index] = Number(e.target.value);
                        setChildAges(next);
                      }}>
                        {Array.from({ length: 13 }, (_, a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </label>
                  ))}
                  <button type="button" className="btn btn-primary btn-sm btn-block mt-14" data-track-action="APPLY_GUEST_PICKER" data-track-module="HOME" data-track-label="Guests & rooms" onClick={() => setGuestOpen(false)}>Apply</button>
                </div>
              )}
            </div>
            <button type="submit" className="btn btn-primary search-submit">
              <SearchIcon size={20} width={2} /> Search stays
            </button>
          </div>

        </form>
      </HeroSlider>

      {/* Screen 2: promises + resume */}
      <section className="screen" data-section="booking-calm-way" data-section-name="Booking, the calm way">
        <div className="container">
          <SectionHead title="Booking, the calm way" sub="Three promises on every stay." />
          <div className="grid-auto-260 promise-grid">
            <PromiseCard tone="sage" icon={<PriceIcon size={22} color="#3F6B5C" />} title="One honest price"
              text="The total you see in search is the total you pay. Taxes and breakfast are shown up front." />
            <PromiseCard tone="mist" icon={<CalendarCheckIcon size={22} color="#3B5D70" />} title="Cancellation, dated"
              text={'Not just "free cancellation". You see the exact date and time your refund window closes.'} />
            <PromiseCard tone="sand" icon={<StarIcon size={22} color="#8A5A33" />} title="Reviews you can trust"
              text="Only guests who completed a stay can review, scored on what matters: sleep, Wi-Fi, cleanliness, staff." />
          </div>
        </div>
      </section>

      {/* Offers — TriponX "passes" layout (data: pms-ota coupons) */}
      <section className="screen" id="offers" data-section="offers" data-section-name="Offers">
        <div className="container tx-offers">
          <div className="tx-offers-intro">
            <p className="eyebrow eyebrow-sage">Offers</p>
            <h2 className="h2 mb-12">Save before you pack</h2>
            <p className="section-sub mb-20">Member-only savings, early-booking perks and quiet upgrades that make a beautiful stay feel even more personal.</p>
            {coupons.length > 0 && <ol className="tx-steps">
              <li><span>1</span>Copy a code</li>
              <li><span>2</span>Pick any stay</li>
              <li><span>3</span>Apply it at checkout</li>
            </ol>}
          </div>
          <div className="tx-passes">
            {couponsReady && coupons.length === 0 && (
              <article className="tx-pass tx-pass-empty">
                <div className="tx-pass-body">
                  <p className="tx-pass-label">No offers running right now</p>
                  <p className="muted-xs">New member savings are on their way. Live offers always show here and at checkout.</p>
                </div>
                <div className="tx-pass-actions">
                  <Link to="/hotels" className="btn btn-primary btn-sm" data-track-action="BROWSE_STAYS_NO_OFFERS" data-track-module="OFFERS">Browse stays</Link>
                </div>
              </article>
            )}
            {coupons.map((c) => (
              <article key={c.code} className="tx-pass">
                <div className="tx-pass-value">
                  <span className="tx-pass-big">{c.type === 'percent' ? `${c.value}%` : formatINR(c.value)}</span>
                  <span className="tx-pass-off">off</span>
                </div>
                <div className="tx-pass-body">
                  <p className="tx-pass-label">{c.label}</p>
                  <p className="muted-xs">{offerText(c)}</p>
                  <p className="tx-pass-code">{c.code}</p>
                </div>
                <div className="tx-pass-actions">
                  <button type="button" className="icon-btn" onClick={() => copyCode(c.code)}
                    aria-label={copied === c.code ? `${c.code} copied` : `Copy code ${c.code}`}>
                    {copied === c.code ? <CheckLg size={16} /> : <Copy size={16} />}
                  </button>
                  <Link to="/hotels" className="btn btn-primary btn-sm" data-track-action="USE_OFFER" data-track-module="OFFERS" data-track-label={c.label} data-track-record-type="COUPON" data-track-record-id={c.code}>Use</Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Screen 3: collections */}
      <section className="screen" id="destinations" data-section="destinations" data-section-name="Destinations">
        <div className="container">
          <SectionHead title="Destinations" sub="Places with stays on TriponX right now."
            action={<Link to="/hotels" className="link-strong" data-track-action="VIEW_ALL_STAYS" data-track-module="HOME" data-track-label="See all stays">See all stays →</Link>} />
          {catalogueReady && collections.length === 0 ? <p className="section-sub">New destinations are on their way.</p> : null}
          {/* One place: a normal card plus its stays beside it (not one photo stretched across the page).
              2-3 places share the row; more scroll sideways. */}
          <div className={`rail rail-collections ${collections.length === 1 ? 'hx-dest-solo' : ''} ${collections.length > 1 && collections.length < 4 ? 'rail-fit' : ''}`} style={{ '--n': collections.length || 1 }}>
            {collections.map((c) => (
              <Link key={c.title} to={c.to} className="collection-card has-img" data-track-action="OPEN_DESTINATION" data-track-module="HOME" data-track-label={c.title}>
                {c.image ? <img className="collection-img" alt="" {...photoProps(c.image, { sizes: '(max-width: 720px) 70vw, 300px' })} /> : null}
                <span className="collection-count">{c.count}</span>
                <span>
                  <span className="collection-title">{c.title}</span>
                  <span className="collection-sub">{c.sub}</span>
                </span>
              </Link>
            ))}
            {collections.length === 1
              ? <DestinationSpotlight city={collections[0].title} to={collections[0].to}
                  stays={cards.filter((h) => h.location?.city === collections[0].title)} total={cardsTotal} />
              : null}
          </div>
        </div>
      </section>

      <StayTypesSection facets={facets} cards={cards} ready={catalogueReady} />

      {/* Screen 4: featured stays (scrollable rail with working prev/next) */}
      <section className="screen" data-section="stays" data-section-name="Stays on TriponX">
        <div className="container">
          <SectionHead title="Stays on TriponX" sub="Prices from, per night; taxes are shown before you pay."
            action={(rail.canPrev || rail.canNext) &&
              <div className="row-gap-8">
                <button type="button" className="icon-btn" aria-label="Previous stays" data-track-action="STAYS_RAIL_SCROLL" data-track-module="HOME" data-track-label="Previous stays" disabled={!rail.canPrev} onClick={() => rail.scroll(-1)}><ChevronLeft size={16} width={2} /></button>
                <button type="button" className="icon-btn" aria-label="Next stays" data-track-action="STAYS_RAIL_SCROLL" data-track-module="HOME" data-track-label="Next stays" disabled={!rail.canNext} onClick={() => rail.scroll(1)}><ChevronRight size={16} width={2} /></button>
              </div>
            } />
          {!catalogueReady && featured.length === 0 ? <p className="section-sub" role="status">Loading stays…</p> : null}
          {catalogueReady && featured.length === 0 ? <p className="section-sub">No stays are listed yet. Check back soon.</p> : null}
          <div className={`rail rail-stays ${featured.length > 0 && featured.length < 4 ? 'rail-fit' : ''}`} style={{ '--n': featured.length || 1 }} ref={rail.ref}>
            {featured.map((s) => {
              const hotelId = s.hotelId;
              const saved = hotelId ? isSaved(hotelId) : false;
              return (
              <Link key={s.id} to={hotelDetailsUrl(s.hotel)} className="stay-card" data-track-action="VIEW_HOTEL" data-track-module="HOME" data-track-label={s.name} data-track-record-type="PROPERTY" data-track-record-id={hotelId || s.id}>
                <Photo src={s.image} label={s.name} className="stay-photo" sizes="(max-width: 720px) 85vw, 340px">
                  {s.badge ? <span className="badge-white">{s.badge}</span> : null}
                  <button type="button" className={`photo-heart heart-toggle ${saved ? 'is-saved' : ''}`}
                    data-track-action={saved ? 'WISHLIST_REMOVE' : 'WISHLIST_ADD'} data-track-module="WISHLIST" data-track-label={s.name}
                    data-track-record-type="PROPERTY" data-track-record-id={hotelId || s.id}
                    aria-label={saved ? `Remove ${s.name} from wishlist` : `Save ${s.name} to wishlist`} aria-pressed={saved}
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (hotelId) toggleWishlist(hotelId); }}>
                    <Heart size={16} />
                  </button>
                </Photo>
                <span className="stay-card-head">
                  <span>
                    <span className="stay-name">{s.name}</span>
                    <span className="stay-place">{s.place}</span>
                  </span>
                  <span className="score">{s.score}</span>
                </span>
                <span className="tag-row">{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</span>
                <span className="stay-price-row">
                  <span className="price-md">{formatINR(s.nightly)}</span>
                  <span className="muted-sm">from, per night · {s.cancel}</span>
                </span>
              </Link>
              );
            })}
          </div>
        </div>
      </section>

      <DealsSection cards={cards} ready={catalogueReady} />
      <TripIdeasSection facets={facets} cards={cards} partial={cardsTotal > cards.length} ready={catalogueReady} />

      {/* Why TriponX — statement, stats bar, numbered reasons */}
      <section className="screen" id="why-triponx" data-section="why-triponx" data-section-name="Why TriponX">
        <div className="container">
          <div className="tx-why-head">
            <p className="eyebrow eyebrow-sage">Why TriponX</p>
            <h2 className="tx-why-title">Luxury without the performance.</h2>
            <p className="section-sub">We believe the best stays are not the loudest. They are the ones where the bed is right, the welcome is warm and someone has thought about the small things before you ask.</p>
          </div>
          <div className="tx-reasons">
            {REASONS.map(({ icon: Icon, title, description }, i) => (
              <div key={title} className="tx-reason">
                <div className="tx-reason-top">
                  <span className="tx-reason-num">0{i + 1}</span>
                  <Icon size={20} aria-hidden="true" />
                </div>
                <h3 className="h-card">{title}</h3>
                <p className="muted-sm">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Guest stories — real verified reviews from live listings; hidden until there are some. */}
      {testimonials.length > 0 && (() => {
        const current = testimonials[Math.min(story, testimonials.length - 1)];
        return (
          <section className="screen" data-section="guest-stories" data-section-name="Guest stories">
            <div className="container tx-stories">
              <figure className="card tx-quote">
                <Quote size={28} className="story-quote" aria-hidden="true" />
                <blockquote className="tx-quote-text">“{current.body}”</blockquote>
                <figcaption className="tx-quote-by">
                  <span className="story-stars" aria-label={`${current.rating} out of 5`}>
                    {Array.from({ length: Math.round(current.rating) }).map((_, i) => <Star key={i} size={14} aria-hidden="true" />)}
                  </span>
                  <strong>{current.name}</strong>
                  <span className="muted-xs">
                    {[current.country, current.stayType].filter(Boolean).join(' · ')}
                    {' · '}<Link to={hotelDetailsUrl(current.hotelSlug)} data-track-action="VIEW_HOTEL" data-track-module="HOME" data-track-label={current.hotelName}>{current.hotelName}</Link>
                  </span>
                </figcaption>
              </figure>
              <div className="tx-story-side">
                <p className="eyebrow eyebrow-sage">Guest stories</p>
                <h2 className="h2 mb-12">From guests who stayed</h2>
                <p className="section-sub mb-20">Verified reviews from completed TriponX stays.</p>
                <div className="tx-story-list" role="tablist" aria-label="Guest stories">
                  {testimonials.map((r, i) => (
                    <button key={r.id} type="button" role="tab" aria-selected={story === i}
                      data-track-action="SELECT_GUEST_STORY" data-track-module="HOME" data-track-label={`Story ${i + 1}`}
                      className={`tx-story-pick ${story === i ? 'is-active' : ''}`} onClick={() => setStory(i)}>
                      <span className="tx-initials">{r.initials}</span>
                      <span className="tx-story-pick-text"><strong>{r.name}</strong><span className="muted-xs">{r.title || r.hotelName}</span></span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      <PartnerMemberSection />

      {/* Help & Support — question list + answer panel (inline answers on phones) */}
      <section className="screen" id="help-support" data-section="faq" data-section-name="Questions, answered">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow eyebrow-sage">Help &amp; Support</p>
              <h2 className="h2">Questions, answered</h2>
            </div>
          </div>
          <div className="tx-help">
            <div className="tx-help-list" role="tablist" aria-label="Questions" aria-orientation="vertical">
              {FAQS.map((f, i) => (
                <div key={f.question} className="tx-help-item">
                  <button type="button" role="tab" id={`faq-tab-${i}`} aria-selected={faq === i} aria-controls="faq-panel"
                    className={`tx-help-q ${faq === i ? 'is-active' : ''}`} onClick={() => {
                      trackEvent({ actionName: 'FAQ_TOGGLE', moduleName: 'HOME', description: `Opened FAQ: ${f.question}`, metadata: { question: i + 1, state: faq === i ? 'already-open' : 'open' } });
                      setFaq(i);
                    }}>
                    <span className="tx-help-n">{i + 1}</span>{f.question}
                  </button>
                  {faq === i && <p className="tx-help-inline muted-sm">{f.answer}</p>}
                </div>
              ))}
            </div>
            <div className="card tx-help-panel" role="tabpanel" id="faq-panel" aria-labelledby={`faq-tab-${faq}`}>
              <p className="tx-help-panel-q">{FAQS[faq].question}</p>
              <p className="tx-help-panel-a">{FAQS[faq].answer}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <section className="screen screen-last" data-section="footer" data-section-name="Footer">
        <div className="container screen-grow">
        </div>
        <Footer />
      </section>
    </>
  );
}

// Horizontal card rail with prev/next that know when they can move.
function useRail() {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ canPrev: false, canNext: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ canPrev: el.scrollLeft > 4, canNext: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { el.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [update]);
  const scroll = (dir) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };
  return { ref, scroll, update, ...edges };
}

function PromiseCard({ tone, icon, title, text }) {
  return (
    <div className="promise card">
      <div className={`promise-icon tone-${tone}`}>{icon}</div>
      <div>
        <h3 className="h-card">{title}</h3>
        <p className="body-muted">{text}</p>
      </div>
    </div>
  );
}

export function SectionHead({ title, sub, action, small }) {
  return (
    <div className="section-head">
      <div>
        <h2 className={small ? 'h2-sm' : 'h2'}>{title}</h2>
        {sub && <p className="section-sub">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
