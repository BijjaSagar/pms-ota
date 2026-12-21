// The hotel and room to price at checkout / payment. The ones in the booking state come from sessionStorage,
// which anyone can edit, so they are looked up again by id in the live catalogue; the stored snapshot is used
// only while the catalogue is still loading. Prices shown from them are for display: the server re-prices
// every booking and answers 409 when the total no longer matches.
import { useMemo } from 'react';
import { useBooking } from './useBooking.js';
import { useCatalogue } from './useCatalogue.js';
import { liveRoomAtPlan } from '../utils/ratePlans.js';

export function useResolvedStay() {
  const { selectedHotel, selectedRoom } = useBooking();
  const { ready, getHotelById, refresh } = useCatalogue();
  return useMemo(() => {
    if (!selectedHotel || !selectedRoom) return { hotel: null, room: null, loading: false, unavailable: false, refresh };
    const hotel = getHotelById(selectedHotel.id);
    const liveRoom = hotel?.rooms?.find((r) => r.id === selectedRoom.id) ?? null;
    // The chosen rate plan (room only / with breakfast …) is kept, priced from the live catalogue.
    const room = liveRoom ? liveRoomAtPlan(liveRoom, selectedRoom.ratePlan) : null;
    if (hotel && room) return { hotel, room, loading: false, unavailable: false, refresh };
    if (!ready) return { hotel: selectedHotel, room: selectedRoom, loading: true, unavailable: false, refresh };
    // Loaded, but the hotel or room is gone (delisted, sold out, or the stored stay was tampered with).
    return { hotel: null, room: null, loading: false, unavailable: true, refresh };
  }, [selectedHotel, selectedRoom, ready, getHotelById, refresh]);
}
