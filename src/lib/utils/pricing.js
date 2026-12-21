// Ported from pms-ota/src/utils/pricing.ts (types removed, logic unchanged).
import { nightsBetween } from "./date";
const TAX_RATE = 0.12;
function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}
function calculatePrice(room, checkIn, checkOut, options = {}) {
  const nights = nightsBetween(checkIn, checkOut);
  const rooms = options.rooms ?? 1;
  const nightlyRate = room.pricePerNight;
  const roomTotal = nightlyRate * nights * rooms;
  // A margin offer's exact amount (lib/utils/offers.js) wins over a flat rate.
  const propertyDiscount = Math.min(roomTotal, Math.max(0, Math.round(
    typeof options.propertyDiscount === 'number' ? options.propertyDiscount : roomTotal * (options.propertyDiscountRate ?? 0),
  )));
  const priceAfterDiscount = roomTotal - propertyDiscount;
  const addonsTotal = options.addonsTotal ?? 0;
  const taxable = priceAfterDiscount + addonsTotal;
  const taxes = Math.round(taxable * TAX_RATE);
  // No guest service fee: TriponX earns a commission from the hotel's share instead.
  // `serviceFee` stays in the result (always 0) for backward compatibility.
  const serviceFee = 0;
  const couponDiscount = Math.min(
    options.coupon?.amount ?? 0,
    taxable + taxes
  );
  return {
    nights,
    rooms,
    nightlyRate,
    roomTotal,
    propertyDiscount,
    propertyDiscountPercent: propertyDiscount > 0 ? (options.propertyDiscountPercent ?? Math.round((options.propertyDiscountRate ?? 0) * 100)) : 0,
    propertyDiscountLabel: propertyDiscount > 0 ? (options.propertyDiscountLabel ?? null) : null,
    priceAfterDiscount,
    addonsTotal,
    couponCode: options.coupon?.code,
    couponDiscount,
    taxes,
    serviceFee,
    total: Math.max(0, taxable + taxes - couponDiscount)
  };
}
export {
  TAX_RATE,
  calculatePrice,
  formatCurrency
};
