// Ported from pms-ota/src/utils/date.ts (types removed, logic unchanged).
function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function parseISODate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}
function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 1;
  const start = parseISODate(checkIn).getTime();
  const end = parseISODate(checkOut).getTime();
  const nights = Math.round((end - start) / (1e3 * 60 * 60 * 24));
  return Math.max(1, nights);
}
function formatDate(value, style = "medium") {
  if (!value) return "";
  const date = parseISODate(value);
  const options = style === "short" ? { month: "short", day: "numeric" } : style === "long" ? { weekday: "long", month: "long", day: "numeric", year: "numeric" } : { weekday: "short", month: "short", day: "numeric", year: "numeric" };
  return new Intl.DateTimeFormat("en-US", options).format(date);
}
function todayISO() {
  return toISODate(/* @__PURE__ */ new Date());
}
function defaultSearch() {
  const start = addDays(/* @__PURE__ */ new Date(), 14);
  const end = addDays(start, 3);
  return {
    destination: "",
    checkIn: toISODate(start),
    checkOut: toISODate(end),
    guests: 2,
    rooms: 1,
    adults: 2,
    kids: 0
  };
}
function freeCancellationDays(policy) {
  const days = policy.match(/until\s+(\d+)\s+days?/i);
  if (days) return Number(days[1]);
  const hours = policy.match(/until\s+(\d+)\s+hours?/i);
  if (hours) return Math.max(1, Math.ceil(Number(hours[1]) / 24));
  return 2;
}
function cancellationDeadline(checkIn, policy) {
  if (!checkIn) return "";
  return toISODate(addDays(parseISODate(checkIn), -freeCancellationDays(policy)));
}
function nightsLabel(nights) {
  return `${nights} ${nights === 1 ? "night" : "nights"}`;
}
function guestsLabel(guests, rooms) {
  return `${guests} ${guests === 1 ? "guest" : "guests"} \xB7 ${rooms} ${rooms === 1 ? "room" : "rooms"}`;
}
export {
  addDays,
  cancellationDeadline,
  defaultSearch,
  formatDate,
  freeCancellationDays,
  guestsLabel,
  nightsBetween,
  nightsLabel,
  parseISODate,
  toISODate,
  todayISO
};

// ---------- search params from the URL / storage: never trust them ----------
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar date written YYYY-MM-DD (rejects 2025-02-31). */
function isValidISODate(value) {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const date = parseISODate(value);
  return !Number.isNaN(date.getTime()) && toISODate(date) === value;
}
function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (value === null || value === undefined || value === "" || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}
const SEARCH_LIMITS = { adults: [1, 30], kids: [0, 10], rooms: [1, 10] };
/**
 * A safe search: dates are real, check-in is not in the past, check-out is after check-in,
 * adults 1-30, kids 0-10, rooms 1-10. Anything invalid falls back to `fallback`, then to the defaults.
 */
function sanitizeSearch(raw = {}, fallback = {}) {
  const defaults = defaultSearch();
  const today = todayISO();
  const pickDate = (...values) => values.find((v) => isValidISODate(v));
  let checkIn = pickDate(raw.checkIn, fallback.checkIn);
  if (!checkIn || checkIn < today) checkIn = defaults.checkIn;
  let checkOut = pickDate(raw.checkOut, fallback.checkOut);
  if (!checkOut || checkOut <= checkIn) checkOut = toISODate(addDays(parseISODate(checkIn), checkIn === defaults.checkIn ? 3 : 1));
  const count = (key) => {
    const [min, max] = SEARCH_LIMITS[key];
    return clampInt(raw[key], min, max, clampInt(fallback[key], min, max, defaults[key]));
  };
  const adults = count("adults");
  const kids = count("kids");
  const rooms = count("rooms");
  const destination = typeof raw.destination === "string" ? raw.destination.slice(0, 100)
    : typeof fallback.destination === "string" ? fallback.destination.slice(0, 100) : "";
  return { destination, checkIn, checkOut, adults, kids, rooms, guests: adults + kids };
}
export { clampInt, isValidISODate, sanitizeSearch, SEARCH_LIMITS };
