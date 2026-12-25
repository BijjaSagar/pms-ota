// "This room can't be booked for your dates" — shown when the server answers
// 409 ROOM_UNAVAILABLE (sold out, too few rooms left, or not on sale for a night).
// Uses the error's `details` ({ reason, date, roomName, roomsLeft }) to mark the
// night on a strip of the stay, and offers the two ways forward: other dates or
// another room. `compact` is the smaller version used inside the hotel page.
import { ArrowRight, BedDouble, CalendarDays, CalendarX2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { parseISODate } from '../../lib/utils/date.js';
import '../../styles/stay-unavailable.css';

const MAX_NIGHTS_SHOWN = 7;
const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** True for the server's "room can't be booked for these nights" answer. */
export const isRoomUnavailable = (error) => error?.status === 409 && error?.code === 'ROOM_UNAVAILABLE';

function utc(iso) {
  const d = parseISODate(iso);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
const isoOf = (d) => d.toISOString().slice(0, 10);

/** Every night of the stay (check-in up to the night before check-out). */
function stayNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return [];
  const out = [];
  for (let d = utc(checkIn); d < utc(checkOut) && out.length < 60; d = new Date(d.getTime() + 86400000)) out.push(isoOf(d));
  return out;
}

function copyFor(details, fallbackName) {
  const name = details?.roomName || fallbackName || 'This room';
  const when = details?.date ? longFmt.format(new Date(`${details.date}T00:00:00Z`)) : null;
  const left = Number(details?.roomsLeft ?? 0);
  if (details?.reason === 'stop-sell') {
    return {
      eyebrow: 'Not on sale',
      title: `${name} isn’t available${when ? ` on ${when}` : ' for your dates'}`,
      tag: 'Closed',
    };
  }
  if (left > 0) {
    return {
      eyebrow: 'Almost gone',
      title: `Only ${left} ${name} ${left === 1 ? 'is' : 'are'} left${when ? ` on ${when}` : ''}`,
      tag: `${left} left`,
    };
  }
  return {
    eyebrow: 'Fully booked',
    title: `${name} is fully booked${when ? ` on ${when}` : ' for your dates'}`,
    tag: 'Full',
  };
}

export function StayUnavailableNotice({
  error,
  roomName,
  checkIn,
  checkOut,
  changeDatesTo,
  otherRoomsTo,
  onChangeDates,
  onOtherRooms,
  compact = false,
  slim = false,
}) {
  const details = error?.body?.details ?? error?.details ?? {};
  const { eyebrow, title, tag } = copyFor(details, roomName);
  const nights = stayNights(checkIn, checkOut);
  const blocked = details.date;
  // Keep the sold-out night in view when the stay is long.
  const start = Math.max(0, Math.min(nights.indexOf(blocked) - 3, nights.length - MAX_NIGHTS_SHOWN));
  const shown = nights.slice(start, start + MAX_NIGHTS_SHOWN);
  const hiddenBefore = start;
  const hiddenAfter = Math.max(0, nights.length - start - shown.length);
  const message = error?.message || 'This room can’t be booked for your dates.';

  const action = (to, onClick, className, children, state) => (to
    ? <Link to={to} state={state} className={className} onClick={onClick}>{children}</Link>
    : <button type="button" className={className} onClick={onClick}>{children}</button>);

  if (slim) {
    return (
      <div className="su su--slim" role="status">
        <span className="su-icon" aria-hidden="true"><CalendarX2 size={17} strokeWidth={1.8} /></span>
        <span className="su-slim-text">
          <strong>{title}</strong>
          {action(changeDatesTo, onChangeDates, 'su-slim-link', 'Change dates', { focus: 'dates' })}
        </span>
      </div>
    );
  }

  return (
    <section className={`su ${compact ? 'su--compact' : ''}`} role="alert" aria-live="polite">
      <div className="su-glow" aria-hidden="true" />
      <div className="su-head">
        <span className="su-icon" aria-hidden="true"><CalendarX2 size={compact ? 18 : 22} strokeWidth={1.8} /></span>
        <div className="su-heading">
          <span className="su-eyebrow">{eyebrow}</span>
          <h2 className="su-title">{title}</h2>
        </div>
      </div>

      <p className="su-text">{message}</p>

      {shown.length > 1 ? (
        <ol className="su-nights" aria-label="Nights of your stay">
          {hiddenBefore > 0 ? <li className="su-more" aria-label={`${hiddenBefore} earlier nights`}>+{hiddenBefore}</li> : null}
          {shown.map((iso) => {
            const d = new Date(`${iso}T00:00:00Z`);
            const isBlocked = iso === blocked;
            return (
              <li key={iso} className={`su-night ${isBlocked ? 'is-blocked' : ''}`} aria-current={isBlocked ? 'date' : undefined}>
                <span className="su-night-day">{dayFmt.format(d)}</span>
                <span className="su-night-date">{dateFmt.format(d)}</span>
                <span className="su-night-tag">{isBlocked ? tag : 'Open'}</span>
              </li>
            );
          })}
          {hiddenAfter > 0 ? <li className="su-more" aria-label={`${hiddenAfter} later nights`}>+{hiddenAfter}</li> : null}
        </ol>
      ) : null}

      <div className="su-actions">
        {action(changeDatesTo, onChangeDates, 'su-btn su-btn--primary', <><CalendarDays size={16} aria-hidden="true" />Change dates<ArrowRight size={15} aria-hidden="true" className="su-btn-arrow" /></>, { focus: 'dates' })}
        {(otherRoomsTo || onOtherRooms) ? action(otherRoomsTo, onOtherRooms, 'su-btn su-btn--ghost', <><BedDouble size={16} aria-hidden="true" />See other rooms</>, { focus: 'rooms' }) : null}
      </div>
    </section>
  );
}
