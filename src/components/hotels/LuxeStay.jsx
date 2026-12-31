// Hotel details, "Luxe" design. Same data and booking flow as the classic page (pages/HotelDetailsPage.jsx
// works out the price and passes everything in); its own editorial layout:
//   header -> photo mosaic -> section tabs (lock on scroll) -> sections + sticky "Your stay" card.
// Rooms show their rate plans (room only / with breakfast …) as choices; the chosen plan is booked
// (sent as ratePlan, priced by the server).
import { StayUnavailableNotice, unavailableLabel } from '../booking/StayUnavailableNotice.jsx';
import { nightlyRatesLabel } from '../../lib/utils/nightlyRates.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BedDouble, Check, CheckCircle2, Clock, ExternalLink, Heart, Images, MapPin, Minus,
  Plus, Share2, ShieldCheck, Sparkles, Star, X,
} from 'lucide-react';
import { AmenityIcon } from './AmenityIcon.jsx';
import { ReviewList } from './ReviewList.jsx';
import { PortalModal } from '../profile/PortalModal.jsx';
import { PhotoGallery } from './PhotoGallery.jsx';
import { LuxeRooms } from './LuxeRooms.jsx';
import { SearchBar } from './SearchBar.jsx';
import { formatCurrency, TAX_RATE } from '../../lib/utils/pricing.js';
import { formatPolicyTime, todayISO } from '../../lib/utils/date.js';
import { clampGuestsToOccupancy, evaluateOccupancy, getRoomOccupancyLimits } from '../../lib/utils/occupancy.js';
import { hotelDetailsUrl } from '../../lib/utils/hotelUrls.js';
import { MEAL_LABELS, roomAtPlan } from '../../lib/utils/ratePlans.js';
import '../../styles/stay-luxe.css';
import { SIZES, photoProps } from '../../lib/utils/photoSrc.js';

const SECTIONS = [
  ['overview', 'Overview'], ['rooms', 'Rooms'], ['amenities', 'Amenities'], ['location', 'Location'], ['policies', 'Policies'], ['reviews', 'Reviews'],
];
const DAY_MS = 24 * 60 * 60 * 1000;
const plusDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const prettyDate = (iso) => (iso ? new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '—');

/** Splits a partner's multi-line description into titled sections (e.g. "Property Highlights") + bullet lines. */
function parseDescriptionSections(text) {
  const lines = String(text ?? '')
    .split(/\r?\n+/)
    .map((line) => line.replace(/^[•\-–—*]\s*/, '').trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const isHeading = (line, index) => (
    index < lines.length - 1
    && line.length <= 58
    && !/[.!?]$/.test(line)
    && line.split(/\s+/).length <= 7
  );

  const sections = [];
  let current = { title: null, items: [] };
  lines.forEach((line, idx) => {
    if (isHeading(line, idx)) {
      if (current.title || current.items.length) sections.push(current);
      current = { title: line, items: [] };
    } else {
      current.items.push(line);
    }
  });
  if (current.title || current.items.length) sections.push(current);
  return sections;
}


/** The section being read (for the tabs): the last one whose top has passed under the tabs bar. */
function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      let current = ids[0];
      ids.forEach((id) => {
        const el = document.getElementById(`ls-${id}`);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      });
      // At the very bottom the last section counts even if it is short.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = ids[ids.length - 1];
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, [ids]);
  return active;
}

function Counter({ label, value, min, max, onChange }) {
  return (
    <div className="ls-counter">
      <span>{label}</span>
      <div>
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={14} aria-hidden="true" /></button>
        <strong aria-live="polite">{value}</strong>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={14} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

function StayCard({ hotel, search, updateSearch, activeRoom, price, nightsText, guestsOverCapacity, occupancyReason, closedForBookings, unavailable, onReserve }) {
  const [editingGuests, setEditingGuests] = useState(false);
  const checkInRef = useRef(null);
  const roomLimits = getRoomOccupancyLimits(activeRoom);
  const occupancy = evaluateOccupancy(search, roomLimits);
  const maxRooms = Math.max(1, activeRoom.remaining ?? 9);
  const maxAdults = Math.min(20, occupancy.adultsMax);
  const maxChildren = Math.min(10, occupancy.childrenMax);
  // Sold out / not on sale / over room occupancy: cannot reserve until adjusted.
  const blocked = closedForBookings || Boolean(unavailable) || Boolean(guestsOverCapacity);
  const today = todayISO();
  const setCheckIn = (value) => {
    if (!value) return;
    updateSearch({ checkIn: value, ...(search.checkOut <= value ? { checkOut: plusDays(value, 1) } : {}) });
  };
  const setCheckOut = (value) => { if (value && value > search.checkIn) updateSearch({ checkOut: value }); };
  const setPeople = (patch) => {
    const raw = { adults: search.adults, kids: search.kids, rooms: search.rooms, ...patch };
    const next = patch.rooms !== undefined
      ? clampGuestsToOccupancy(raw, roomLimits)
      : {
          ...raw,
          adults: Math.max(1, Math.min(maxAdults, raw.adults)),
          kids: Math.max(0, Math.min(maxChildren, raw.kids)),
          guests: Math.max(1, Math.min(maxAdults, raw.adults)) + Math.max(0, Math.min(maxChildren, raw.kids)),
        };
    updateSearch(next);
  };
  // No stay price while the room can't be booked for these dates: show the room's own rate only.
  const perNight = unavailable ? activeRoom.pricePerNight : price.nights ? Math.round((price.roomTotal - price.propertyDiscount) / Math.max(1, price.nights * price.rooms)) : activeRoom.pricePerNight;
  return (
    <div className="ls-card">
      <div className="ls-card-price">
        {!unavailable && price.propertyDiscount > 0 ? <s>{formatCurrency(activeRoom.pricePerNight)}</s> : null}
        <strong>{formatCurrency(perNight)}</strong><span>/ night</span>
      </div>
      <p className="ls-card-room">{activeRoom.name} · {activeRoom.ratePlanName ?? MEAL_LABELS.EP}</p>

      <div className="ls-when">
        <label>
          <span>Check-in</span>
          <input ref={checkInRef} type="date" value={search.checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} />
          <b>{prettyDate(search.checkIn)}</b>
        </label>
        <label>
          <span>Check-out</span>
          <input type="date" value={search.checkOut} min={plusDays(search.checkIn || today, 1)} onChange={(e) => setCheckOut(e.target.value)} />
          <b>{prettyDate(search.checkOut)}</b>
        </label>
        <button type="button" className="ls-who" data-track-action="EDIT_STAY_GUESTS" data-track-module="BOOKING" data-track-record-type="PROPERTY" data-track-record-id={hotel.id} aria-expanded={editingGuests} onClick={() => setEditingGuests((v) => !v)}>
          <span>Guests</span>
          <b>{search.adults + search.kids} {search.adults + search.kids === 1 ? 'guest' : 'guests'} · {search.rooms} {search.rooms === 1 ? 'room' : 'rooms'}</b>
        </button>
      </div>
      {editingGuests ? (
        <div className="ls-guests">
          <Counter label="Adults" value={search.adults} min={1} max={maxAdults} onChange={(v) => setPeople({ adults: v })} />
          <Counter label="Children" value={search.kids} min={0} max={maxChildren} onChange={(v) => setPeople({ kids: v })} />
          <Counter label="Rooms" value={search.rooms} min={1} max={maxRooms} onChange={(v) => setPeople({ rooms: v })} />
          {roomLimits ? (
            <p className="ls-fine" role="status">
              {occupancy.atMaxOccupancy
                ? `Maximum occupancy reached (${occupancy.totalMaxGuests} ${occupancy.totalMaxGuests === 1 ? 'guest' : 'guests'} for ${search.rooms} ${search.rooms === 1 ? 'room' : 'rooms'}).`
                : `Up to ${roomLimits.maxOccupancy} ${roomLimits.maxOccupancy === 1 ? 'guest' : 'guests'} per room (max ${roomLimits.maxAdults} ${roomLimits.maxAdults === 1 ? 'adult' : 'adults'}, ${roomLimits.maxChildren} ${roomLimits.maxChildren === 1 ? 'child' : 'children'}).`}
            </p>
          ) : null}
          <button type="button" className="ls-link" onClick={() => setEditingGuests(false)}>Done</button>
        </div>
      ) : null}
      {guestsOverCapacity ? <p className="ls-warn" role="alert">{occupancyReason || `${activeRoom.name} sleeps up to ${activeRoom.maxGuests} guests per room. Add a room or pick a larger one.`}</p> : null}

      {unavailable ? null : (
      <dl className="ls-sum">
        <div><dt>{nightlyRatesLabel(price, nightsText)}</dt><dd>{formatCurrency(price.roomTotal)}</dd></div>
        {price.propertyDiscount > 0 ? <div className="is-good"><dt>{price.propertyDiscountLabel ?? 'Hotel offer'}</dt><dd>−{formatCurrency(price.propertyDiscount)}</dd></div> : null}
        <div><dt>Taxes (GST {Math.round(TAX_RATE * 100)}%)</dt><dd>{formatCurrency(price.taxes)}</dd></div>
        <div className="is-total"><dt>Total</dt><dd>{formatCurrency(price.total)}</dd></div>
      </dl>
      )}
      {closedForBookings ? <p className="ls-warn" role="status">This property is not taking online bookings right now.</p> : null}
      {!closedForBookings && unavailable ? (
        <StayUnavailableNotice
          slim
          error={unavailable}
          roomName={activeRoom.name}
          checkIn={search.checkIn}
          onChangeDates={() => { checkInRef.current?.focus(); try { checkInRef.current?.showPicker?.(); } catch { /* not allowed */ } }}
          onStayNights={(checkOut) => updateSearch({ checkOut })}
        />
      ) : null}
      <button
        type="button"
        className="ls-reserve"
        onClick={onReserve}
        disabled={blocked}
        data-track-action="RESERVE_ROOM"
        data-track-module="BOOKING"
        data-track-label="Reserve"
        data-track-record-type="PROPERTY"
        data-track-record-id={hotel.id}
      >
        {closedForBookings ? 'Not taking bookings' : guestsOverCapacity ? 'Adjust guests or rooms' : unavailable ? 'Choose other dates' : <>Reserve<ArrowRight size={17} aria-hidden="true" /></>}
      </button>
      {!blocked ? <p className="ls-fine">You won’t be charged yet</p> : null}
      <p className={`ls-refund ${activeRoom.refundable ? 'is-yes' : ''}`}>
        {activeRoom.refundable ? <CheckCircle2 size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
        {activeRoom.refundable ? (hotel.policies?.cancellation || 'Free cancellation') : 'Non-refundable rate'}
      </p>
    </div>
  );
}

export function LuxeStay({
  hotel, search, updateSearch, staySearchInitial, onStaySearch, activeRoom, price, nights, nightsText, saved, onToggleSave, onShare, shared,
  closedForBookings, guestsOverCapacity, occupancyReason, occupancyLimits, unavailable, onChooseRoom, onReserve, designSwitch, similar,
}) {
  const [allAmenities, setAllAmenities] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const storySections = useMemo(() => parseDescriptionSections(hotel.story), [hotel.story]);
  const storyHasModal = String(hotel.story ?? '').length > 340 || storySections.reduce((n, s) => n + s.items.length + (s.title ? 1 : 0), 0) > 3;
  // Photo gallery: null = closed, { index } = a photo in the viewer, { category } = the gallery at a category.
  const [gallery, setGallery] = useState(null);
  const galleryPhotos = useMemo(
    () => (hotel.photos?.length ? hotel.photos : (hotel.images ?? []).map((url) => ({ url, category: 'Property', caption: null }))),
    [hotel.photos, hotel.images],
  );
  const ids = useMemo(() => SECTIONS.map(([id]) => id), []);
  const activeSection = useActiveSection(ids);
  const { policies } = hotel;
  const { lat, lng } = hotel.coordinates ?? {};
  const hasMap = typeof lat === 'number' && typeof lng === 'number';
  const bbox = hasMap ? `${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}` : '';
  const photos = hotel.images ?? [];
  const amenityGroups = hotel.amenityGroups?.length ? hotel.amenityGroups : [{ category: 'Amenities', items: hotel.amenities }];
  const houseRules = policies?.houseRules ?? [];
  const noRule = (r) => /^no\b|not allowed|non-smoking/i.test(r);
  // "Non-smoking" next to a ✕ reads as if it were forbidden: say what is not allowed instead.
  const ruleLabel = (r) => (/^non-smoking$/i.test(r) ? 'No smoking' : r);

  // Docked: as soon as the page scrolls, the navbar slides away and only the search bar locks to top.
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => { frame = 0; setDocked(window.scrollY > 4); };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); };
  }, []);

  const rootRef = useRef(null);
  const dockRef = useRef(null);
  useEffect(() => {
    const header = document.querySelector('.site-header');
    if (!rootRef.current) return undefined;
    const apply = () => {
      if (header) rootRef.current?.style.setProperty('--ls-top', `${Math.round(header.getBoundingClientRect().height) - 6}px`);
      const dockH = dockRef.current && window.innerWidth > 980 ? Math.round(dockRef.current.getBoundingClientRect().height) : 0;
      rootRef.current?.style.setProperty('--ls-dock-h', `${dockH}px`);
    };
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    if (header) ro?.observe(header);
    if (dockRef.current) ro?.observe(dockRef.current);
    window.addEventListener('resize', apply);
    return () => { ro?.disconnect(); window.removeEventListener('resize', apply); };
  }, []);

  const goTo = (id) => (event) => {
    event.preventDefault();
    const el = document.getElementById(`ls-${id}`);
    if (!el) return;
    const dockH = dockRef.current && window.innerWidth > 980 ? dockRef.current.getBoundingClientRect().height : 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - dockH - 64, behavior: 'smooth' });
  };

  const choose = (room, plan) => onChooseRoom(roomAtPlan(room, plan));
  const scrollToRooms = () => setTimeout(() => {
    const el = document.getElementById('ls-rooms');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 60, behavior: 'smooth' });
  }, 60);
  const checkInText = formatPolicyTime(policies?.checkIn);
  const checkOutText = formatPolicyTime(policies?.checkOut);
  const facts = [
    { icon: Clock, label: 'Check-in', value: checkInText },
    { icon: Clock, label: 'Check-out', value: checkOutText },
    { icon: ShieldCheck, label: 'Cancellation', value: hotel.rooms.some((r) => r.refundable) ? 'Free cancellation available' : 'Non-refundable' },
    { icon: BedDouble, label: 'Room types', value: `${hotel.rooms.length}` },
  ].filter((f) => f.value);

  return (
    <div className={`ls ${docked ? 'is-docked' : ''}`} ref={rootRef}>
      {onStaySearch ? (
        <div className="ls-dock" ref={dockRef}>
          <div className="ls-dock-inner">
            <SearchBar
              key={`${hotel.slug}-${activeRoom?.id ?? ''}-${search.checkIn}-${search.checkOut}-${search.adults}-${search.kids}-${search.rooms}`}
              initial={staySearchInitial}
              onSearch={onStaySearch}
              variant="compact"
              destinationLabel="City, area or property"
              destinationPlaceholder="City, area or property"
              submitLabel="Search"
              occupancyLimits={occupancyLimits}
            />
          </div>
        </div>
      ) : null}

      <div className="ls-wrap">
        <div className="ls-top">
          <p className="ls-crumbs">
            <Link to="/">Home</Link><span aria-hidden="true">/</span>
            <Link to="/hotels/hotel-listing">Hotels</Link><span aria-hidden="true">/</span>
            <Link to={`/hotels/hotel-listing?searchText=${encodeURIComponent(hotel.location.city)}`}>{hotel.location.city}</Link><span aria-hidden="true">/</span>
            <span>{hotel.name}</span>
          </p>
          {designSwitch}
        </div>

        <header className="ls-head">
          <div>
            <p className="ls-kicker">
              <span>{hotel.propertyType}</span>
              {hotel.stars ? <span className="ls-stars" aria-label={`${hotel.stars} star`}>{Array.from({ length: hotel.stars }, (_, i) => <Star key={i} size={12} aria-hidden="true" />)}</span> : null}
              {hotel.reviewCount > 0
                ? <span className="ls-score"><b>{hotel.rating.toFixed(1)}</b>{hotel.reviewCount} reviews</span>
                : <span className="ls-new"><Sparkles size={12} aria-hidden="true" />New on TriponX</span>}
            </p>
            <h1 className="ls-name">{hotel.name}</h1>
            <p className="ls-where"><MapPin size={15} aria-hidden="true" />
              <span>{hotel.address || `${hotel.location.city}, ${hotel.location.region}`}
                {hasMap ? <> <a href="#ls-location" onClick={goTo('location')} data-track-action="VIEW_MAP" data-track-module="HOTELS" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>View on map</a></> : null}</span></p>
          </div>
          <div className="ls-head-actions">
            <button type="button" className="ls-icon-btn" data-track-action="SHARE_HOTEL" data-track-module="HOTELS" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={onShare}><Share2 size={16} aria-hidden="true" />{shared ? 'Link copied' : 'Share'}</button>
            <button type="button" className={`ls-icon-btn ${saved ? 'is-saved' : ''}`} aria-pressed={saved} data-track-action={saved ? 'WISHLIST_REMOVE' : 'WISHLIST_ADD'} data-track-module="WISHLIST" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={onToggleSave}>
              <Heart size={16} aria-hidden="true" />{saved ? 'Saved' : 'Save'}
            </button>
          </div>
        </header>
      </div>

      {/* Photos, tabs and sections on the left; the "Your stay" card beside them from the top. */}
      <div className="ls-wrap ls-layout">
        <main className="ls-main">
          <div className={`ls-mosaic is-${Math.min(photos.length, 5)}`}>
            {photos.slice(0, 5).map((src, i) => (
              <button key={src} type="button" className={`ls-tile ${i === 0 ? 'is-main' : ''}`}
                onClick={() => setGallery({ index: i })} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
                <img alt="" {...photoProps(src, { priority: i === 0, sizes: i === 0 ? SIZES.hero : SIZES.tile, base: i === 0 ? 960 : 640 })} />
              </button>
            ))}
            {!photos.length ? <div className="ls-tile is-main ls-nophoto">{hotel.name}</div> : null}
            {photos.length ? (
              <button type="button" className="ls-allphotos" data-track-action="VIEW_PHOTOS" data-track-module="HOTELS" data-track-record-type="PROPERTY" data-track-record-id={hotel.id} onClick={() => setGallery({ category: galleryPhotos[0]?.category })}>
                <Images size={15} aria-hidden="true" />View all {photos.length} photos
              </button>
            ) : null}
          </div>

          <nav className="ls-tabs" aria-label="Sections">
            <div className="ls-tabs-inner">
              {SECTIONS.map(([id, label]) => (
                <a key={id} href={`#ls-${id}`} onClick={goTo(id)} data-track-action="HOTEL_SECTION_TAB" data-track-module="HOTELS" data-track-label={label} className={activeSection === id ? 'is-on' : ''} aria-current={activeSection === id ? 'true' : undefined}>{label}</a>
              ))}
              <span className="ls-tabs-price">
                <small>from</small>{formatCurrency(Math.min(...hotel.rooms.map((r) => r.pricePerNight)))}<small>/ night</small>
                <a href="#ls-rooms" onClick={goTo('rooms')} className="ls-tabs-cta" data-track-action="CHOOSE_ROOM_CTA" data-track-module="BOOKING" data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>Choose room</a>
              </span>
            </div>
          </nav>
          <section id="ls-overview" className="ls-section ls-section-overview">
            <div className="ls-card-section ls-facts-card">
              <div className="ls-facts">
                {facts.map(({ icon: Icon, label, value }) => (
                  <div key={label}><Icon size={17} aria-hidden="true" /><span>{label}</span><strong>{value}</strong></div>
                ))}
              </div>
            </div>
            <div className="ls-card-section">
              <h2 className="ls-h2">About the stay</h2>
              {hotel.tagline ? <p className="ls-lede">{hotel.tagline}</p> : null}
              {hotel.description ? <p className="ls-text">{hotel.description}</p> : null}
              {storySections.length ? (
                <>
                  <div className={`ls-story ${storyHasModal ? 'is-clamped' : ''}`}>
                    {storySections.slice(0, storyHasModal ? 1 : storySections.length).map((sec, idx) => (
                      <div key={sec.title ?? idx} className="ls-story-preview">
                        {sec.title ? <h3 className="ls-story-sub">{sec.title}</h3> : null}
                        {(storyHasModal ? sec.items.slice(0, 3) : sec.items).map((item, i) => (
                          <p key={i} className="ls-text">{item}</p>
                        ))}
                      </div>
                    ))}
                  </div>
                  {storyHasModal ? (
                    <button
                      type="button"
                      className="ls-outline"
                      onClick={() => setAboutOpen(true)}
                      aria-haspopup="dialog"
                      data-track-action="VIEW_DESCRIPTION"
                      data-track-module="HOTELS"
                      data-track-label="Read full description"
                      data-track-record-type="PROPERTY"
                      data-track-record-id={hotel.id}
                    >
                      <span>Read full description</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </>
              ) : null}
            </div>
          </section>

          <section id="ls-rooms" className="ls-section ls-card-section">
            <div className="ls-section-head">
              <h2 className="ls-h2">Choose your room</h2>
              <p>{prettyDate(search.checkIn)} – {prettyDate(search.checkOut)} · {nightsText} · {search.adults + search.kids} {search.adults + search.kids === 1 ? 'guest' : 'guests'}</p>
            </div>
            <LuxeRooms rooms={hotel.rooms} nights={nights} guests={search.adults + search.kids} activeRoom={activeRoom} stayPrice={price} unavailable={unavailable} onStayNights={(checkOut) => updateSearch({ checkOut })}
              checkIn={search.checkIn} checkOut={search.checkOut} onChoose={choose} onReserve={onReserve}
              closedForBookings={closedForBookings} cancellation={policies?.cancellation}
              onOpenPhoto={(room, src) => {
                const at = galleryPhotos.findIndex((p) => p.url === src);
                setGallery(at >= 0 ? { index: at } : { category: galleryPhotos.find((p) => p.roomId === room.id)?.category ?? galleryPhotos[0]?.category });
              }} />
          </section>

          <section id="ls-amenities" className="ls-section ls-card-section">
            <div className="ls-section-head">
              <h2 className="ls-h2">Amenities</h2>
              <p>{hotel.amenities.length} in total</p>
            </div>
            <ul className="ls-amen">
              {(hotel.popularAmenities ?? hotel.amenities).slice(0, 12).map((a) => (
                <li key={a}><span><AmenityIcon name={a} size={17} /></span>{a}</li>
              ))}
            </ul>
            {hotel.amenities.length > 12 ? (
              <button
                type="button"
                className="ls-outline"
                onClick={() => setAllAmenities(true)}
                aria-haspopup="dialog"
                data-track-action="VIEW_AMENITIES"
                data-track-module="HOTELS"
                data-track-label="See all amenities"
                data-track-record-type="PROPERTY"
                data-track-record-id={hotel.id}
              >
                <span>See all {hotel.amenities.length} amenities</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            ) : null}
          </section>

          <section id="ls-location" className="ls-section ls-card-section">
            <h2 className="ls-h2">Location</h2>
            <p className="ls-text"><MapPin size={15} aria-hidden="true" /> {hotel.address || `${hotel.location.city}, ${hotel.location.region}`}</p>
            {hasMap ? (
              <div className="ls-map">
                <iframe title={`Map showing ${hotel.name}`} loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`} />
                <a className="ls-map-open" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}>
                  Open in maps<ExternalLink size={13} aria-hidden="true" />
                </a>
              </div>
            ) : <p className="ls-muted">The exact map pin is shared after booking.</p>}
          </section>

          <section id="ls-policies" className="ls-section ls-card-section">
            <h2 className="ls-h2">House policies</h2>
            <div className="ls-times">
              <div><span>Check-in</span><strong>{checkInText || '—'}</strong></div>
              <i aria-hidden="true" />
              <div><span>Check-out</span><strong>{checkOutText || '—'}</strong></div>
            </div>
            <ul className="ls-rules">
              {houseRules.map((r) => (
                <li key={r} className={noRule(r) ? 'is-no' : 'is-yes'}>{noRule(r) ? <X size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}{ruleLabel(r)}</li>
              ))}
            </ul>
            <div className="ls-notes">
              {[policies?.cancellation, policies?.children, policies?.pets].filter(Boolean).map((t) => <p key={t}>{t}</p>)}
            </div>
          </section>

          <section id="ls-reviews" className="ls-section ls-card-section">
            {hotel.reviewCount > 0 ? (
              <ReviewList reviews={hotel.reviews} rating={hotel.rating} reviewCount={hotel.reviewCount} aspectRatings={hotel.aspectRatings} />
            ) : (
              <>
                <h2 className="ls-h2">Guest reviews</h2>
                <div className="ls-empty"><Sparkles size={20} aria-hidden="true" /><p><strong>New on TriponX.</strong> Be one of the first guests to stay and review {hotel.name}.</p></div>
              </>
            )}
          </section>

          {similar.length ? (
            <section className="ls-section ls-card-section">
              <h2 className="ls-h2">More stays in {hotel.location.city}</h2>
              <div className="ls-similar">
                {similar.map((h) => (
                  <Link key={h.id} to={hotelDetailsUrl(h, search)} className="ls-sim" data-track-action="VIEW_SIMILAR_HOTEL" data-track-module="HOTELS" data-track-label={h.name} data-track-record-type="PROPERTY" data-track-record-id={h.id}>
                    <span className="ls-sim-photo">{(h.image ?? h.images?.[0]) ? <img alt="" {...photoProps(h.image ?? h.images[0], { sizes: SIZES.thumb, width: 320, height: 200 })} /> : null}</span>
                    <span className="ls-sim-body">
                      <strong>{h.name}</strong>
                      <small>{h.propertyType}{h.stars ? ` · ${h.stars}★` : ''}</small>
                      <em>from {formatCurrency(h.pricePerNight)} / night</em>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </main>

        <aside className="ls-side" aria-label="Your stay">
          <StayCard hotel={hotel} search={search} updateSearch={updateSearch} activeRoom={activeRoom} price={price} nightsText={nightsText}
            guestsOverCapacity={guestsOverCapacity} occupancyReason={occupancyReason} closedForBookings={closedForBookings} unavailable={unavailable}
            onReserve={onReserve} />
        </aside>
      </div>

      {/* Phones and tablets: price + Reserve always within reach. */}
      <div className="ls-bar" role="region" aria-label="Quick booking">
        {unavailable
          ? <div><strong>{formatCurrency(activeRoom.pricePerNight)}</strong><small>{activeRoom.name} · per night, no total for these dates</small></div>
          : <div><strong>{formatCurrency(price.total)}</strong><small>{activeRoom.name} · {nightsText}</small></div>}
        <button
        type="button"
        className="ls-reserve"
        onClick={unavailable ? () => scrollToRooms() : onReserve}
        disabled={closedForBookings || guestsOverCapacity}
        data-track-action="RESERVE_ROOM"
        data-track-module="BOOKING"
        data-track-label="Reserve"
        data-track-record-type="PROPERTY"
        data-track-record-id={hotel.id}
      >{closedForBookings ? 'Not bookable' : guestsOverCapacity ? 'Exceeds capacity' : unavailable ? unavailableLabel(unavailable, 'Fully booked · change') : 'Reserve'}</button>
      </div>

      <PhotoGallery open={gallery} onClose={() => setGallery(null)} photos={galleryPhotos} hotelName={hotel.name}
        rooms={hotel.rooms} onChooseRoom={scrollToRooms}
        onPickRoom={(roomId) => {
          const room = hotel.rooms.find((r) => r.id === roomId);
          if (room) choose(room, room.ratePlans?.find((p) => p.code === (activeRoom.ratePlan ?? 'EP')) ?? room.ratePlans?.[0]);
          scrollToRooms();
        }} />

      {aboutOpen ? (
        <PortalModal title={`About ${hotel.name}`} onClose={() => setAboutOpen(false)} wide>
          <div className="ls-about-modal">
            <div className="ls-about-hero">
              <span className="ls-about-kicker">{hotel.tagline || hotel.propertyType}</span>
              <h3>{hotel.name}</h3>
              {hotel.description ? <p>{hotel.description}</p> : null}
            </div>
            <div className="ls-about-sections">
              {storySections.map((sec, idx) => (
                <section key={sec.title ?? idx} className="ls-about-sec">
                  {sec.title ? (
                    <div className="ls-about-sec-head">
                      <span className="ls-about-num">{String(idx + 1).padStart(2, '0')}</span>
                      <h4>{sec.title}</h4>
                    </div>
                  ) : null}
                  {sec.items.length > 1 ? (
                    <ul className="ls-about-list">
                      {sec.items.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  ) : sec.items[0] ? (
                    <p className="ls-about-prose">{sec.items[0]}</p>
                  ) : null}
                </section>
              ))}
            </div>
          </div>
        </PortalModal>
      ) : null}

      {allAmenities ? (
        <PortalModal title={`All amenities · ${hotel.amenities.length}`} onClose={() => setAllAmenities(false)} wide>
          <div className="ls-about-modal">
            <div className="ls-about-hero">
              <span className="ls-about-kicker">Amenities &amp; facilities</span>
              <h3>{hotel.name}</h3>
              <p>{hotel.amenities.length} amenities across {amenityGroups.length} {amenityGroups.length === 1 ? 'category' : 'categories'}.</p>
            </div>
            <div className="ls-about-sections">
              {amenityGroups.map((group, idx) => (
                <section key={group.category} className="ls-about-sec">
                  <div className="ls-about-sec-head">
                    <span className="ls-about-num">{String(idx + 1).padStart(2, '0')}</span>
                    <h4>{group.category}</h4>
                    <span className="ls-about-count">{group.items.length}</span>
                  </div>
                  <ul className="ls-amen-grid">
                    {group.items.map((item) => (
                      <li key={item}>
                        <span className="ls-amen-ic"><AmenityIcon name={item} size={15} /></span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </PortalModal>
      ) : null}
    </div>
  );
}
