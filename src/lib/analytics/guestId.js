// The anonymous guest id now lives in an httpOnly cookie (`tpx_gid`) that the API sets and the
// browser sends by itself: page scripts never create, store or read it.
//
// Migration only: older builds kept the id in localStorage. It is read once into memory and the
// key is deleted right away; until the API has set its cookie, the id is sent as X-Guest-Id so the
// server adopts it and the visitor keeps the same guest history. After a reload nothing is left.
const LEGACY_GUEST_ID_KEY = 'triponx.guestId';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let legacyGuestId = null;
try {
  if (typeof localStorage !== 'undefined') {
    const stored = localStorage.getItem(LEGACY_GUEST_ID_KEY);
    if (stored && UUID_PATTERN.test(stored)) legacyGuestId = stored.toLowerCase();
    localStorage.removeItem(LEGACY_GUEST_ID_KEY);
  }
} catch { /* storage blocked */ }

/** The pre-cookie guest id of this browser (memory only, this page load), or null. */
export function legacyGuestIdForMigration() {
  return legacyGuestId;
}
