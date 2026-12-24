// Ported from pms-ota/src/context/BookingProvider.tsx (types removed, logic unchanged).
import { useCallback, useEffect, useMemo, useState } from "react";
import { defaultSearch, sanitizeSearch } from "../utils/date";
import {
  BookingContext,
  emptyCheckout,
  emptyGuest
} from "./booking-context";
import { TRAVELLER_SIGNED_OUT } from "./auth-events.js";
import { useAuth } from "./useAuth.js";
// Booking state (search, chosen hotel/room, guest details, checkout options, confirmation) lives in
// memory only. Guest details are personal data and must not sit in browser storage. A page refresh is
// still fine: the review page rebuilds hotel, room, dates and guests from its MMT-style URL, payment
// pages load the booking by reference from the server, and confirmations come from "My trips".
const LEGACY_STORAGE_KEY = "triponx.booking.v1";
function createInitialState() {
  // Clean up the copy older versions kept in sessionStorage.
  try {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
  }
  return {
    search: defaultSearch(),
    selectedHotel: null,
    selectedRoom: null,
    guest: emptyGuest,
    checkout: emptyCheckout,
    confirmation: null,
    // The traveller account these guest details belong to: they are dropped when another account signs in.
    ownerId: null
  };
}
function BookingProvider({ children }) {
  const [state, setState] = useState(createInitialState);
  const { travellerId } = useAuth();
  // Guest details (PII) belong to one traveller account. When an account signs in, keep them only if they are
  // that account's; details from another account (or with no owner recorded) are cleared.
  useEffect(() => {
    if (!travellerId) return;
    setState((current) => {
      if (current.ownerId === travellerId) return current;
      const hasPersonalData = Boolean(current.guest?.firstName || current.guest?.email || current.guest?.phone || current.confirmation);
      if (current.ownerId || hasPersonalData) {
        return { ...current, selectedHotel: null, selectedRoom: null, guest: emptyGuest, checkout: emptyCheckout, confirmation: null, ownerId: travellerId };
      }
      return { ...current, ownerId: travellerId };
    });
  }, [travellerId]);
  const updateSearch = useCallback((patch) => {
    setState((current) => ({ ...current, search: { ...current.search, ...patch } }));
  }, []);
  const selectRoom = useCallback((hotel, room) => {
    setState((current) => ({
      ...current,
      selectedHotel: hotel,
      selectedRoom: room,
      confirmation: null
    }));
  }, []);
  const clearRoom = useCallback(() => {
    setState((current) => ({ ...current, selectedHotel: null, selectedRoom: null }));
  }, []);
  const updateGuest = useCallback((patch) => {
    setState((current) => ({ ...current, guest: { ...current.guest, ...patch } }));
  }, []);
  const updateCheckout = useCallback((patch) => {
    setState((current) => ({ ...current, checkout: { ...current.checkout, ...patch } }));
  }, []);
  const setConfirmation = useCallback((booking) => {
    setState((current) => ({ ...current, confirmation: booking }));
  }, []);
  const resetBooking = useCallback(() => {
    setState((current) => ({
      ...current,
      selectedHotel: null,
      selectedRoom: null,
      guest: emptyGuest,
      checkout: emptyCheckout,
      confirmation: null,
      ownerId: null
    }));
  }, []);
  // Traveller signed out (here, in another tab, or the session ended): drop their guest details,
  // checkout and confirmation so the next person on this browser doesn't see them. The search stays.
  useEffect(() => {
    window.addEventListener(TRAVELLER_SIGNED_OUT, resetBooking);
    return () => window.removeEventListener(TRAVELLER_SIGNED_OUT, resetBooking);
  }, [resetBooking]);
  const value = useMemo(
    () => ({
      ...state,
      updateSearch,
      selectRoom,
      clearRoom,
      updateGuest,
      updateCheckout,
      setConfirmation,
      resetBooking,
      hasStaySelected: Boolean(state.selectedHotel && state.selectedRoom)
    }),
    [
      state,
      updateSearch,
      selectRoom,
      clearRoom,
      updateGuest,
      updateCheckout,
      setConfirmation,
      resetBooking
    ]
  );
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}
export {
  BookingProvider
};
