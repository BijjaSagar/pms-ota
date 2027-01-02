// Testing only: Delete buttons in the Super Admin and RM consoles. The backend answers them only while
// ALLOW_TEST_DELETE=true (never in production); the buttons ask first whether the switch is on.
const enc = encodeURIComponent;

export function makeTestDeleteApi(session, base) {
  return {
    base,
    status: (opts) => session.get(base, opts),
    /** What deleting a hotel also removes: { rooms, bookings, reviews, payouts, photos, changeRequests } */
    propertyImpact: (propertyId, opts) => session.get(`${base}/properties/${enc(propertyId)}`, opts),
    /** path: e.g. 'properties/<id>', 'tasks/<id>', 'partners/<pid>/tickets/<id>' */
    remove: (path) => session.del(`${base}/${path}`),
  };
}
