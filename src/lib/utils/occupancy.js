// Shared room occupancy validation & guest-counter limit helpers for hotel booking.

/**
 * Extracts normalized per-room occupancy limits from a room object.
 * Returns null when no room or no numeric maxOccupancy/maxGuests is configured.
 */
export function getRoomOccupancyLimits(room) {
  if (!room) return null;
  const maxOccupancy = Number(room.maxOccupancy ?? room.maxGuests);
  if (!Number.isFinite(maxOccupancy) || maxOccupancy < 1) return null;
  const rawMaxAdults = Number(room.maxAdults);
  const rawMaxChildren = Number(room.maxChildren);
  const maxAdults = Number.isFinite(rawMaxAdults) && rawMaxAdults >= 1
    ? Math.min(rawMaxAdults, maxOccupancy)
    : maxOccupancy;
  const maxChildren = Number.isFinite(rawMaxChildren) && rawMaxChildren >= 0
    ? Math.min(rawMaxChildren, maxOccupancy)
    : maxOccupancy;
  const maxRooms = Number.isFinite(Number(room.remaining)) && Number(room.remaining) >= 1
    ? Number(room.remaining)
    : undefined;
  return {
    roomName: room.name || 'This room',
    maxOccupancy,
    maxAdults,
    maxChildren,
    maxRooms,
  };
}

/**
 * Computes effective counter bounds & validation status for (adults, kids, rooms)
 * against a room's per-room occupancy limits.
 */
export function evaluateOccupancy({ adults = 1, kids = 0, rooms = 1 }, limits) {
  const safeRooms = Math.max(1, Number(rooms) || 1);
  const safeAdults = Math.max(1, Number(adults) || 1);
  const safeKids = Math.max(0, Number(kids) || 0);
  const totalGuests = safeAdults + safeKids;

  if (!limits) {
    return {
      totalGuests,
      totalMaxGuests: Infinity,
      totalMaxAdults: Infinity,
      totalMaxChildren: Infinity,
      adultsMax: Infinity,
      childrenMax: Infinity,
      atMaxOccupancy: false,
      overCapacity: false,
      reason: '',
    };
  }

  const totalMaxGuests = limits.maxOccupancy * safeRooms;
  const totalMaxAdults = Math.min(limits.maxAdults * safeRooms, totalMaxGuests);
  const totalMaxChildren = Math.min(limits.maxChildren * safeRooms, totalMaxGuests);
  const remaining = Math.max(0, totalMaxGuests - totalGuests);

  const adultsMax = Math.min(totalMaxAdults, safeAdults + remaining);
  const childrenMax = Math.min(totalMaxChildren, safeKids + remaining);

  const overTotal = totalGuests > totalMaxGuests;
  const overAdults = safeAdults > totalMaxAdults;
  const overChildren = safeKids > totalMaxChildren;
  const overCapacity = overTotal || overAdults || overChildren;
  const atMaxOccupancy = totalGuests >= totalMaxGuests;

  let reason = '';
  const perRoomText = safeRooms > 1 ? ` (${totalMaxGuests} across ${safeRooms} rooms)` : '';
  if (overAdults) {
    reason = `${limits.roomName} allows up to ${limits.maxAdults} ${limits.maxAdults === 1 ? 'adult' : 'adults'} per room.`;
  } else if (overChildren) {
    reason = limits.maxChildren === 0
      ? `${limits.roomName} does not accommodate children.`
      : `${limits.roomName} allows up to ${limits.maxChildren} ${limits.maxChildren === 1 ? 'child' : 'children'} per room.`;
  } else if (overTotal) {
    reason = `${limits.roomName} sleeps up to ${limits.maxOccupancy} ${limits.maxOccupancy === 1 ? 'guest' : 'guests'} per room${perRoomText}. Reduce guests or add a room.`;
  }

  return {
    totalGuests,
    totalMaxGuests,
    totalMaxAdults,
    totalMaxChildren,
    adultsMax,
    childrenMax,
    atMaxOccupancy,
    overCapacity,
    reason,
  };
}

/**
 * Clamps (adults, kids) so they fit within `limits` for `rooms`.
 * Preserves at least 1 adult; reduces children first when total exceeds capacity.
 */
export function clampGuestsToOccupancy({ adults = 1, kids = 0, rooms = 1 }, limits) {
  const safeRooms = Math.max(1, Number(rooms) || 1);
  let nextAdults = Math.max(1, Number(adults) || 1);
  let nextKids = Math.max(0, Number(kids) || 0);
  if (!limits) return { adults: nextAdults, kids: nextKids, rooms: safeRooms, guests: nextAdults + nextKids };

  const totalMaxGuests = limits.maxOccupancy * safeRooms;
  const totalMaxAdults = Math.min(limits.maxAdults * safeRooms, totalMaxGuests);
  const totalMaxChildren = Math.min(limits.maxChildren * safeRooms, totalMaxGuests);

  nextAdults = Math.min(nextAdults, Math.max(1, totalMaxAdults));
  nextKids = Math.min(nextKids, totalMaxChildren);

  if (nextAdults + nextKids > totalMaxGuests) {
    nextKids = Math.max(0, totalMaxGuests - nextAdults);
  }
  if (nextAdults + nextKids > totalMaxGuests) {
    nextAdults = Math.max(1, totalMaxGuests - nextKids);
  }
  return { adults: nextAdults, kids: nextKids, rooms: safeRooms, guests: nextAdults + nextKids };
}
