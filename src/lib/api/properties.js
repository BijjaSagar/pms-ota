// Partner Hub properties API (/api/v1/partner/*): "Your properties" and the "Add a property" wizard.
// Mappers keep the wizard's form shapes (text inputs are strings, Yes/No answers are 'yes' | 'no' | '').
import { useEffect, useState } from 'react';
import { partnerApi } from '../context/AuthProvider.jsx';
import {
  AMENITY_CATEGORIES, EMPTY_BASIC_INFO, EMPTY_LOCATION_INFO, EMPTY_ROOMS_INFO, POLICY_YES_NO_FIELDS, ROOM_AMENITY_ITEMS,
  applyMasters, normalizePoliciesDraft, sanitizeMobile,
} from '../data/partner.js';
import { registerPartnerProperties } from '../../components/partner/paths.js';

const API_PREFIX = /^\/api\/v1/;
const enc = (segment) => encodeURIComponent(String(segment));
const base = (id) => `/partner/properties/${enc(id)}`;
const text = (v) => (v == null ? '' : String(v));
const yesNo = (v) => (v === true ? 'yes' : v === false ? 'no' : '');
const optional = (v) => { const t = String(v ?? '').trim(); return t || undefined; };
/** A list typed as "a, b" or already an array -> trimmed, non-empty entries (undefined when not in the form). */
const listOf = (v) => (v === undefined ? undefined : (Array.isArray(v) ? v : String(v ?? '').split(','))
  .map((item) => String(item).trim()).filter(Boolean));
/** A number field of the form ('' -> undefined, so an optional field is left out). */
const numberOrUndefined = (v) => (String(v ?? '').trim() === '' ? undefined : Number(v));

// ---------- lists (loaded once; the wizard must not render before this resolves) ----------
let mastersPromise = null;
export function loadMasters() {
  mastersPromise ??= partnerApi.get('/partner/masters')
    .then((masters) => { applyMasters(masters); })
    .catch((error) => { mastersPromise = null; throw error; });
  return mastersPromise;
}

// ---------- properties ----------
// Last list per account, so moving between partner modules shows the property at once (then refreshes).
let listCache = { account: null, items: null };
export const cachedProperties = (account) => (account && listCache.account === account ? listCache.items : null);
export const listProperties = (account) => partnerApi.get('/partner/properties').then((items) => {
  if (account) listCache = { account, items };
  registerPartnerProperties(items);
  return items;
});
export const createProperty = (type) => partnerApi.post('/partner/properties', { type });
export const getProperty = (id) => partnerApi.get(base(id));
export const deleteProperty = (id) => partnerApi.del(base(id)).then((result) => {
  // Keep the cached list in step, so moving between modules doesn't flash the deleted property back.
  if (listCache.items) listCache = { ...listCache, items: listCache.items.filter((p) => p.id !== id) };
  return result;
});
export const submitProperty = (id) => partnerApi.post(`${base(id)}/submit`);

// ---------- core changes of a listed property (sent for TriponX review) ----------
// On a LIVE / DEACTIVATED property a new name, type, star rating or address is not saved at once: the save answers
// with `pendingChanges` ([{ id, section: 'BASIC_DETAILS' | 'LOCATION', proposed, previous, createdAt }]) and guests
// keep seeing the approved details until TriponX approves.
export const listChangeRequests = (id) => partnerApi.get(`${base(id)}/change-requests`);
export const withdrawChangeRequest = (id, changeId) => partnerApi.del(`${base(id)}/change-requests/${enc(changeId)}`);

// ---------- Property Information (works on listed properties too) ----------
const info = (id) => `${base(id)}/information`;
export const getInformation = (id) => partnerApi.get(info(id));
export const saveInformationDetails = (id, body) => partnerApi.put(`${info(id)}/details`, body);
export const saveInformationContacts = (id, body) => partnerApi.put(`${info(id)}/contacts`, body);
// body: { vehicleReachesEntrance, allVehicleTypes, vehicleTypes, directions, nearbyPlaces: [{ kind, name, distanceKm }] }
export const saveInformationReach = (id, body) => partnerApi.put(`${info(id)}/reach`, body);
export const getAmenities = (id) => partnerApi.get(`${info(id)}/amenities`);
export const saveAmenityAnswers = (id, answers) => partnerApi.put(`${info(id)}/amenities`, { answers });
export const saveRoomAmenities = (id, roomId, answers) => partnerApi.put(`${info(id)}/rooms/${enc(roomId)}/amenities`, { answers });
export const createRestaurant = (id, body) => partnerApi.post(`${info(id)}/restaurants`, body);
export const updateRestaurant = (id, restaurantId, body) => partnerApi.put(`${info(id)}/restaurants/${enc(restaurantId)}`, body);
export const deleteRestaurant = (id, restaurantId) => partnerApi.del(`${info(id)}/restaurants/${enc(restaurantId)}`);
// ---------- rules & policies (each call answers with the whole Rules view) ----------
export const getRules = (id) => partnerApi.get(`${info(id)}/rules`);
export const saveGracePeriod = (id, body) => partnerApi.put(`${info(id)}/rules/grace-period`, body);
export const savePropertyRules = (id, body) => partnerApi.put(`${info(id)}/rules/property-rules`, body);
export const saveChildAge = (id, body) => partnerApi.put(`${info(id)}/rules/child-age`, body);
export const savePostBooking = (id, body) => partnerApi.put(`${info(id)}/rules/post-booking`, body);
// body: { earlyCheckInAllowed, earlyCheckInFee, lateCheckOutAllowed, lateCheckOutFee, minCheckInAge,
//         securityDepositRequired, securityDepositAmount, paymentMethodsAtHotel } (see housePoliciesBody).
export const saveHousePolicies = (id, body) => partnerApi.put(`${info(id)}/rules/house-policies`, body);
export const createCancellationPolicy = (id, body) => partnerApi.post(`${info(id)}/cancellation-policies`, body);
export const updateCancellationPolicy = (id, policyId, body) => partnerApi.put(`${info(id)}/cancellation-policies/${enc(policyId)}`, body);
export const setCancellationPolicyActive = (id, policyId, active) => partnerApi.patch(`${info(id)}/cancellation-policies/${enc(policyId)}/status`, { active });
export const setDefaultCancellationPolicy = (id, policyId) => partnerApi.put(`${info(id)}/cancellation-policies/${enc(policyId)}/default`, {});
export const deleteCancellationPolicy = (id, policyId) => partnerApi.del(`${info(id)}/cancellation-policies/${enc(policyId)}`);
export const createNotice = (id, body) => partnerApi.post(`${info(id)}/notices`, body);
export const updateNotice = (id, noticeId, body) => partnerApi.put(`${info(id)}/notices/${enc(noticeId)}`, body);
export const setNoticeActive = (id, noticeId, active) => partnerApi.patch(`${info(id)}/notices/${enc(noticeId)}/status`, { active });
export const deleteNotice = (id, noticeId) => partnerApi.del(`${info(id)}/notices/${enc(noticeId)}`);
export const getContentScore = (id) => partnerApi.get(`${info(id)}/content-score`);
export const getInclusions = (id) => partnerApi.get(`${info(id)}/inclusions`);
export const addPlanInclusion = (id, planId, body) => partnerApi.post(`${info(id)}/rate-plans/${enc(planId)}/inclusions`, body);
export const setPlanInclusions = (id, planId, codes) => partnerApi.put(`${info(id)}/rate-plans/${enc(planId)}/inclusions`, { codes });
export const updatePlanInclusion = (id, rowId, body) => partnerApi.patch(`${info(id)}/plan-inclusions/${enc(rowId)}`, body);
export const deletePlanInclusion = (id, rowId) => partnerApi.del(`${info(id)}/plan-inclusions/${enc(rowId)}`);
export const reportLocation = (id, message) => partnerApi.post(`${info(id)}/location-reports`, { message });

// ---------- contact verification ----------
const contactBody = (field, value) => ({ [field]: String(value).trim() });
export const requestContactOtp = (id, field, value) => partnerApi.post(`${base(id)}/contact/otp/request`, contactBody(field, value));
export const verifyContactOtp = (id, field, value, otp) => partnerApi.post(`${base(id)}/contact/otp/verify`, { ...contactBody(field, value), otp });

// ---------- basic info ----------
export const sameEmail = (a, b) => Boolean(b) && String(a ?? '').trim().toLowerCase() === b;
export const sameMobile = (a, b) => Boolean(b) && String(a ?? '').trim() === b;

export function basicFromApi(b, user) {
  const email = b.email ?? b.verifiedEmail ?? user?.email ?? '';
  const mobile = sanitizeMobile(b.mobile ?? b.verifiedMobile ?? user?.phone ?? '', { keepLast: true });
  return {
    ...EMPTY_BASIC_INFO,
    propertyName: text(b.propertyName),
    rating: b.rating ?? '',
    builtYear: text(b.builtYear),
    bookingSince: text(b.bookingSince),
    channelManager: yesNo(b.channelManager),
    providerName: text(b.providerName),
    email,
    mobile,
    landline: text(b.landline),
    emailVerified: sameEmail(email, b.verifiedEmail),
    mobileVerified: sameMobile(mobile, b.verifiedMobile),
    // Added 26 Dec 2026 (form key = API key; lists stay arrays).
    displayName: text(b.displayName),
    description: text(b.description),
    hotelChain: text(b.hotelChain),
    floorCount: text(b.floorCount),
    restaurantCount: text(b.restaurantCount),
    currency: b.currency || 'INR',
    timezone: b.timezone || 'Asia/Kolkata',
    whatsappSameAsMobile: b.whatsappSameAsMobile ?? true,
    whatsappMobile: text(b.whatsappMobile),
    customerCareNumbers: Array.isArray(b.customerCareNumbers) ? b.customerCareNumbers : [],
    phones: Array.isArray(b.phones) ? b.phones : [],
    emails: Array.isArray(b.emails) ? b.emails : [],
    websites: Array.isArray(b.websites) ? b.websites : [],
    contactPersonName: text(b.contactPersonName),
    contactPersonDesignation: text(b.contactPersonDesignation),
  };
}

export const saveBasic = (id, info) => partnerApi.put(`${base(id)}/basic`, {
  propertyName: info.propertyName,
  rating: Number(info.rating),
  builtYear: Number(info.builtYear),
  bookingSince: Number(info.bookingSince),
  channelManager: info.channelManager === 'yes',
  providerName: info.channelManager === 'yes' ? optional(info.providerName) : undefined,
  email: info.email,
  mobile: info.mobile,
  landline: optional(info.landline),
  // Fields a form does not have are left out (undefined is not sent).
  displayName: optional(info.displayName),
  description: optional(info.description),
  hotelChain: optional(info.hotelChain),
  floorCount: numberOrUndefined(info.floorCount),
  restaurantCount: numberOrUndefined(info.restaurantCount),
  currency: optional(info.currency),
  timezone: optional(info.timezone),
  whatsappSameAsMobile: typeof info.whatsappSameAsMobile === 'boolean' ? info.whatsappSameAsMobile : undefined,
  whatsappMobile: info.whatsappSameAsMobile === false ? optional(info.whatsappMobile) : undefined,
  customerCareNumbers: listOf(info.customerCareNumbers),
  phones: listOf(info.phones),
  emails: listOf(info.emails),
  websites: listOf(info.websites),
  contactPersonName: info.contactPersonName === undefined ? undefined : String(info.contactPersonName).trim(),
  contactPersonDesignation: optional(info.contactPersonDesignation),
});

// ---------- location ----------
export const locationFromApi = (l) => ({
  ...EMPTY_LOCATION_INFO,
  ...Object.fromEntries(['apartmentName', 'streetAddress', 'landmark', 'area', 'pincode', 'country', 'state', 'city', 'latitude', 'longitude']
    .map((k) => [k, text(l[k])])),
  addressConfirmed: Boolean(l.addressConfirmed),
});

/**
 * Wizard and Property Information > How to Reach. On a LIVE / DEACTIVATED property the address goes to
 * TriponX review: the answer (property detail) lists it in `pendingChanges` and keeps the live address.
 */
export function saveLocation(id, info) {
  const { apartmentName, area, pincode, country, state, city, addressConfirmed } = info;
  const hasPin = String(info.latitude ?? '') !== '' && String(info.longitude ?? '') !== '';
  return partnerApi.put(`${base(id)}/location`, {
    apartmentName, area, pincode, country, state, city, addressConfirmed,
    streetAddress: optional(info.streetAddress),
    landmark: optional(info.landmark),
    ...(hasPin ? { latitude: Number(info.latitude), longitude: Number(info.longitude) } : {}),
  });
}

// ---------- amenities ----------
// The API sends and stores ONLY the amenities the property provides (a list of codes); "No" is never sent
// or stored. The form still shows Yes/No per item: anything not in the saved list shows as "No".
// null = the step was never saved (nothing answered yet).
const providedToAnswers = (provided, items) => {
  if (!Array.isArray(provided)) return {};
  const yes = new Set(provided);
  return Object.fromEntries(items.map((item) => [item.id, yes.has(item.id) ? 'yes' : 'no']));
};
/** Codes answered "Yes" (each once, even when it shows in several categories). */
const providedCodes = (answers) => [...new Set(answers.filter(([, v]) => v === 'yes').map(([code]) => code))];

export const amenitiesFromApi = (provided) => Object.fromEntries(AMENITY_CATEGORIES.map(({ id, items }) => [
  id,
  providedToAnswers(provided, items),
]));

export const saveAmenities = (id, info) => partnerApi.put(`${base(id)}/amenities`, {
  amenities: providedCodes(AMENITY_CATEGORIES.flatMap((category) => category.items.map(
    (item) => [item.id, info[category.id]?.[item.id]],
  ))),
});

// ---------- rooms ----------
const ROOM_TEXT = ['roomType', 'roomView', 'roomSizeUnit', 'roomName', 'bedType', 'mealOption'];
const ROOM_NUMBERS = ['roomSize', 'roomCount', 'maxGuests', 'bathroomCount', 'pricePerGuest'];

export const roomFromApi = (room) => ({
  ...EMPTY_ROOMS_INFO,
  ...Object.fromEntries([...ROOM_TEXT, ...ROOM_NUMBERS].map((k) => [k, text(room[k])])),
  amenities: providedToAnswers(room.amenities, ROOM_AMENITY_ITEMS),
  smokingAllowed: yesNo(room.smokingAllowed),
  minNights: text(room.minNights ?? 1),
});

export function saveRoom(id, roomId, info) {
  const body = {
    ...Object.fromEntries(ROOM_TEXT.map((k) => [k, info[k]])),
    ...Object.fromEntries(ROOM_NUMBERS.map((k) => [k, Number(info[k])])),
    // Only the room amenities this room provides.
    amenities: providedCodes(ROOM_AMENITY_ITEMS.map((item) => [item.id, info.amenities?.[item.id]])),
    smokingAllowed: info.smokingAllowed === 'yes' ? true : info.smokingAllowed === 'no' ? false : undefined,
    minNights: numberOrUndefined(info.minNights),
  };
  return roomId ? partnerApi.put(`${base(id)}/rooms/${enc(roomId)}`, body) : partnerApi.post(`${base(id)}/rooms`, body);
}
export const deleteRoom = (id, roomId) => partnerApi.del(`${base(id)}/rooms/${enc(roomId)}`);

/** Rooms & Rateplans: the full room body (beds, occupancy, charges) -> property detail. */
export const saveRoomFull = (id, roomId, body) => (roomId
  ? partnerApi.put(`${base(id)}/rooms/${enc(roomId)}`, body)
  : partnerApi.post(`${base(id)}/rooms`, body));
export const setRoomStatus = (id, roomId, active) => partnerApi.put(`${base(id)}/rooms/${enc(roomId)}/status`, { active });
export const createRatePlan = (id, roomId, body) => partnerApi.post(`${base(id)}/rooms/${enc(roomId)}/rate-plans`, body);
export const updateRatePlan = (id, roomId, planId, body) => partnerApi.patch(`${base(id)}/rooms/${enc(roomId)}/rate-plans/${enc(planId)}`, body);
export const deleteRatePlan = (id, roomId, planId) => partnerApi.del(`${base(id)}/rooms/${enc(roomId)}/rate-plans/${enc(planId)}`);

// ---------- photos & videos (saved as they are added) ----------
const mediaFromApi = (m) => ({ ...m, tag: m.tag ?? '', width: m.width ?? 0, height: m.height ?? 0 });

export function photosFromApi(p) {
  const images = p.images.map(mediaFromApi);
  return {
    coverImage: p.cover ? { ...mediaFromApi(p.cover), sourceId: images.some((i) => i.id === p.cover.id) ? p.cover.id : '' } : null,
    images,
    videos: p.videos.map(mediaFromApi),
  };
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
export const VIDEO_ACCEPT = VIDEO_TYPES.join(',');
// Legal / bank documents: PDF, JPG or PNG only.
export const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const DOCUMENT_ACCEPT = [...DOCUMENT_TYPES, '.pdf', '.jpg', '.jpeg', '.png'].join(',');
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

const DOCUMENT_EXT = /\.(pdf|jpe?g|png)$/i;
/** '' when the file can be uploaded as a document, else what is wrong with it. */
export function documentFileProblem(file) {
  if (!file) return 'Choose a file.';
  if (!DOCUMENT_TYPES.includes(file.type) || !DOCUMENT_EXT.test(file.name ?? '')) return 'Upload a PDF, JPG or PNG file.';
  if (!file.size) return 'That file is empty.';
  if (file.size > DOCUMENT_MAX_BYTES) return 'The document must be 10 MB or smaller.';
  return '';
}
/** '' when the file is an mp4 / mov / webm video within the size cap. */
export function videoFileProblem(file) {
  if (!file || !VIDEO_TYPES.includes(file.type)) return 'Upload an MP4, MOV or WebM video.';
  if (file.size > VIDEO_MAX_BYTES) return 'Videos can be up to 100 MB.';
  return '';
}

function formWith(file, fields = {}) {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v)); // fields go before the file
  form.append('file', file);
  return form;
}
export const uploadImage = (id, file, use) => partnerApi.post(`${base(id)}/images`, undefined, { form: formWith(file, { use }) });
export const uploadVideo = (id, file) => partnerApi.post(`${base(id)}/videos`, undefined, { form: formWith(file) });
export const setImageTag = (id, mediaId, tag) => partnerApi.patch(`${base(id)}/media/${enc(mediaId)}`, { tag });
export const setCover = (id, mediaId) => partnerApi.put(`${base(id)}/cover`, { mediaId });
export const deleteMedia = (id, mediaId) => partnerApi.del(`${base(id)}/media/${enc(mediaId)}`);
/** Tag, caption, roomTypeId / restaurantId (null unlinks). */
export const updateMedia = (id, mediaId, body) => partnerApi.patch(`${base(id)}/media/${enc(mediaId)}`, body);
export const reorderMedia = (id, ids) => partnerApi.put(`${base(id)}/media-order`, { ids });

// ---------- policies ----------
export function policiesFromApi(p) {
  if (!p) return normalizePoliciesDraft({});
  return normalizePoliciesDraft(Object.fromEntries(Object.entries(p).map(([key, value]) => {
    if (POLICY_YES_NO_FIELDS.includes(key)) return [key, yesNo(value)];
    return [key, Array.isArray(value) ? value : text(value)];
  })));
}

export function savePolicies(id, info) {
  const body = { ...normalizePoliciesDraft(info) };
  POLICY_YES_NO_FIELDS.forEach((key) => { body[key] = body[key] === '' ? undefined : body[key] === 'yes'; });
  ['breakfastPrice', 'lunchPrice', 'dinnerPrice'].forEach((key) => { body[key] = Number(body[key]); });
  ['infantFoodItems', 'adultExtraBedType', 'kidExtraBedType'].forEach((key) => { body[key] = optional(body[key]); });
  // Charges are sent only with their "Yes"; sameCityIdsAllowed may still be a 'yes' / 'no' answer.
  body.adultMattressCharge = body.extraBedForAdults === true ? numberOrUndefined(body.adultMattressCharge) : undefined;
  body.childMattressCharge = body.extraBedForKids === true ? numberOrUndefined(body.childMattressCharge) : undefined;
  if (body.extraBedForKids !== true) body.kidExtraBedType = undefined;
  if (typeof body.sameCityIdsAllowed === 'string') body.sameCityIdsAllowed = body.sameCityIdsAllowed === '' ? undefined : body.sameCityIdsAllowed === 'yes';
  delete body.housePolicies; // saved through saveHousePolicies
  return partnerApi.put(`${base(id)}/policies`, body);
}

// ---------- house policies (Rules & Policies > House Policies, and the wizard's policies step) ----------
export const PAYMENT_METHODS_AT_HOTEL = [
  ['CASH', 'Cash'], ['CREDIT_CARD', 'Credit card'], ['DEBIT_CARD', 'Debit card'],
  ['UPI', 'UPI'], ['NET_BANKING', 'Net banking'], ['BANK_TRANSFER', 'Bank transfer'],
];
const PAYMENT_METHOD_CODES = PAYMENT_METHODS_AT_HOTEL.map(([code]) => code);
const FEE_RE = /^\d{1,6}(\.\d{1,2})?$/;

/** API housePolicies (or null) -> the form: Yes/No as 'yes' | 'no' | '', numbers as text. */
export const housePoliciesToForm = (h) => ({
  earlyCheckInAllowed: yesNo(h?.earlyCheckInAllowed),
  earlyCheckInFee: text(h?.earlyCheckInFee),
  lateCheckOutAllowed: yesNo(h?.lateCheckOutAllowed),
  lateCheckOutFee: text(h?.lateCheckOutFee),
  minCheckInAge: text(h?.minCheckInAge ?? ''),
  securityDepositRequired: yesNo(h?.securityDepositRequired),
  securityDepositAmount: text(h?.securityDepositAmount),
  paymentMethodsAtHotel: Array.isArray(h?.paymentMethodsAtHotel) ? h.paymentMethodsAtHotel : [],
});

/** Same rules as the API; { field: message } (empty when valid). */
export function housePoliciesErrors(form) {
  const errors = {};
  const yesNoAnswered = (key) => form[key] === 'yes' || form[key] === 'no';
  const fee = (key, label, min) => {
    const value = String(form[key] ?? '').trim();
    if (!FEE_RE.test(value) || Number(value) < min || Number(value) > 100000) {
      errors[key] = min ? `Enter the ${label} from ₹${min} to ₹1,00,000.` : `Enter the ${label} from ₹0 (free) to ₹1,00,000.`;
    }
  };
  if (!yesNoAnswered('earlyCheckInAllowed')) errors.earlyCheckInAllowed = 'Choose Yes or No.';
  else if (form.earlyCheckInAllowed === 'yes') fee('earlyCheckInFee', 'early check-in fee', 0);
  if (!yesNoAnswered('lateCheckOutAllowed')) errors.lateCheckOutAllowed = 'Choose Yes or No.';
  else if (form.lateCheckOutAllowed === 'yes') fee('lateCheckOutFee', 'late check-out fee', 0);
  const age = String(form.minCheckInAge ?? '').trim();
  if (!/^\d{2}$/.test(age) || Number(age) < 18 || Number(age) > 25) errors.minCheckInAge = 'Choose a minimum check-in age from 18 to 25.';
  if (!yesNoAnswered('securityDepositRequired')) errors.securityDepositRequired = 'Choose Yes or No.';
  else if (form.securityDepositRequired === 'yes') fee('securityDepositAmount', 'security deposit', 1);
  const methods = form.paymentMethodsAtHotel ?? [];
  if (!methods.length) errors.paymentMethodsAtHotel = 'Choose at least one payment method.';
  else if (methods.some((code) => !PAYMENT_METHOD_CODES.includes(code)) || new Set(methods).size !== methods.length) {
    errors.paymentMethodsAtHotel = 'Choose from the listed payment methods.';
  }
  return errors;
}

/** The form -> PUT .../rules/house-policies body (fees only with their "Yes", else null). */
export const housePoliciesBody = (form) => ({
  earlyCheckInAllowed: form.earlyCheckInAllowed === 'yes',
  earlyCheckInFee: form.earlyCheckInAllowed === 'yes' ? Number(form.earlyCheckInFee) : null,
  lateCheckOutAllowed: form.lateCheckOutAllowed === 'yes',
  lateCheckOutFee: form.lateCheckOutAllowed === 'yes' ? Number(form.lateCheckOutFee) : null,
  minCheckInAge: Number(form.minCheckInAge),
  securityDepositRequired: form.securityDepositRequired === 'yes',
  securityDepositAmount: form.securityDepositRequired === 'yes' ? Number(form.securityDepositAmount) : null,
  paymentMethodsAtHotel: PAYMENT_METHOD_CODES.filter((code) => (form.paymentMethodsAtHotel ?? []).includes(code)),
});

// ---------- financial & legal ----------
export const saveLegal = (id, form) => partnerApi.put(`${base(id)}/legal`, {
  legalName: form.legalName,
  pan: optional(form.pan),
  hasGst: form.hasGst === 'yes',
  gstin: form.hasGst === 'yes' ? optional(form.gstin) : undefined,
  accountHolder: form.accountHolder,
  bankName: form.bankName,
  accountNumber: optional(form.accountNumber),
  ifsc: form.ifsc,
  accountType: optional(form.accountType),
  branch: optional(form.branch),
  declaration: form.declaration,
});
// Property Information > Financial & Bank Details (each call answers with the whole finance view).
export const getFinance = (id) => partnerApi.get(`${info(id)}/finance`);
export const revealFinance = (id) => partnerApi.get(`${info(id)}/finance/reveal`);
export const saveFinancePayout = (id, body) => partnerApi.put(`${info(id)}/finance/payout`, body);
// A 6-digit code to the sign-in e-mail, needed to change the bank account of a listed property.
export const requestBankChangeCode = (id) => partnerApi.post(`${info(id)}/finance/payout/code`, {});
export const getFinanceActivity = (id) => partnerApi.get(`${info(id)}/finance/activity`);
export const verifyFinanceBank = (id) => partnerApi.post(`${info(id)}/finance/bank-verification`, { consent: true });
export const saveFinanceTax = (id, body) => partnerApi.put(`${info(id)}/finance/tax`, body);
export const saveFinanceCompliance = (id, body) => partnerApi.put(`${info(id)}/finance/compliance`, body);
export const confirmFinance = (id) => partnerApi.post(`${info(id)}/finance/confirm`, { declaration: true });
// Property Information > Settings (each call answers with the whole settings view).
const settingsPath = (id) => `${info(id)}/settings`;
export const getPropertySettings = (id) => partnerApi.get(settingsPath(id));
export const savePropertyPreferences = (id, body) => partnerApi.put(`${settingsPath(id)}/preferences`, body);
// purpose: 'api-token' | 'vcc-reset' — a 6-digit code to the sign-in e-mail.
export const requestSettingsCode = (id, purpose) => partnerApi.post(`${settingsPath(id)}/code`, { purpose });
// Answers { token, settings }: the token is shown only this once.
export const createApiToken = (id, body) => partnerApi.post(`${settingsPath(id)}/api-tokens`, body);
export const revokeApiToken = (id, tokenId) => partnerApi.del(`${settingsPath(id)}/api-tokens/${enc(tokenId)}`);
export const setVccPassword = (id, body) => partnerApi.put(`${settingsPath(id)}/vcc-password`, body);
export const deactivateProperty = (id, reason) => partnerApi.post(`${settingsPath(id)}/deactivate`, reason ? { reason } : {});
export const reactivateProperty = (id) => partnerApi.post(`${settingsPath(id)}/reactivate`, {});
export const uploadDocument = (id, type, file) => partnerApi.upload(`${base(id)}/documents/${enc(type)}`, formWith(file));
export const deleteDocument = (id, type) => partnerApi.del(`${base(id)}/documents/${enc(type)}`);

// ---------- private files: fetched with the token and shown as blob: URLs ----------
export async function loadFile(path, { signal } = {}) {
  const response = await partnerApi.raw(path.replace(API_PREFIX, ''), { signal });
  if (!(response instanceof Response)) throw new Error('This file could not be loaded.');
  return response.blob();
}

// path -> { url, refs, promise, controller }: every component showing the same file shares one fetch and one
// blob: URL. The URL is revoked (and an unfinished fetch aborted) when the last user lets go of it.
const privateCache = new Map();

function acquirePrivateUrl(path) {
  let entry = privateCache.get(path);
  if (!entry) {
    const controller = new AbortController();
    entry = { url: '', refs: 0, controller, promise: null };
    entry.promise = loadFile(path, { signal: controller.signal }).then((blob) => {
      entry.url = URL.createObjectURL(blob);
      return entry.url;
    });
    // A failed fetch is not kept: the next user tries again.
    entry.promise.catch(() => { if (privateCache.get(path) === entry && !entry.url) privateCache.delete(path); });
    privateCache.set(path, entry);
  }
  entry.refs += 1;
  return entry;
}

function releasePrivateUrl(path, entry) {
  entry.refs -= 1;
  if (entry.refs > 0) return;
  if (privateCache.get(path) === entry) privateCache.delete(path);
  if (entry.url) URL.revokeObjectURL(entry.url);
  else entry.controller.abort();
}

/** blob: URL of a private file ('' while loading or when it failed); revoked when no longer used. */
export function usePrivateUrl(path) {
  const [state, setState] = useState({ path: '', url: '', failed: false });
  useEffect(() => {
    if (!path) return undefined;
    let active = true;
    const entry = acquirePrivateUrl(path);
    entry.promise
      .then((url) => { if (active) setState({ path, url, failed: false }); })
      .catch((error) => { if (active && error?.name !== 'AbortError') setState({ path, url: '', failed: true }); });
    return () => { active = false; releasePrivateUrl(path, entry); };
  }, [path]);
  return state.path === path ? state : { path, url: '', failed: false };
}

/** API field errors -> { field: 'Label must be …' } for showing under the inputs. */
export function formErrors(error, labels = {}) {
  return Object.fromEntries(Object.entries(error?.fieldErrors ?? {}).map(([field, message]) => {
    const label = labels[field] ?? 'This';
    return [field, /^[A-Z]/.test(message) ? message : `${label} ${message}.`];
  }));
}
