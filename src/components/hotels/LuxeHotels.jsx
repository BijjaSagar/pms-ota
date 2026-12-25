// Hotels list, "Luxe" design: the same server results, filters, sorting, pages, wishlist and compare as the
// classic page (pages/HotelsPage.jsx loads them and passes them in), shown as an editorial, light gallery.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, BadgePercent, CheckCircle2, ChevronLeft, ChevronRight, Heart, MapPin, SearchX,
  SlidersHorizontal, Star, X,
} from 'lucide-react';
import { FilterPanel } from './FilterPanel.jsx';
import { SearchBar } from './SearchBar.jsx';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { hotelDetailsUrl } from '../../lib/utils/hotelUrls.js';
import { activeFilterChips } from '../../lib/utils/hotelFilters.js';
import { priceOf, stayTotalText } from '../../lib/utils/cardPrice.js';
import { SIZES, photoProps } from '../../lib/utils/photoSrc.js';
import '../../styles/hotels-luxe.css';

const ratingWord = (r) => (r >= 4.8 ? 'Exceptional' : r >= 4.5 ? 'Excellent' : r >= 4 ? 'Very good' : 'Good');


/** Adds .is-in when the element scrolls into view (once); instant when motion is reduced. */
function useReveal() {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setShown(true); io.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, shown];
}

function Gallery({ hotel, priority }) {
  const images = hotel.images?.length ? hotel.images : [null];
  const [index, setIndex] = useState(0);
  const go = (step) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIndex((i) => (i + step + images.length) % images.length);
  };
  return (
    <div className="lx-gallery">
      <div className="lx-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {images.map((src, i) => (
          <div className="lx-slide" key={src ?? i} aria-hidden={i !== index}>
            {src
              ? <img alt={i === index ? `${hotel.name}, photo ${i + 1} of ${images.length}` : ''}
                {...photoProps(src, { priority: priority && i === 0, sizes: SIZES.listing })} />
              : <span className="lx-noimg">{hotel.name}</span>}
          </div>
        ))}
      </div>
      {images.length > 1 ? (
        <>
          <button type="button" className="lx-nav is-prev" onClick={go(-1)} aria-label={`Previous photo of ${hotel.name}`}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" className="lx-nav is-next" onClick={go(1)} aria-label={`Next photo of ${hotel.name}`}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <div className="lx-dots" aria-hidden="true">
            {images.slice(0, 6).map((src, i) => <i key={src ?? i} className={i === Math.min(index, 5) ? 'is-on' : ''} />)}
          </div>
        </>
      ) : null}
    </div>
  );
}

function LuxeCard({ hotel, index, rankBase = 0, query, featured, saved, onToggleSave, comparing, compareDisabled, onToggleCompare }) {
  const [ref, shown] = useReveal();
  const money = priceOf(hotel);
  const offer = money.offerPercent;
  const refundable = Boolean(hotel.freeCancellation);
  const highlights = (hotel.popularAmenities ?? hotel.amenities ?? []).slice(0, 6);
  const totalText = stayTotalText(hotel, formatCurrency);
  const location = hotel.location ?? {};
  const detailsHref = hotelDetailsUrl(hotel, query, { rank: rankBase + index + 1 });
  return (
    <article ref={ref} className={`lx-card ${shown ? 'is-in' : ''} ${hotel.soldOut ? 'is-soldout' : ''}`}
      style={{ transitionDelay: shown ? `${Math.min(index, 6) * 70}ms` : '0ms' }}>
      <div className="lx-media-wrap">
      <Link to={detailsHref} className="lx-media" data-track-action="VIEW_HOTEL" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} aria-label={`View ${hotel.name}`}>
        <Gallery hotel={hotel} priority={index === 0} />
        <span className="lx-media-shade" aria-hidden="true" />
        <span className="lx-badges">
          {featured ? <span className="lx-badge is-pick">Editor’s pick</span> : null}
          {offer && !hotel.soldOut ? <span className="lx-badge is-offer"><BadgePercent size={13} aria-hidden="true" />Up to {offer}% off</span> : null}
        </span>
        <span className="lx-media-foot">
          <span className="lx-kind">{hotel.propertyType}</span>
          {hotel.stars ? (
            <span className="lx-stars" aria-label={`${hotel.stars} star`}>
              {Array.from({ length: hotel.stars }, (_, i) => <Star key={i} size={11} aria-hidden="true" />)}
            </span>
          ) : null}
        </span>
      </Link>
      <button type="button" className={`lx-save ${saved ? 'is-saved' : ''}`} aria-pressed={saved}
        data-track-action={saved ? 'WISHLIST_REMOVE' : 'WISHLIST_ADD'} data-track-module="WISHLIST" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}
        aria-label={saved ? `Remove ${hotel.name} from saved stays` : `Save ${hotel.name}`} onClick={onToggleSave}>
        <Heart size={17} aria-hidden="true" />
      </button>
      </div>

      <div className="lx-body">
        <div className="lx-title-row">
          <h3 className="lx-name"><Link to={detailsHref} data-track-action="VIEW_HOTEL" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>{hotel.name}</Link></h3>
          {hotel.reviewCount > 0 ? (
            <span className="lx-score" title={`${hotel.reviewCount} reviews`}>
              <strong>{Number(hotel.rating).toFixed(1)}</strong><span>{ratingWord(hotel.rating)}</span>
            </span>
          ) : <span className="lx-new">New</span>}
        </div>
        <p className="lx-place"><MapPin size={13} aria-hidden="true" />{location.city}{location.region ? `, ${location.region}` : ''}</p>
        {highlights.length ? (
          <ul className="lx-highlights">{highlights.map((a) => <li key={a}>{a}</li>)}</ul>
        ) : null}
        {hotel.reviews?.[0]
          ? <p className="lx-quote">“{hotel.reviews[0].body}”</p>
          : (hotel.story || hotel.description) ? <p className="lx-story">{hotel.story || hotel.description}</p> : null}

        <div className="lx-foot">
          {hotel.soldOut ? (
            <p className="lx-soldout">Sold out for these dates</p>
          ) : money.perNight != null ? (
            <div className="lx-price">
              <span className="lx-from">from</span>
              {money.original ? <s>{formatCurrency(money.original)}</s> : null}
              <strong>{formatCurrency(money.perNight)}</strong>
              <span className="lx-per">/ night</span>
              {totalText ? <span className="lx-total">{totalText} · plus taxes</span> : null}
            </div>
          ) : <span />}
          <Link to={detailsHref} className="lx-cta" data-track-action="VIEW_ROOMS" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>{hotel.soldOut ? 'Other dates' : 'View stay'}<ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        <div className="lx-meta">
          {refundable ? <span className="lx-ok"><CheckCircle2 size={13} aria-hidden="true" />Free cancellation on some rooms</span> : <span />}
          <label className="lx-compare">
            <input type="checkbox" checked={comparing} disabled={compareDisabled} onChange={onToggleCompare} />Compare
          </label>
        </div>
      </div>
    </article>
  );
}

function FilterDrawer({ open, onClose, children, count, onClear }) {
  const panelRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [open, onClose]);
  return (
    <div className={`lx-drawer ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <button type="button" className="lx-drawer-backdrop" tabIndex={-1} aria-label="Close filters" onClick={onClose} />
      <aside className="lx-drawer-panel" role="dialog" aria-modal="true" aria-label="Filters" tabIndex={-1} ref={panelRef}>
        <header className="lx-drawer-head">
          <h2>Refine your stay</h2>
          <button type="button" className="lx-icon" onClick={onClose} aria-label="Close filters"><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="lx-drawer-body">{open ? children : null}</div>
        <footer className="lx-drawer-foot">
          <button type="button" className="lx-btn is-ghost" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS" data-track-label="Clear all (drawer)" onClick={onClear} disabled={!count}>Clear all</button>
          <button type="button" className="lx-btn" data-track-action="APPLY_FILTERS" data-track-module="HOTELS" data-track-label="Show stays" onClick={onClose}>Show stays</button>
        </footer>
      </aside>
    </div>
  );
}

/** Small "book now" card for the coming-soon page: photo, name, city, best price. */
function ReadyCard({ hotel, query, index }) {
  const { perNight: price, offerPercent: offer } = priceOf(hotel);
  const href = hotelDetailsUrl(hotel, { ...query, destination: hotel.location?.city }, { rank: index + 1 });
  const photo = hotel.image ?? hotel.images?.[0];
  return (
    <Link to={href} className="lx-ready-card" data-track-action="VIEW_HOTEL" data-track-module="HOTELS"
      data-track-label={`Ready to book: ${hotel.name}`} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>
      <span className="lx-ready-photo">
        {photo ? <img alt="" {...photoProps(photo, { sizes: SIZES.thumb, width: 320, height: 240, base: 320 })} /> : <span className="lx-noimg">{hotel.name}</span>}
        {offer ? <span className="lx-badge is-offer"><BadgePercent size={12} aria-hidden="true" />{offer}% off</span> : null}
      </span>
      <span className="lx-ready-body">
        <span className="lx-ready-name">{hotel.name}</span>
        <span className="lx-place"><MapPin size={12} aria-hidden="true" />{hotel.location.city}</span>
        {price != null ? <span className="lx-ready-price"><span>from</span><strong>{formatCurrency(price)}</strong><span>/ night</span></span> : null}
      </span>
    </Link>
  );
}

/** A destination TriponX has no stays in yet: an editorial page, not an empty result list. */
function ComingSoon({ place, hotels, total, query, onPickCity }) {
  const counts = new Map();
  for (const h of hotels) {
    const city = h.location?.city;
    if (city) counts.set(city, (counts.get(city) ?? 0) + 1);
  }
  const cities = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  // Best-rated first, then newest listings: a short, honest "you can book these today" row.
  const ready = [...hotels]
    .sort((a, b) => (b.reviewCount > 0) - (a.reviewCount > 0) || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3);
  const changeDestination = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const input = document.querySelector('.lx-dock-search input');
    input?.focus({ preventScroll: true });
    input?.select?.();
  };
  return (
    <section className="lx-soon" aria-labelledby="lx-soon-title">
      <div className="lx-soon-hero">
        <span className="lx-soon-eyebrow">Coming soon</span>
        <h2 id="lx-soon-title">{place} isn’t on TriponX yet</h2>
        <p>
          We add a city only once we have stays we’d happily book ourselves.
          {total ? ` Meanwhile, ${total === 1 ? 'one stay is' : `${total} stays are`} ready for your dates.` : ''}
        </p>
        <div className="lx-soon-actions">
          {hotels.length ? (
            <button type="button" className="lx-btn" data-track-action="SEE_ALL_STAYS" data-track-module="HOTELS"
              data-track-label={`Coming soon: ${place}`} onClick={() => onPickCity('')}>
              See all stays<ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : null}
          <button type="button" className="lx-btn is-ghost" data-track-action="CHANGE_DESTINATION" data-track-module="HOTELS"
            data-track-label={`Coming soon: ${place}`} onClick={changeDestination}>
            Change destination
          </button>
        </div>
      </div>

      {cities.length ? (
        <div className="lx-soon-block">
          <h3>Cities with stays</h3>
          <div className="lx-soon-cities">
            {cities.map(([city, n]) => (
              <button key={city} type="button" className="lx-city" data-track-action="SELECT_SUGGESTED_DESTINATION"
                data-track-module="HOTELS" data-track-label={city} onClick={() => onPickCity(city)}>
                <MapPin size={14} aria-hidden="true" /><strong>{city}</strong><span>{n}{total > hotels.length ? '+' : ''} {n === 1 && total <= hotels.length ? 'stay' : 'stays'}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {ready.length ? (
        <div className="lx-soon-block">
          <h3>Ready to book now</h3>
          <div className="lx-ready">
            {ready.map((hotel, i) => <ReadyCard key={hotel.id} hotel={hotel} query={query} index={i} />)}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Filters removed every stay: say which filters, let the guest drop them one by one. */
function NoMatch({ filters, setFilters, resetFilters, activeFilterCount, facets }) {
  const labelOf = (group, value) => facets?.[group]?.find((o) => o.value === value)?.label ?? value;
  const chips = activeFilterChips(filters, formatCurrency, labelOf);
  return (
    <div className="lx-state">
      <span className="lx-state-icon"><SearchX size={22} aria-hidden="true" /></span>
      {activeFilterCount ? (
        <>
          <h2>No stays match {activeFilterCount === 1 ? 'this filter' : 'these filters'}</h2>
          <p>Remove {activeFilterCount === 1 ? 'it' : 'one'} to see more stays.</p>
        </>
      ) : (
        <>
          <h2>No stays found</h2>
          <p>Try other dates or another destination.</p>
        </>
      )}
      {chips.length ? (
        <div className="lx-cities">
          {chips.map((chip) => (
            <button key={chip.key} type="button" className="lx-chip is-removable" data-track-action="REMOVE_FILTER"
              data-track-module="HOTELS" data-track-label={chip.label} onClick={() => setFilters(chip.remove)}
              aria-label={`Remove filter: ${chip.label}`}>
              {chip.label}<X size={13} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
      {activeFilterCount > 1 ? (
        <div className="lx-state-actions">
          <button type="button" className="lx-btn" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS"
            data-track-label="Clear all filters" onClick={resetFilters}>Clear all filters</button>
        </div>
      ) : null}
    </div>
  );
}

export function LuxeHotels({
  query, results, total, ready, loading, error, refresh, filters, setFilters, facets, sort, setSort, sorts,
  activeFilterCount, resetFilters, handleSearch, handleDestinationChange, place, noStaysHere, elsewhere, elsewhereTotal,
  isSaved, toggleWishlist, compare, toggleCompare, chosen, clearCompare, designSwitch, pager, resultsTopRef, firstIndex = 0,
}) {
  const [drawer, setDrawer] = useState(false);
  // A destination with no TriponX stays at all gets its own page: no filters, no sort, no "0 stays".
  const comingSoon = Boolean(noStaysHere && !error);
  // One stay per row; the top result of the first page wears the "Editor's pick" badge.
  const featuredId = firstIndex === 0 && results.length >= 2 && !results[0].soldOut ? results[0].id : null;
  // The sticky bar sits right under the site header, whose height changes with screen size.
  const rootRef = useRef(null);
  useEffect(() => {
    const header = document.querySelector('.site-header');
    if (!header || !rootRef.current) return undefined;
    const apply = () => rootRef.current?.style.setProperty('--lx-top', `${Math.round(header.getBoundingClientRect().height) - 6}px`);
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    ro?.observe(header);
    window.addEventListener('resize', apply);
    return () => { ro?.disconnect(); window.removeEventListener('resize', apply); };
  }, []);

  // Docked: once the search bar scrolls up to the navbar, the navbar slides away and the search with
  // the sort bar locks to the top of the screen; scrolling back up undocks it.
  const sentinelRef = useRef(null);
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const el = sentinelRef.current;
      if (!el) return;
      const header = document.querySelector('.site-header');
      const limit = header ? header.getBoundingClientRect().height : 0;
      // Lock once the search reaches the navbar. (Not on any scroll at all: on a short page a few
      // pixels of scroll hid the navbar and left its empty space at the top.)
      setDocked(el.getBoundingClientRect().top <= limit);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);

  return (
    <div className={`lx ${docked ? 'is-docked' : ''}`} ref={rootRef}>
      <section className="lx-hero">
        <div className="lx-hero-inner">
          <div className="lx-hero-top">
            <p className="lx-crumbs"><Link to="/">Home</Link><span aria-hidden="true">/</span>{place || 'All destinations'}</p>
            {designSwitch}
          </div>
        </div>
      </section>

      <div ref={sentinelRef} className="lx-dock-sentinel" aria-hidden="true" />
      {/* Search + sort bar: lock to the top of the screen while scrolling. */}
      <div className="lx-dock">
      <div className="lx-dock-search">
        <div className="lx-dock-inner">
          <SearchBar
            key={`${query.destination}-${query.checkIn}-${query.checkOut}-${query.guests}-${query.rooms}-${query.adults}-${query.kids}`}
            initial={query}
            onSearch={handleSearch}
            searchOnClear
            variant="compact"
          />
        </div>
      </div>
      {comingSoon ? null : <div className="lx-bar">
        <div className="lx-bar-inner">
          {/* Small screens only: on desktop the filters are the left sidebar. */}
          <button type="button" className="lx-filter-btn" data-track-action="TOGGLE_FILTERS" data-track-module="HOTELS" data-track-label="Filters" onClick={() => setDrawer(true)} aria-haspopup="dialog" aria-expanded={drawer}>
            <SlidersHorizontal size={16} aria-hidden="true" />Filters
            {activeFilterCount > 0 ? <span className="lx-count">{activeFilterCount}</span> : null}
          </button>
          <div className="lx-sorts" role="group" aria-label="Sort stays">
            {sorts.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value}
                data-track-action="SORT_RESULTS" data-track-module="HOTELS" data-track-label={`Sort: ${label}`}
                className={`lx-sort ${sort === value ? 'is-on' : ''}`} onClick={() => setSort(value)}>{label}</button>
            ))}
          </div>
          <p className="lx-showing" aria-live="polite">
            {!ready ? 'Loading stays…' : activeFilterCount > 0
              ? <>{total} {total === 1 ? 'stay matches' : 'stays match'} · <button type="button" className="lx-link" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS" data-track-label="Clear filters" onClick={resetFilters}>Clear filters</button></>
              : <>{total} {total === 1 ? 'stay' : 'stays'}</>}
          </p>
        </div>
      </div>}
      </div>

      {comingSoon ? (
        <div className="lx-layout is-single">
          <ComingSoon place={place} hotels={elsewhere} total={elsewhereTotal} query={query} onPickCity={handleDestinationChange} />
        </div>
      ) : (
      <div className="lx-layout">
      <aside className="lx-side" aria-label="Filters">
        <div className="lx-side-head">
          <h2>Refine your stay</h2>
          {activeFilterCount > 0 ? <button type="button" className="lx-link" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS" data-track-label="Clear all" onClick={resetFilters}>Clear all ({activeFilterCount})</button> : null}
        </div>
        <FilterPanel filters={filters} onChange={setFilters} destination={query.destination} onDestinationChange={handleDestinationChange} facets={facets} />
      </aside>
      <main className="lx-main" aria-label="Results" ref={resultsTopRef}>
        {!ready ? (
          <div className="lx-grid" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="lx-skeleton" />)}
          </div>
        ) : null}

        {error && !loading ? (
          <div className="lx-state" role="alert">
            <span className="lx-state-icon"><AlertCircle size={22} aria-hidden="true" /></span>
            <h2>We couldn’t load stays right now</h2>
            <p>{error}</p>
            <button type="button" className="lx-btn" data-track-action="RETRY_LOAD_STAYS" data-track-module="HOTELS" onClick={refresh}>Try again</button>
          </div>
        ) : null}

        {ready && !error && !loading && results.length === 0 ? (
          <NoMatch filters={filters} setFilters={setFilters} resetFilters={resetFilters} activeFilterCount={activeFilterCount} facets={facets} />
        ) : null}

        {results.length && !error ? (
          <div className="lx-grid" aria-busy={loading}>
            {results.map((hotel, i) => (
              <LuxeCard key={hotel.id} hotel={hotel} index={i} rankBase={firstIndex} query={query} featured={hotel.id === featuredId}
                saved={isSaved(hotel.id)} onToggleSave={() => toggleWishlist(hotel.id)}
                comparing={compare.includes(hotel.id)} compareDisabled={!compare.includes(hotel.id) && compare.length >= 3}
                onToggleCompare={() => toggleCompare(hotel)} />
            ))}
          </div>
        ) : null}
        {!error ? pager : null}
      </main>
      </div>
      )}

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} count={activeFilterCount} onClear={resetFilters}>
        <FilterPanel filters={filters} onChange={setFilters} destination={query.destination} onDestinationChange={handleDestinationChange} facets={facets} />
      </FilterDrawer>

      {chosen.length > 0 ? (
        <div className="lx-tray" role="region" aria-label="Compare tray">
          <span className="lx-tray-count">{chosen.length} of 3 to compare</span>
          <span className="lx-tray-names">{chosen.map((h) => h.name).join(' · ')}</span>
          <button type="button" className="lx-btn is-ghost" data-track-action="CLEAR_COMPARE" data-track-module="HOTELS" onClick={clearCompare}>Clear</button>
        </div>
      ) : null}
    </div>
  );
}
