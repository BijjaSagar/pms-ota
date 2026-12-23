// Random, anonymous guest ID for this browser (no personal data). Lets the admin console tell guest
// visitors apart ("Guest · Chrome · Windows · Desktop · ID 1a2b3c4d") and link a guest's earlier
// visits to the account they later sign in with. Kept in its own module so both the API client and
// the monitoring tracker can import it without a circular import.
const GUEST_ID_STORAGE_KEY = 'triponx.guestId';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let cachedGuestId = null;

function createUuid() {
  if (typeof crypto === 'undefined') return null;
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto.getRandomValues !== 'function') return null;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Returns this browser's guest ID (creating it on first use), or null when storage is blocked. Never throws. */
export function getGuestId() {
  if (cachedGuestId) return cachedGuestId;
  try {
    if (typeof localStorage === 'undefined') return null;
    const stored = localStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (stored && UUID_PATTERN.test(stored)) {
      cachedGuestId = stored.toLowerCase();
      return cachedGuestId;
    }
    const created = createUuid();
    if (!created || !UUID_PATTERN.test(created)) return null;
    localStorage.setItem(GUEST_ID_STORAGE_KEY, created);
    // Only trust it if it was really stored (private mode may silently drop writes).
    if (localStorage.getItem(GUEST_ID_STORAGE_KEY) !== created) return null;
    cachedGuestId = created.toLowerCase();
    return cachedGuestId;
  } catch {
    return null;
  }
}
