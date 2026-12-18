import { OTA_CONTACT, formatStayDate } from '../data/sampleBookings.js';

// Payout figures follow the backend ledger (partner-payments.utils.ts computeLedgerFigures):
//   commission = the booking's service fee (never more than the gross),
//   TDS base   = hotel sale value = gross − GST (property taxes) − TriponX service fee
//                (never negative; missing parts count as 0),
//   TDS        = 0.1% of the TDS base (u/s 194-O, from 1 Oct 2024), rounded to the paisa,
//   payable    = gross − commission − TDS.
//   e.g. 6,960 = 6,000 sale + 720 GST + 240 fee → TDS 6.00, payable 6,714.00.
// The backend rate is configurable (PAYMENTS_TDS_RATE); when the API sends the ledger
// figures for a booking, those are shown as they are, so they always win.
export const VOUCHER_RATES = {
  tds: 0.001,
};

const RATE_SCALE = 1_000_000;

const amountOf = (value) => Math.round(Number(value) || 0);
const toPaise = (value) => Math.round((Number(value) || 0) * 100);
const fromPaise = (paise) => paise / 100;
/** round(paise × rate), half up, with the rate as integer parts-per-million (no float drift). */
const applyRate = (paise, rate) => {
  const ppm = Math.round(rate * RATE_SCALE);
  return Number((BigInt(paise) * BigInt(ppm) * 2n + BigInt(RATE_SCALE)) / (2n * BigInt(RATE_SCALE)));
};

/** Hotel sale value in paise: gross − GST − TriponX service fee, never negative. */
export function tdsBasePaise(gross, propertyTaxes, serviceFee) {
  const grossPaise = Math.max(0, toPaise(gross));
  const base = grossPaise - Math.max(0, toPaise(propertyTaxes)) - Math.max(0, toPaise(serviceFee));
  return Math.min(grossPaise, Math.max(0, base));
}

/** Same rules as the backend: unpaid cancelled / no-show and refunded cancellations earn nothing. */
function ledgerFigures(booking, serviceFee, propertyTaxes) {
  const ledger = booking.ledger ?? booking.payout;
  if (ledger && ['commissionAmount', 'taxWithheldAmount', 'payableAmount'].every((k) => ledger[k] != null && Number.isFinite(Number(ledger[k])))) {
    return {
      commission: Number(ledger.commissionAmount),
      tds: Number(ledger.taxWithheldAmount),
      payableToProperty: Number(ledger.payableAmount),
    };
  }
  const grossPaise = toPaise(booking.amount);
  const paymentState = booking.payment?.state;
  const unpaidVoid = (booking.status === 'Cancelled' || booking.status === 'No-show') && paymentState === 'Awaiting';
  const refunded = booking.status === 'Cancelled' && paymentState === 'Refunded';
  const effectiveGross = unpaidVoid || refunded ? 0 : grossPaise;
  const commission = effectiveGross <= 0 ? 0 : Math.min(effectiveGross, toPaise(serviceFee));
  const tds = effectiveGross <= 0
    ? 0
    : applyRate(tdsBasePaise(booking.amount, propertyTaxes, serviceFee), VOUCHER_RATES.tds);
  return {
    commission: fromPaise(commission),
    tds: fromPaise(tds),
    payableToProperty: fromPaise(Math.max(0, effectiveGross - commission - tds)),
  };
}

export function buildVoucher(booking, property) {
  const rawRooms = booking.rooms?.length
    ? booking.rooms
    : [{
      name: booking.room,
      type: 'Standard room',
      adults: booking.adults,
      kids: booking.kids,
      mealPlan: booking.plan,
      charges: booking.amount,
    }];

  const fallbackCharges = {
    roomCharges: booking.amount,
    extraAdultChildCharges: 0,
    propertyTaxes: 0,
    serviceCharges: 0,
    promotion: null,
  };
  const sourceCharges = booking.charges ?? fallbackCharges;
  const roomCharges = amountOf(sourceCharges.roomCharges);
  const extraAdultChildCharges = amountOf(sourceCharges.extraAdultChildCharges);
  const propertyTaxes = amountOf(sourceCharges.propertyTaxes);
  const serviceCharges = amountOf(sourceCharges.serviceCharges);
  const promotion = sourceCharges.promotion
    ? { label: sourceCharges.promotion.label, amount: amountOf(sourceCharges.promotion.amount) }
    : { label: 'No promotion applied', amount: 0 };
  const propertyGrossCharges = roomCharges + extraAdultChildCharges + propertyTaxes + serviceCharges - promotion.amount;

  const allocated = { room: 0, extra: 0, tax: 0, service: 0, promo: 0 };
  const rooms = rawRooms.map((room, index) => {
    const isLast = index === rawRooms.length - 1;
    const roomShare = isLast
      ? roomCharges - allocated.room
      : amountOf(room.charges ?? roomCharges / rawRooms.length);
    const ratio = roomCharges ? roomShare / roomCharges : 1 / rawRooms.length;
    const extraShare = isLast ? extraAdultChildCharges - allocated.extra : amountOf(extraAdultChildCharges * ratio);
    const taxShare = isLast ? propertyTaxes - allocated.tax : amountOf(propertyTaxes * ratio);
    const serviceShare = isLast ? serviceCharges - allocated.service : amountOf(serviceCharges * ratio);
    const promoShare = isLast ? promotion.amount - allocated.promo : amountOf(promotion.amount * ratio);
    allocated.room += roomShare;
    allocated.extra += extraShare;
    allocated.tax += taxShare;
    allocated.service += serviceShare;
    allocated.promo += promoShare;
    return {
      ...room,
      roomCharges: roomShare,
      extraAdultChildCharges: extraShare,
      propertyTaxes: taxShare,
      serviceCharges: serviceShare,
      promotion: promoShare,
      net: roomShare + extraShare + taxShare + serviceShare - promoShare,
    };
  });

  const adultCount = rooms.reduce((total, room) => total + amountOf(room.adults), 0) || amountOf(booking.adults);
  const childCount = rooms.reduce((total, room) => total + amountOf(room.kids), 0) || amountOf(booking.kids);
  const { commission, tds, payableToProperty } = ledgerFigures(booking, sourceCharges.serviceCharges, sourceCharges.propertyTaxes);

  return {
    booking,
    propertyName: property?.propertyName ?? 'this property',
    propertyCity: property?.city ?? '',
    otaName: booking.otaName ?? OTA_CONTACT.name,
    pnr: booking.pnr ?? booking.reference,
    bookedOn: formatStayDate(booking.bookedOn ?? booking.checkIn),
    reference: booking.reference,
    bookingStatus: booking.status,
    paymentStatus: booking.payment.state,
    bookedVia: `${booking.channel} · ${booking.source}`,
    bookingType: booking.bookingType,
    gstInvoice: booking.gstInvoice,
    guestName: booking.guest.name,
    guestEmail: booking.guest.email,
    guestPhone: booking.guest.phone,
    guestCity: booking.guest.city,
    checkIn: formatStayDate(booking.checkIn),
    checkOut: formatStayDate(booking.checkOut),
    nights: booking.nights,
    adultCount,
    childCount,
    guestCount: adultCount + childCount,
    rooms,
    inclusions: booking.inclusions ?? [],
    cancellationPolicy: booking.cancellationPolicy ?? 'Cancellation policy unavailable.',
    paymentMode: booking.payment.mode,
    paymentLast4: booking.payment.last4,
    contact: OTA_CONTACT,
    grossPayment: amountOf(booking.amount),
    roomCharges,
    extraAdultChildCharges,
    propertyTaxes,
    serviceCharges,
    promotion,
    propertyGrossCharges,
    commission,
    tds,
    payableToProperty,
    grandTotal: propertyGrossCharges,
  };
}
