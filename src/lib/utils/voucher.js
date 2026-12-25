import { OTA_CONTACT, formatStayDate } from '../data/sampleBookings.js';

// Payout figures follow the backend ledger (partner-payments.utils.ts computeLedgerFigures).
// Sale value = hotel's taxable sale = gross − GST (property taxes) − any legacy service fee
// (room after discount + extra guest + add-ons; never negative; missing parts count as 0).
// New model (commission per property, default 20%):
//   commission        = commissionRate × sale value,
//   GST on commission = 18% of the commission,
//   TDS               = 0.1% of the sale value (u/s 194-O, from 1 Oct 2024),
//   payable           = gross − commission − GST on commission − TDS (every payment mode).
//   e.g. 6,720 = 6,000 sale + 720 GST → commission 1,200.00, GST 216.00, TDS 6.00,
//   payable 5,298.00; pay at hotel: the property owes TriponX 1,422.00.
// Legacy bookings (a guest service fee was charged, serviceCharges > 0):
//   commission = the service fee (never more than the gross), no GST on commission,
//   TDS = 0.1% of (gross − GST − fee), payable = gross − fee − TDS.
//   e.g. 6,960 = 6,000 sale + 720 GST + 240 fee → TDS 6.00, payable 6,714.00.
// All amounts are rounded to the paisa. When the API sends the ledger figures for a
// booking, those are shown as they are, so they always win.
export const VOUCHER_RATES = {
  commission: 0.2,
  commissionGst: 0.18,
  tds: 0.001,
};

const RATE_SCALE = 1_000_000;

const amountOf = (value) => Math.round(Number(value) || 0);
const toPaise = (value) => Math.round((Number(value) || 0) * 100);
const fromPaise = (paise) => paise / 100;
const finite = (value) => value != null && value !== '' && Number.isFinite(Number(value));
/** round(paise × rate), half up, with the rate as integer parts-per-million (no float drift). */
const applyRate = (paise, rate) => {
  const ppm = Math.round(rate * RATE_SCALE);
  return Number((BigInt(paise) * BigInt(ppm) * 2n + BigInt(RATE_SCALE)) / (2n * BigInt(RATE_SCALE)));
};

/** Hotel sale value in paise: gross − GST − legacy service fee, never negative. */
export function tdsBasePaise(gross, propertyTaxes, serviceFee) {
  const grossPaise = Math.max(0, toPaise(gross));
  const base = grossPaise - Math.max(0, toPaise(propertyTaxes)) - Math.max(0, toPaise(serviceFee));
  return Math.min(grossPaise, Math.max(0, base));
}

const isPayAtHotel = (booking) => /pay at|hotel|property/i.test(String(booking.payment?.mode ?? ''));

/** Same rules as the backend: unpaid cancelled / no-show and refunded cancellations earn nothing. */
function ledgerFigures(booking, serviceFee, propertyTaxes, propertyRate) {
  const ledger = booking.ledger ?? booking.payout;
  if (ledger && ['commissionAmount', 'taxWithheldAmount', 'payableAmount'].every((k) => finite(ledger[k]))) {
    const legacy = ledger.legacyServiceFee ?? (ledger.commissionRate == null && toPaise(serviceFee) > 0);
    const commission = Number(ledger.commissionAmount);
    const commissionGst = finite(ledger.commissionGstAmount) ? Number(ledger.commissionGstAmount) : 0;
    const tds = Number(ledger.taxWithheldAmount);
    const paidAtProperty = ledger.paidAtProperty ?? isPayAtHotel(booking);
    return {
      legacy: Boolean(legacy),
      commissionRate: finite(ledger.commissionRate) ? Number(ledger.commissionRate) : null,
      commission,
      commissionGst,
      tds,
      payableToProperty: Number(ledger.payableAmount),
      paidAtProperty: Boolean(paidAtProperty),
      amountDueFromProperty: finite(ledger.amountDueFromProperty)
        ? Number(ledger.amountDueFromProperty)
        : paidAtProperty ? fromPaise(toPaise(commission) + toPaise(commissionGst) + toPaise(tds)) : 0,
    };
  }
  const grossPaise = toPaise(booking.amount);
  const paymentState = booking.payment?.state;
  const unpaidVoid = (booking.status === 'Cancelled' || booking.status === 'No-show') && paymentState === 'Awaiting';
  const refunded = booking.status === 'Cancelled' && paymentState === 'Refunded';
  const effectiveGross = unpaidVoid || refunded ? 0 : grossPaise;
  const legacy = toPaise(serviceFee) > 0;
  const rate = legacy ? null : (finite(propertyRate) ? Number(propertyRate) : VOUCHER_RATES.commission);
  const salePaise = tdsBasePaise(booking.amount, propertyTaxes, serviceFee);
  let commission = 0;
  let commissionGst = 0;
  let tds = 0;
  if (effectiveGross > 0) {
    commission = legacy
      ? Math.min(effectiveGross, toPaise(serviceFee))
      : applyRate(salePaise, rate);
    commissionGst = legacy ? 0 : applyRate(commission, VOUCHER_RATES.commissionGst);
    tds = applyRate(salePaise, VOUCHER_RATES.tds);
  }
  const paidAtProperty = isPayAtHotel(booking);
  return {
    legacy,
    commissionRate: rate,
    commission: fromPaise(commission),
    commissionGst: fromPaise(commissionGst),
    tds: fromPaise(tds),
    payableToProperty: fromPaise(Math.max(0, effectiveGross - commission - commissionGst - tds)),
    paidAtProperty,
    amountDueFromProperty: paidAtProperty && effectiveGross > 0 ? fromPaise(commission + commissionGst + tds) : 0,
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
  const {
    legacy, commissionRate, commission, commissionGst, tds, payableToProperty, paidAtProperty, amountDueFromProperty,
  } = ledgerFigures(booking, sourceCharges.serviceCharges, sourceCharges.propertyTaxes, property?.commissionRate);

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
    extraBeds: booking.extraBeds ?? { adults: 0, children: 0, amount: 0 },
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
    legacyServiceFee: legacy,
    commissionRate,
    commissionGstRate: VOUCHER_RATES.commissionGst,
    tdsRate: VOUCHER_RATES.tds,
    commission,
    commissionGst,
    tds,
    payableToProperty,
    paidAtProperty,
    amountDueFromProperty,
    grandTotal: propertyGrossCharges,
  };
}

/** "20%", "0.1%": a rate (0.2) as a short percentage label. */
export const ratePercent = (rate) => `${Number((Number(rate) * 100).toFixed(2))}%`;

/** Labels for the voucher payout breakdown (screen and PDF use the same wording). */
export function payoutLabels(voucher) {
  const legacy = voucher.legacyServiceFee;
  return {
    gross: 'a) Gross booking amount',
    commission: legacy
      ? 'b) TriponX commission (service fee)'
      : `b) TriponX commission (${ratePercent(voucher.commissionRate ?? VOUCHER_RATES.commission)} of sale value excl. GST)`,
    showCommissionGst: !legacy,
    commissionGst: `c) GST on commission (${ratePercent(voucher.commissionGstRate ?? VOUCHER_RATES.commissionGst)})`,
    tds: legacy
      ? `c) TDS u/s 194-O (${ratePercent(voucher.tdsRate ?? VOUCHER_RATES.tds)} of sale value excl. GST & service fee)`
      : `d) TDS u/s 194-O (${ratePercent(voucher.tdsRate ?? VOUCHER_RATES.tds)} of sale value excl. GST)`,
    payable: legacy ? 'Payable to property (a − b − c)' : 'Payable to property (a − b − c − d)',
    collectedAtHotel: voucher.paidAtProperty && voucher.amountDueFromProperty > 0
      ? 'Collected at hotel · Payable to TriponX'
      : null,
  };
}
