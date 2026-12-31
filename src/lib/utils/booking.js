// Ported from pms-ota/src/utils/booking.ts (types removed, logic unchanged).
import { generateReference } from "./validation";
function createBooking({
  hotel,
  room,
  search,
  guest,
  price,
  paymentLast4,
  addons,
  earlyCheckIn,
  lateCheckOut,
  addBreakfast,
  addLunch,
  addDinner,
  freeMealChoice,
  tripSecure,
  extraBedsAdults,
  extraBedsChildren,
  redeemRewards,
  termsAccepted,
  couponCode,
  paymentMode
}) {
  return {
    reference: generateReference(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    hotel,
    room,
    search,
    guest,
    price,
    paymentLast4,
    email: guest.email,
    addons,
    earlyCheckIn,
    lateCheckOut,
    addBreakfast: Boolean(addBreakfast),
    addLunch: Boolean(addLunch),
    addDinner: Boolean(addDinner),
    ...(freeMealChoice ? { freeMealChoice } : {}),
    tripSecure: Boolean(tripSecure),
    extraBedsAdults: Number(extraBedsAdults) || 0,
    extraBedsChildren: Number(extraBedsChildren) || 0,
    redeemRewards: Number(redeemRewards) || 0,
    termsAccepted: termsAccepted !== false,
    couponCode,
    paymentMode
  };
}
export {
  createBooking
};
