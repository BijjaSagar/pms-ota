// Hotels list: pms-ota data and features (search, every filter, sorting, URL params, wishlist),
// in TriponX's own results layout (glass filter cards, horizontal result cards, map, compare tray).
import { AlertCircle, CheckCircle2, Heart, Images, SearchX, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilterPanel } from '../components/hotels/FilterPanel.jsx';
import { SearchBar } from '../components/hotels/SearchBar.jsx';
import { Photo } from '../components/Layout.jsx';
import { Stars } from '../components/ui/Badge.jsx';
import { useBooking } from '../lib/context/useBooking.js';
import { useWishlist } from '../lib/context/useWishlist.js';
import { useCatalogue } from '../lib/context/useCatalogue.js';
import { EMPTY_FILTERS, activeFilterCount as countActive, matchesFilters } from '../lib/utils/hotelFilters.js';
import { formatDate, nightsBetween, sanitizeSearch } from '../lib/utils/date.js';
import { buildHotelListingParams, hotelDetailsUrl, readSearchFromUrlParams } from '../lib/utils/hotelUrls.js';
import { isValidCurrency, useLocale } from '../lib/utils/locale.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { LuxeHotels } from '../components/hotels/LuxeHotels.jsx';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import { trackEvent } from '../lib/analytics/monitoringTracker.js';
import '../styles/hotels.css';

// Filters are worked out from the real catalogue: lib/utils/hotelFilters.js.
const defaultFilters = EMPTY_FILTERS;

const SORTS = [
  ['recommended', 'Recommended'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
  ['rating', 'Guest rating'],
];

const ratingWord = (r) => (r >= 4.8 ? 'Exceptional' : 'Excellent');


// Decorative map positions (top px, left %), one per result slot.
const MAP_POS = [[80, 18], [170, 58], [270, 28], [360, 70], [460, 22], [540, 52]];

export default function HotelsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [locale, setLocale] = useLocale();
  const { search, updateSearch } = useBooking();
  const { isSaved, toggleWishlist } = useWishlist();
  // Approved partner properties (from the API).
  const { hotels, ready, error: catalogueError, refresh } = useCatalogue();
  // Cities that really have stays, for the "no stays here yet" suggestions.
  const cities = useMemo(() => [...new Set(hotels.map((h) => h.location?.city).filter(Boolean))].slice(0, 8), [hotels]);
  const [filters, setFilters] = useState(() => {
    const type = searchParams.get('type');
    return type ? { ...defaultFilters, propertyTypes: [type] } : defaultFilters;
  });
  const [sort, setSort] = useState(() => {
    const raw = searchParams.get('sort');
    return SORTS.some(([id]) => id === raw) ? raw : 'recommended';
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compare, setCompare] = useState([]);
  const [active, setActive] = useState(null);
  const [design, setDesign] = useDesign();

  // URL params are user input: accept canonical MMT-style params (checkin/checkout/rsc/roomStayQualifier/searchText/_uCurrency)
  // as well as legacy params (checkIn/checkOut/destination), then validate and clamp.
  const urlParsed = useMemo(() => readSearchFromUrlParams(searchParams), [searchParams]);
  const query = useMemo(() => sanitizeSearch({
    destination: urlParsed.destination,
    checkIn: urlParsed.checkIn,
    checkOut: urlParsed.checkOut,
    rooms: urlParsed.rooms,
    adults: urlParsed.adults,
    kids: urlParsed.kids,
  }, {
    checkIn: search.checkIn, checkOut: search.checkOut, rooms: search.rooms, adults: search.adults, kids: search.kids,
  }), [urlParsed, search.checkIn, search.checkOut, search.rooms, search.adults, search.kids]);

  // Sync navbar currency if opened via a shared URL carrying _uCurrency (once on mount).
  useEffect(() => {
    const code = String(urlParsed.currency ?? '').toUpperCase();
    if (isValidCurrency(code) && code !== locale.currency) setLocale({ currency: code });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildListingParams = (p, nextSort = sort, typeFilter = searchParams.get('type')) =>
    buildHotelListingParams(p, { sort: nextSort, type: typeFilter, currency: locale.currency, country: locale.country });

  useEffect(() => { updateSearch(query); }, [query, updateSearch]);

  // Keep the browser URL canonical & shareable in MMT format (including live navbar currency updates).
  useEffect(() => {
    const desired = buildListingParams(query, sort, searchParams.get('type'));
    if (desired.toString() !== searchParams.toString()) {
      setSearchParams(desired, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.checkIn, query.checkOut, query.rooms, query.adults, query.kids, query.destination, sort, locale.currency, locale.country]);

  // Stays matching the destination: what the filter options and their counts are worked out from.
  const pool = useMemo(() => {
    const destination = query.destination.trim().toLowerCase();
    if (!destination) return hotels;
    return hotels.filter((hotel) => [hotel.name, hotel.location.city, hotel.location.country, hotel.location.region, ...(hotel.tags ?? [])]
      .join(' ').toLowerCase().includes(destination));
  }, [hotels, query.destination]);

  const results = useMemo(() => {
    const filtered = pool.filter((hotel) => matchesFilters(hotel, filters));
    return [...filtered].sort((a, b) => {
      switch (sort) {
        case 'price-asc': return a.pricePerNight - b.pricePerNight;
        case 'price-desc': return b.pricePerNight - a.pricePerNight;
        case 'rating': return b.rating - a.rating;
        default: return Number(b.featured) - Number(a.featured) || b.rating - a.rating;
      }
    });
  }, [pool, filters, sort]);

  const activeFilterCount = countActive(filters);

  // Filter changes are tracked once they settle (debounced), as counts only — never the filter values typed.
  // Only a real change counts: re-renders, StrictMode re-runs and the page restoring its
  // filters on load used to log a false FILTERS_CLEARED on every visit.
  const lastFiltersRef = useRef(null);
  const resultCountRef = useRef(0);
  resultCountRef.current = results.length;
  useEffect(() => {
    const snapshot = JSON.stringify(filters);
    if (lastFiltersRef.current === null) { lastFiltersRef.current = snapshot; return undefined; }
    if (lastFiltersRef.current === snapshot) return undefined;
    lastFiltersRef.current = snapshot;
    const timer = setTimeout(() => {
      trackEvent({
        actionName: activeFilterCount > 0 ? 'FILTERS_APPLIED' : 'FILTERS_CLEARED',
        moduleName: 'HOTELS',
        description: activeFilterCount > 0 ? `Applied ${activeFilterCount} filter(s)` : 'Cleared filters',
        metadata: { filterCount: activeFilterCount, resultCount: resultCountRef.current, sort },
      });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const handleSearch = (params) => {
    updateSearch(params);
    setSearchParams(buildListingParams(params, sort, null), { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleDestinationChange = (destination) => setSearchParams(buildListingParams({ ...query, destination }, sort, null), { replace: true });
  const resetFilters = () => setFilters(defaultFilters);

  const nights = nightsBetween(query.checkIn, query.checkOut);
  const chosen = hotels.filter((h) => compare.includes(h.id));
  const toggleCompare = (id) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? c : [...c, id]));
  const place = query.destination.trim();
  const designSwitch = <DesignSwitch value={design} onChange={setDesign} />;

  if (design === 'luxe') {
    return (
      <LuxeHotels
        query={query} results={results} hotels={hotels} ready={ready} catalogueError={catalogueError} refresh={refresh}
        filters={filters} setFilters={setFilters} sort={sort} setSort={setSort} sorts={SORTS}
        activeFilterCount={activeFilterCount} resetFilters={resetFilters} handleSearch={handleSearch} pool={pool}
        handleDestinationChange={handleDestinationChange} nights={nights} place={place} cities={cities}
        isSaved={isSaved} toggleWishlist={toggleWishlist} compare={compare} toggleCompare={toggleCompare}
        chosen={chosen} clearCompare={() => setCompare([])} designSwitch={designSwitch}
      />
    );
  }

  return (
    <div className="hotels-page">
      <div className="container-wide results-wrap">
        <div className="design-switch-row">{designSwitch}</div>
        <div className="hotels-search">
          <SearchBar
            key={`${query.destination}-${query.checkIn}-${query.checkOut}-${query.guests}-${query.rooms}-${query.adults}-${query.kids}`}
            initial={query}
            onSearch={handleSearch}
            variant="compact"
          />
        </div>

        <div className="section-head">
          <div>
            <p className="crumbs"><Link to="/">Home</Link> / {place || 'All destinations'}</p>
            <h1 className="h1">{results.length} {results.length === 1 ? 'stay' : 'stays'}{place ? ` in ${place}` : ' to explore'}</h1>
            <p className="section-sub">
              {formatDate(query.checkIn, 'short')} – {formatDate(query.checkOut, 'short')} · {nights} {nights === 1 ? 'night' : 'nights'} ·
              {' '}{query.guests} {query.guests === 1 ? 'guest' : 'guests'} · {query.rooms} {query.rooms === 1 ? 'room' : 'rooms'}
            </p>
          </div>
          <div className="row-gap-8 wrap center sort-row" role="group" aria-label="Sort stays">
            <span className="label-muted">Sort</span>
            {SORTS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value}
                data-track-action="SORT_RESULTS" data-track-module="HOTELS" data-track-label={`Sort: ${label}`}
                className={`seg-btn ${sort === value ? 'is-active' : ''}`} onClick={() => setSort(value)}>{label}</button>
            ))}
          </div>
        </div>

        {activeFilterCount > 0 && (
          <div className="intent-banner">
            <Sparkles size={18} color="#2F5447" aria-hidden="true" />
            <span><strong>{activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'}</strong> applied · {results.length} of {pool.length} stays match.</span>
            <button type="button" className="btn-mini" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS" data-track-label="Clear filters" onClick={resetFilters}>Clear</button>
          </div>
        )}

        <button type="button" className="btn btn-outline btn-sm filters-toggle" data-track-action="TOGGLE_FILTERS" data-track-module="HOTELS" data-track-label="Filters" aria-expanded={filtersOpen}
          aria-controls="filters" onClick={() => setFiltersOpen((v) => !v)}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          {filtersOpen ? 'Hide filters' : 'Filters'}
          {activeFilterCount > 0 && <span className="filters-count">{activeFilterCount}</span>}
        </button>

        <div className="results-layout">
          <aside id="filters" aria-label="Filters" className={`filters ${filtersOpen ? 'is-open' : ''}`}>
            <FilterPanel filters={filters} onChange={setFilters} destination={query.destination} onDestinationChange={handleDestinationChange} pool={pool} />
          </aside>

          <section aria-label="Results" className="listings">
            {!ready && hotels.length === 0 && (
              <div className="card empty-state" role="status">
                <p className="h-card">Loading stays…</p>
              </div>
            )}

            {ready && catalogueError && hotels.length === 0 && (
              <div className="card empty-state" role="alert">
                <span className="empty-icon"><AlertCircle size={22} /></span>
                <p className="h-card">We couldn’t load stays right now</p>
                <p className="muted-sm mb-16">{catalogueError}</p>
                <button type="button" className="btn btn-primary btn-sm" data-track-action="RETRY_LOAD_STAYS" data-track-module="HOTELS" onClick={refresh}>Try again</button>
              </div>
            )}

            {ready && !(catalogueError && hotels.length === 0) && results.length === 0 && (
              <div className="card empty-state">
                <span className="empty-icon"><SearchX size={22} /></span>
                {place && !hotels.some((h) => [h.name, h.location.city, h.location.region, h.location.country].join(' ').toLowerCase().includes(place.toLowerCase())) ? (
                  <>
                    <p className="h-card">No TriponX stays in {place} yet</p>
                    <p className="muted-sm mb-16">We're adding new places soon.{cities.length ? ' Until then, try one of these:' : ''}</p>
                    {cities.length > 0 && (
                      <div className="row-gap-10 wrap justify-center mb-16">
                        {cities.map((city) => (
                          <button key={city} type="button" className="btn btn-outline btn-sm" data-track-action="SELECT_SUGGESTED_DESTINATION" data-track-module="HOTELS" data-track-label={city} onClick={() => handleDestinationChange(city)}>{city}</button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="h-card">No stays match those filters</p>
                    <p className="muted-sm mb-16">Try widening your budget, removing an amenity or exploring a different destination.</p>
                  </>
                )}
                <div className="row-gap-10 wrap justify-center">
                  <button type="button" className="btn btn-primary btn-sm" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS" data-track-label="Clear filters" onClick={resetFilters}>Clear filters</button>
                  <Link to="/hotels" className="btn btn-outline btn-sm">Browse all stays</Link>
                </div>
              </div>
            )}

            {results.map((hotel, i) => {
              const saved = isSaved(hotel.id);
              const refundable = hotel.rooms.some((r) => r.refundable);
              return (
                <article key={hotel.id} className={`result-card hcard-in ${active === hotel.id ? 'is-hover' : ''}`}
                  style={{ animationDelay: `${i * 60}ms` }}
                  onMouseEnter={() => setActive(hotel.id)} onMouseLeave={() => setActive(null)}>
                  <Photo src={hotel.images[0]} eager={i < 2} label={`${hotel.name} in ${hotel.location.city}`} className="result-photo">
                    <Link to={hotelDetailsUrl(hotel, query, { rank: i + 1 })} className="result-photo-link" data-track-action="VIEW_HOTEL" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} aria-label={`View ${hotel.name}`} />
                    <Link to={`/hotels/${hotel.slug}/photos`} className="photo-count result-photos-link" data-track-action="VIEW_PHOTOS" data-track-module="HOTELS" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>
                      <Images size={12} aria-hidden="true" />1 / {hotel.images.length}
                    </Link>
                  </Photo>
                  <div className="result-body">
                    <div className="result-head">
                      <div>
                        <p className="label-muted result-type">{hotel.propertyType} · <Stars count={hotel.stars} /></p>
                        <h3 className="h3"><Link to={hotelDetailsUrl(hotel, query, { rank: i + 1 })}>{hotel.name}</Link></h3>
                        <p className="muted-sm">{hotel.location.city}, {hotel.location.country} · {hotel.distance}</p>
                      </div>
                      <button type="button" className={`icon-btn ${saved ? 'is-saved' : ''}`} aria-pressed={saved}
                        data-track-action={saved ? 'WISHLIST_REMOVE' : 'WISHLIST_ADD'} data-track-module="WISHLIST" data-track-label={hotel.name}
                        data-track-record-type="PROPERTY" data-track-record-id={hotel.id}
                        aria-label={saved ? `Remove ${hotel.name} from saved stays` : `Save ${hotel.name}`}
                        onClick={() => toggleWishlist(hotel.id)}>
                        <Heart size={18} />
                      </button>
                    </div>
                    <div className="row-gap-10 wrap center">
                      {hotel.reviewCount > 0 ? (
                        <>
                          <span className="score">{hotel.rating.toFixed(1)}</span>
                          <strong className="text-sm">{ratingWord(hotel.rating)}</strong>
                          <span className="muted-sm">· {hotel.reviewCount} reviews</span>
                        </>
                      ) : (
                        <strong className="text-sm">New on TriponX · no reviews yet</strong>
                      )}
                    </div>
                    {hotel.reviews[0] && <p className="quote">“{hotel.reviews[0].body}”</p>}
                    <div className="tag-row">{hotel.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
                    <div className="result-foot">
                      <div className="col-gap-4">
                        {refundable && <span className="cancel-ok"><CheckCircle2 size={14} aria-hidden="true" />Free cancellation on some rooms</span>}
                        <label className="compare-check">
                          <input type="checkbox" checked={compare.includes(hotel.id)} onChange={() => toggleCompare(hotel.id)}
                            disabled={!compare.includes(hotel.id) && compare.length >= 3} />Compare
                        </label>
                      </div>
                      <div className="row-gap-16 center">
                        <div className="text-right">
                          <p className="muted-xs">from</p>
                          <p className="price-lg">{formatCurrency(hotel.pricePerNight)}</p>
                          <p className="muted-xs">per night · taxes shown before you pay</p>
                        </div>
                        <Link to={hotelDetailsUrl(hotel, query, { rank: i + 1 })} className="btn btn-primary" data-track-action="VIEW_ROOMS" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>View rooms</Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <aside aria-label="Map" className="map-col">
            <div className="map">
              <svg width="100%" height="100%" viewBox="0 0 340 620" preserveAspectRatio="none" aria-hidden="true">
                <path d="M-10 140 C 80 120, 120 220, 220 200 S 330 260, 360 240" stroke="#CBD7CE" strokeWidth="26" fill="none" />
                <path d="M40 -10 C 70 160, 20 300, 120 420 S 210 560, 190 640" stroke="#F6F5F1" strokeWidth="6" fill="none" />
                <path d="M-10 470 C 100 440, 200 500, 360 430" stroke="#F6F5F1" strokeWidth="4" fill="none" />
                <path d="M250 -10 C 230 120, 300 260, 260 380" stroke="#D9E4EA" strokeWidth="10" fill="none" />
              </svg>
              <button type="button" className="map-toggle">Search as I move the map</button>
              {results.map((hotel, i) => {
                const [top, left] = MAP_POS[i % MAP_POS.length];
                return (
                  <Link key={hotel.id} to={hotelDetailsUrl(hotel, query, { rank: i + 1 })} className={`map-pin ${active === hotel.id ? 'is-active' : ''}`}
                    style={{ top, left: `${left}%` }} aria-label={`${hotel.name}, ${formatCurrency(hotel.pricePerNight)} per night`}
                    onMouseEnter={() => setActive(hotel.id)} onMouseLeave={() => setActive(null)}>
                    {formatCurrency(hotel.pricePerNight)}
                  </Link>
                );
              })}
            </div>
            <div className="card tip-card">
              <p className="h-filter">Prices look high?</p>
              <p className="muted-sm">Try “Rush deals” or “Last-minute deal” under For you, or move your dates midweek.</p>
              <Link to="/#offers" className="link-strong">See today's offers →</Link>
            </div>
          </aside>
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="compare-tray" role="region" aria-label="Compare tray">
          <span className="ct-count">{chosen.length} of 3 selected to compare</span>
          <span className="ct-names">{chosen.map((h) => h.name).join(' · ')}</span>
          <button type="button" className="btn btn-light btn-sm" data-track-action="CLEAR_COMPARE" data-track-module="HOTELS" onClick={() => setCompare([])}>Clear</button>
        </div>
      )}
    </div>
  );
}

