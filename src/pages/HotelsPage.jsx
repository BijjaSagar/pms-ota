// Hotels list: search, filters, sorting, pages and wishlist, all worked out by the server
// (GET /hotels/search) from the MMT-style URL; TriponX's own results layout (glass filter cards,
// horizontal result cards, map, compare tray). Everything the list shows lives in the URL, so a link
// or back / forward restores it: dates, guests, destination, sort, filters and page.
import { AlertCircle, CheckCircle2, Heart, Images, SearchX, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilterPanel } from '../components/hotels/FilterPanel.jsx';
import { SearchBar } from '../components/hotels/SearchBar.jsx';
import { Pagination } from '../components/hotels/Pagination.jsx';
import { Photo } from '../components/Layout.jsx';
import { Stars } from '../components/ui/Badge.jsx';
import { useBooking } from '../lib/context/useBooking.js';
import { useWishlist } from '../lib/context/useWishlist.js';
import { useCatalogue } from '../lib/context/useCatalogue.js';
import { searchHotels } from '../lib/api/catalogue.js';
import { toUserMessage } from '../lib/api/userMessage.js';
import { EMPTY_FILTERS, activeFilterCount as countActive, filtersToQuery } from '../lib/utils/hotelFilters.js';
import { formatDate, nightsBetween, sanitizeSearch } from '../lib/utils/date.js';
import { buildHotelListingParams, hotelDetailsUrl, readListingFilters, readSearchFromUrlParams, toMmtQuery } from '../lib/utils/hotelUrls.js';
import { isValidCurrency, useLocale } from '../lib/utils/locale.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { priceOf, stayTotalText } from '../lib/utils/cardPrice.js';
import { SIZES } from '../lib/utils/photoSrc.js';
import { LuxeHotels } from '../components/hotels/LuxeHotels.jsx';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import { trackEvent } from '../lib/analytics/monitoringTracker.js';
import '../styles/hotels.css';

const SORTS = [
  ['recommended', 'Recommended'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
  ['rating', 'Guest rating'],
];
const API_SORT = { recommended: 'popularity', 'price-asc': 'price-asc', 'price-desc': 'price-desc', rating: 'rating' };
const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 250;

const ratingWord = (r) => (r >= 4.8 ? 'Exceptional' : 'Excellent');

// Decorative map positions (top px, left %), one per result slot.
const MAP_POS = [[80, 18], [170, 58], [270, 28], [360, 70], [460, 22], [540, 52]];

/** One page of server results for the URL's search; the previous page stays on screen while the next loads. */
function useListing(request, refreshToken) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const key = JSON.stringify(request);
  const first = useRef(true);
  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: '' }));
    const run = () => searchHotels(request, { signal: controller.signal, fresh: refreshToken > 0 })
      .then((data) => setState({ data, loading: false, error: '' }))
      .catch((problem) => {
        if (controller.signal.aborted || problem?.name === 'AbortError') return;
        setState((s) => ({ ...s, loading: false, error: toUserMessage(problem, { fallback: 'We couldn’t load stays. Please try again.' }) }));
      });
    // The first search runs at once; later changes (typing, ticking filters, dragging the budget) settle first.
    const timer = setTimeout(run, first.current ? 0 : SEARCH_DEBOUNCE_MS);
    first.current = false;
    return () => { clearTimeout(timer); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshToken]);
  return state;
}

/** For a destination with no stays: other places that have some (one small popular search). */
function useElsewhere(enabled, query) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    searchHotels({
      checkIn: query.checkIn, checkOut: query.checkOut, rooms: query.rooms, adults: query.adults, kids: query.kids,
      sort: 'popularity', limit: 40,
    }, { signal: controller.signal })
      .then((data) => { setItems(data.items.filter((h) => !h.soldOut)); setTotal(data.total ?? data.items.length); })
      .catch(() => { if (!controller.signal.aborted) { setItems([]); setTotal(0); } });
    return () => controller.abort();
  }, [enabled, query.checkIn, query.checkOut, query.rooms, query.adults, query.kids]);
  return { items, total };
}

export default function HotelsPage() {
  const [searchParams] = useSearchParams();
  const [locale, setLocale] = useLocale();
  const { search, updateSearch } = useBooking();
  const { isSaved, toggleWishlist } = useWishlist();
  const { store, refreshToken, refresh } = useCatalogue();
  const sort = useMemo(() => {
    const raw = searchParams.get('sort');
    return SORTS.some(([id]) => id === raw) ? raw : 'recommended';
  }, [searchParams]);
  const { filters, page } = useMemo(() => {
    const read = readListingFilters(searchParams);
    return { filters: { ...EMPTY_FILTERS, ...read.filters }, page: read.page };
  }, [searchParams]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compareCards, setCompareCards] = useState([]);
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

  const navigate = useNavigate();
  // Writes the query MMT-style (sorted keys, literal "~", %20 for spaces); setSearchParams would re-encode it.
  const writeQuery = (params, { push = false } = {}) => navigate({ search: `?${toMmtQuery(params)}` }, { replace: !push });
  const buildListingParams = (p, { nextSort = sort, nextFilters = filters, nextPage = page } = {}) =>
    buildHotelListingParams(p, { sort: nextSort, currency: locale.currency, country: locale.country, filters: nextFilters, page: nextPage });

  useEffect(() => { updateSearch(query); }, [query, updateSearch]);

  // Keep the browser URL canonical & shareable in MMT format (including live navbar currency updates).
  useEffect(() => {
    const desired = buildListingParams(query);
    if (desired.toString() !== searchParams.toString()) writeQuery(desired);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.checkIn, query.checkOut, query.rooms, query.adults, query.kids, query.destination, sort, filters, page, locale.currency, locale.country]);

  // What the server is asked for: only values that come from the URL.
  const request = useMemo(() => ({
    checkIn: query.checkIn,
    checkOut: query.checkOut,
    rooms: query.rooms,
    adults: query.adults,
    kids: query.kids,
    // Only the text: the URL's locusId / city codes are built in the browser from the name (MMT look only).
    searchText: query.destination.trim() || undefined,
    sort: API_SORT[sort],
    ...filtersToQuery(filters),
    page,
    limit: PAGE_SIZE,
  }), [query, sort, filters, page]);
  const { data, loading, error } = useListing(request, refreshToken);
  const results = useMemo(() => data?.items ?? [], [data]);
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const facets = data?.facets ?? null;
  const ready = Boolean(data) || Boolean(error);

  // Every card shown is known to the catalogue (wishlist hearts, hotel codes in links).
  useEffect(() => { store.rememberCards(results); }, [results, store]);
  // A page past the end (fewer results now): go to the last page.
  useEffect(() => {
    if (data && data.totalPages >= 1 && page > data.totalPages) writeQuery(buildListingParams(query, { nextPage: data.totalPages }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const activeFilterCount = countActive(filters);
  const place = query.destination.trim();
  // Nothing at all for this destination (not just for these filters): its own "coming soon" state.
  const noStaysHere = Boolean(data && !loading && place && total === 0 && activeFilterCount === 0);
  const elsewhere = useElsewhere(noStaysHere, query);
  const cities = useMemo(() => [...new Set(elsewhere.items.map((h) => h.location?.city).filter(Boolean))].slice(0, 8), [elsewhere.items]);

  // Filter changes are tracked once they settle (debounced), as counts only — never the filter values typed.
  // Only a real change counts: re-renders and StrictMode re-runs never log a false FILTERS_CLEARED.
  const lastFiltersRef = useRef(null);
  const resultCountRef = useRef(0);
  resultCountRef.current = total;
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

  // Filters / sort / destination start again from page 1; the URL changes at once, the search settles (250 ms).
  const setFilters = (next) => {
    const value = typeof next === 'function' ? next(filters) : next;
    writeQuery(buildListingParams(query, { nextFilters: value, nextPage: 1 }));
  };
  const setSort = (value) => writeQuery(buildListingParams(query, { nextSort: value, nextPage: 1 }));
  const resultsTopRef = useRef(null);
  const goToPage = useCallback((n) => {
    writeQuery(buildListingParams(query, { nextPage: n }), { push: true });
    const top = resultsTopRef.current?.getBoundingClientRect().top;
    if (typeof top === 'number') window.scrollTo({ top: Math.max(0, window.scrollY + top - 120), behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, sort, filters, locale.currency, locale.country]);

  const handleSearch = (params) => {
    updateSearch(params);
    writeQuery(buildListingParams(params, { nextPage: 1 }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleDestinationChange = (destination) => writeQuery(buildListingParams({ ...query, destination }, { nextPage: 1 }));
  const resetFilters = () => setFilters(EMPTY_FILTERS);

  const nights = nightsBetween(query.checkIn, query.checkOut);
  const compare = compareCards.map((h) => h.id);
  const chosen = compareCards;
  const toggleCompare = (hotel) => setCompareCards((c) => (c.some((h) => h.id === hotel.id)
    ? c.filter((h) => h.id !== hotel.id)
    : c.length >= 3 ? c : [...c, hotel]));
  const designSwitch = <DesignSwitch value={design} onChange={setDesign} />;
  const pager = <Pagination page={data?.page ?? page} totalPages={totalPages} onPage={goToPage} busy={loading} />;

  if (design === 'luxe') {
    return (
      <LuxeHotels
        query={query} results={results} total={total} ready={ready} loading={loading} error={error} refresh={refresh}
        filters={filters} setFilters={setFilters} facets={facets} sort={sort} setSort={setSort} sorts={SORTS}
        activeFilterCount={activeFilterCount} resetFilters={resetFilters} handleSearch={handleSearch}
        handleDestinationChange={handleDestinationChange} nights={nights} place={place}
        noStaysHere={noStaysHere} elsewhere={elsewhere.items} elsewhereTotal={elsewhere.total}
        isSaved={isSaved} toggleWishlist={toggleWishlist} compare={compare} toggleCompare={toggleCompare}
        chosen={chosen} clearCompare={() => setCompareCards([])} designSwitch={designSwitch}
        pager={pager} resultsTopRef={resultsTopRef} firstIndex={((data?.page ?? page) - 1) * PAGE_SIZE}
      />
    );
  }

  const firstIndex = ((data?.page ?? page) - 1) * PAGE_SIZE;
  const shownFrom = total ? firstIndex + 1 : 0;
  const shownTo = firstIndex + results.length;

  return (
    <div className="hotels-page">
      <div className="container-wide results-wrap">
        <div className="design-switch-row">{designSwitch}</div>
        <div className="hotels-search">
          <SearchBar
            key={`${query.destination}-${query.checkIn}-${query.checkOut}-${query.guests}-${query.rooms}-${query.adults}-${query.kids}`}
            initial={query}
            onSearch={handleSearch}
            searchOnClear
            variant="compact"
          />
        </div>

        <div className="section-head" ref={resultsTopRef}>
          <div>
            <p className="crumbs"><Link to="/">Home</Link> / {place || 'All destinations'}</p>
            <h1 className="h1" aria-live="polite">
              {!data ? 'Finding stays…' : <>{total} {total === 1 ? 'stay' : 'stays'}{place ? ` in ${place}` : ' to explore'}</>}
            </h1>
            <p className="section-sub">
              {formatDate(query.checkIn, 'short')} – {formatDate(query.checkOut, 'short')} · {nights} {nights === 1 ? 'night' : 'nights'} ·
              {' '}{query.guests} {query.guests === 1 ? 'guest' : 'guests'} · {query.rooms} {query.rooms === 1 ? 'room' : 'rooms'}
              {totalPages > 1 ? <> · showing {shownFrom}–{shownTo}</> : null}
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
            <span><strong>{activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'}</strong> applied · {total} {total === 1 ? 'stay matches' : 'stays match'}.</span>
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
            <FilterPanel filters={filters} onChange={setFilters} destination={query.destination} onDestinationChange={handleDestinationChange} facets={facets} />
          </aside>

          <section aria-label="Results" className="listings" aria-busy={loading}>
            {!data && !error && (
              <div className="card empty-state" role="status">
                <p className="h-card">Loading stays…</p>
              </div>
            )}

            {error && !loading && (
              <div className="card empty-state" role="alert">
                <span className="empty-icon"><AlertCircle size={22} /></span>
                <p className="h-card">We couldn’t load stays right now</p>
                <p className="muted-sm mb-16">{error}</p>
                <button type="button" className="btn btn-primary btn-sm" data-track-action="RETRY_LOAD_STAYS" data-track-module="HOTELS" onClick={refresh}>Try again</button>
              </div>
            )}

            {data && !error && !loading && results.length === 0 && (
              <div className="card empty-state">
                <span className="empty-icon"><SearchX size={22} /></span>
                {noStaysHere ? (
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
                  {activeFilterCount > 0 ? <button type="button" className="btn btn-primary btn-sm" data-track-action="CLEAR_FILTERS" data-track-module="HOTELS" data-track-label="Clear filters" onClick={resetFilters}>Clear filters</button> : null}
                  <Link to="/hotels" className="btn btn-outline btn-sm">Browse all stays</Link>
                </div>
              </div>
            )}

            {results.map((hotel, i) => {
              const saved = isSaved(hotel.id);
              const rank = firstIndex + i + 1;
              const href = hotelDetailsUrl(hotel, query, { rank });
              const money = priceOf(hotel);
              const totalText = stayTotalText(hotel, formatCurrency);
              const city = hotel.location?.city ?? '';
              return (
                <article key={hotel.id} className={`result-card hcard-in ${hotel.soldOut ? 'is-soldout' : ''} ${active === hotel.id ? 'is-hover' : ''}`}
                  style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}
                  onMouseEnter={() => setActive(hotel.id)} onMouseLeave={() => setActive(null)}>
                  <Photo src={hotel.image ?? hotel.images?.[0]} eager={i === 0} sizes={SIZES.listing} label={`${hotel.name}${city ? ` in ${city}` : ''}`} className="result-photo">
                    <Link to={href} className="result-photo-link" data-track-action="VIEW_HOTEL" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} aria-label={`View ${hotel.name}`} />
                    {hotel.images?.length ? (
                      <Link to={`/hotels/${hotel.slug}/photos`} className="photo-count result-photos-link" data-track-action="VIEW_PHOTOS" data-track-module="HOTELS" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>
                        <Images size={12} aria-hidden="true" />1 / {hotel.images.length}
                      </Link>
                    ) : null}
                  </Photo>
                  <div className="result-body">
                    <div className="result-head">
                      <div>
                        <p className="label-muted result-type">{hotel.propertyType}{hotel.stars ? <> · <Stars count={hotel.stars} /></> : null}</p>
                        <h3 className="h3"><Link to={href}>{hotel.name}</Link></h3>
                        <p className="muted-sm">{[city, hotel.location?.country].filter(Boolean).join(', ')}{hotel.distance ? ` · ${hotel.distance}` : ''}</p>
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
                          <span className="score">{Number(hotel.rating).toFixed(1)}</span>
                          <strong className="text-sm">{ratingWord(hotel.rating)}</strong>
                          <span className="muted-sm">· {hotel.reviewCount} reviews</span>
                        </>
                      ) : (
                        <strong className="text-sm">New on TriponX · no reviews yet</strong>
                      )}
                    </div>
                    {hotel.popularAmenities?.length ? (
                      <div className="tag-row">{hotel.popularAmenities.slice(0, 5).map((a) => <span key={a} className="tag">{a}</span>)}</div>
                    ) : null}
                    {hotel.tags?.length ? <div className="tag-row">{hotel.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div> : null}
                    <div className="result-foot">
                      <div className="col-gap-4">
                        {hotel.freeCancellation && <span className="cancel-ok"><CheckCircle2 size={14} aria-hidden="true" />Free cancellation on some rooms</span>}
                        <label className="compare-check">
                          <input type="checkbox" checked={compare.includes(hotel.id)} onChange={() => toggleCompare(hotel)}
                            disabled={!compare.includes(hotel.id) && compare.length >= 3} />Compare
                        </label>
                      </div>
                      <div className="row-gap-16 center">
                        {hotel.soldOut ? (
                          <p className="result-soldout">Sold out for these dates</p>
                        ) : money.perNight != null ? (
                          <div className="text-right">
                            <p className="muted-xs">from</p>
                            {money.original ? <p className="muted-xs"><s>{formatCurrency(money.original)}</s></p> : null}
                            <p className="price-lg">{formatCurrency(money.perNight)}</p>
                            <p className="muted-xs">per night · taxes shown before you pay</p>
                            {totalText ? <p className="result-total">{totalText}</p> : null}
                          </div>
                        ) : null}
                        <Link to={href} className="btn btn-primary" data-track-action="VIEW_ROOMS" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>{hotel.soldOut ? 'Change dates' : 'View rooms'}</Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}

            {pager}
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
              {/* Pins for the stays on this page only. */}
              {results.filter((h) => !h.soldOut && priceOf(h).perNight != null).map((hotel, i) => {
                const [top, left] = MAP_POS[i % MAP_POS.length];
                const perNight = priceOf(hotel).perNight;
                return (
                  <Link key={hotel.id} to={hotelDetailsUrl(hotel, query, { rank: firstIndex + i + 1 })} className={`map-pin ${active === hotel.id ? 'is-active' : ''}`}
                    style={{ top, left: `${left}%` }} aria-label={`${hotel.name}, ${formatCurrency(perNight)} per night`}
                    onMouseEnter={() => setActive(hotel.id)} onMouseLeave={() => setActive(null)}>
                    {formatCurrency(perNight)}
                  </Link>
                );
              })}
            </div>
            <div className="card tip-card">
              <p className="h-filter">Prices look high?</p>
              <p className="muted-sm">Try “Only stays with a deal” under Deals &amp; offers, or move your dates midweek.</p>
              <Link to="/#offers" className="link-strong">See today's offers →</Link>
            </div>
          </aside>
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="compare-tray" role="region" aria-label="Compare tray">
          <span className="ct-count">{chosen.length} of 3 selected to compare</span>
          <span className="ct-names">{chosen.map((h) => h.name).join(' · ')}</span>
          <button type="button" className="btn btn-light btn-sm" data-track-action="CLEAR_COMPARE" data-track-module="HOTELS" onClick={() => setCompareCards([])}>Clear</button>
        </div>
      )}
    </div>
  );
}
