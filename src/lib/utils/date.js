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

// ---------- 12-hour AM/PM policy time formatting & parsing ----------

/** Converts a 24-hour "HH:MM" string into 12-hour "h:MM AM/PM". Idempotent if already AM/PM. */
function formatTime12h(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";
  const already12h = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (already12h) {
    const h = Number(already12h[1]);
    const m = already12h[2];
    const p = already12h[3].toUpperCase();
    if (h >= 1 && h <= 12 && Number(m) <= 59) return `${h}:${m} ${p}`;
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return trimmed;
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${period}`;
}

/** Formats policy strings like "From 12:00" / "Until 00:00" / "From 9:30 AM" into AM/PM. */
function formatPolicyTime(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return "";
  return raw.replace(
    /\b(\d{1,2}):(\d{2})(?:\s*(AM|PM))?\b/gi,
    (full, hStr, mStr, mer) => {
      if (mer) {
        const h = Number(hStr);
        const m = Number(mStr);
        return h >= 1 && h <= 12 && m <= 59 ? `${h}:${mStr} ${mer.toUpperCase()}` : full;
      }
      return formatTime12h(`${hStr}:${mStr}`);
    },
  );
}

/** Inline sentence form: lowercases only leading "From"/"Until", preserving "AM"/"PM". */
function formatPolicyTimeInline(text) {
  return formatPolicyTime(text).replace(/^(From|Until)\b/, (w) => w.toLowerCase());
}

/** Strips leading "From "/"Until " and formats as 12-hour AM/PM (e.g. "12:00 PM"). */
function shortPolicyTime(text) {
  return formatPolicyTime(String(text ?? "").replace(/^(From|Until)\s+/i, ""));
}

/**
 * Extracts 24-hour time as a decimal hour (0..24) from either 12-hour ("From 2:00 PM" -> 14)
 * or 24-hour ("From 14:00" -> 14) policy strings.
 * When `midnightIs24` is true, 12:00 AM / 00:00 returns 24 (for late check-out comparisons).
 */
function parsePolicyHour(text, { midnightIs24 = false } = {}) {
  const m = /(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i.exec(String(text ?? ""));
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const mer = m[3]?.toUpperCase();
  if (minutes > 59) return null;
  if (mer) {
    if (hours < 1 || hours > 12) return null;
    if (mer === "AM") hours = hours === 12 ? 0 : hours;
    else hours = hours === 12 ? 12 : hours + 12;
  } else if (hours > 23) {
    return null;
  }
  const value = hours + minutes / 60;
  return midnightIs24 && value === 0 ? 24 : value;
}

export {
  formatPolicyTime,
  formatPolicyTimeInline,
  formatTime12h,
  parsePolicyHour,
  shortPolicyTime,
};
