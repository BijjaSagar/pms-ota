// Ported from pms-ota/src/components/hotels/SearchBar.tsx — same props and behaviour, TriponX glass styling.
import { CalendarDays, ChevronDown, MapPin, Minus, Plus, Search, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DestinationCombobox } from './DestinationCombobox.jsx';
import { hotelDetailsUrl } from '../../lib/utils/hotelUrls.js';
import { SEARCH_LIMITS, addDays, clampInt, toISODate, todayISO } from '../../lib/utils/date.js';
import { clampGuestsToOccupancy, evaluateOccupancy } from '../../lib/utils/occupancy.js';
import { trackEvent, trackFormSubmit, trackSearch } from '../../lib/analytics/monitoringTracker.js';
import '../../styles/hotels.css';

/** Logs a picked suggestion (a public place or property name), never typed text. */
export function trackDestinationPick(item, moduleName = 'HOTELS') {
  const label = String(item?.label ?? '').slice(0, 80);
  trackEvent({ actionName: 'DESTINATION_SELECTED', moduleName, description: `Picked ${label}`, metadata: { suggestion: label, type: item?.type } });
}

/** A hotel suggestion as the object the URL builders read (hotelId, city, country). */
export const suggestionAsHotel = (item) => ({
  hotelCode: item.hotelCode, slug: item.slug, name: item.label,
  location: { city: item.city ?? '', country: item.country ?? '' },
});

export function formatNumericDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

// Logs a date-field change: field name + ISO day only.
export function trackDateChange(moduleName, field, value) {
  const day = typeof value === 'string' ? value.slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  trackEvent({ actionName: 'SEARCH_DATE_CHANGED', moduleName, description: `Changed ${field}`, metadata: { field, day } });
}

// `trackModule`: module for the +/- click tags (falls back to the current page's module).
export function Counter({ label, value, min, max = Infinity, onChange, trackModule }) {
  return (
    <div className="sb-counter">
      <span>{label}</span>
      <div className="sb-counter-ctrl">
        <button type="button" aria-label={`Decrease ${label}`} data-track-action="CHANGE_GUEST_COUNT" data-track-module={trackModule} data-track-label={`${label} -`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          <Minus size={14} />
        </button>
        <span className="sb-counter-val">{value}</span>
        <button type="button" aria-label={`Increase ${label}`} data-track-action="CHANGE_GUEST_COUNT" data-track-module={trackModule} data-track-label={`${label} +`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

// variant: 'hero' | 'compact'
export function SearchBar({
  initial,
  onSearch,
  variant = 'hero',
  className = '',
  destinationLabel = 'Where are you going?',
  destinationPlaceholder = 'Where to?',
  submitLabel = 'Search hotels',
  // Listing pages: emptying the destination and leaving the box shows all stays again, so the
  // box never reads empty while the results are still for the old place.
  searchOnClear = false,
  // Optional room occupancy cap (used on HotelDetailsPage so guest counters obey the chosen room's capacity).
  occupancyLimits = null,
}) {
  const [search, setSearch] = useState(initial);
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [guestMenuOpen, setGuestMenuOpen] = useState(false);
  const [childAges, setChildAges] = useState(() => Array.from({ length: clampInt(initial.kids, 0, SEARCH_LIMITS.kids[1], 0) }, () => 5));
  const guestRef = useRef(null);

  // Close the guests popover on outside click / Escape.
  useEffect(() => {
    if (!guestMenuOpen) return undefined;
    const onDown = (e) => { if (guestRef.current && !guestRef.current.contains(e.target)) setGuestMenuOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setGuestMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [guestMenuOpen]);

  const setField = (key, value) => {
    setSearch((current) => {
      if (key === 'checkIn') {
        const checkIn = value;
        const checkOut = current.checkOut <= checkIn
          ? toISODate(addDays(new Date(`${checkIn}T00:00:00`), 1))
          : current.checkOut;
        return { ...current, checkIn, checkOut };
      }
      return { ...current, [key]: value };
    });
    setError('');
  };

  const occupancy = evaluateOccupancy(search, occupancyLimits);
  const maxRoomsAllowed = occupancyLimits?.maxRooms
    ? Math.min(SEARCH_LIMITS.rooms[1], occupancyLimits.maxRooms)
    : SEARCH_LIMITS.rooms[1];
  const maxAdultsAllowed = Math.min(SEARCH_LIMITS.adults[1], occupancy.adultsMax);
  const maxChildrenAllowed = Math.min(SEARCH_LIMITS.kids[1], occupancy.childrenMax);

  const updateRooms = (nextRooms) => {
    const boundedRooms = Math.max(1, Math.min(maxRoomsAllowed, nextRooms));
    setSearch((c) => {
      const clamped = occupancyLimits
        ? clampGuestsToOccupancy({ adults: c.adults, kids: c.kids, rooms: boundedRooms }, occupancyLimits)
        : { adults: c.adults, kids: c.kids, rooms: boundedRooms, guests: c.adults + c.kids };
      if (clamped.kids !== c.kids) {
        setChildAges((ages) => Array.from({ length: clamped.kids }, (_, i) => ages[i] ?? 5));
      }
      return { ...c, ...clamped };
    });
    setError('');
  };

  const updateAdults = (nextAdults) => {
    setSearch((c) => {
      const occ = evaluateOccupancy(c, occupancyLimits);
      const limit = Math.min(SEARCH_LIMITS.adults[1], occ.adultsMax);
      const bounded = Math.max(1, Math.min(limit, nextAdults));
      return { ...c, adults: bounded, guests: bounded + c.kids };
    });
    setError('');
  };

  const updateChildren = (nextChildren) => {
    setSearch((c) => {
      const occ = evaluateOccupancy(c, occupancyLimits);
      const limit = Math.min(SEARCH_LIMITS.kids[1], occ.childrenMax);
      const bounded = Math.max(0, Math.min(limit, nextChildren));
      setChildAges((ages) => Array.from({ length: bounded }, (_, i) => ages[i] ?? 5));
      return { ...c, kids: bounded, guests: c.adults + bounded };
    });
    setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (search.checkOut <= search.checkIn) {
      setError('Your check-out date must be after your check-in date.');
      trackFormSubmit({ formName: 'HOTEL_SEARCH', moduleName: 'HOTELS', success: false, errorCount: 1, reason: 'INVALID_DATES' });
      return;
    }
    trackSearch({
      moduleName: 'HOTELS',
      destination: search.destination,
      checkIn: search.checkIn,
      checkOut: search.checkOut,
      adults: search.adults,
      children: search.kids,
      rooms: search.rooms,
      source: variant === 'hero' ? 'HOME_HERO' : 'SEARCH_BAR',
    });
    onSearch(search);
  };

  const today = todayISO();
  const guestsLabel = `${search.rooms} ${search.rooms === 1 ? 'Room' : 'Rooms'}, ${search.guests} ${search.guests === 1 ? 'Guest' : 'Guests'}`;

  return (
    <form onSubmit={handleSubmit} className={`sb sb-${variant} ${className}`}>
      <div className="sb-grid">
        <div className="sb-field">
          <MapPin size={18} className="sb-icon" aria-hidden="true" />
          <div className="sb-body">
            <label htmlFor={`${variant}-destination`} className="sb-label">{destinationLabel}</label>
            <DestinationCombobox
              id={`${variant}-destination`}
              value={search.destination}
              onChange={(value) => setField('destination', value)}
              onPick={(item) => {
                trackDestinationPick(item, 'HOTELS');
                // A hotel goes straight to its page with the dates and guests chosen here.
                if (item.type === 'hotel' && (item.hotelCode || item.slug)) {
                  navigate(hotelDetailsUrl(suggestionAsHotel(item), search));
                  return;
                }
                setField('destination', item.type === 'city' ? (item.city || item.label) : item.label);
              }}
              placeholder={destinationPlaceholder}
              onBlur={() => {
                if (searchOnClear && !String(search.destination ?? '').trim() && String(initial.destination ?? '').trim()
                  && search.checkOut > search.checkIn) onSearch({ ...search, destination: '' });
              }}
            />
          </div>
        </div>

        <div className="sb-field">
          <CalendarDays size={18} className="sb-icon" aria-hidden="true" />
          <div className="sb-dates">
            <div className="sb-date">
              <label htmlFor={`${variant}-check-in`} className="sb-label">Check-in</label>
              <span className="sb-date-text" aria-hidden="true">{formatNumericDate(search.checkIn)}</span>
              <input id={`${variant}-check-in`} type="date" min={today} value={search.checkIn}
                onChange={(e) => { setField('checkIn', e.target.value); trackDateChange('HOTELS', 'checkIn', e.target.value); }} aria-label="Check-in date" className="sb-input sb-date-input" />
            </div>
            <div className="sb-date sb-date-out">
              <label htmlFor={`${variant}-check-out`} className="sb-label">Check-out</label>
              <span className="sb-date-text" aria-hidden="true">{formatNumericDate(search.checkOut)}</span>
              <input id={`${variant}-check-out`} type="date" min={search.checkIn || today} value={search.checkOut}
                onChange={(e) => { setField('checkOut', e.target.value); trackDateChange('HOTELS', 'checkOut', e.target.value); }} aria-label="Check-out date" className="sb-input sb-date-input" />
            </div>
          </div>
        </div>

        <div className="sb-field sb-guests" ref={guestRef}>
          <button type="button" className="sb-guests-btn" data-track-action="OPEN_GUEST_PICKER" data-track-module="HOTELS" data-track-label="Guests & rooms" aria-expanded={guestMenuOpen} onClick={() => setGuestMenuOpen((o) => !o)}>
            <Users size={18} className="sb-icon" aria-hidden="true" />
            <span className="sb-body">
              <span className="sb-label">Guests &amp; rooms</span>
              <span className="sb-value">{guestsLabel}</span>
            </span>
            <ChevronDown size={16} className={`sb-caret ${guestMenuOpen ? 'is-open' : ''}`} />
          </button>

          {guestMenuOpen && (
            <div className="sb-guest-pop glass-pop">
              <Counter label="Rooms" trackModule="HOTELS" value={search.rooms} min={1} max={maxRoomsAllowed} onChange={updateRooms} />
              <Counter label="Adults" trackModule="HOTELS" value={search.adults} min={1} max={maxAdultsAllowed} onChange={updateAdults} />
              <Counter label="Children" trackModule="HOTELS" value={search.kids} min={0} max={maxChildrenAllowed} onChange={updateChildren} />
              {occupancyLimits && (
                <p className="muted-xs mt-8" role="status">
                  {occupancy.overCapacity
                    ? occupancy.reason
                    : occupancy.atMaxOccupancy
                      ? `Maximum occupancy reached (${occupancy.totalMaxGuests} ${occupancy.totalMaxGuests === 1 ? 'guest' : 'guests'} for ${search.rooms} ${search.rooms === 1 ? 'room' : 'rooms'}).`
                      : `Up to ${occupancyLimits.maxOccupancy} ${occupancyLimits.maxOccupancy === 1 ? 'guest' : 'guests'} per room (max ${occupancyLimits.maxAdults} ${occupancyLimits.maxAdults === 1 ? 'adult' : 'adults'}, ${occupancyLimits.maxChildren} ${occupancyLimits.maxChildren === 1 ? 'child' : 'children'}).`}
                </p>
              )}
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
              <button type="button" className="btn btn-primary btn-sm btn-block mt-14" data-track-action="APPLY_GUEST_PICKER" data-track-module="HOTELS" data-track-label="Guests & rooms" onClick={() => setGuestMenuOpen(false)}>Apply</button>
            </div>
          )}
        </div>

        <div className="sb-submit-wrap">
          <button
            type="submit"
            aria-label={submitLabel}
            className="btn btn-primary sb-submit"
          >
            <Search size={18} aria-hidden="true" />
            <span>{submitLabel}</span>
          </button>
        </div>
      </div>
      {error && <p className="field-error sb-error" role="alert">{error}</p>}
    </form>
  );
}
