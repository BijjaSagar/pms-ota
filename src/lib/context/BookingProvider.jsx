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
const STORAGE_KEY = "triponx.booking.v1";
function createInitialState() {
  const fallback = {
    search: defaultSearch(),
    selectedHotel: null,
    selectedRoom: null,
    guest: emptyGuest,
    checkout: emptyCheckout,
    confirmation: null,
    // The traveller account these guest details belong to: they are dropped when another account signs in.
    ownerId: null
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      search: sanitizeSearch(parsed.search ?? {}, fallback.search),
      selectedHotel: parsed.selectedHotel ?? null,
      selectedRoom: parsed.selectedRoom ?? null,
      guest: {
        ...emptyGuest,
        ...parsed.guest ?? {},
        additionalGuests: parsed.guest?.additionalGuests ?? []
      },
      checkout: {
        ...emptyCheckout,
        ...parsed.checkout ?? {},
        addons: parsed.checkout?.addons ?? []
      },
      confirmation: parsed.confirmation ?? null,
      ownerId: typeof parsed.ownerId === "string" ? parsed.ownerId : null
    };
  } catch {
    return fallback;
  }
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
  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
    }
  }, [state]);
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
