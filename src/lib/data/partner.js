// Partner Hub: page content, and the lists and form checks of the "Add a property" wizard.
// The checks follow the API's rules (pms-ota-backend: partner/properties/dto/requests.dto.ts).
import { isValidEmail, isValidLandline, mobileFieldError, sanitizeMobileInput } from '../utils/validation.js';

export const PROPERTY_INFO_SECTIONS = [
  { id: 'basic', label: 'Basic info' },
  { id: 'location', label: 'Location' },
  { id: 'amenities', label: 'Amenities' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'photos', label: 'Photos & videos' },
  { id: 'policies', label: 'Policies' },
  { id: 'legal', label: 'Financial & legal' },
];

export const TEXT_MAX = { place: 150, region: 80, roomName: 100, provider: 100, infantFood: 300 };
const MAX_PRICE = 10_000_000;
const MAX_ROOM_SIZE = 1_000_000;
const MAX_ROOM_COUNT = 5000;
const MAX_PER_ROOM = 100;

// A plain number with at most 2 decimals, from `min` to `max`.
const isDecimal = (value, min, max) => /^\d+(\.\d{1,2})?$/.test(String(value ?? '').trim())
  && Number(value) >= min && Number(value) <= max;
const isWhole = (value, max) => /^\d+$/.test(String(value ?? '').trim()) && Number(value) >= 1 && Number(value) <= max;

// Star rating: 1 to 5 everywhere (wizard, Basic Information and both APIs).
export const PROPERTY_RATINGS = [1, 2, 3, 4, 5];

export const EMPTY_BASIC_INFO = {
  propertyName: '', rating: '', builtYear: '', bookingSince: '',
  channelManager: '', providerName: '', email: '', mobile: '', landline: '',
  emailVerified: false, mobileVerified: false,
  // Wizard fields added 26 Dec 2026 (same rules as Property Information > Basic Information).
  displayName: '', description: '', hotelChainChoice: '', hotelChainOther: '', floorCount: '', restaurantCount: '',
  currency: 'INR', timezone: 'Asia/Kolkata', contactPersonName: '', contactPersonDesignation: '',
  whatsappSameAsMobile: true, whatsappMobile: '', customerCareNumbers: '', phones: '', emails: '', websites: '',
};

// ---------- shared small rules of the wizard ----------
/** "a, b ,c" -> ['a', 'b', 'c'] (trimmed, empties dropped). */
export const splitList = (value) => (Array.isArray(value) ? value : String(value ?? '').split(','))
  .map((item) => String(item).trim()).filter(Boolean);
/** Words in a text ('' -> 0). */
export const wordCount = (value) => (String(value ?? '').trim() ? String(value).trim().split(/\s+/).length : 0);
const PERSON_NAME = /^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u;
const BUSINESS_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'()\-/@#+]*$/u;
const PHONE = /^(?=(?:\D*\d){7,15}\D*$)[+\d\s()-]{7,25}$/;
const lengthBetween = (value, min, max) => {
  const length = String(value ?? '').trim().length;
  return length >= min && length <= max;
};
/** A whole number from min to max ('' is not one). */
const isWholeIn = (value, min, max) => /^\d+$/.test(String(value ?? '').trim())
  && Number(value) >= min && Number(value) <= max;
/** Rupees with at most 2 decimals, from min to max. */
export const isAmountIn = (value, min, max) => isDecimal(value, min, max);

export const HOTEL_CHAIN_OTHER = 'Other';
export const CURRENCY_CODES = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
export const TIMEZONE_CODES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'];
export const MAX_CUSTOMER_CARE_NUMBERS = 5;
export const DESCRIPTION_MAX_CHARS = 5000;

// ---------- Property name: letters only (checked on Save; typing is never blocked) ----------
// Letters (any language) and spaces, plus the few marks real names use: . ' & -  (e.g. "Sam's Inn & Spa").
export const PROPERTY_NAME_MAX = 100;

export function propertyNameError(value) {
  const name = String(value ?? '').trim();
  if (!name) return 'Enter your property name.';
  if (/[^\p{L}\p{M}\s.'&-]/u.test(name)) return 'Property name can contain letters only.';
  if ((name.match(/\p{L}/gu) ?? []).length < 2) return 'Property name must have at least 2 letters.';
  return '';
}

// ---------- Mobile number: exactly 10 digits, India (checked on Save / Verify; typing is never blocked) ----------
export const MOBILE_LENGTH = 10;

// Only used to tidy a number stored as "+91 98765 43210" (profile / old draft) when the form loads.
// Shared rules: lib/utils/validation.js (sanitizeMobileInput / mobileFieldError).
export function sanitizeMobile(value, { keepLast = false } = {}) {
  if (!keepLast) return sanitizeMobileInput(value);
  return String(value ?? '').replace(/\D/g, '').slice(-MOBILE_LENGTH);
}

export const mobileError = (value) => mobileFieldError(value);

/**
 * Formats comma-separated 10-digit customer care mobile numbers while typing:
 * - Only digits, commas, and spaces are accepted.
 * - Each number is capped at 10 digits; typing an 11th digit automatically inserts ", "
 *   so the next customer care number starts cleanly after the comma (up to `maxCount`).
 * - A trailing comma ("," or ", ") is preserved cleanly for typing and backspacing.
 */
export function sanitizeCustomerCareNumbers(raw, maxCount = MAX_CUSTOMER_CARE_NUMBERS) {
  const cleaned = String(raw ?? '').replace(/[^\d,\s]/g, '');
  if (!cleaned) return '';

  const trailingCommaSpace = /,\s+$/.test(cleaned);
  const trailingComma = /,\s*$/.test(cleaned);

  const segments = [];
  for (const part of cleaned.split(',')) {
    const digits = part.replace(/\D/g, '');
    if (!digits) continue;
    for (let i = 0; i < digits.length && segments.length < maxCount; i += MOBILE_LENGTH) {
      segments.push(digits.slice(i, i + MOBILE_LENGTH));
    }
    if (segments.length >= maxCount) break;
  }

  if (!segments.length) return '';

  const joined = segments.join(', ');
  if (trailingComma && segments.length < maxCount) {
    return `${joined}${trailingCommaSpace ? ', ' : ','}`;
  }
  return joined;
}

export function customerCareNumbersError(value, { required = true } = {}) {
  const care = splitList(value);
  if (!care.length) return required ? 'Enter at least one customer care number.' : '';
  if (care.length > MAX_CUSTOMER_CARE_NUMBERS) return `Enter up to ${MAX_CUSTOMER_CARE_NUMBERS} numbers.`;
  if (care.some((number) => mobileError(number))) {
    return 'Each customer care number must be a valid 10-digit mobile number starting with 6–9.';
  }
  if (new Set(care).size !== care.length) return 'Each number can be listed once.';
  return '';
}

export function validateBasicInfo(info) {
  const errors = {};
  const year = new Date().getFullYear();
  const nameError = propertyNameError(info.propertyName);
  if (nameError) errors.propertyName = nameError;
  if (!PROPERTY_RATINGS.includes(Number(info.rating))) errors.rating = 'Choose a property rating.';
  if (!info.builtYear || Number(info.builtYear) < 1800 || Number(info.builtYear) > year) {
    errors.builtYear = 'Choose a valid built year.';
  }
  if (!info.bookingSince || Number(info.bookingSince) < 1800 || Number(info.bookingSince) > year) {
    errors.bookingSince = 'Choose a valid booking year.';
  } else if (!errors.builtYear && Number(info.bookingSince) < Number(info.builtYear)) {
    errors.bookingSince = 'This cannot be before the built year.';
  }
  if (info.channelManager !== 'yes' && info.channelManager !== 'no') {
    errors.channelManager = 'Tell us whether you use a channel manager.';
  }
  if (!isValidEmail(info.email)) errors.email = 'Enter a valid email address.';
  else if (!info.emailVerified) errors.email = 'Verify your email address.';
  const mobileProblem = mobileError(info.mobile);
  if (mobileProblem) errors.mobile = mobileProblem;
  else if (!info.mobileVerified) errors.mobile = 'Verify your mobile number.';
  if (String(info.landline ?? '').trim() && !isValidLandline(info.landline)) errors.landline = 'Enter a valid landline number.';

  // Display name: defaults to the property name when left empty.
  const display = String(info.displayName ?? '').trim();
  if (display && !lengthBetween(display, 2, 100)) errors.displayName = 'Display name must be 2–100 characters.';
  const description = String(info.description ?? '').trim();
  if (description) {
    const words = wordCount(description);
    if (description.length > DESCRIPTION_MAX_CHARS) errors.description = `Keep the description under ${DESCRIPTION_MAX_CHARS} characters.`;
    else if (words < 100 || words > 500) errors.description = `Description must be 100–500 words (now ${words}).`;
  }
  if (info.hotelChainChoice === HOTEL_CHAIN_OTHER) {
    const chain = String(info.hotelChainOther ?? '').trim();
    if (!lengthBetween(chain, 2, 100)) errors.hotelChainOther = 'Enter the name of the hotel chain (2–100 characters).';
  }
  if (String(info.floorCount ?? '').trim() && !isWholeIn(info.floorCount, 0, 200)) errors.floorCount = 'Enter the number of floors (0 to 200).';
  if (String(info.restaurantCount ?? '').trim() && !isWholeIn(info.restaurantCount, 0, 50)) errors.restaurantCount = 'Enter the number of restaurants (0 to 50).';
  if (!CURRENCY_CODES.includes(info.currency)) errors.currency = 'Choose a currency.';
  if (!TIMEZONE_CODES.includes(info.timezone)) errors.timezone = 'Choose a time zone.';

  const person = String(info.contactPersonName ?? '').trim();
  if (!person) errors.contactPersonName = 'Enter the name of the contact person.';
  else if (!lengthBetween(person, 2, 100) || !PERSON_NAME.test(person)) errors.contactPersonName = 'Use 2–100 letters, spaces, . \' or - only.';
  const designation = String(info.contactPersonDesignation ?? '').trim();
  if (designation && !lengthBetween(designation, 2, 60)) errors.contactPersonDesignation = 'Designation must be 2–60 characters.';

  if (info.whatsappSameAsMobile === false) {
    const whatsappProblem = mobileError(info.whatsappMobile);
    if (whatsappProblem) errors.whatsappMobile = String(info.whatsappMobile ?? '').trim() ? whatsappProblem : 'Enter the WhatsApp number.';
  }

  const careProblem = customerCareNumbersError(info.customerCareNumbers);
  if (careProblem) errors.customerCareNumbers = careProblem;

  const phones = splitList(info.phones);
  if (phones.length > 10) errors.phones = 'Enter up to 10 phone numbers.';
  else if (phones.some((phone) => !PHONE.test(phone))) errors.phones = 'Each phone must be a valid number (7–15 digits).';
  else if (new Set(phones).size !== phones.length) errors.phones = 'Each phone can be listed once.';
  const emails = splitList(info.emails).map((email) => email.toLowerCase());
  if (emails.length > 10) errors.emails = 'Enter up to 10 email addresses.';
  else if (emails.some((email) => !isValidEmail(email))) errors.emails = 'Each email must be a valid email address.';
  else if (new Set(emails).size !== emails.length) errors.emails = 'Each email can be listed once.';
  const websites = splitList(info.websites);
  if (websites.length > 10) errors.websites = 'Enter up to 10 websites.';
  else if (websites.some((site) => site.length > 200 || !/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(site))) errors.websites = 'Each website must start with https://';
  else if (new Set(websites).size !== websites.length) errors.websites = 'Each website can be listed once.';
  return errors;
}

export const EMPTY_LOCATION_INFO = {
  apartmentName: '', streetAddress: '', landmark: '', area: '', pincode: '', country: '', state: '', city: '',
  addressConfirmed: false, latitude: '', longitude: '',
};

export function validateLocationInfo(info) {
  const errors = {};
  if (info.apartmentName.trim().length < 2) errors.apartmentName = 'Enter the apartment or building name.';
  const street = String(info.streetAddress ?? '').trim();
  if (street && !lengthBetween(street, 2, 200)) errors.streetAddress = 'Street address must be 2–200 characters.';
  const landmark = String(info.landmark ?? '').trim();
  if (landmark && !lengthBetween(landmark, 2, 150)) errors.landmark = 'Landmark must be 2–150 characters.';
  if (info.area.trim().length < 2) errors.area = 'Enter the area or locality.';
  if (!/^[1-9]\d{5}$/.test(info.pincode.trim())) errors.pincode = 'Enter a valid 6-digit pincode.';
  if (info.country.trim().length < 2) errors.country = 'Enter the country.';
  if (info.state.trim().length < 2) errors.state = 'Enter the state.';
  if (info.city.trim().length < 2) errors.city = 'Enter the city.';
  if (!info.addressConfirmed) errors.addressConfirmed = 'Confirm the address before continuing.';
  return errors;
}

// ---------- How to reach (Location step; saved with PUT .../information/reach) ----------
export const NEARBY_PLACE_KINDS = [
  ['AIRPORT', 'Airport'], ['RAILWAY_STATION', 'Railway station'], ['BUS_STAND', 'Bus stand'], ['METRO', 'Metro station'],
  ['ATTRACTION', 'Attraction'], ['HOSPITAL', 'Hospital'], ['MARKET', 'Market'], ['OTHER', 'Other'],
];
export const MAX_NEARBY_PLACES = 15;
export const DIRECTIONS_MIN = 10;
export const DIRECTIONS_MIN_WORDS = 10;
export const DIRECTIONS_MAX = 1200;
export const EMPTY_REACH_INFO = { vehicleAccess: '', vehicleTypeMode: '', vehicleTypes: [], directions: '', nearbyPlaces: [] };
const NEARBY_KIND_CODES = new Set(NEARBY_PLACE_KINDS.map(([code]) => code));

/** Field keys: vehicleAccess, vehicleTypeMode, vehicleTypes, directions, `nearby-<index>-<kind|name|distanceKm>`. */
export function validateReachInfo(info = {}) {
  const errors = {};
  if (info.vehicleAccess !== 'yes' && info.vehicleAccess !== 'no') errors.vehicleAccess = 'Choose whether a vehicle can reach the entrance.';
  if (info.vehicleTypeMode !== 'all' && info.vehicleTypeMode !== 'selected') errors.vehicleTypeMode = 'Choose which vehicle types can reach the property.';
  else if (info.vehicleTypeMode === 'selected' && !(info.vehicleTypes ?? []).length) errors.vehicleTypes = 'Select at least one vehicle type.';
  const text = String(info.directions ?? '').trim();
  const words = wordCount(text);
  if (words < DIRECTIONS_MIN_WORDS) errors.directions = `Directions must be at least ${DIRECTIONS_MIN_WORDS} words (now ${words}).`;
  else if (text.length > DIRECTIONS_MAX) errors.directions = `Directions must be at most ${DIRECTIONS_MAX} characters (now ${text.length}).`;
  const places = info.nearbyPlaces ?? [];
  if (places.length > MAX_NEARBY_PLACES) errors.nearbyPlaces = `Add up to ${MAX_NEARBY_PLACES} nearby places.`;
  const seen = new Set();
  places.forEach((place, index) => {
    const name = String(place.name ?? '').trim();
    if (!NEARBY_KIND_CODES.has(place.kind)) errors[`nearby-${index}-kind`] = 'Choose what kind of place it is.';
    if (!lengthBetween(name, 2, 100)) errors[`nearby-${index}-name`] = 'Enter the name (2–100 characters).';
    const distance = String(place.distanceKm ?? '').trim();
    if (!/^\d+(\.\d)?$/.test(distance) || Number(distance) < 0.1 || Number(distance) > 500) {
      errors[`nearby-${index}-distanceKm`] = 'Enter 0.1 to 500 km (1 decimal).';
    }
    const key = `${place.kind}|${name.toLowerCase()}`;
    if (name && seen.has(key)) errors[`nearby-${index}-name`] = 'This place is already listed.';
    seen.add(key);
  });
  return errors;
}

// ---------- Lists from the API (GET /partner/masters) ----------
// Filled by applyMasters() before the wizard renders (see loadMasters in lib/api/properties.js).
// [value, label]; select lists start with a '' placeholder.
export let AMENITY_CATEGORIES = [];   // [{ id, label, items: [{ id, label }] }]
export let ROOM_AMENITY_ITEMS = [];   // [{ id, label }]
export let ROOM_TYPE_OPTIONS = [];
export let ROOM_VIEW_OPTIONS = [];
export let ROOM_SIZE_UNITS = [];
export let BED_TYPE_OPTIONS = [];
export let MEAL_OPTIONS = [];
export let PHOTO_TAG_OPTIONS = [];
export let CANCELLATION_OPTIONS = [];
export let IDENTITY_PROOF_OPTIONS = [];
export let EXTRA_BED_TYPE_OPTIONS = [];
/** Every master list from the server, by group: { cuisine: [[code, label]], … }. */
export let MASTER_LISTS = {};
/** Label of a master code, e.g. masterLabel('mealOption', 'breakfast'). */
export const masterLabel = (group, code) => (MASTER_LISTS[group] ?? []).find(([value]) => value === code)?.[1] ?? code ?? '';
let PHOTO_TAG_VALUES = new Set();
let POLICY_CANCELLATION_VALUES = new Set();
let POLICY_IDENTITY_PROOF_VALUES = new Set();
let POLICY_EXTRA_BED_TYPE_VALUES = new Set();

export function applyMasters({ amenityCategories, roomAmenities, options }) {
  const list = (group) => (options[group] ?? []).map(({ code, label }) => [code, label]);
  const select = (group, placeholder) => [['', placeholder], ...list(group)];
  const values = (group) => new Set(list(group).map(([value]) => value));
  const item = ({ code, label }) => ({ id: code, label });
  MASTER_LISTS = Object.fromEntries(Object.keys(options).map((group) => [group, list(group)]));
  AMENITY_CATEGORIES = amenityCategories.map((c) => ({ ...item(c), items: c.items.map(item) }));
  ROOM_AMENITY_ITEMS = roomAmenities.map(item);
  ROOM_TYPE_OPTIONS = select('roomType', 'Select room type');
  ROOM_VIEW_OPTIONS = select('roomView', 'Select room view');
  ROOM_SIZE_UNITS = select('roomSizeUnit', 'Select unit');
  BED_TYPE_OPTIONS = select('bedType', 'Select bed type');
  MEAL_OPTIONS = select('mealOption', 'Select meal option');
  PHOTO_TAG_OPTIONS = select('photoTag', 'Select tag');
  CANCELLATION_OPTIONS = list('cancellationPolicy');
  IDENTITY_PROOF_OPTIONS = list('identityProof');
  EXTRA_BED_TYPE_OPTIONS = select('extraBedType', 'Select extra bed type');
  PHOTO_TAG_VALUES = values('photoTag');
  POLICY_CANCELLATION_VALUES = values('cancellationPolicy');
  POLICY_IDENTITY_PROOF_VALUES = values('identityProof');
  POLICY_EXTRA_BED_TYPE_VALUES = values('extraBedType');
}

export function createEmptyAmenitiesInfo() {
  return Object.fromEntries(AMENITY_CATEGORIES.map(({ id }) => [id, {}]));
}

export function validateAmenitiesInfo(info = {}) {
  const errors = {};
  AMENITY_CATEGORIES.forEach(({ id, items }) => {
    const answers = info[id] ?? {};
    const missing = items
      .filter(({ id: itemId }) => answers[itemId] !== 'yes' && answers[itemId] !== 'no')
      .map(({ id: itemId }) => itemId);
    if (missing.length) errors[id] = missing;
  });
  return errors;
}

// ---------- restaurants (Amenities step, optional) ----------
export const EMPTY_RESTAURANT = { name: '', description: '', openingHours: '', diningModes: [], cuisines: [] };
export function validateRestaurant(form = {}) {
  const errors = {};
  if (!lengthBetween(form.name, 2, 80)) errors.name = 'Enter the restaurant name (2–80 characters).';
  if (String(form.description ?? '').trim().length > 1000) errors.description = 'Keep the description under 1000 characters.';
  if (String(form.openingHours ?? '').trim().length > 60) errors.openingHours = 'Keep the opening hours under 60 characters, e.g. 07:00 – 23:00.';
  if (!(form.diningModes ?? []).length) errors.diningModes = 'Choose at least one dining mode.';
  else if (form.diningModes.length > 10) errors.diningModes = 'Choose up to 10 dining modes.';
  if ((form.cuisines ?? []).length > 20) errors.cuisines = 'Choose up to 20 cuisines.';
  return errors;
}

// ---------- rooms (same fields and rules as Property Information > Edit Room; server: room-input.ts) ----------
export const ROOM_CATEGORIES = [
  { id: 'roomType', label: 'Room type', fields: ['roomType', 'roomView', 'roomSize', 'roomSizeUnit', 'roomName', 'roomCount', 'description'] },
  {
    id: 'arrangementOccupancy',
    label: 'Arrangement & occupancy',
    fields: ['beds', 'alternateBeds', 'baseAdults', 'maxAdults', 'baseChildren', 'maxChildren', 'maxOccupancy', 'extraBedsAllowed', 'maxExtraBeds'],
  },
  { id: 'bathroomDetails', label: 'Bathroom & smoking', fields: ['bathroomCount', 'smokingAllowed'] },
  { id: 'mealRateInventory', label: 'Meal plan, rate & inventory details', fields: ['mealOption', 'pricePerGuest', 'extraAdultRate', 'childRate', 'minNights'] },
  { id: 'roomAmenities', label: 'Amenities for room', fields: ['amenities'] },
];

export const ROOM_DESCRIPTION_MAX = 2000;
export const MAX_BED_ROWS = 6;
export const PROPERTY_POOL_AMENITY_IDS = ['swimming-pool', 'kids-pool'];
export const ROOM_POOL_AMENITY_IDS = new Set(['private-pool']);
export const ROOM_POOL_VIEW_VALUES = new Set(['pool']);

/**
 * True when the property has a pool enabled in its Amenities.
 * Accepts the wizard `amenitiesInfo` map ({ categoryId: { itemId: 'yes'|'no' } }),
 * an array of enabled amenity codes (e.g. `property.amenities`), or an answer map
 * ({ 'swimming-pool': { available: true } }).
 */
export function propertyHasPool(source) {
  if (!source) return false;
  if (Array.isArray(source)) {
    return PROPERTY_POOL_AMENITY_IDS.some((id) => source.includes(id));
  }
  if (typeof source === 'object') {
    for (const id of PROPERTY_POOL_AMENITY_IDS) {
      const direct = source[id];
      if (direct === 'yes' || direct === true || direct?.available === true) return true;
    }
    for (const categoryAnswers of Object.values(source)) {
      if (!categoryAnswers || typeof categoryAnswers !== 'object') continue;
      for (const id of PROPERTY_POOL_AMENITY_IDS) {
        if (categoryAnswers[id] === 'yes' || categoryAnswers[id] === true) return true;
      }
    }
  }
  return false;
}

export function visibleRoomAmenityItems(hasPool = true) {
  return hasPool ? ROOM_AMENITY_ITEMS : ROOM_AMENITY_ITEMS.filter((item) => !ROOM_POOL_AMENITY_IDS.has(item.id));
}

export function visibleRoomViewOptions(hasPool = true) {
  return hasPool ? ROOM_VIEW_OPTIONS : ROOM_VIEW_OPTIONS.filter(([value]) => !ROOM_POOL_VIEW_VALUES.has(value));
}
export const EMPTY_ROOMS_INFO = {
  roomType: '', roomView: '', roomSize: '', roomSizeUnit: 'sqft', roomName: '', roomCount: '', description: '',
  beds: [{ bedType: '', count: '1' }], alternateBeds: [],
  baseAdults: '2', maxAdults: '2', baseChildren: '0', maxChildren: '1', maxOccupancy: '3',
  extraBedsAllowed: '', maxExtraBeds: '1',
  bathroomCount: '', smokingAllowed: '', mealOption: '', pricePerGuest: '', extraAdultRate: '0', childRate: '0', minNights: '1',
  amenities: {},
};

function bedRowsError(rows, { required }) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return required ? 'Add at least one bed.' : '';
  if (list.length > MAX_BED_ROWS) return `Add up to ${MAX_BED_ROWS} bed rows.`;
  if (list.some((bed) => !BED_TYPE_OPTIONS.some(([value]) => value && value === bed.bedType) || !isWholeIn(bed.count, 1, 20))) {
    return 'Choose each bed type and a count of 1–20.';
  }
  if (new Set(list.map((bed) => bed.bedType)).size !== list.length) return 'Each bed type can be listed once.';
  return '';
}

export function validateRoomsInfo(info = {}, { hasPool = true } = {}) {
  const errors = {};
  const isOption = (options, value) => options.some(([option]) => option && option === value);
  const viewOptions = visibleRoomViewOptions(hasPool);
  const amenityItems = visibleRoomAmenityItems(hasPool);

  if (!isOption(ROOM_TYPE_OPTIONS, info.roomType)) errors.roomType = 'Choose a room type.';
  if (!isOption(viewOptions, info.roomView)) errors.roomView = 'Choose a room view.';
  if (!isDecimal(info.roomSize, 1, MAX_ROOM_SIZE)) errors.roomSize = 'Enter a valid room size (at least 1, up to 2 decimals).';
  if (!isOption(ROOM_SIZE_UNITS, info.roomSizeUnit)) errors.roomSizeUnit = 'Choose a size unit.';
  if (!info.roomName || !lengthBetween(info.roomName, 2, 100)) errors.roomName = 'Enter the room name (2–100 characters).';
  if (!isWhole(info.roomCount, MAX_ROOM_COUNT)) errors.roomCount = 'Enter the number of rooms (1 to 5000).';
  if (String(info.description ?? '').length > ROOM_DESCRIPTION_MAX) errors.description = `Keep the description under ${ROOM_DESCRIPTION_MAX} characters.`;

  const beds = bedRowsError(info.beds, { required: true });
  if (beds) errors.beds = beds;
  const alternate = bedRowsError(info.alternateBeds, { required: false });
  if (alternate) errors.alternateBeds = alternate;

  const occupancy = ['baseAdults', 'maxAdults', 'baseChildren', 'maxChildren', 'maxOccupancy'];
  const limits = { baseAdults: [1, 50], maxAdults: [1, 50], baseChildren: [0, 50], maxChildren: [0, 50], maxOccupancy: [1, 100] };
  occupancy.forEach((key) => {
    const [min, max] = limits[key];
    if (!isWholeIn(info[key], min, max)) errors[key] = `Enter a whole number from ${min} to ${max}.`;
  });
  if (!occupancy.some((key) => errors[key])) {
    const [baseAdults, maxAdults, baseChildren, maxChildren, maxOccupancy] = occupancy.map((key) => Number(info[key]));
    if (baseAdults > maxAdults) errors.baseAdults = 'Must not be more than maximum adults.';
    if (baseChildren > maxChildren) errors.baseChildren = 'Must not be more than maximum children.';
    if (maxOccupancy < maxAdults) errors.maxOccupancy = 'Must be at least maximum adults.';
    else if (maxOccupancy > maxAdults + maxChildren) errors.maxOccupancy = 'Must not be more than adults + children.';
    else if (!errors.baseChildren && baseAdults + baseChildren > maxOccupancy) errors.baseChildren = 'Base adults + children must fit the occupancy.';
  }
  if (info.extraBedsAllowed !== 'yes' && info.extraBedsAllowed !== 'no') errors.extraBedsAllowed = 'Choose Yes or No for extra beds.';
  else if (info.extraBedsAllowed === 'yes' && !isWholeIn(info.maxExtraBeds, 1, 20)) errors.maxExtraBeds = 'Enter 1–20 extra beds.';

  if (!isWhole(info.bathroomCount, MAX_PER_ROOM)) errors.bathroomCount = 'Enter the number of bathrooms (1 to 100).';
  if (info.smokingAllowed !== 'yes' && info.smokingAllowed !== 'no') errors.smokingAllowed = 'Choose whether this is a smoking room.';
  if (!isOption(MEAL_OPTIONS, info.mealOption)) errors.mealOption = 'Choose a meal option.';
  if (!isDecimal(info.pricePerGuest, 1, MAX_PRICE)) errors.pricePerGuest = 'Enter a valid room-only price per room, from ₹1 to ₹1 crore.';
  ['extraAdultRate', 'childRate'].forEach((key) => {
    if (!isDecimal(String(info[key] ?? '').trim() || '0', 0, MAX_PRICE)) errors[key] = 'Enter an amount in rupees (0 for none).';
  });
  if (!isWholeIn(info.minNights, 1, 30)) errors.minNights = 'Enter the minimum nights (1 to 30).';

  const answers = info.amenities ?? {};
  const missing = amenityItems
    .filter(({ id }) => answers[id] !== 'yes' && answers[id] !== 'no')
    .map(({ id }) => id);
  if (missing.length) errors.amenities = missing;
  return errors;
}

// ---------- extra rate plans of a room (optional; POST .../rooms/:roomId/rate-plans) ----------
export const EXTRA_PLAN_KINDS = [
  ['PACKAGE', 'Package'], ['PROMOTIONAL', 'Promotional rate'], ['DAY_USE', 'Day use'],
];
export const PLAN_MEAL_CODES = [
  ['EP', 'EP – room only'], ['CP', 'CP – breakfast'], ['MAP', 'MAP – two meals'], ['AP', 'AP – all meals'],
];
export const EMPTY_RATE_PLAN = {
  kind: 'PACKAGE', code: 'CP', name: '', description: '', dayUseHours: '6', weekdayRate: '', weekendRate: '',
};
export function validateRatePlan(form = {}) {
  const errors = {};
  if (!EXTRA_PLAN_KINDS.some(([kind]) => kind === form.kind)) errors.kind = 'Choose the kind of plan.';
  if (!PLAN_MEAL_CODES.some(([code]) => code === form.code)) errors.code = 'Choose the meals.';
  if (!lengthBetween(form.name, 2, 60)) errors.name = 'Enter a plan name (2–60 characters).';
  if (String(form.description ?? '').trim().length > 500) errors.description = 'Keep the description under 500 characters.';
  if (form.kind === 'DAY_USE' && !isWholeIn(form.dayUseHours, 1, 23)) errors.dayUseHours = 'Enter 1–23 hours.';
  if (!isDecimal(form.weekdayRate, 1, MAX_PRICE)) errors.weekdayRate = 'Enter the weekday rate in rupees (at least ₹1).';
  if (String(form.weekendRate ?? '').trim() && !isDecimal(form.weekendRate, 1, MAX_PRICE)) errors.weekendRate = 'Enter the weekend rate in rupees, or leave it empty.';
  return errors;
}

// ---------- photos ----------
/** Photos a property needs in total (cover + gallery) before the step is complete (server: MIN_PROPERTY_PHOTOS). */
export const MIN_PROPERTY_PHOTOS = 5;
export const PHOTO_CAPTION_MAX = 150;
/** Cover + gallery images, counting a cover chosen from the gallery once. */
export function countPropertyPhotos(info = {}) {
  const images = Array.isArray(info.images) ? info.images : [];
  const cover = info.coverImage;
  const coverExtra = cover?.id && !images.some((image) => image.id === cover.id) ? 1 : 0;
  return images.length + coverExtra;
}

export function validatePhotosInfo(info = {}) {
  const errors = {};
  const cover = info.coverImage;
  if (!cover?.name) errors.coverImage = 'Upload a landscape cover image.';
  else if (!(Number(cover.width) > Number(cover.height))) {
    errors.coverImage = 'Cover image must be landscape — wider than it is tall.';
  }

  const images = Array.isArray(info.images) ? info.images : [];
  const untaggedIndex = images.findIndex((image) => !PHOTO_TAG_VALUES.has(image?.tag));
  if (untaggedIndex >= 0) errors[`image-${untaggedIndex}`] = 'Choose a tag for this image.';
  const longCaption = images.findIndex((image) => String(image?.caption ?? '').length > PHOTO_CAPTION_MAX);
  if (longCaption >= 0) errors[`caption-${longCaption}`] = `Keep the caption under ${PHOTO_CAPTION_MAX} characters.`;

  const total = countPropertyPhotos(info);
  if (total < MIN_PROPERTY_PHOTOS) {
    errors.photoCount = `Add at least ${MIN_PROPERTY_PHOTOS} photos including the cover (now ${total}).`;
  }

  const videos = Array.isArray(info.videos) ? info.videos : [];
  const badVideoIndex = videos.findIndex((video) => !video?.name);
  if (badVideoIndex >= 0) errors[`video-${badVideoIndex}`] = 'Video file is missing.';

  return errors;
}

export const POLICY_CATEGORIES = [
  { id: 'checkInOutTime', label: 'Check-in / check-out time', fields: ['checkInTime', 'checkOutTime'] },
  { id: 'cancellation', label: 'Cancellation policy', fields: ['cancellationPolicy'] },
  { id: 'bookingChanges', label: 'Grace period & name change', fields: ['graceEnabled', 'graceHours', 'graceMinLeadDays', 'allowGuestNameChange'] },
  { id: 'propertyRules', label: 'Property rules', fields: ['unmarriedCouples', 'below18', 'maleGroupOnly', 'identityProofs', 'sameCityIdsAllowed'] },
  { id: 'restrictions', label: 'Property restrictions', fields: ['smokingAllowed', 'privateParties', 'wheelchairAccess', 'outsideVisitors'] },
  {
    id: 'petPolicy',
    label: 'Pet policy',
    fields: ['petLivingOnProperty', 'petsAllowed', 'petTypes', 'petFoodAvailable', 'petLeashRequired', 'maxPets', 'petChargesEnabled', 'petChargeAmount', 'petChargeFrequency', 'petRestrictedAreas'],
  },
  { id: 'checkInOutPolicy', label: 'Check-in / check-out policy', fields: ['has24HourPolicy'] },
  {
    id: 'housePolicies',
    label: 'House policies',
    fields: ['earlyCheckInAllowed', 'earlyCheckInFee', 'lateCheckOutAllowed', 'lateCheckOutFee', 'minCheckInAge', 'securityDepositRequired', 'securityDepositAmount', 'paymentMethodsAtHotel'],
  },
  { id: 'childAge', label: 'Child age policy', fields: ['childrenAllowed', 'freeMaxAge', 'paidMaxAge'] },
  { id: 'infantPolicy', label: 'Infant policy', fields: ['includeInfant', 'infantCountedInOccupancy', 'infantFoodProvided', 'infantFoodOptions', 'infantFoodItems'] },
  { id: 'extraBedInclusion', label: 'Extra bed inclusion', fields: ['extraBedIncluded', 'extraBedInclusion'] },
  {
    id: 'extraBedPolicy',
    label: 'Extra bed policy',
    fields: ['extraBedForAdults', 'adultExtraBedType', 'adultMattressCharge', 'extraBedForKids', 'kidExtraBedType', 'childMattressCharge'],
  },
  { id: 'mealRackPrices', label: 'Meal prices (per room)', fields: ['breakfastPrice', 'lunchPrice', 'dinnerPrice'] },
];

const petsOn = (info) => info.petsAllowed === 'yes';
export const POLICY_CONDITIONAL_FIELDS = {
  infantFoodProvided: (info) => info.includeInfant === 'yes',
  infantCountedInOccupancy: (info) => info.includeInfant === 'yes',
  infantFoodOptions: (info) => info.includeInfant === 'yes' && info.infantFoodProvided === 'yes',
  infantFoodItems: (info) => info.includeInfant === 'yes' && info.infantFoodProvided === 'yes',
  extraBedInclusion: (info) => info.extraBedIncluded === 'yes',
  adultExtraBedType: (info) => info.extraBedForAdults === 'yes',
  adultMattressCharge: (info) => info.extraBedForAdults === 'yes',
  kidExtraBedType: (info) => info.extraBedForKids === 'yes',
  childMattressCharge: (info) => info.extraBedForKids === 'yes',
  petTypes: petsOn,
  petFoodAvailable: petsOn,
  petLeashRequired: petsOn,
  maxPets: petsOn,
  petChargesEnabled: petsOn,
  petChargeAmount: (info) => petsOn(info) && info.petChargesEnabled === 'yes',
  petChargeFrequency: (info) => petsOn(info) && info.petChargesEnabled === 'yes',
  petRestrictedAreas: petsOn,
  graceHours: (info) => info.graceEnabled === 'yes',
  graceMinLeadDays: (info) => info.graceEnabled === 'yes',
  freeMaxAge: (info) => info.childrenAllowed === 'yes',
  paidMaxAge: (info) => info.childrenAllowed === 'yes',
  earlyCheckInFee: (info) => info.earlyCheckInAllowed === 'yes',
  lateCheckOutFee: (info) => info.lateCheckOutAllowed === 'yes',
  securityDepositAmount: (info) => info.securityDepositRequired === 'yes',
};
/** Optional answers: counted as done in the tab counters even when empty. */
export const POLICY_OPTIONAL_FIELDS = new Set(['petRestrictedAreas', 'infantFoodItems']);

export const PET_CHARGE_FREQUENCIES = [['', 'Select how often'], ['per-day', 'Per day'], ['per-night', 'Per night'], ['per-stay', 'Per stay']];
export const PET_AREAS = [['guest-rooms', 'Guest rooms'], ['restaurant', 'Restaurant'], ['pool', 'Pool'], ['lobby', 'Lobby'], ['terrace', 'Terrace']];
export const EXTRA_BED_INCLUSION_OPTIONS = [['', 'Select who it is included for'], ['both', 'Extra adult and paid child'], ['adult', 'Extra adult only']];
export const PAYMENT_METHOD_OPTIONS = [
  ['CASH', 'Cash'], ['CREDIT_CARD', 'Credit card'], ['DEBIT_CARD', 'Debit card'],
  ['UPI', 'UPI'], ['NET_BANKING', 'Net banking'], ['BANK_TRANSFER', 'Bank transfer'],
];
export const MIN_CHECK_IN_AGE_OPTIONS = [['', 'Select age'], ...Array.from({ length: 8 }, (_, index) => [String(18 + index), `${18 + index} years`])];

export const POLICY_YES_NO_OPTIONS = [['yes', 'Yes'], ['no', 'No']];

export const POLICY_TIME_OPTIONS = [
  ['', 'Select time'],
  ...Array.from({ length: 48 }, (_, index) => {
    const hours = Math.floor(index / 2);
    const minutes = index % 2 === 0 ? '00' : '30';
    const value = `${String(hours).padStart(2, '0')}:${minutes}`;
    const displayHour = hours % 12 === 0 ? 12 : hours % 12;
    return [value, `${displayHour}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`];
  }),
];

export const EMPTY_POLICIES_INFO = {
  checkInTime: '',
  checkOutTime: '',
  cancellationPolicy: '',
  unmarriedCouples: '',
  below18: '',
  maleGroupOnly: '',
  identityProofs: [],
  smokingAllowed: '',
  privateParties: '',
  wheelchairAccess: '',
  outsideVisitors: '',
  petLivingOnProperty: '',
  petsAllowed: '',
  has24HourPolicy: '',
  includeInfant: '',
  infantFoodProvided: '',
  infantFoodItems: '',
  extraBedIncluded: '',
  extraBedForAdults: '',
  adultExtraBedType: '',
  extraBedForKids: '',
  breakfastPrice: '',
  lunchPrice: '',
  dinnerPrice: '',
  // Added 26 Dec 2026: the Rules & Policies answers the wizard asks too.
  sameCityIdsAllowed: '',
  petFoodAvailable: '',
  petTypes: [],
  petChargesEnabled: '',
  petChargeAmount: '',
  petChargeFrequency: '',
  petRestrictedAreas: [],
  petLeashRequired: '',
  maxPets: '',
  infantCountedInOccupancy: '',
  infantFoodOptions: [],
  extraBedInclusion: '',
  adultMattressCharge: '',
  kidExtraBedType: '',
  childMattressCharge: '',
  childrenAllowed: '',
  freeMaxAge: '',
  paidMaxAge: '',
  allowGuestNameChange: '',
  graceEnabled: '',
  graceHours: '24',
  graceMinLeadDays: '7',
  earlyCheckInAllowed: '',
  earlyCheckInFee: '',
  lateCheckOutAllowed: '',
  lateCheckOutFee: '',
  minCheckInAge: '',
  securityDepositRequired: '',
  securityDepositAmount: '',
  paymentMethodsAtHotel: [],
};

const POLICY_YES_NO_VALUES = new Set(POLICY_YES_NO_OPTIONS.map(([value]) => value));
const TIME_VALUE_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const asPolicyYesNo = (value) => (POLICY_YES_NO_VALUES.has(value) ? value : '');
const asPolicyTime = (value) => (TIME_VALUE_PATTERN.test(String(value ?? '')) ? String(value) : '');
const asPolicyPrice = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return Number.isFinite(Number(text)) && Number(text) >= 0 ? text : '';
};

export const POLICY_YES_NO_FIELDS = [
  'unmarriedCouples', 'below18', 'maleGroupOnly', 'smokingAllowed', 'privateParties',
  'wheelchairAccess', 'outsideVisitors', 'petLivingOnProperty', 'petsAllowed', 'has24HourPolicy',
  'includeInfant', 'infantFoodProvided', 'extraBedIncluded', 'extraBedForAdults', 'extraBedForKids',
];

/** Yes / No answers of the wizard's Policies step beyond POLICY_YES_NO_FIELDS (kept apart: properties.js uses that list). */
export const POLICY_EXTRA_YES_NO_FIELDS = [
  'sameCityIdsAllowed', 'petFoodAvailable', 'petChargesEnabled', 'petLeashRequired', 'infantCountedInOccupancy',
  'childrenAllowed', 'allowGuestNameChange', 'graceEnabled', 'earlyCheckInAllowed', 'lateCheckOutAllowed', 'securityDepositRequired',
];
const POLICY_LIST_FIELDS = ['identityProofs', 'petTypes', 'petRestrictedAreas', 'infantFoodOptions', 'paymentMethodsAtHotel'];

export function createEmptyPoliciesInfo() {
  return { ...EMPTY_POLICIES_INFO, ...Object.fromEntries(POLICY_LIST_FIELDS.map((field) => [field, []])) };
}

export function normalizePoliciesDraft(draft = {}) {
  const source = draft && typeof draft === 'object' && !Array.isArray(draft) ? draft : {};
  const merged = { ...createEmptyPoliciesInfo(), ...source };
  const info = { ...merged };

  POLICY_YES_NO_FIELDS.forEach((field) => { info[field] = asPolicyYesNo(merged[field]); });
  ['checkInTime', 'checkOutTime'].forEach((field) => { info[field] = asPolicyTime(merged[field]); });
  ['breakfastPrice', 'lunchPrice', 'dinnerPrice'].forEach((field) => { info[field] = asPolicyPrice(merged[field]); });
  info.cancellationPolicy = POLICY_CANCELLATION_VALUES.has(merged.cancellationPolicy) ? merged.cancellationPolicy : '';
  info.adultExtraBedType = POLICY_EXTRA_BED_TYPE_VALUES.has(merged.adultExtraBedType) ? merged.adultExtraBedType : '';
  info.infantFoodItems = String(merged.infantFoodItems ?? '').trim();
  info.identityProofs = Array.isArray(merged.identityProofs)
    ? [...new Set(merged.identityProofs.filter((value) => POLICY_IDENTITY_PROOF_VALUES.has(value)))]
    : [];

  if (!POLICY_CONDITIONAL_FIELDS.infantFoodProvided(info)) {
    info.infantFoodProvided = '';
    info.infantFoodItems = '';
  }
  if (!POLICY_CONDITIONAL_FIELDS.infantFoodItems(info)) info.infantFoodItems = '';
  if (!POLICY_CONDITIONAL_FIELDS.adultExtraBedType(info)) info.adultExtraBedType = '';

  POLICY_EXTRA_YES_NO_FIELDS.forEach((field) => { info[field] = asPolicyYesNo(merged[field]); });
  POLICY_LIST_FIELDS.forEach((field) => {
    info[field] = Array.isArray(merged[field]) ? [...new Set(merged[field].filter((value) => typeof value === 'string' && value))] : [];
  });
  info.kidExtraBedType = POLICY_EXTRA_BED_TYPE_VALUES.has(merged.kidExtraBedType) ? merged.kidExtraBedType : '';
  ['adultMattressCharge', 'childMattressCharge', 'petChargeAmount', 'earlyCheckInFee', 'lateCheckOutFee', 'securityDepositAmount']
    .forEach((field) => { info[field] = asPolicyPrice(merged[field]); });
  ['maxPets', 'freeMaxAge', 'paidMaxAge', 'graceHours', 'graceMinLeadDays', 'minCheckInAge']
    .forEach((field) => { info[field] = /^\d+$/.test(String(merged[field] ?? '').trim()) ? String(merged[field]).trim() : ''; });
  if (!info.graceHours) info.graceHours = '24';
  if (!info.graceMinLeadDays) info.graceMinLeadDays = '7';
  info.petChargeFrequency = PET_CHARGE_FREQUENCIES.some(([code]) => code && code === merged.petChargeFrequency) ? merged.petChargeFrequency : '';
  info.extraBedInclusion = merged.extraBedInclusion === 'adult' || merged.extraBedInclusion === 'both' ? merged.extraBedInclusion : '';
  return info;
}

export function validatePoliciesInfo(info = {}) {
  const errors = {};
  if (!TIME_VALUE_PATTERN.test(String(info.checkInTime ?? ''))) errors.checkInTime = 'Enter a check-in time.';
  if (!TIME_VALUE_PATTERN.test(String(info.checkOutTime ?? ''))) errors.checkOutTime = 'Enter a check-out time.';
  if (!POLICY_CANCELLATION_VALUES.has(info.cancellationPolicy)) errors.cancellationPolicy = 'Choose a cancellation policy.';

  const requireYesNo = (field, label) => {
    if (!POLICY_YES_NO_VALUES.has(info[field])) errors[field] = `Choose Yes or No for ${label}.`;
  };
  requireYesNo('unmarriedCouples', 'unmarried couples');
  requireYesNo('below18', 'guests below 18');
  requireYesNo('maleGroupOnly', 'male-only groups');
  if (!Array.isArray(info.identityProofs) || info.identityProofs.length === 0) {
    errors.identityProofs = 'Select at least one acceptable identity proof.';
  }
  requireYesNo('smokingAllowed', 'smoking');
  requireYesNo('privateParties', 'private parties');
  requireYesNo('wheelchairAccess', 'guests who use a wheelchair');
  requireYesNo('outsideVisitors', 'outside visitors');
  requireYesNo('petLivingOnProperty', 'a pet living on the property');
  requireYesNo('petsAllowed', 'pets');
  requireYesNo('has24HourPolicy', 'the 24-hour policy');
  requireYesNo('includeInfant', 'including one infant per room');
  requireYesNo('extraBedIncluded', 'extra bed inclusion');
  requireYesNo('extraBedForAdults', 'extra beds for adults');
  requireYesNo('extraBedForKids', 'extra beds for kids');

  requireYesNo('sameCityIdsAllowed', 'local (same-city) IDs');
  requireYesNo('allowGuestNameChange', 'guest name change after booking');
  requireYesNo('graceEnabled', 'the grace period');
  requireYesNo('childrenAllowed', 'children');
  const has = (field) => POLICY_CONDITIONAL_FIELDS[field](info);
  const list = (field) => (Array.isArray(info[field]) ? info[field] : []);

  if (has('infantFoodProvided')) requireYesNo('infantFoodProvided', 'complimentary infant food');
  if (has('infantCountedInOccupancy')) requireYesNo('infantCountedInOccupancy', 'counting the infant in the occupancy');
  if (has('infantFoodOptions') && !list('infantFoodOptions').length) errors.infantFoodOptions = 'Choose at least one infant food item.';
  if (has('infantFoodItems') && String(info.infantFoodItems ?? '').trim().length > TEXT_MAX.infantFood) {
    errors.infantFoodItems = `Keep this under ${TEXT_MAX.infantFood} characters.`;
  }
  if (has('extraBedInclusion') && info.extraBedInclusion !== 'adult' && info.extraBedInclusion !== 'both') {
    errors.extraBedInclusion = 'Choose who the extra bed is included for.';
  }
  if (has('adultExtraBedType') && !POLICY_EXTRA_BED_TYPE_VALUES.has(info.adultExtraBedType)) {
    errors.adultExtraBedType = 'Choose the extra bed type for adults.';
  }
  if (has('kidExtraBedType') && !POLICY_EXTRA_BED_TYPE_VALUES.has(info.kidExtraBedType)) {
    errors.kidExtraBedType = 'Choose the extra bed type for kids.';
  }
  const charge = (field, label, min = 0) => {
    if (!isDecimal(info[field], min, 100000)) errors[field] = `Enter the ${label} from ₹${min} to ₹1,00,000 (up to 2 decimals).`;
  };
  if (has('adultMattressCharge')) charge('adultMattressCharge', 'extra bed charge for an adult per night');
  if (has('childMattressCharge')) charge('childMattressCharge', 'extra bed charge for a child per night');

  if (petsOn(info)) {
    if (!list('petTypes').length) errors.petTypes = 'Choose at least one type of pet.';
    requireYesNo('petFoodAvailable', 'pet food');
    requireYesNo('petLeashRequired', 'keeping pets on a leash');
    if (!isWholeIn(info.maxPets, 1, 10)) errors.maxPets = 'Enter the most pets per booking (1 to 10).';
    requireYesNo('petChargesEnabled', 'pet charges');
    if (has('petChargeAmount')) charge('petChargeAmount', 'pet charge');
    if (has('petChargeFrequency') && !PET_CHARGE_FREQUENCIES.some(([code]) => code && code === info.petChargeFrequency)) {
      errors.petChargeFrequency = 'Choose how often the pet charge applies.';
    }
  }

  if (has('graceHours') && !isWholeIn(info.graceHours, 1, 72)) errors.graceHours = 'Enter 1 to 72 hours after booking.';
  if (has('graceMinLeadDays') && !isWholeIn(info.graceMinLeadDays, 1, 60)) errors.graceMinLeadDays = 'Enter 1 to 60 days before check-in.';

  if (has('freeMaxAge')) {
    if (!isWholeIn(info.freeMaxAge, 0, 12)) errors.freeMaxAge = 'Choose an age from 0 to 12.';
    if (!isWholeIn(info.paidMaxAge, 1, 17)) errors.paidMaxAge = 'Choose an age from 1 to 17.';
    else if (!errors.freeMaxAge && Number(info.freeMaxAge) >= Number(info.paidMaxAge)) {
      errors.paidMaxAge = `Must be more than the free-stay age (${info.freeMaxAge}).`;
    }
  }

  // House policies (PUT .../rules/house-policies).
  requireYesNo('earlyCheckInAllowed', 'early check-in');
  if (has('earlyCheckInFee')) charge('earlyCheckInFee', 'early check-in fee (0 = free)');
  requireYesNo('lateCheckOutAllowed', 'late check-out');
  if (has('lateCheckOutFee')) charge('lateCheckOutFee', 'late check-out fee (0 = free)');
  if (!isWholeIn(info.minCheckInAge, 18, 25)) errors.minCheckInAge = 'Choose a minimum check-in age from 18 to 25.';
  requireYesNo('securityDepositRequired', 'a security deposit');
  if (has('securityDepositAmount')) charge('securityDepositAmount', 'security deposit', 1);
  if (!list('paymentMethodsAtHotel').length) errors.paymentMethodsAtHotel = 'Choose at least one payment method accepted at the hotel.';

  // 0 = the meal is not served.
  const requirePrice = (field, label) => {
    if (!isDecimal(info[field], 0, MAX_PRICE)) errors[field] = `Enter the ${label} price per room per night, from ₹0 (not served) to ₹1 crore.`;
  };
  requirePrice('breakfastPrice', 'breakfast');
  requirePrice('lunchPrice', 'lunch');
  requirePrice('dinnerPrice', 'dinner');

  return errors;
}

// ---------- notices (Policies step, optional; POST .../information/notices) ----------
export const NOTICE_SCOPES = [['PROPERTY', 'Whole property'], ['ALL_ROOMS', 'All rooms'], ['ROOM', 'One room type'], ['RESTAURANT', 'One restaurant']];
export const EMPTY_NOTICE = { category: '', scope: 'PROPERTY', roomTypeId: '', restaurantId: '', startsOn: '', endsOn: '', details: '' };
const isRealDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
export function validateNotice(form = {}, today = new Date().toISOString().slice(0, 10)) {
  const errors = {};
  if (!form.category) errors.category = 'Choose a category.';
  if (!NOTICE_SCOPES.some(([scope]) => scope === form.scope)) errors.scope = 'Choose what the notice applies to.';
  if (form.scope === 'ROOM' && !form.roomTypeId) errors.roomTypeId = 'Choose the room type.';
  if (form.scope === 'RESTAURANT' && !form.restaurantId) errors.restaurantId = 'Choose the restaurant.';
  if (!isRealDate(form.startsOn)) errors.startsOn = 'Choose the first date.';
  if (!isRealDate(form.endsOn)) errors.endsOn = 'Choose the last date.';
  else if (!errors.startsOn && form.endsOn < form.startsOn) errors.endsOn = 'Must be on or after the first date.';
  else if (form.endsOn < today) errors.endsOn = 'Must be today or later.';
  const length = String(form.details ?? '').trim().length;
  if (length < 10 || length > 500) errors.details = `Write 10–500 characters (now ${length}).`;
  return errors;
}

// ---------- Financial & legal extras (wizard step 7) ----------
export const BANK_ACCOUNT_TYPES = [['SAVINGS', 'Savings'], ['CURRENT', 'Current']];
const PAN_PATTERN = /^[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]$/;
/** accountType (required), branch, hotelPan, gstEntityName (optional). */
export function validateLegalExtras(form = {}) {
  const errors = {};
  if (!BANK_ACCOUNT_TYPES.some(([code]) => code === form.accountType)) errors.accountType = 'Choose the account type.';
  const branch = String(form.branch ?? '').trim();
  if (branch && (!lengthBetween(branch, 2, 100) || !BUSINESS_NAME.test(branch))) errors.branch = 'Enter the branch name (2–100 characters).';
  const hotelPan = String(form.hotelPan ?? '').replace(/\s/g, '').toUpperCase();
  if (hotelPan && !PAN_PATTERN.test(hotelPan)) errors.hotelPan = 'Enter a valid PAN, e.g. AAACL1234C.';
  const entity = String(form.gstEntityName ?? '').trim();
  if (form.hasGst === 'yes' && entity && (!lengthBetween(entity, 2, 150) || !BUSINESS_NAME.test(entity))) {
    errors.gstEntityName = 'Enter the name on the GST registration (2–150 characters).';
  }
  return errors;
}

export const MSME_CATEGORY_OPTIONS = [['', 'Select category'], ['MICRO', 'Micro'], ['SMALL', 'Small'], ['MEDIUM', 'Medium']];
export const EMPTY_COMPLIANCE = {
  hasTan: '', tanNumber: '', msmeRegistered: '', msmeCategory: '', msmeNumber: '',
  companyRegistered: '', companyType: '', companyRegistrationNumber: '', companyRegistrationName: '', companyRegisteredOn: '',
};
/** "More tax details" (TAN, MSME, company registration): same rules as FinanceComplianceDto. */
export function validateCompliance(form = {}) {
  const errors = {};
  const yesNo = (field, label) => { if (form[field] !== 'yes' && form[field] !== 'no') errors[field] = `Choose Yes or No for ${label}.`; };
  yesNo('hasTan', 'TAN');
  if (form.hasTan === 'yes' && !/^[A-Z]{4}\d{5}[A-Z]$/.test(String(form.tanNumber ?? '').toUpperCase())) errors.tanNumber = 'Enter a valid TAN, e.g. PNEL12345C.';
  yesNo('msmeRegistered', 'MSME registration');
  if (form.msmeRegistered === 'yes') {
    if (!['MICRO', 'SMALL', 'MEDIUM'].includes(form.msmeCategory)) errors.msmeCategory = 'Choose the MSME category.';
    if (!/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(String(form.msmeNumber ?? '').toUpperCase().replace(/\s/g, ''))) errors.msmeNumber = 'Enter a Udyam number, e.g. UDYAM-MH-26-0012345.';
  }
  yesNo('companyRegistered', 'company registration');
  if (form.companyRegistered === 'yes') {
    if (!form.companyType) errors.companyType = 'Choose the company type.';
    if (!/^[A-Z0-9][A-Z0-9/-]{3,29}$/.test(String(form.companyRegistrationNumber ?? '').toUpperCase().replace(/\s/g, ''))) {
      errors.companyRegistrationNumber = 'Enter 4–30 letters, digits, / or -.';
    }
    const name = String(form.companyRegistrationName ?? '').trim();
    if (!lengthBetween(name, 2, 150) || !BUSINESS_NAME.test(name)) errors.companyRegistrationName = 'Enter the registered company name.';
    if (!isRealDate(form.companyRegisteredOn) || form.companyRegisteredOn > new Date().toISOString().slice(0, 10)) {
      errors.companyRegisteredOn = 'Choose the registration date (not in the future).';
    }
  }
  return errors;
}

/** Legal documents of the wizard: [type, label, hint, required]. GST certificate is listed only with GST. */
export const LEGAL_DOCUMENTS = [
  ['OWNERSHIP', 'Ownership, registration or lease document', 'PDF or photo, up to 10 MB', true],
  ['CANCELLED_CHEQUE', 'Cancelled cheque', 'Or the first page of the passbook', true],
  ['OWNER_ID_PROOF', 'Owner ID proof', 'Aadhaar, passport or voter ID of the owner', true],
  ['PAN_CARD', 'PAN card copy', 'Copy of the PAN card', true],
  ['GST_CERTIFICATE', 'GST certificate', 'PDF or photo, up to 10 MB', true],
  ['TRADE_LICENCE', 'Trade licence', 'Optional · PDF or photo, up to 10 MB', false],
  ['FSSAI_LICENCE', 'FSSAI licence', 'Optional · needed if you serve food', false],
  ['FIRE_NOC', 'Fire NOC', 'Optional · fire safety certificate', false],
];

export const PARTNER_STATS = [
  { value: '0', label: 'Sign-up fee' },
  { value: '48 hrs', label: 'To go live' },
  { value: 'Weekly', label: 'Payouts' },
];

export const PARTNER_FAQS = [
  { q: 'What does it cost to list?', a: 'Listing is free. We charge a commission only on completed stays — never on cancellations or no-shows.' },
  { q: 'Can I keep using my current PMS or channel manager?', a: 'Yes. Rates and availability sync two-way with your PMS, so you never update inventory in two places.' },
  { q: 'Who controls prices and policies?', a: 'You do. Set rates, minimum stays, cancellation rules and promotions from the extranet at any time.' },
  { q: 'When do I get paid?', a: 'Payouts for checked-out stays are sent every week to your bank account, with a downloadable statement.' },
];
