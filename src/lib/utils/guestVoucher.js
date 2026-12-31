// Guest "Stay voucher & receipt": one view model for the on-screen sheet (components/booking/GuestVoucher.jsx)
// and the PDF (guestVoucherPdf.js), so both always show the same facts and the same totals.
import { formatPolicyTime } from './date.js';
import { nightlyRatesLabel } from './nightlyRates.js';
import { displayName as niceName } from './displayName.js';

const pad = (n) => String(n).padStart(2, '0');

/** "2027-01-07" → "Thu, 7 Jan 2027" (local date, no time-zone shift). */
export function voucherDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    .formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`;
}

export function voucherStamp(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(date);
}

export { displayName as niceName } from './displayName.js';

// ---------- amount in words (Indian system: thousand, lakh, crore) ----------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below1000(n) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ''}`;
  return [h ? `${ONES[h]} Hundred` : '', rest].filter(Boolean).join(' ');
}
export function rupeesInWords(amount) {
  const value = Math.max(0, Number(amount) || 0);
  let rupees = Math.floor(value);
  const paise = Math.round((value - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';
  const parts = [];
  const crore = Math.floor(rupees / 10000000); rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000); rupees %= 100000;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below1000(lakh)} Lakh`);
  if (thousand) parts.push(`${below1000(thousand)} Thousand`);
  if (rupees) parts.push(below1000(rupees));
  const words = parts.join(' ');
  return `${words ? `${words} Rupees` : ''}${paise ? `${words ? ' and ' : ''}${below1000(paise)} Paise` : ''} Only`;
}

const fullName = (p) => [p?.title, p?.firstName, p?.lastName].filter(Boolean).join(' ').trim();

/**
 * Everything the voucher shows, from a booking (My trips / confirmation shape).
 * `lines` are the receipt rows: { label, amount, kind: 'charge' | 'discount' }; they add up to `total`.
 */
export function buildGuestVoucher(booking) {
  const hotel = booking?.hotel ?? {};
  const room = booking?.room ?? {};
  const search = booking?.search ?? {};
  const guest = booking?.guest ?? {};
  const price = booking?.price ?? {};
  const policies = hotel.policies ?? {};
  const status = booking?.status ?? 'confirmed';
  const later = booking?.paymentMode === 'later';
  const paid = booking?.paymentStatus === 'paid';
  const refunded = booking?.paymentStatus === 'refunded';
  const cancelled = status === 'cancelled' || status === 'no_show';
  const nights = Number(price.nights) || 0;
  const rooms = Number(search.rooms) || 1;
  const adults = Number(search.adults) || 0;
  const kids = Number(search.kids) || 0;
  const extraBeds = booking?.extraBeds ?? {};
  const addons = booking?.addons ?? [];

  const nightsText = `${nights} ${nights === 1 ? 'night' : 'nights'}`;
  const lines = [];
  if (price.roomTotal != null) lines.push({ label: `Room · ${nightlyRatesLabel(price, nightsText)}`, amount: Number(price.roomTotal) || 0, kind: 'charge' });
  if (price.propertyDiscount > 0) lines.push({ label: price.propertyDiscountLabel || 'Property discount', amount: price.propertyDiscount, kind: 'discount' });
  if (price.breakfastTotal > 0) lines.push({ label: 'Daily breakfast (paid add-on)', amount: price.breakfastTotal, kind: 'charge' });
  if (price.lunchTotal > 0) lines.push({ label: 'Daily lunch (paid add-on)', amount: price.lunchTotal, kind: 'charge' });
  if (price.dinnerTotal > 0) lines.push({ label: 'Daily dinner (paid add-on)', amount: price.dinnerTotal, kind: 'charge' });
  if (price.extraBedTotal > 0) {
    const who = [extraBeds.adults ? `${extraBeds.adults} adult` : '', extraBeds.children ? `${extraBeds.children} child` : ''].filter(Boolean).join(' + ');
    lines.push({ label: `Extra bed${who ? ` (${who})` : ''}`, amount: price.extraBedTotal, kind: 'charge' });
  }
  if (addons.length) addons.forEach((a) => lines.push({ label: a.name, amount: Number(a.price) || 0, kind: 'charge' }));
  else if (price.addonsTotal > 0) lines.push({ label: 'Extras', amount: price.addonsTotal, kind: 'charge' });
  const fee = Number(price.serviceFee) || 0;
  if (price.taxes != null || fee) lines.push({ label: fee ? 'Taxes & fees' : 'Taxes (GST)', amount: (Number(price.taxes) || 0) + fee, kind: 'charge' });
  if (price.tripSecureTotal > 0) lines.push({ label: 'Trip Secure', amount: price.tripSecureTotal, kind: 'charge' });
  if (price.couponDiscount > 0) lines.push({ label: `Offer ${price.couponCode || booking?.couponCode || ''}`.trim(), amount: price.couponDiscount, kind: 'discount' });
  if (price.rewardsDiscount > 0) lines.push({ label: 'TriponX Rewards', amount: price.rewardsDiscount, kind: 'discount' });
  const savings = lines.filter((l) => l.kind === 'discount').reduce((s, l) => s + l.amount, 0);

  const total = Number(price.total) || 0;
  const refundAmount = Number(booking?.refundAmount) || 0;
  const card = booking?.paymentLast4 === 'PayPal' ? 'PayPal' : booking?.paymentLast4 ? `card ending ${booking.paymentLast4}` : '';

  // What the money box says.
  let payment;
  if (refunded || (cancelled && refundAmount > 0)) {
    payment = { tone: 'refund', label: 'Refunded', amount: refundAmount || total, note: `Refunded to the original payment method${card ? ` (${card})` : ''}.` };
  } else if (cancelled) {
    payment = { tone: 'void', label: later ? 'Not charged' : 'No refund', amount: later ? 0 : total, note: later ? 'This pay-at-hotel booking was cancelled — nothing is due.' : 'Not eligible for a refund under the cancellation policy.' };
  } else if (paid) {
    payment = { tone: 'paid', label: 'Amount paid', amount: total, note: `Paid online${card ? ` with ${card}` : ''}. Nothing more is due for the items above.` };
  } else if (later) {
    payment = { tone: 'due', label: 'To pay at the hotel', amount: total, note: 'Pay at the property during your stay — cash, card or UPI, as the hotel accepts.' };
  } else {
    payment = { tone: 'due', label: 'Payment pending', amount: total, note: 'Awaiting confirmation from the payment provider.' };
  }

  const statusLabel = {
    confirmed: 'Confirmed', pending_payment: 'Payment pending', checked_in: 'Checked in', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show',
  }[status] ?? 'Confirmed';

  const includedMeals = Array.isArray(price.includedMeals) ? price.includedMeals : [];
  const paidMeals = [
    ...(price.breakfastTotal > 0 ? ['Breakfast'] : []),
    ...(price.lunchTotal > 0 ? ['Lunch'] : []),
    ...(price.dinnerTotal > 0 ? ['Dinner'] : []),
  ];
  const mealSummary = (() => {
    const parts = [];
    if (includedMeals.length > 0) parts.push(`Free ${includedMeals.join(' & ')}`);
    if (paidMeals.length > 0) parts.push(`Paid ${paidMeals.join(' & ')}`);
    if (parts.length > 0) return parts.join(' + ');
    return price.breakfastTotal > 0 || room.breakfast ? 'Breakfast included' : 'Room only';
  })();

  const extras = [
    ...(extraBeds.adults ? [`Extra bed for ${extraBeds.adults === 1 ? 'an adult' : `${extraBeds.adults} adults`}`] : []),
    ...(extraBeds.children ? [`Extra bed for ${extraBeds.children === 1 ? 'a child' : `${extraBeds.children} children`}`] : []),
    ...(price.breakfastTotal > 0 ? ['Daily breakfast (paid)'] : []),
    ...(price.lunchTotal > 0 ? ['Daily lunch (paid)'] : []),
    ...(price.dinnerTotal > 0 ? ['Daily dinner (paid)'] : []),
    ...addons.map((a) => a.name).filter(Boolean),
    ...(booking?.earlyCheckIn ? ['Early check-in'] : []),
    ...(booking?.lateCheckOut ? ['Late check-out'] : []),
  ];

  const phone = guest.phone ? `${String(guest.phone).startsWith('+') ? '' : '+91 '}${guest.phone}` : '';
  const now = new Date();

  return {
    reference: booking?.reference ?? '',
    hotelCode: hotel.hotelCode ?? '',
    status, statusLabel, cancelled,
    bookedOn: voucherStamp(booking?.createdAt),
    issuedOn: `${pad(now.getDate())} ${now.toLocaleString('en-IN', { month: 'short' })} ${now.getFullYear()}`,
    hotel: {
      name: niceName(hotel.name) || 'Hotel',
      kind: [hotel.propertyType, hotel.stars ? `${hotel.stars}-star` : ''].filter(Boolean).join(' · '),
      address: hotel.address || [hotel.location?.city, hotel.location?.region].filter(Boolean).join(', '),
      city: [hotel.location?.city, hotel.location?.region, hotel.location?.country].filter(Boolean).join(', '),
      phone: hotel.contactPhone || '',
      email: hotel.contactEmail || '',
      directions: hotel.coordinates?.lat != null && hotel.coordinates?.lng != null
        ? `https://www.openstreetmap.org/?mlat=${hotel.coordinates.lat}&mlon=${hotel.coordinates.lng}#map=16/${hotel.coordinates.lat}/${hotel.coordinates.lng}`
        : '',
    },
    stay: {
      checkIn: voucherDay(search.checkIn),
      checkOut: voucherDay(search.checkOut),
      checkInTime: formatPolicyTime(policies.checkIn),
      checkOutTime: formatPolicyTime(policies.checkOut),
      nights, nightsText,
    },
    guest: {
      lead: fullName(guest),
      email: guest.email || booking?.email || '',
      phone,
      arrival: guest.arrivalTime || '',
      others: (guest.additionalGuests ?? []).map(fullName).filter(Boolean),
      gst: guest.gstNumber ? `${guest.gstNumber}${guest.gstBusinessName ? ` · ${guest.gstBusinessName}` : ''}` : '',
      requests: guest.specialRequests || '',
    },
    room: {
      name: niceName(room.name) || 'Room',
      count: rooms,
      occupancy: [adults ? `${adults} ${adults === 1 ? 'adult' : 'adults'}` : '', kids ? `${kids} ${kids === 1 ? 'child' : 'children'}` : ''].filter(Boolean).join(' · '),
      bed: room.bed || '',
      view: room.view || '',
      size: room.size ? `${room.size} m²` : '',
      meal: mealSummary,
      extras,
    },
    lines, savings, total, payment,
    amountWords: rupeesInWords(payment.amount),
    policies: {
      cancellation: policies.cancellation || (room.refundable === false ? 'Non-refundable booking.' : ''),
      children: policies.children || '',
      pets: policies.pets || '',
      houseRules: Array.isArray(policies.houseRules) ? policies.houseRules.filter(Boolean) : [],
    },
    notes: [
      'Every adult guest needs a valid government photo ID at check-in.',
      guest.gstNumber
        ? 'Your GST details are on this booking; ask the hotel for the GST invoice at check-out.'
        : 'Need a GST invoice? Ask the hotel for it at check-in or check-out.',
      'Show this voucher (printed or on your phone) at the front desk. The hotel may hold a refundable deposit.',
    ],
  };
}
