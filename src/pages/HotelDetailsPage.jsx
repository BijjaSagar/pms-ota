// Hotel details — TriponX stay-page layout, with pms-ota's data and features
// (room selection -> booking context -> /checkout, lightbox, OpenStreetMap, reviews, policies,
// capacity warning, wishlist).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { HeartIcon, InfoIcon, ShareIcon } from '../components/Icons.jsx';
import { AmenityIcon } from '../components/hotels/AmenityIcon.jsx';
import { Gallery } from '../components/hotels/Gallery.jsx';
import { ReviewList } from '../components/hotels/ReviewList.jsx';
import { RoomCard } from '../components/hotels/RoomCard.jsx';
import { SearchBar } from '../components/hotels/SearchBar.jsx';
import { Stars } from '../components/ui/Badge.jsx';
import { useAuth } from '../lib/context/useAuth.js';
import { useBooking } from '../lib/context/useBooking.js';
import { useWishlist } from '../lib/context/useWishlist.js';
import { useCatalogue } from '../lib/context/useCatalogue.js';
import { useHotel } from '../lib/context/useHotel.js';
import { fetchStayQuote, searchHotels } from '../lib/api/catalogue.js';
import { nightlyRatesLabel } from '../lib/utils/nightlyRates.js';
import { isRoomUnavailable, StayUnavailableNotice, unavailableLabel } from '../components/booking/StayUnavailableNotice.jsx';
import { recordHotelVisit } from '../lib/api/analytics.js';
import { getHotelReviews } from '../lib/api/reviews.js';
import { formatDate, formatPolicyTime, nightsBetween, sanitizeSearch } from '../lib/utils/date.js';
import { evaluateOccupancy, getRoomOccupancyLimits } from '../lib/utils/occupancy.js';
import { buildHotelDetailsParams, hotelListingUrl, hotelReviewUrl, readSearchFromUrlParams, toMmtQuery } from '../lib/utils/hotelUrls.js';
import { isValidCurrency, useLocale } from '../lib/utils/locale.js';
import { calculatePrice, formatCurrency, TAX_RATE } from '../lib/utils/pricing.js';
import { PortalModal } from '../components/profile/PortalModal.jsx';
import NotFoundPage from './NotFoundPage.jsx';
import { stayOfferDiscount } from '../lib/utils/offers.js';
import { LuxeStay } from '../components/hotels/LuxeStay.jsx';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import '../styles/hotel-details.css';

const pct = (r) => `${Math.round(r * 100)}%`;
/** Key amenities shown on the page; the rest open in "Show all amenities". */
const POPULAR_SHOWN = 8;

export default function HotelDetailsPage() {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [locale, setLocale] = useLocale();
  const slug = searchParams.get('hotelId') || params.slug;
  const navigate = useNavigate();
  const { search, selectedHotel, selectedRoom, selectRoom, updateSearch } = useBooking();
  const [design, setDesign] = useDesign();
  const { isSaved, toggleWishlist } = useWishlist();
  // This hotel only, loaded on demand by public hotel code or slug.
  const { hotel, loading: hotelLoading, error: hotelError, notFound, retry } = useHotel(slug);
  const { store } = useCatalogue();
  const similar = useSimilarStays(design === 'luxe' ? hotel : null, search, store);
  const [shared, setShared] = useState(false);
  const [allAmenities, setAllAmenities] = useState(false);
  const closeAmenities = useCallback(() => setAllAmenities(false), []);
  const { isAuthenticated, authOpen, openAuth } = useAuth();
  // Set when a signed-out guest clicks Reserve: once they sign in, continue to checkout.
  const reservePending = useRef(false);

  // Hydrate search dates/guests/currency once if the visitor opened a shared /hotels/hotel-details?... link.
  const hydratedUrlRef = useRef(false);
  useEffect(() => {
    if (hydratedUrlRef.current) return;
    hydratedUrlRef.current = true;
    const parsed = readSearchFromUrlParams(searchParams);
    const code = String(parsed.currency ?? '').toUpperCase();
    if (isValidCurrency(code) && code !== locale.currency) setLocale({ currency: code });
    const hasSearchInUrl = Boolean(parsed.checkIn || parsed.checkOut || parsed.rooms || parsed.adults || parsed.kids);
    if (!hasSearchInUrl) return;
    const fromUrl = sanitizeSearch({
      destination: parsed.destination || search.destination,
      checkIn: parsed.checkIn,
      checkOut: parsed.checkOut,
      rooms: parsed.rooms,
      adults: parsed.adults,
      kids: parsed.kids,
    }, search);
    updateSearch(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isAuthenticated && reservePending.current) {
      reservePending.current = false;
      const roomToBook = (selectedHotel?.id === hotel?.id && selectedRoom) ? selectedRoom : hotel?.rooms?.[0];
      navigate(hotel && roomToBook
        ? hotelReviewUrl(hotel, roomToBook, search, { rank: searchParams.get('rank') ?? undefined })
        : '/hotels/hotel-review');
    }
  }, [isAuthenticated, navigate, hotel, selectedHotel?.id, selectedRoom, search, searchParams]);

  // Closing the popup without signing in cancels the pending reservation.
  useEffect(() => { if (!authOpen && !isAuthenticated) reservePending.current = false; }, [authOpen, isAuthenticated]);

  const visitedSlugRef = useRef('');
  const [liveReviews, setLiveReviews] = useState(null);

  // Keep the browser URL canonical & shareable in MMT style (/hotels/hotel-details?checkin=...&hotelId=...&_uCurrency=...).
  useEffect(() => {
    if (!hotel?.slug) return;
    const desired = buildHotelDetailsParams(hotel, search, {
      currency: locale.currency,
      rank: searchParams.get('rank') ?? undefined,
    });
    if (desired.toString() !== searchParams.toString()) {
      // MMT-style query (sorted keys, literal "~", %20); setSearchParams would re-encode it.
      navigate({ search: `?${toMmtQuery(desired)}` }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotel?.slug, search.checkIn, search.checkOut, search.rooms, search.adults, search.kids, search.destination, locale.currency]);

  useEffect(() => {
    if (!hotel?.slug) {
      setLiveReviews(null);
      return undefined;
    }
    const controller = new AbortController();
    getHotelReviews(hotel.slug, { signal: controller.signal })
      .then((data) => setLiveReviews(data))
      .catch((err) => {
        if (err?.name !== 'AbortError') setLiveReviews(null);
      });
    return () => controller.abort();
  }, [hotel?.slug]);

  useEffect(() => {
    if (!hotel?.isPartnerProperty || !hotel.slug) return;
    if (visitedSlugRef.current === hotel.slug) return;
    visitedSlugRef.current = hotel.slug;
    const stayNights = nightsBetween(search.checkIn, search.checkOut);
    const guestType =
      search.kids > 0 ? 'FAMILY' : search.adults === 1 ? 'SOLO' : search.adults === 2 ? 'COUPLE' : 'GROUP';
    const rawRank = Number(searchParams.get('rank'));
    const searchRank = Number.isInteger(rawRank) && rawRank >= 1 && rawRank <= 1000 ? rawRank : undefined;
    recordHotelVisit(hotel.slug, {
      ...(search.checkIn ? { checkIn: search.checkIn } : {}),
      ...(stayNights >= 1 && stayNights <= 60 ? { nights: stayNights } : {}),
      guestType,
      ...(searchRank ? { searchRank } : {}),
    }).catch(() => {});
  }, [hotel?.isPartnerProperty, hotel?.slug, search.checkIn, search.checkOut, search.adults, search.kids]);

  // The server's night-by-night price of the chosen room & plan (weekend / calendar rates,
  // extra guests, offers): the same total checkout charges. Until it arrives (or for a
  // hotel the server cannot quote) the page shows the local estimate below.
  const quoteRoom = hotel?.rooms?.length
    ? ((selectedHotel?.id === hotel.id && selectedRoom) || hotel.rooms.reduce(
      (cheapest, room) => (room.pricePerNight < cheapest.pricePerNight ? room : cheapest),
      hotel.rooms[0],
    ))
    : null;
  const quoteKey = hotel?.isPartnerProperty && quoteRoom && search.checkIn && search.checkOut
    ? [hotel.slug, quoteRoom.id, quoteRoom.ratePlan ?? 'EP', search.checkIn, search.checkOut, search.rooms, search.adults, search.kids].join('|')
    : '';
  const [stayQuote, setStayQuote] = useState({ key: '', price: null, problem: null });
  useEffect(() => {
    if (!quoteKey) return undefined;
    const [qSlug, roomId, ratePlan, checkIn, checkOut, rooms, adults, kids] = quoteKey.split('|');
    const controller = new AbortController();
    fetchStayQuote(qSlug, {
      roomId, ratePlan, checkIn, checkOut,
      rooms: Number(rooms), adults: Number(adults), kids: Number(kids),
    }, { signal: controller.signal })
      .then((data) => setStayQuote({ key: quoteKey, price: data?.price ?? null, problem: null }))
      .catch((err) => { if (err?.name !== 'AbortError') setStayQuote({ key: quoteKey, price: null, problem: err }); });
    return () => controller.abort();
  }, [quoteKey]);

  // Arriving from checkout's "room unavailable" notice: show the rooms or the dates.
  const location = useLocation();
  const focusRef = useRef(location.state?.focus ?? null);
  useEffect(() => {
    if (!hotel?.slug || !focusRef.current) return undefined;
    const focus = focusRef.current;
    // Cleared only once a scroll has run (React dev mode runs effects twice).
    // The app scrolls to the top on navigation and the page fixes its own URL right after
    // loading, which can undo one scroll: try again until the target is in view.
    const target = () => (focus === 'rooms'
      ? document.getElementById('ls-rooms') ?? document.getElementById('rooms')
      : document.querySelector('.ls-when input[type="date"]'));
    const timers = [300, 800, 1500].map((delay, i) => setTimeout(() => {
      const el = target();
      if (!el) { if (focus === 'dates' && i === 0) window.scrollTo({ top: 0 }); return; }
      const top = el.getBoundingClientRect().top;
      if (i > 0 && top > -40 && top < window.innerHeight * 0.6) return; // already there
      focusRef.current = null;
      el.scrollIntoView({ behavior: i === 0 ? 'smooth' : 'auto', block: focus === 'rooms' ? 'start' : 'center' });
      if (focus === 'dates') el.focus({ preventScroll: true });
    }, delay));
    return () => timers.forEach(clearTimeout);
  }, [hotel?.slug]);

  // The property may still be loading from the API.
  if (!hotel && hotelLoading) return <StaySkeleton />;
  if (!hotel && hotelError && !notFound) {
    return (
      <div className="container stay-wrap">
        <div className="card empty-state" role="alert">
          <p className="h-card">We couldn’t load this stay</p>
          <p className="muted-sm mb-16">{hotelError}</p>
          <button type="button" className="btn btn-primary btn-sm" data-track-action="RETRY_LOAD_STAY" data-track-module="HOTELS" onClick={retry}>Try again</button>
        </div>
      </div>
    );
  }
  if (!hotel || hotel.rooms.length === 0) return <NotFoundPage />;

  const isCurrentHotel = selectedHotel?.id === hotel.id;
  const defaultRoom = hotel.rooms.reduce(
    (cheapest, room) => (room.pricePerNight < cheapest.pricePerNight ? room : cheapest),
    hotel.rooms[0],
  );
  const activeRoom = isCurrentHotel && selectedRoom ? selectedRoom : defaultRoom;
  const nights = nightsBetween(search.checkIn, search.checkOut);
  const nightsText = `${nights} ${nights === 1 ? 'night' : 'nights'}`;
  const roomOccupancyLimits = getRoomOccupancyLimits(activeRoom);
  const occupancy = evaluateOccupancy(search, roomOccupancyLimits);
  const guestsOverCapacity = occupancy.overCapacity;
  // The hotel's margin offer for these nights (same rule as the server price).
  const offer = stayOfferDiscount(hotel, activeRoom, search.checkIn, search.checkOut, search.rooms);
  const estimate = calculatePrice(activeRoom, search.checkIn, search.checkOut, {
    rooms: search.rooms,
    propertyDiscount: offer.amount,
    propertyDiscountPercent: offer.percent,
    propertyDiscountLabel: offer.offer ? `${offer.offer.name} · ${offer.percent}% off` : null,
  });
  const quoted = stayQuote.key === quoteKey && quoteKey ? stayQuote.price : null;
  // Sold out / not on sale on a night of the stay (server quote 409 ROOM_UNAVAILABLE).
  const unavailable = stayQuote.key === quoteKey && quoteKey && isRoomUnavailable(stayQuote.problem) ? stayQuote.problem : null;
  const price = quoted ? { ...estimate, ...quoted } : estimate;
  const perNightAfterOffer = price.propertyDiscount > 0
    ? Math.round((price.roomTotal - price.propertyDiscount) / Math.max(1, price.nights * price.rooms))
    : activeRoom.pricePerNight;
  const saved = isSaved(hotel.id);
  const { policies } = hotel;
  // A new property may have no map pin.
  const { lat, lng } = hotel.coordinates ?? {};
  const hasMap = typeof lat === 'number' && typeof lng === 'number';
  const bbox = hasMap ? `${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}` : '';
  const hasReviews = hotel.reviewCount > 0;
  // Approved properties send key amenities and category groups.
  const popularAmenities = (hotel.popularAmenities ?? hotel.amenities).slice(0, POPULAR_SHOWN);
  const amenityGroups = hotel.amenityGroups ?? [{ category: 'Amenities', items: hotel.amenities }];
  const amenityTotal = hotel.amenities.length;

  const handleSelectRoom = (room) => {
    selectRoom(hotel, room);
    document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // The owner switched online bookings off (Partner Hub > Settings): the listing stays, booking does not.
  const closedForBookings = hotel.acceptingBookings === false;

  const handleReserve = () => {
    if (closedForBookings || unavailable || guestsOverCapacity) return;
    if (!isCurrentHotel || !selectedRoom) selectRoom(hotel, activeRoom);
    if (!isAuthenticated) {
      // Sign-in is asked for only here, on the Reserve click.
      reservePending.current = true;
      openAuth('login', 'Sign in to complete your booking.');
      return;
    }
    navigate(hotelReviewUrl(hotel, activeRoom, search, { rank: searchParams.get('rank') ?? undefined }));
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: hotel.name, url });
      else { await navigator.clipboard?.writeText(url); setShared(true); setTimeout(() => setShared(false), 2000); }
    } catch { /* share sheet dismissed */ }
  };

  const facts = [
    ['Check-in', formatPolicyTime(policies.checkIn)],
    ['Check-out', formatPolicyTime(policies.checkOut)],
    ['Guest rating', hasReviews ? `${hotel.rating.toFixed(1)} / 5` : 'New · no reviews yet'],
    ['Location', hotel.distance],
  ].filter(([, value]) => value);
  const goodToKnow = [policies.cancellation, policies.children, policies.pets]
    .filter(Boolean);

  const designSwitch = <DesignSwitch value={design} onChange={setDesign} />;

  const propertyLabel = `${hotel.name}${hotel.location?.city ? `, ${hotel.location.city}` : ''}`;
  const staySearchInitial = { ...search, destination: propertyLabel };
  const handleStaySearch = (next) => {
    const dest = String(next.destination ?? '').trim();
    const norm = dest.toLowerCase();
    const sameProperty = !norm || norm === propertyLabel.toLowerCase() || norm === hotel.name.toLowerCase();
    updateSearch({
      ...next,
      destination: sameProperty ? (search.destination || hotel.location?.city || '') : dest,
    });
    if (sameProperty) return;
    // Picking a hotel suggestion goes straight to that hotel (SearchBar); typed text opens the listing.
    navigate(hotelListingUrl({ ...next, destination: dest }));
  };

  if (design === 'luxe') {
    return (
      <LuxeStay
        hotel={hotel} search={search} updateSearch={updateSearch}
        staySearchInitial={staySearchInitial} onStaySearch={handleStaySearch}
        activeRoom={activeRoom} price={price}
        nights={nights} nightsText={nightsText} saved={saved} onToggleSave={() => toggleWishlist(hotel.id)}
        onShare={handleShare} shared={shared} closedForBookings={closedForBookings} guestsOverCapacity={guestsOverCapacity}
        occupancyReason={occupancy.reason} occupancyLimits={roomOccupancyLimits}
        unavailable={unavailable}
        onChooseRoom={(room) => selectRoom(hotel, room)} onReserve={handleReserve} designSwitch={designSwitch} similar={similar}
      />
    );
  }

  return (
    <div className="container stay-wrap">
      <div className="design-switch-row hd-design-switch">{designSwitch}</div>
      <div className="mb-20">
        <SearchBar
          key={`${hotel.slug}-${activeRoom?.id ?? ''}-${search.checkIn}-${search.checkOut}-${search.adults}-${search.kids}-${search.rooms}`}
          initial={staySearchInitial}
          onSearch={handleStaySearch}
          variant="compact"
          destinationLabel="City, area or property"
          destinationPlaceholder="City, area or property"
          submitLabel="Search"
          occupancyLimits={roomOccupancyLimits}
        />
      </div>
      <div className="section-head">
        <div>
          <div className="row-gap-8 wrap mb-12">
            {hotel.featured && <span className="pill pill-sage">Guest favourite</span>}
            <span className="pill pill-outline">{hotel.propertyType}</span>
            <span className="pill pill-outline"><Stars count={hotel.stars} /></span>
            {hotel.tags.map((t) => <span key={t} className="pill pill-outline">{t}</span>)}
          </div>
          <h1 className="display-md">{hotel.name}</h1>
          <p className="section-sub">{hotel.address}{hasMap && <> · <a href="#map" className="link-strong">Show on map</a></>}</p>
        </div>
        <div className="row-gap-10">
          <button type="button" className="btn btn-outline btn-sm" data-track-action="SHARE_HOTEL" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={handleShare}><ShareIcon size={16} />{shared ? 'Link copied' : 'Share'}</button>
          <button type="button" className={`btn btn-outline btn-sm ${saved ? 'hd-saved' : ''}`} aria-pressed={saved} data-track-action={saved ? 'WISHLIST_REMOVE' : 'WISHLIST_ADD'} data-track-module="WISHLIST" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={() => toggleWishlist(hotel.id)}>
            <HeartIcon size={16} />{saved ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>

      <Gallery images={hotel.images} name={hotel.name} photosLink={`/hotels/${hotel.slug}/photos`} />

      <div className="stay-layout">
        <div className="stay-main">
          <div className="grid-auto-150">
            {facts.map(([k, v]) => (
              <div key={k} className="card fact"><p className="label-muted">{k}</p><p className="fact-v">{v}</p></div>
            ))}
          </div>

          <section>
            <h2 className="h2-sm mb-12">About this stay</h2>
            <p className="about mb-12"><strong>{hotel.tagline}.</strong> {hotel.description}</p>
            {String(hotel.story ?? '').split(/\r?\n+/).map((p) => p.trim()).filter(Boolean).map((p, i) => (
              <p key={i} className="about hd-story mb-12">{p}</p>
            ))}
          </section>

          {hotel.highlights.length > 0 && (
            <section>
              <h2 className="h2-sm mb-16">Why guests love it</h2>
              <div className="grid-auto-200 gap-12">
                {hotel.highlights.map((h) => (
                  <div key={h.title} className="card hd-highlight">
                    <span className="amenity-icon hd-hl-icon"><AmenityIcon name={h.icon} size={18} /></span>
                    <p className="h-card">{h.title}</p>
                    <p className="muted-sm">{h.description}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="good-to-know">
            <h2 className="h-card-lg">Good to know before you book</h2>
            <div className="grid-auto-260 gap-14">
              {goodToKnow.map((t) => <p key={t} className="gtk-item"><InfoIcon size={18} color="#8A5A33" />{t}</p>)}
            </div>
            {policies.houseRules?.length > 0 && (
              <div className="tag-row mt-14">{policies.houseRules.map((r) => <span key={r} className="pill pill-outline">{r}</span>)}</div>
            )}
          </section>

          <section id="rooms" className="hd-anchor">
            <div className="section-head">
              <h2 className="h2-sm">Choose your room</h2>
              <p className="muted-sm">{formatDate(search.checkIn, 'short')} – {formatDate(search.checkOut, 'short')} · {nightsText} · {search.guests} {search.guests === 1 ? 'guest' : 'guests'} · best rate guaranteed</p>
            </div>
            <div className="col-gap-14" role="radiogroup" aria-label="Room">
              {hotel.rooms.map((room) => (
                <RoomCard key={room.id} room={room} nights={nights} selected={activeRoom.id === room.id} onSelect={handleSelectRoom} />
              ))}
            </div>
          </section>

          <section>
            <ReviewList
              reviews={liveReviews?.reviews ?? hotel.reviews}
              rating={liveReviews?.rating ?? hotel.rating}
              reviewCount={liveReviews?.reviewCount ?? hotel.reviewCount}
              aspectRatings={liveReviews?.aspectRatings ?? hotel.aspectRatings}
            />
          </section>

          <section>
            <h2 className="h2-sm mb-16">What's included</h2>
            <div className="grid-auto-200 gap-12">
              {popularAmenities.map((a) => (
                <div key={a} className="amenity"><span className="amenity-icon"><AmenityIcon name={a} size={16} /></span>{a}</div>
              ))}
            </div>
            {amenityTotal > popularAmenities.length && (
              <button type="button" className="btn btn-outline btn-sm mt-14" aria-haspopup="dialog" data-track-action="VIEW_AMENITIES" data-track-module="HOTELS" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}
                onClick={() => setAllAmenities(true)}>
                Show all {amenityTotal} amenities
              </button>
            )}
          </section>

          {allAmenities && (
            <PortalModal title={`All amenities · ${amenityTotal}`} onClose={closeAmenities} wide>
              <div className="hd-amenity-modal">
                {amenityGroups.map((group) => (
                  <section key={group.category} className="hd-amenity-group">
                    <h3 className="h-card">{group.category}</h3>
                    <ul>
                      {group.items.map((item) => (
                        <li key={item}><span className="amenity-icon"><AmenityIcon name={item} size={14} /></span>{item}</li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </PortalModal>
          )}

          {hasMap && <section id="map" className="hd-anchor">
            <h2 className="h2-sm mb-16">Where you'll be</h2>
            <div className="map map-short hd-map">
              <iframe title={`Map showing ${hotel.name}`} loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`} />
            </div>
            <div className="tag-row mt-14">
              <span className="pill pill-outline">{hotel.distance}</span>
              <span className="pill pill-outline">{hotel.location.city}, {hotel.location.region}</span>
              <a className="pill pill-outline hd-maplink" target="_blank" rel="noreferrer"
                href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}>
                Open in maps <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
          </section>}
        </div>

        {/* Tablets & phones: price + Reserve always within reach */}
        <div className="book-bar" role="region" aria-label="Quick booking">
          <div className="book-bar-info">
            <p className="book-bar-price">{formatCurrency(unavailable ? activeRoom.pricePerNight : price.total)}</p>
            <p className="muted-xs">{activeRoom.name} · {unavailable ? 'per night, no total for these dates' : `${nightsText}, all-in`}</p>
          </div>
          <button type="button" className="btn btn-primary" data-track-action="RESERVE_ROOM" data-track-module="BOOKING" data-track-label="Reserve" data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={unavailable ? () => document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth' }) : handleReserve} disabled={closedForBookings || guestsOverCapacity}>{closedForBookings ? 'Not bookable' : guestsOverCapacity ? 'Exceeds capacity' : unavailable ? unavailableLabel(unavailable, 'Fully booked · change') : 'Reserve'}</button>
        </div>

        <aside aria-label="Your booking" className="booking-col">
          <div className="booking-card">
            <p className="label-muted">{activeRoom.name}</p>
            {unavailable ? (
              <>
                {/* No stay price while the room can't be booked for these dates: the room's own rate only. */}
                <p className="price-xl">{formatCurrency(activeRoom.pricePerNight)}</p>
                <p className="muted-sm mb-18">Per night · no total for these dates</p>
              </>
            ) : (
              <>
                <p className="price-xl">{formatCurrency(price.total)}</p>
                <p className="muted-sm mb-18">
                  Total for {nightsText} ·{' '}
                  {/* Struck-through only for a real discount from the API. */}
                  {price.propertyDiscount > 0 ? <><s>{formatCurrency(activeRoom.pricePerNight)}</s>{' '}</> : null}
                  {formatCurrency(perNightAfterOffer)} / night
                </p>
              </>
            )}
            <div className="date-box">
              <div><p className="mini-label">CHECK-IN</p><p className="date-v">{formatDate(search.checkIn, 'short')}</p></div>
              <div><p className="mini-label">CHECK-OUT</p><p className="date-v">{formatDate(search.checkOut, 'short')}</p></div>
              <div className="span-2"><p className="mini-label">GUESTS</p><p className="date-v">{search.guests} {search.guests === 1 ? 'guest' : 'guests'} · {search.rooms} {search.rooms === 1 ? 'room' : 'rooms'}</p></div>
            </div>
            {guestsOverCapacity && (
              <p className="hd-warn" role="alert">{occupancy.reason || `${activeRoom.name} sleeps up to ${activeRoom.maxGuests} guests per room. Reduce guests or add a room.`}</p>
            )}
            <p className="hd-avail"><span>{activeRoom.bed} · up to {activeRoom.maxGuests} guests</span></p>
            {unavailable ? null : (
            <div className="breakdown">
              <div><span>{nightlyRatesLabel(price, nightsText)}</span><strong>{formatCurrency(price.roomTotal)}</strong></div>
              {price.propertyDiscount > 0 && <div><span>{price.propertyDiscountLabel ?? `Property discount (${price.propertyDiscountPercent}%)`}</span><strong className="good">−{formatCurrency(price.propertyDiscount)}</strong></div>}
              <div><span>Taxes (GST {pct(TAX_RATE)})</span><strong>{formatCurrency(price.taxes)}</strong></div>
              <div className="breakdown-total"><span>You pay</span><span>{formatCurrency(price.total)}</span></div>
            </div>
            )}
            {closedForBookings ? (
              <p className="hd-warn" role="status">This property is not taking online bookings right now. Please check back later.</p>
            ) : unavailable ? (
              <StayUnavailableNotice
                compact
                error={unavailable}
                roomName={activeRoom.name}
                checkIn={search.checkIn}
                checkOut={search.checkOut}
                onChangeDates={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                onOtherRooms={hotel.rooms.length > 1 ? () => document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth' }) : undefined}
                onStayNights={(checkOut) => updateSearch({ checkOut })}
              />
            ) : null}
            <button type="button" className="btn btn-primary btn-block btn-lg" data-track-action="RESERVE_ROOM" data-track-module="BOOKING" data-track-label="Reserve now" data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={handleReserve} disabled={closedForBookings || Boolean(unavailable) || guestsOverCapacity}>{closedForBookings ? 'Not taking bookings' : guestsOverCapacity ? 'Adjust guests or rooms' : unavailable ? 'Choose other dates' : 'Reserve now'}</button>
            {closedForBookings || unavailable ? null : <p className="muted-sm center-text mt-12 mb-18">You won't be charged until the next step</p>}
            <div className="cancel-timeline">
              <p className="ct-title">{activeRoom.refundable ? 'Free cancellation available' : 'Non-refundable rate'}</p>
              <p className="muted-sm">{policies.cancellation}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Up to three other stays in the same city (one small search, only for the Luxe design). */
function useSimilarStays(hotel, search, store) {
  const [similar, setSimilar] = useState([]);
  const city = hotel?.location?.city ?? '';
  const id = hotel?.id;
  useEffect(() => {
    if (!city || !id) { setSimilar([]); return undefined; }
    const controller = new AbortController();
    searchHotels({
      searchText: city, checkIn: search.checkIn, checkOut: search.checkOut,
      rooms: search.rooms, adults: search.adults, kids: search.kids, sort: 'popularity', limit: 4,
    }, { signal: controller.signal })
      .then((data) => {
        store.rememberCards(data.items);
        setSimilar(data.items.filter((h) => h.id !== id && !h.soldOut && h.location?.city === city).slice(0, 3));
      })
      .catch(() => { if (!controller.signal.aborted) setSimilar([]); });
    return () => controller.abort();
  }, [city, id, search.checkIn, search.checkOut, search.rooms, search.adults, search.kids, store]);
  return similar;
}

/** Placeholder while the hotel loads: same blocks as the page, no layout jump when it arrives. */
function StaySkeleton() {
  return (
    <div className="container stay-wrap hd-skel" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading stay…</span>
      <div className="hd-skel-line is-short" />
      <div className="hd-skel-line is-title" />
      <div className="hd-skel-gallery">
        <div className="hd-skel-box is-main" />
        <div className="hd-skel-box" /><div className="hd-skel-box" />
        <div className="hd-skel-box" /><div className="hd-skel-box" />
      </div>
      <div className="hd-skel-cols">
        <div>
          <div className="hd-skel-line" /><div className="hd-skel-line" /><div className="hd-skel-line is-short" />
        </div>
        <div className="hd-skel-box is-card" />
      </div>
    </div>
  );
}
