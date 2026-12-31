// Rate plans of a room (room only / with breakfast …): the hotel page offers them as choices and
// checkout books the chosen one (sent as ratePlan; the server prices it from the hotel calendar).

export const MEAL_LABELS = { EP: 'Room only', CP: 'Breakfast included', MAP: 'Breakfast + dinner', AP: 'All meals' };

/** A room priced at one of its rate plans: what selectRoom / checkout use. */
export function roomAtPlan(room, plan) {
  if (!plan) return room;
  return {
    ...room,
    pricePerNight: plan.pricePerNight,
    ratePlan: plan.code,
    ratePlanName: MEAL_LABELS[plan.code] ?? plan.meals ?? plan.name,
    // The plan decides: EP "Room only" has no breakfast.
    breakfast: ['CP', 'MAP', 'AP'].includes(plan.code),
  };
}

/** The live room at the plan the guest chose (room only when none, or when that plan is no longer sold). */
export function liveRoomAtPlan(room, code) {
  if (!room || !code || code === 'EP') return room;
  const plan = room.ratePlans?.find((p) => p.code === code);
  return plan ? roomAtPlan(room, plan) : room;
}
