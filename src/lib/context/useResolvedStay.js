// The hotel and room to price at checkout / payment. The ones in the booking state are client-side state
// (anyone can edit it), so the hotel is loaded again from the API (by hotel code or slug) and the room is
// looked up in it; the stored snapshot is used only while that request is in flight. Prices shown from them
// are for display: the server re-prices every booking and answers 409 when the total no longer matches.
import { useMemo } from 'react';
import { useBooking } from './useBooking.js';
import { useCatalogue } from './useCatalogue.js';
import { useHotel } from './useHotel.js';
import { liveRoomAtPlan } from '../utils/ratePlans.js';

export function useResolvedStay() {
  const { selectedHotel, selectedRoom } = useBooking();
  const { refresh } = useCatalogue();
  const key = selectedHotel && selectedRoom ? (selectedHotel.hotelCode || selectedHotel.slug || '') : '';
  const { hotel: liveHotel, loading, error, notFound } = useHotel(key);
  return useMemo(() => {
    if (!selectedHotel || !selectedRoom) return { hotel: null, room: null, loading: false, unavailable: false, refresh };
    const hotel = liveHotel && liveHotel.id === selectedHotel.id ? liveHotel : null;
    const liveRoom = hotel?.rooms?.find((r) => r.id === selectedRoom.id) ?? null;
    // The chosen rate plan (room only / with breakfast …) is kept, priced from the live hotel.
    const room = liveRoom ? liveRoomAtPlan(liveRoom, selectedRoom.ratePlan) : null;
    if (hotel && room) return { hotel, room, loading: false, unavailable: false, refresh };
    // Still loading, or the network failed (the server re-checks the price anyway): show the snapshot.
    if (loading || (error && !notFound)) return { hotel: selectedHotel, room: selectedRoom, loading, unavailable: false, refresh };
    // Loaded, but the hotel or room is gone (delisted, sold out, or the stored stay was tampered with).
    return { hotel: null, room: null, loading: false, unavailable: true, refresh };
  }, [selectedHotel, selectedRoom, liveHotel, loading, error, notFound, refresh]);
}
