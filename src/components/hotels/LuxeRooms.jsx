// "Compose your stay": TriponX's own room selection for the Luxe hotel page.
//   1. Room shelf   -> portrait room cards in a horizontal, snapping shelf; tap one to choose it.
//      (or Compare -> every room side by side in one table)
//   2. Composer     -> the chosen room: meals offered as upgrades on top of the room-only rate
//                      ("Add breakfast +₹700 / night"), what's included, a live total and Reserve.
//   3. Room drawer  -> slides in from the right: every photo, facts, about, amenities.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight, Bath, BedDouble, Check, ChevronLeft, ChevronRight, Coffee, Columns3, Eye, GalleryHorizontal, Images,
  Info, Ruler, ShieldCheck, Sparkles, Users, UtensilsCrossed, X,
} from 'lucide-react';
import { AmenityIcon } from './AmenityIcon.jsx';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { StayUnavailableNotice } from '../booking/StayUnavailableNotice.jsx';
import { nightlyRatesLabel } from '../../lib/utils/nightlyRates.js';
import { MEAL_LABELS } from '../../lib/utils/ratePlans.js';
import { SIZES, photoProps } from '../../lib/utils/photoSrc.js';

export const plansOf = (room) => (room.ratePlans?.length
  ? room.ratePlans
  : [{ code: 'EP', name: 'Room only', meals: 'Room only', pricePerNight: room.pricePerNight }]);
const photosOf = (room) => (room.images?.length ? room.images : room.image ? [room.image] : []);
const baseOf = (room) => plansOf(room).find((p) => p.code === 'EP') ?? plansOf(room)[0];
const fromPrice = (room) => Math.min(...plansOf(room).map((p) => p.pricePerNight));
const sqft = (m2) => Math.round(m2 * 10.7639);
const UPGRADE = {
  EP: { title: 'Just the room', icon: BedDouble },
  CP: { title: 'Add breakfast', icon: Coffee },
  MAP: { title: 'Breakfast + dinner', icon: UtensilsCrossed },
  AP: { title: 'All meals', icon: UtensilsCrossed },
};

function factsOf(room) {
  return [
    room.size ? { icon: Ruler, label: 'Size', text: `${room.size} m² · ${sqft(room.size)} sq.ft` } : null,
    room.bed ? { icon: BedDouble, label: 'Bed', text: room.bed } : null,
    room.view ? { icon: Eye, label: 'View', text: room.view } : null,
    room.bathrooms ? { icon: Bath, label: 'Bath', text: `${room.bathrooms} ${room.bathrooms === 1 ? 'bathroom' : 'bathrooms'}` } : null,
    { icon: Users, label: 'Sleeps', text: `Up to ${room.maxGuests}` },
  ].filter(Boolean);
}

/* ---------- 1a. shelf ---------- */
function Shelf({ rooms, chosenId, guests, onPick }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = () => {
    const el = ref.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  useEffect(() => { measure(); }, [rooms.length]);
  const slide = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  const cheapest = Math.min(...rooms.map(fromPrice));
  return (
    <div className="cs-shelf-wrap">
      <div className="cs-shelf" ref={ref} onScroll={measure} role="radiogroup" aria-label="Rooms">
        {rooms.map((room, i) => {
          const on = room.id === chosenId;
          const fits = guests <= room.maxGuests;
          const photo = photosOf(room)[0];
          return (
            <button key={room.id} type="button" role="radio" aria-checked={on} data-track-action="SELECT_ROOM" data-track-module="BOOKING" data-track-label={room.name} data-track-record-type="ROOM_TYPE" data-track-record-id={room.id} className={`cs-card ${on ? 'is-on' : ''}`} onClick={() => onPick(room)}>
              <span className="cs-card-photo">
                {photo ? <img alt="" {...photoProps(photo, { sizes: SIZES.thumb, width: undefined, height: undefined })} /> : <i>{room.name}</i>}
                <span className="cs-card-no">{String(i + 1).padStart(2, '0')}</span>
                {on ? <span className="cs-card-tick"><Check size={14} aria-hidden="true" /></span> : null}
                {fromPrice(room) === cheapest && rooms.length > 1 ? <span className="cs-card-flag">Best price</span> : null}
              </span>
              <span className="cs-card-body">
                <span className="cs-card-kind">{room.kind || 'Room'}</span>
                <strong>{room.name}</strong>
                <span className="cs-card-meta">
                  {room.size ? <span>{room.size} m²</span> : null}
                  {room.bed ? <span>{room.bed}</span> : null}
                </span>
                <span className={`cs-fit ${fits ? 'is-ok' : 'is-no'}`}>
                  <Users size={12} aria-hidden="true" />{fits ? `Fits your ${guests} ${guests === 1 ? 'guest' : 'guests'}` : `Sleeps ${room.maxGuests}`}
                </span>
                <span className="cs-card-price"><small>from</small><b>{formatCurrency(fromPrice(room))}</b><small>/ night</small></span>
              </span>
            </button>
          );
        })}
      </div>
      {!edge.start ? <button type="button" className="cs-slide is-prev" onClick={() => slide(-1)} aria-label="Previous rooms"><ChevronLeft size={20} aria-hidden="true" /></button> : null}
      {!edge.end ? <button type="button" className="cs-slide is-next" onClick={() => slide(1)} aria-label="More rooms"><ChevronRight size={20} aria-hidden="true" /></button> : null}
    </div>
  );
}

/* ---------- 1b. compare ---------- */
function Compare({ rooms, chosenId, onPick }) {
  const [leftId, setLeftId] = useState(() => chosenId || rooms[0]?.id || '');
  const [rightId, setRightId] = useState(() => rooms.find((r) => r.id !== (chosenId || rooms[0]?.id))?.id ?? rooms[0]?.id ?? '');

  const leftRoom = rooms.find((r) => r.id === leftId) ?? rooms[0];
  const rightRoom =
    rooms.find((r) => r.id === rightId && r.id !== leftRoom?.id) ??
    rooms.find((r) => r.id !== leftRoom?.id) ??
    leftRoom;
  const leftOptions = rooms.length > 1 ? rooms.filter((r) => r.id !== rightRoom?.id) : rooms;
  const rightOptions = rooms.length > 1 ? rooms.filter((r) => r.id !== leftRoom?.id) : rooms;
  const pair = rightRoom && rightRoom.id !== leftRoom?.id ? [leftRoom, rightRoom] : leftRoom ? [leftRoom] : [];

  const rows = [
    ['Size', (r) => (r.size ? `${r.size} m²` : '—')],
    ['Bed', (r) => r.bed || '—'],
    ['View', (r) => r.view || '—'],
    ['Bathrooms', (r) => r.bathrooms || '—'],
    ['Sleeps', (r) => `${r.maxGuests} ${r.maxGuests === 1 ? 'guest' : 'guests'}`],
    ['Breakfast option', (r) => (plansOf(r).some((p) => p.code !== 'EP') ? 'Available' : 'Room only')],
    ['Cancellation', (r) => (r.refundable ? 'Free cancellation' : 'Non-refundable')],
  ];

  return (
    <div className="cs-compare-wrap">
      {/* Desktop / Tablet: full multi-column comparison table */}
      <div className="cs-compare cs-compare-desktop" role="region" aria-label="Compare rooms" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col"><span className="cs-sr">Feature</span></th>
              {rooms.map((r) => (
                <th key={r.id} scope="col" className={r.id === chosenId ? 'is-on' : ''}>
                  {photosOf(r)[0] ? <img src={photosOf(r)[0]} alt="" /> : null}
                  <strong>{r.name}</strong>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, get]) => (
              <tr key={label}><th scope="row">{label}</th>{rooms.map((r) => <td key={r.id} className={r.id === chosenId ? 'is-on' : ''}>{get(r)}</td>)}</tr>
            ))}
            <tr className="cs-compare-price">
              <th scope="row">From</th>
              {rooms.map((r) => (
                <td key={r.id} className={r.id === chosenId ? 'is-on' : ''}>
                  <b>{formatCurrency(fromPrice(r))}</b>
                  <button type="button" className={`cs-btn ${r.id === chosenId ? '' : 'is-ghost'}`} data-track-action="SELECT_ROOM" data-track-module="BOOKING" data-track-label={r.name} data-track-record-type="ROOM_TYPE" data-track-record-id={r.id} onClick={() => onPick(r)}>
                    {r.id === chosenId ? <><Check size={14} aria-hidden="true" />Chosen</> : 'Choose'}
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Mobile / Foldables: clean 2-room side-by-side picker (no cramped table scrolling) */}
      <div className="cs-compare-mobile" role="region" aria-label="Compare two rooms side by side">
        {rooms.length > 1 ? (
          <div className="cs-cm-pickers">
            <label className="cs-cm-select">
              <span>Room A</span>
              <select value={leftRoom?.id ?? ''} onChange={(e) => setLeftId(e.target.value)} aria-label="Select first room to compare">
                {leftOptions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <label className="cs-cm-select">
              <span>Room B</span>
              <select value={rightRoom?.id ?? ''} onChange={(e) => setRightId(e.target.value)} aria-label="Select second room to compare">
                {rightOptions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
          </div>
        ) : null}

        <div className={`cs-cm-cards ${pair.length === 1 ? 'is-single' : ''}`}>
          {pair.map((r) => {
            const isChosen = r.id === chosenId;
            return (
              <div key={r.id} className={`cs-cm-card ${isChosen ? 'is-on' : ''}`}>
                <div className="cs-cm-photo">
                  {photosOf(r)[0] ? <img src={photosOf(r)[0]} alt="" /> : <span>{r.name}</span>}
                </div>
                <strong>{r.name}</strong>
                <div className="cs-cm-price">
                  <b>{formatCurrency(fromPrice(r))}</b>
                  <small>/ night</small>
                </div>
                <button type="button" className={`cs-btn ${isChosen ? '' : 'is-ghost'}`} data-track-action="SELECT_ROOM" data-track-module="BOOKING" data-track-label={r.name} data-track-record-type="ROOM_TYPE" data-track-record-id={r.id} onClick={() => onPick(r)}>
                  {isChosen ? <><Check size={14} aria-hidden="true" />Chosen</> : 'Choose'}
                </button>
              </div>
            );
          })}
        </div>

        <dl className="cs-cm-specs">
          {rows.map(([label, get]) => {
            const vals = pair.map((r) => String(get(r)));
            const differs = vals.length === 2 && vals[0] !== vals[1];
            return (
              <div key={label} className={`cs-cm-row ${differs ? 'is-diff' : ''}`}>
                <dt>{label}</dt>
                <div className={`cs-cm-vals ${pair.length === 1 ? 'is-single' : ''}`}>
                  {pair.map((r, idx) => (
                    <dd key={r.id} className={r.id === chosenId ? 'is-on' : ''}>{vals[idx]}</dd>
                  ))}
                </div>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}

/* ---------- 2. composer ---------- */
function Composer({ room, code, nights, stayPrice, activeRoom, unavailable, onStayNights, checkIn, checkOut, roomCount, cancellation, closedForBookings, onPlan, onReserve, onExplore, onOpenPhoto }) {
  const plans = plansOf(room);
  const base = baseOf(room);
  const plan = plans.find((p) => p.code === code) ?? base;
  // The stay card's price (the server quote, night by night) when it is for this room & plan.
  const priced = stayPrice && activeRoom?.id === room.id && (activeRoom.ratePlan ?? 'EP') === plan.code ? stayPrice : null;
  const nightsText = `${nights} ${nights === 1 ? 'night' : 'nights'}`;
  // The server said this room & plan can't be booked for these nights (sold out / not on sale).
  const blocked = unavailable && activeRoom?.id === room.id && (activeRoom.ratePlan ?? 'EP') === plan.code ? unavailable : null;
  const focusDates = () => {
    const input = document.querySelector('.ls-when input[type="date"]');
    if (input) { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); input.focus({ preventScroll: true }); }
  };
  const showRooms = () => document.getElementById('ls-rooms')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const photos = photosOf(room);
  return (
    <section className="cs-composer" aria-label={`Your ${room.name}`} key={room.id}>
      <div className="cs-room">
        <div className="cs-room-photos">
          {photos.slice(0, 3).map((src, i) => (
            <button key={src} type="button" className={i === 0 ? 'is-main' : ''} onClick={() => onOpenPhoto(src)} aria-label={`Open photo ${i + 1} of ${room.name}`}>
              <img alt="" {...photoProps(src, { sizes: SIZES.tile, width: undefined, height: undefined })} />
            </button>
          ))}
          {photos.length ? <span className="cs-room-count"><Images size={12} aria-hidden="true" />{photos.length}</span> : null}
        </div>
        <div className="cs-room-text">
          <span className="cs-step">Your room</span>
          <h3>{room.name}</h3>
          <dl className="cs-facts">
            {factsOf(room).map(({ icon: Icon, label, text }) => (
              <div key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{text}</dd></div>
            ))}
          </dl>
          <button type="button" className="cs-link" data-track-action="VIEW_ROOM_DETAILS" data-track-module="HOTELS" data-track-label={room.name} data-track-record-type="ROOM_TYPE" data-track-record-id={room.id} onClick={onExplore}>Explore this room<ArrowRight size={14} aria-hidden="true" /></button>
        </div>
      </div>

      <div className="cs-make">
        <span className="cs-step">Make it yours</span>
        <div className="cs-ups" role="radiogroup" aria-label="Meals">
          {plans.map((p) => {
            const on = p.code === plan.code;
            const diff = p.pricePerNight - base.pricePerNight;
            const { title, icon: Icon } = UPGRADE[p.code] ?? { title: MEAL_LABELS[p.code] ?? p.name, icon: Sparkles };
            return (
              <button key={p.code} type="button" role="radio" aria-checked={on} data-track-action="SELECT_RATE_PLAN" data-track-module="BOOKING" data-track-label={`${room.name} · ${p.code}`} data-track-record-type="ROOM_TYPE" data-track-record-id={room.id} className={`cs-up ${on ? 'is-on' : ''}`} onClick={() => onPlan(p)}>
                <span className="cs-up-icon"><Icon size={18} aria-hidden="true" /></span>
                <span className="cs-up-text">
                  <strong>{title}</strong>
                  <small>{p.code === 'EP' ? 'Stay only, no meals' : p.meals || MEAL_LABELS[p.code]}</small>
                </span>
                <span className="cs-up-diff">{p.code === base.code ? 'Included' : `${diff >= 0 ? '+' : '−'}${formatCurrency(Math.abs(diff))}`}<small>{p.code === base.code ? '' : '/ night'}</small></span>
                <span className="cs-switch" aria-hidden="true"><i /></span>
              </button>
            );
          })}
        </div>
        <p className={`cs-policy ${room.refundable ? 'is-good' : ''}`}>
          {room.refundable ? <ShieldCheck size={15} aria-hidden="true" /> : <Info size={15} aria-hidden="true" />}
          {room.refundable ? (cancellation || 'Free cancellation before check-in') : 'Non-refundable: this rate cannot be cancelled for free'}
        </p>
        <div className="cs-total">
          <div>
            <small>{priced ? nightlyRatesLabel(priced, nightsText) : `${formatCurrency(plan.pricePerNight)} × ${nightsText}`}</small>
            <strong>{formatCurrency(priced ? priced.roomTotal - (priced.propertyDiscount ?? 0) : plan.pricePerNight * nights)}</strong>
            <small>+ taxes, see your stay card</small>
          </div>
          {closedForBookings || blocked ? null : (
            <button type="button" className="cs-btn is-big" data-track-action="RESERVE_ROOM" data-track-module="BOOKING" data-track-label={`Reserve ${room.name}`} data-track-record-type="ROOM_TYPE" data-track-record-id={room.id} onClick={onReserve}>Reserve<ArrowRight size={16} aria-hidden="true" /></button>
          )}
        </div>
        {blocked ? (
          <StayUnavailableNotice
            compact
            error={blocked}
            roomName={room.name}
            checkIn={checkIn}
            checkOut={checkOut}
            onChangeDates={focusDates}
            onOtherRooms={roomCount > 1 ? showRooms : undefined}
            onStayNights={onStayNights}
          />
        ) : null}
      </div>
    </section>
  );
}

/* ---------- 3. drawer ---------- */
function RoomDrawer({ room, onClose, onOpenPhoto }) {
  const [shut, setShut] = useState(false);
  const close = () => { setShut(true); setTimeout(onClose, 220); };
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const photos = photosOf(room);
  return createPortal(
    <div className={`cs-drawer-back ${shut ? 'is-shut' : ''}`} onMouseDown={close}>
      <aside className="cs-drawer" role="dialog" aria-modal="true" aria-label={room.name} onMouseDown={(e) => e.stopPropagation()}>
        <header className="cs-drawer-head">
          <div><span>{room.kind || 'Room'}</span><h2>{room.name}</h2></div>
          <button type="button" className="cs-x" onClick={close} aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="cs-drawer-body">
          <div className="cs-drawer-photos">
            {photos.map((src, i) => (
              <button key={src} type="button" onClick={() => onOpenPhoto(src)} aria-label={`Open photo ${i + 1}`}><img alt="" {...photoProps(src, { sizes: SIZES.thumb, width: undefined, height: undefined })} /></button>
            ))}
          </div>
          <dl className="cs-facts is-grid">
            {factsOf(room).map(({ icon: Icon, label, text }) => (
              <div key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{text}</dd></div>
            ))}
          </dl>
          {room.about ? <p className="cs-about">{room.about}</p> : null}
          {room.amenities?.length ? (
            <section>
              <h3>In the room</h3>
              <ul className="cs-amen">{room.amenities.map((a) => <li key={a}><AmenityIcon name={a} size={15} />{a}</li>)}</ul>
            </section>
          ) : null}
          <section>
            <h3>Prices</h3>
            <ul className="cs-prices">
              {plansOf(room).map((p) => <li key={p.code}><span>{MEAL_LABELS[p.code] ?? p.name}</span><b>{formatCurrency(p.pricePerNight)}<small> / night</small></b></li>)}
            </ul>
          </section>
        </div>
      </aside>
    </div>,
    document.body,
  );
}

export function LuxeRooms({ rooms, nights, guests, activeRoom, stayPrice, unavailable, onStayNights, checkIn, checkOut, onChoose, onReserve, closedForBookings, cancellation, onOpenPhoto }) {
  const [view, setView] = useState('shelf');
  const [drawer, setDrawer] = useState(null);
  const chosen = useMemo(() => rooms.find((r) => r.id === activeRoom?.id) ?? rooms[0], [rooms, activeRoom?.id]);
  const code = activeRoom?.id === chosen?.id ? (activeRoom.ratePlan ?? 'EP') : 'EP';
  const composerRef = useRef(null);

  // Choosing another room keeps the meal choice when that room offers it.
  const pickRoom = (room) => {
    const keep = plansOf(room).find((p) => p.code === code) ?? baseOf(room);
    onChoose(room, keep);
    if (view === 'compare') setView('shelf');
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (el && el.getBoundingClientRect().top > window.innerHeight - 120) {
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: 'smooth' });
      }
    });
  };
  if (!chosen) return null;

  return (
    <div className="cs">
      <div className="cs-bar">
        <p><b>{rooms.length}</b> {rooms.length === 1 ? 'room type' : 'room types'} · tap one to compose your stay</p>
        {rooms.length > 1 ? (
          <div className="cs-views" role="group" aria-label="Room view">
            <button type="button" data-track-action="ROOMS_VIEW_SHELF" data-track-module="HOTELS" className={view === 'shelf' ? 'is-on' : ''} aria-pressed={view === 'shelf'} onClick={() => setView('shelf')}><GalleryHorizontal size={15} aria-hidden="true" />Shelf</button>
            <button type="button" data-track-action="ROOMS_VIEW_COMPARE" data-track-module="HOTELS" className={view === 'compare' ? 'is-on' : ''} aria-pressed={view === 'compare'} onClick={() => setView('compare')}><Columns3 size={15} aria-hidden="true" />Compare</button>
          </div>
        ) : null}
      </div>

      {view === 'compare'
        ? <Compare rooms={rooms} chosenId={chosen.id} onPick={pickRoom} />
        : <Shelf rooms={rooms} chosenId={chosen.id} guests={guests} onPick={pickRoom} />}

      <div ref={composerRef}>
        <Composer room={chosen} code={code} nights={nights} stayPrice={stayPrice} activeRoom={activeRoom}
          unavailable={unavailable} onStayNights={onStayNights} checkIn={checkIn} checkOut={checkOut} roomCount={rooms.length} cancellation={cancellation} closedForBookings={closedForBookings}
          onPlan={(p) => onChoose(chosen, p)} onReserve={onReserve} onExplore={() => setDrawer(chosen)}
          onOpenPhoto={(src) => onOpenPhoto(chosen, src)} />
      </div>

      {drawer ? <RoomDrawer room={drawer} onClose={() => setDrawer(null)} onOpenPhoto={(src) => { setDrawer(null); onOpenPhoto(drawer, src); }} /> : null}
    </div>
  );
}
