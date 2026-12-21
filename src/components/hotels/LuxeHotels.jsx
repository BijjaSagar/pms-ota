// Hotels list, "Luxe" design: the same results, filters, sorting, wishlist and compare as the classic
// page (pages/HotelsPage.jsx works them out and passes them in), shown as an editorial, light gallery.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, BadgePercent, CheckCircle2, ChevronLeft, ChevronRight, Heart, MapPin, SearchX,
  SlidersHorizontal, Star, X,
} from 'lucide-react';
import { FilterPanel } from './FilterPanel.jsx';
import { SearchBar } from './SearchBar.jsx';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { hotelToday } from '../../lib/utils/offers.js';
import '../../styles/hotels-luxe.css';

const ratingWord = (r) => (r >= 4.8 ? 'Exceptional' : r >= 4.5 ? 'Excellent' : r >= 4 ? 'Very good' : 'Good');

/** Best margin offer a guest booking today can get, in %, or 0 (offers come from the API). */
function bestOfferPercent(hotel) {
  const today = hotelToday();
  return Math.max(0, ...(hotel.offers ?? [])
    .filter((o) => o.stayTo >= today && (!o.bookTo || o.bookTo >= today))
    .map((o) => o.discountPercent));
}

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

function Gallery({ hotel, eager }) {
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
              ? <img src={src} alt={i === index ? `${hotel.name}, photo ${i + 1} of ${images.length}` : ''}
                loading={eager && i === 0 ? 'eager' : 'lazy'} decoding="async" />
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

function LuxeCard({ hotel, index, featured, saved, onToggleSave, comparing, compareDisabled, onToggleCompare }) {
  const [ref, shown] = useReveal();
  const offer = bestOfferPercent(hotel);
  const refundable = hotel.rooms.some((r) => r.refundable);
  const highlights = (hotel.popularAmenities ?? hotel.amenities ?? []).slice(0, 6);
  const after = offer ? Math.round(hotel.pricePerNight * (1 - offer / 100)) : null;
  return (
    <article ref={ref} className={`lx-card ${shown ? 'is-in' : ''}`}
      style={{ transitionDelay: shown ? `${Math.min(index, 6) * 70}ms` : '0ms' }}>
      <div className="lx-media-wrap">
      <Link to={`/hotels/${hotel.slug}`} className="lx-media" aria-label={`View ${hotel.name}`}>
        <Gallery hotel={hotel} eager={index < 3} />
        <span className="lx-media-shade" aria-hidden="true" />
        <span className="lx-badges">
          {featured ? <span className="lx-badge is-pick">Editor’s pick</span> : null}
          {offer ? <span className="lx-badge is-offer"><BadgePercent size={13} aria-hidden="true" />Up to {offer}% off</span> : null}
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
        aria-label={saved ? `Remove ${hotel.name} from saved stays` : `Save ${hotel.name}`} onClick={onToggleSave}>
        <Heart size={17} aria-hidden="true" />
      </button>
      </div>

      <div className="lx-body">
        <div className="lx-title-row">
          <h3 className="lx-name"><Link to={`/hotels/${hotel.slug}`}>{hotel.name}</Link></h3>
          {hotel.reviewCount > 0 ? (
            <span className="lx-score" title={`${hotel.reviewCount} reviews`}>
              <strong>{hotel.rating.toFixed(1)}</strong><span>{ratingWord(hotel.rating)}</span>
            </span>
          ) : <span className="lx-new">New</span>}
        </div>
        <p className="lx-place"><MapPin size={13} aria-hidden="true" />{hotel.location.city}{hotel.location.region ? `, ${hotel.location.region}` : ''}</p>
        {highlights.length ? (
          <ul className="lx-highlights">{highlights.map((a) => <li key={a}>{a}</li>)}</ul>
        ) : null}
        {hotel.reviews?.[0]
          ? <p className="lx-quote">“{hotel.reviews[0].body}”</p>
          : (hotel.story || hotel.description) ? <p className="lx-story">{hotel.story || hotel.description}</p> : null}

        <div className="lx-foot">
          <div className="lx-price">
            <span className="lx-from">from</span>
            {after ? <s>{formatCurrency(hotel.pricePerNight)}</s> : null}
            <strong>{formatCurrency(after ?? hotel.pricePerNight)}</strong>
            <span className="lx-per">/ night</span>
          </div>
          <Link to={`/hotels/${hotel.slug}`} className="lx-cta">View stay<ArrowRight size={15} aria-hidden="true" /></Link>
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
          <button type="button" className="lx-btn is-ghost" onClick={onClear} disabled={!count}>Clear all</button>
          <button type="button" className="lx-btn" onClick={onClose}>Show stays</button>
        </footer>
      </aside>
    </div>
  );
}

export function LuxeHotels({
  query, results, hotels, ready, catalogueError, refresh, filters, setFilters, sort, setSort, sorts,
  activeFilterCount, resetFilters, handleSearch, handleDestinationChange, nights, place, cities, pool,
  isSaved, toggleWishlist, compare, toggleCompare, chosen, clearCompare, designSwitch,
}) {
  const [drawer, setDrawer] = useState(false);
  // One stay per row; the top result wears the "Editor's pick" badge.
  const featuredId = results.length >= 2 ? results[0].id : null;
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

  // Docked: from the first bit of scrolling. The navbar slides away and the search with the sort bar
  // locks to the top of the screen; scrolling back to the very top undocks it.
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
      // Lock as soon as the page is scrolled at all (or once the search reaches the navbar).
      setDocked(window.scrollY > 4 || el.getBoundingClientRect().top <= limit);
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
            variant="compact"
          />
        </div>
      </div>
      <div className="lx-bar">
        <div className="lx-bar-inner">
          {/* Small screens only: on desktop the filters are the left sidebar. */}
          <button type="button" className="lx-filter-btn" onClick={() => setDrawer(true)} aria-haspopup="dialog" aria-expanded={drawer}>
            <SlidersHorizontal size={16} aria-hidden="true" />Filters
            {activeFilterCount > 0 ? <span className="lx-count">{activeFilterCount}</span> : null}
          </button>
          <div className="lx-sorts" role="group" aria-label="Sort stays">
            {sorts.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value}
                className={`lx-sort ${sort === value ? 'is-on' : ''}`} onClick={() => setSort(value)}>{label}</button>
            ))}
          </div>
          <p className="lx-showing" aria-live="polite">
            {!ready && hotels.length === 0 ? 'Loading stays…' : activeFilterCount > 0
              ? <>{results.length} of {pool.length} stays · <button type="button" className="lx-link" onClick={resetFilters}>Clear filters</button></>
              : <>{results.length} {results.length === 1 ? 'stay' : 'stays'}</>}
          </p>
        </div>
      </div>
      </div>

      <div className="lx-layout">
      <aside className="lx-side" aria-label="Filters">
        <div className="lx-side-head">
          <h2>Refine your stay</h2>
          {activeFilterCount > 0 ? <button type="button" className="lx-link" onClick={resetFilters}>Clear all ({activeFilterCount})</button> : null}
        </div>
        <FilterPanel filters={filters} onChange={setFilters} destination={query.destination} onDestinationChange={handleDestinationChange} pool={pool} />
      </aside>
      <main className="lx-main" aria-label="Results">
        {!ready && hotels.length === 0 ? (
          <div className="lx-grid" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="lx-skeleton" />)}
          </div>
        ) : null}

        {ready && catalogueError && hotels.length === 0 ? (
          <div className="lx-state" role="alert">
            <span className="lx-state-icon"><AlertCircle size={22} aria-hidden="true" /></span>
            <h2>We couldn’t load stays right now</h2>
            <p>{catalogueError}</p>
            <button type="button" className="lx-btn" onClick={refresh}>Try again</button>
          </div>
        ) : null}

        {ready && !(catalogueError && hotels.length === 0) && results.length === 0 ? (
          <div className="lx-state">
            <span className="lx-state-icon"><SearchX size={22} aria-hidden="true" /></span>
            {place && !hotels.some((h) => [h.name, h.location.city, h.location.region, h.location.country].join(' ').toLowerCase().includes(place.toLowerCase())) ? (
              <>
                <h2>No TriponX stays in {place} yet</h2>
                <p>We’re adding new places soon.{cities.length ? ' Until then, explore:' : ''}</p>
                {cities.length ? (
                  <div className="lx-cities">
                    {cities.map((city) => <button key={city} type="button" className="lx-chip" onClick={() => handleDestinationChange(city)}>{city}</button>)}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <h2>No stays match those filters</h2>
                <p>Try widening your budget, removing an amenity or exploring another destination.</p>
              </>
            )}
            <div className="lx-state-actions">
              <button type="button" className="lx-btn" onClick={resetFilters}>Clear filters</button>
              <Link to="/hotels" className="lx-btn is-ghost">Browse all stays</Link>
            </div>
          </div>
        ) : null}

        {results.length ? (
          <div className="lx-grid">
            {results.map((hotel, i) => (
              <LuxeCard key={hotel.id} hotel={hotel} index={i} featured={hotel.id === featuredId}
                saved={isSaved(hotel.id)} onToggleSave={() => toggleWishlist(hotel.id)}
                comparing={compare.includes(hotel.id)} compareDisabled={!compare.includes(hotel.id) && compare.length >= 3}
                onToggleCompare={() => toggleCompare(hotel.id)} />
            ))}
          </div>
        ) : null}
      </main>
      </div>

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} count={activeFilterCount} onClear={resetFilters}>
        <FilterPanel filters={filters} onChange={setFilters} destination={query.destination} onDestinationChange={handleDestinationChange} pool={pool} />
      </FilterDrawer>

      {chosen.length > 0 ? (
        <div className="lx-tray" role="region" aria-label="Compare tray">
          <span className="lx-tray-count">{chosen.length} of 3 to compare</span>
          <span className="lx-tray-names">{chosen.map((h) => h.name).join(' · ')}</span>
          <button type="button" className="lx-btn is-ghost" onClick={clearCompare}>Clear</button>
        </div>
      ) : null}
    </div>
  );
}
