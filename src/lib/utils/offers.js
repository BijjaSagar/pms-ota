// Margin offers on the guest side: the same rule as the server price
// (pms-ota-backend/src/rates/offers.ts), so checkout and the API agree.
//   a night gets the best offer whose [stayFrom, stayTo] contains it and whose
//   roomTypeIds include the room (empty = all rooms); offers never stack.
//   discount = round( Σ nights  nightlyRate × rooms × percent / 100 )
// hotel.offers comes from the API: ACTIVE offers a guest can book today. bookTo (last booking date,
// India time like the server's hotelToday) is checked again here, in case the page stayed open past it.

const DAY_MS = 24 * 60 * 60 * 1000;
const isoOf = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  const d = new Date(value);
  // Stay dates are calendar days: use the local date, not UTC.
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Today's date in India (YYYY-MM-DD): the server's hotelToday(). */
export function hotelToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** The stay's nights as YYYY-MM-DD (check-out day not included). */
export function stayNights(checkIn, checkOut) {
  const from = isoOf(checkIn);
  const to = isoOf(checkOut);
  if (!from || !to || to <= from) return [];
  const nights = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t < Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
    nights.push(new Date(t).toISOString().slice(0, 10));
  }
  return nights;
}

export function bestOfferForNight(offers, roomId, date, bookedOn = hotelToday()) {
  let best = null;
  for (const offer of offers ?? []) {
    if (offer.bookFrom && bookedOn < offer.bookFrom) continue;
    if (offer.bookTo && bookedOn > offer.bookTo) continue;
    if (date < offer.stayFrom || date > offer.stayTo) continue;
    if (offer.roomTypeIds?.length && !offer.roomTypeIds.includes(roomId)) continue;
    if (!best || offer.discountPercent > best.discountPercent) best = offer;
  }
  return best;
}

/** { amount, percent (best on any night), offer } for one room type and stay. */
export function stayOfferDiscount(hotel, room, checkIn, checkOut, rooms = 1) {
  const offers = hotel?.offers ?? [];
  if (!offers.length || !room) return { amount: 0, percent: 0, offer: null };
  let exact = 0;
  let top = null;
  const bookedOn = hotelToday();
  for (const date of stayNights(checkIn, checkOut)) {
    const offer = bestOfferForNight(offers, room.id, date, bookedOn);
    if (!offer) continue;
    exact += (room.pricePerNight * rooms * offer.discountPercent) / 100;
    if (!top || offer.discountPercent > top.discountPercent) top = offer;
  }
  return { amount: Math.round(exact), percent: top?.discountPercent ?? 0, offer: top };
}
