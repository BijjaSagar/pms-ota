// Hotel details, "Luxe" design. Same data and booking flow as the classic page (pages/HotelDetailsPage.jsx
// works out the price and passes everything in); its own editorial layout:
//   header -> photo mosaic -> section tabs (lock on scroll) -> sections + sticky "Your stay" card.
// Rooms show their rate plans (room only / with breakfast …) as choices; the chosen plan is booked
// (sent as ratePlan, priced by the server).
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
import { formatCurrency, TAX_RATE } from '../../lib/utils/pricing.js';
import { todayISO } from '../../lib/utils/date.js';
import { MEAL_LABELS, roomAtPlan } from '../../lib/utils/ratePlans.js';
import '../../styles/stay-luxe.css';

const SECTIONS = [
  ['overview', 'Overview'], ['rooms', 'Rooms'], ['amenities', 'Amenities'], ['location', 'Location'], ['policies', 'Policies'], ['reviews', 'Reviews'],
];
const DAY_MS = 24 * 60 * 60 * 1000;
const plusDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const prettyDate = (iso) => (iso ? new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '—');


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

function StayCard({ hotel, search, updateSearch, activeRoom, price, nightsText, guestsOverCapacity, closedForBookings, onReserve }) {
  const [editingGuests, setEditingGuests] = useState(false);
  const today = todayISO();
  const setCheckIn = (value) => {
    if (!value) return;
    updateSearch({ checkIn: value, ...(search.checkOut <= value ? { checkOut: plusDays(value, 1) } : {}) });
  };
  const setCheckOut = (value) => { if (value && value > search.checkIn) updateSearch({ checkOut: value }); };
  const setPeople = (patch) => {
    const next = { adults: search.adults, kids: search.kids, rooms: search.rooms, ...patch };
    updateSearch({ ...next, guests: next.adults + next.kids });
  };
  const perNight = price.nights ? Math.round((price.roomTotal - price.propertyDiscount) / Math.max(1, price.nights * price.rooms)) : activeRoom.pricePerNight;
  return (
    <div className="ls-card">
      <div className="ls-card-price">
        {price.propertyDiscount > 0 ? <s>{formatCurrency(activeRoom.pricePerNight)}</s> : null}
        <strong>{formatCurrency(perNight)}</strong><span>/ night</span>
      </div>
      <p className="ls-card-room">{activeRoom.name} · {activeRoom.ratePlanName ?? MEAL_LABELS.EP}</p>

      <div className="ls-when">
        <label>
          <span>Check-in</span>
          <input type="date" value={search.checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} />
          <b>{prettyDate(search.checkIn)}</b>
        </label>
        <label>
          <span>Check-out</span>
          <input type="date" value={search.checkOut} min={plusDays(search.checkIn || today, 1)} onChange={(e) => setCheckOut(e.target.value)} />
          <b>{prettyDate(search.checkOut)}</b>
        </label>
        <button type="button" className="ls-who" aria-expanded={editingGuests} onClick={() => setEditingGuests((v) => !v)}>
          <span>Guests</span>
          <b>{search.adults + search.kids} {search.adults + search.kids === 1 ? 'guest' : 'guests'} · {search.rooms} {search.rooms === 1 ? 'room' : 'rooms'}</b>
        </button>
      </div>
      {editingGuests ? (
        <div className="ls-guests">
          <Counter label="Adults" value={search.adults} min={1} max={20} onChange={(v) => setPeople({ adults: v })} />
          <Counter label="Children" value={search.kids} min={0} max={10} onChange={(v) => setPeople({ kids: v })} />
          <Counter label="Rooms" value={search.rooms} min={1} max={Math.max(1, activeRoom.remaining ?? 9)} onChange={(v) => setPeople({ rooms: v })} />
          <button type="button" className="ls-link" onClick={() => setEditingGuests(false)}>Done</button>
        </div>
      ) : null}
      {guestsOverCapacity ? <p className="ls-warn">{activeRoom.name} sleeps up to {activeRoom.maxGuests} guests per room. Add a room or pick a larger one.</p> : null}

      <dl className="ls-sum">
        <div><dt>{formatCurrency(price.nightlyRate)} × {nightsText}{price.rooms > 1 ? ` × ${price.rooms} rooms` : ''}</dt><dd>{formatCurrency(price.roomTotal)}</dd></div>
        {price.propertyDiscount > 0 ? <div className="is-good"><dt>{price.propertyDiscountLabel ?? 'Hotel offer'}</dt><dd>−{formatCurrency(price.propertyDiscount)}</dd></div> : null}
        <div><dt>Taxes (GST {Math.round(TAX_RATE * 100)}%)</dt><dd>{formatCurrency(price.taxes)}</dd></div>
        <div className="is-total"><dt>Total</dt><dd>{formatCurrency(price.total)}</dd></div>
      </dl>
      {closedForBookings ? <p className="ls-warn" role="status">This property is not taking online bookings right now.</p> : null}
      <button type="button" className="ls-reserve" onClick={onReserve} disabled={closedForBookings}>
        {closedForBookings ? 'Not taking bookings' : <>Reserve<ArrowRight size={17} aria-hidden="true" /></>}
      </button>
      {!closedForBookings ? <p className="ls-fine">You won’t be charged yet</p> : null}
      <p className={`ls-refund ${activeRoom.refundable ? 'is-yes' : ''}`}>
        {activeRoom.refundable ? <CheckCircle2 size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
        {activeRoom.refundable ? (hotel.policies?.cancellation || 'Free cancellation') : 'Non-refundable rate'}
      </p>
    </div>
  );
}

export function LuxeStay({
  hotel, search, updateSearch, activeRoom, price, nights, nightsText, saved, onToggleSave, onShare, shared,
  closedForBookings, guestsOverCapacity, onChooseRoom, onReserve, designSwitch, similar,
}) {
  const [allAmenities, setAllAmenities] = useState(false);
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

  // Tabs lock to the top as soon as the page scrolls; the site navbar slides away (as on the hotels list).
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
  useEffect(() => {
    const header = document.querySelector('.site-header');
    if (!header || !rootRef.current) return undefined;
    const apply = () => rootRef.current?.style.setProperty('--ls-top', `${Math.round(header.getBoundingClientRect().height) - 6}px`);
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, []);

  const goTo = (id) => (event) => {
    event.preventDefault();
    const el = document.getElementById(`ls-${id}`);
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 92, behavior: 'smooth' });
  };

  const choose = (room, plan) => onChooseRoom(roomAtPlan(room, plan));
  const scrollToRooms = () => setTimeout(() => {
    const el = document.getElementById('ls-rooms');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 60, behavior: 'smooth' });
  }, 60);
  const facts = [
    { icon: Clock, label: 'Check-in', value: policies?.checkIn },
    { icon: Clock, label: 'Check-out', value: policies?.checkOut },
    { icon: ShieldCheck, label: 'Cancellation', value: hotel.rooms.some((r) => r.refundable) ? 'Free cancellation available' : 'Non-refundable' },
    { icon: BedDouble, label: 'Room types', value: `${hotel.rooms.length}` },
  ].filter((f) => f.value);

  return (
    <div className={`ls ${docked ? 'is-docked' : ''}`} ref={rootRef}>
      <div className="ls-wrap">
        <div className="ls-top">
          <p className="ls-crumbs">
            <Link to="/hotels">Hotels</Link><span aria-hidden="true">/</span>
            <Link to={`/hotels?destination=${encodeURIComponent(hotel.location.city)}`}>{hotel.location.city}</Link><span aria-hidden="true">/</span>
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
                {hasMap ? <> <a href="#ls-location" onClick={goTo('location')}>View on map</a></> : null}</span></p>
          </div>
          <div className="ls-head-actions">
            <button type="button" className="ls-icon-btn" onClick={onShare}><Share2 size={16} aria-hidden="true" />{shared ? 'Link copied' : 'Share'}</button>
            <button type="button" className={`ls-icon-btn ${saved ? 'is-saved' : ''}`} aria-pressed={saved} onClick={onToggleSave}>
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
                <img src={src} alt="" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
              </button>
            ))}
            {!photos.length ? <div className="ls-tile is-main ls-nophoto">{hotel.name}</div> : null}
            {photos.length ? (
              <button type="button" className="ls-allphotos" onClick={() => setGallery({ category: galleryPhotos[0]?.category })}>
                <Images size={15} aria-hidden="true" />View all {photos.length} photos
              </button>
            ) : null}
          </div>

          <nav className="ls-tabs" aria-label="Sections">
            <div className="ls-tabs-inner">
              {SECTIONS.map(([id, label]) => (
                <a key={id} href={`#ls-${id}`} onClick={goTo(id)} className={activeSection === id ? 'is-on' : ''} aria-current={activeSection === id ? 'true' : undefined}>{label}</a>
              ))}
              <span className="ls-tabs-price">
                <small>from</small>{formatCurrency(Math.min(...hotel.rooms.map((r) => r.pricePerNight)))}<small>/ night</small>
                <a href="#ls-rooms" onClick={goTo('rooms')} className="ls-tabs-cta">Choose room</a>
              </span>
            </div>
          </nav>
          <section id="ls-overview" className="ls-section">
            <div className="ls-facts">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label}><Icon size={17} aria-hidden="true" /><span>{label}</span><strong>{value}</strong></div>
              ))}
            </div>
            <h2 className="ls-h2">About the stay</h2>
            {hotel.tagline ? <p className="ls-lede">{hotel.tagline}</p> : null}
            {hotel.description ? <p className="ls-text">{hotel.description}</p> : null}
            {hotel.story ? <p className="ls-text">{hotel.story}</p> : null}
          </section>

          <section id="ls-rooms" className="ls-section">
            <div className="ls-section-head">
              <h2 className="ls-h2">Choose your room</h2>
              <p>{prettyDate(search.checkIn)} – {prettyDate(search.checkOut)} · {nightsText} · {search.adults + search.kids} {search.adults + search.kids === 1 ? 'guest' : 'guests'}</p>
            </div>
            <LuxeRooms rooms={hotel.rooms} nights={nights} guests={search.adults + search.kids} activeRoom={activeRoom} onChoose={choose} onReserve={onReserve}
              closedForBookings={closedForBookings} cancellation={policies?.cancellation}
              onOpenPhoto={(room, src) => {
                const at = galleryPhotos.findIndex((p) => p.url === src);
                setGallery(at >= 0 ? { index: at } : { category: galleryPhotos.find((p) => p.roomId === room.id)?.category ?? galleryPhotos[0]?.category });
              }} />
          </section>

          <section id="ls-amenities" className="ls-section">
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
              <button type="button" className="ls-outline" onClick={() => setAllAmenities(true)} aria-haspopup="dialog">See all {hotel.amenities.length} amenities</button>
            ) : null}
          </section>

          <section id="ls-location" className="ls-section">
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

          <section id="ls-policies" className="ls-section">
            <h2 className="ls-h2">House policies</h2>
            <div className="ls-times">
              <div><span>Check-in</span><strong>{policies?.checkIn ?? '—'}</strong></div>
              <i aria-hidden="true" />
              <div><span>Check-out</span><strong>{policies?.checkOut ?? '—'}</strong></div>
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

          <section id="ls-reviews" className="ls-section">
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
            <section className="ls-section">
              <h2 className="ls-h2">More stays in {hotel.location.city}</h2>
              <div className="ls-similar">
                {similar.map((h) => (
                  <Link key={h.id} to={`/hotels/${h.slug}`} className="ls-sim">
                    <span className="ls-sim-photo">{h.images?.[0] ? <img src={h.images[0]} alt="" loading="lazy" /> : null}</span>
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
            guestsOverCapacity={guestsOverCapacity} closedForBookings={closedForBookings} onReserve={onReserve} />
        </aside>
      </div>

      {/* Phones and tablets: price + Reserve always within reach. */}
      <div className="ls-bar" role="region" aria-label="Quick booking">
        <div><strong>{formatCurrency(price.total)}</strong><small>{activeRoom.name} · {nightsText}</small></div>
        <button type="button" className="ls-reserve" onClick={onReserve} disabled={closedForBookings}>{closedForBookings ? 'Not bookable' : 'Reserve'}</button>
      </div>

      <PhotoGallery open={gallery} onClose={() => setGallery(null)} photos={galleryPhotos} hotelName={hotel.name}
        rooms={hotel.rooms} onChooseRoom={scrollToRooms}
        onPickRoom={(roomId) => {
          const room = hotel.rooms.find((r) => r.id === roomId);
          if (room) choose(room, room.ratePlans?.find((p) => p.code === (activeRoom.ratePlan ?? 'EP')) ?? room.ratePlans?.[0]);
          scrollToRooms();
        }} />

      {allAmenities ? (
        <PortalModal title={`All amenities · ${hotel.amenities.length}`} onClose={() => setAllAmenities(false)} wide>
          <div className="hd-amenity-modal">
            {amenityGroups.map((group) => (
              <section key={group.category} className="hd-amenity-group">
                <h3 className="h-card">{group.category}</h3>
                <ul>{group.items.map((item) => <li key={item}><span className="amenity-icon"><AmenityIcon name={item} size={14} /></span>{item}</li>)}</ul>
              </section>
            ))}
          </div>
        </PortalModal>
      ) : null}
    </div>
  );
}
