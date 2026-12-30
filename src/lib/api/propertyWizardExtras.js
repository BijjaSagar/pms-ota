// "Add a property" wizard: the fields that Property Information already had and the wizard now asks too.
// Every body here lists its keys one by one: the API refuses unknown keys (forbidNonWhitelisted).
// Contract: scratchpad missing-fields-contract.md (26 Dec 2026).
import { partnerApi } from '../context/AuthProvider.jsx';
import {
  AMENITY_CATEGORIES, HOTEL_CHAIN_OTHER, MASTER_LISTS, POLICY_EXTRA_YES_NO_FIELDS, POLICY_YES_NO_FIELDS, ROOM_AMENITY_ITEMS,
  normalizePoliciesDraft, splitList,
} from '../data/partner.js';
import { HOTEL_CHAIN_OPTIONS } from '../data/basicInformation.js';
import {
  basicFromApi, createNotice, createRatePlan, createRestaurant, deleteNotice, deleteRatePlan, deleteRestaurant, getAmenities,
  getFinance, getInclusions, getInformation, getRules, reorderMedia, revealFinance, saveChildAge, saveFinanceCompliance,
  saveFinanceTax, saveGracePeriod, saveInformationReach, savePostBooking, savePropertyRules, saveRoomFull, setPlanInclusions,
  updateMedia, updateRestaurant, verifyFinanceBank,
} from './properties.js';

export {
  createNotice, createRatePlan, createRestaurant, deleteNotice, deleteRatePlan, deleteRestaurant, getAmenities, getFinance,
  getInclusions, getInformation, getRules, revealFinance, setPlanInclusions, updateRestaurant, verifyFinanceBank,
};

const enc = (segment) => encodeURIComponent(String(segment));
const base = (id) => `/partner/properties/${enc(id)}`;
const text = (v) => (v == null ? '' : String(v));
const yesNo = (v) => (v === true ? 'yes' : v === false ? 'no' : '');
const bool = (v) => (v === 'yes' ? true : v === 'no' ? false : undefined);
const optional = (v) => { const t = String(v ?? '').trim(); return t || undefined; };
const numberOr = (v, fallback = undefined) => (String(v ?? '').trim() === '' ? fallback : Number(v));
const compact = (v) => String(v ?? '').replace(/\s/g, '').toUpperCase();

/** Renames API field keys to the form's keys (e.g. grace period "hours" -> "graceHours"), then rethrows. */
async function withFieldNames(request, names) {
  try {
    return await request;
  } catch (error) {
    if (error?.fieldErrors) {
      error.fieldErrors = Object.fromEntries(Object.entries(error.fieldErrors).map(([field, message]) => {
        const key = field.split('.')[0];
        return [names[key] ?? key, message];
      }));
    }
    throw error;
  }
}

// ---------------------------------------------------------------- step 1: basic info
const CHAIN_VALUES = new Set(HOTEL_CHAIN_OPTIONS.map(([value]) => value).filter((value) => value && value !== HOTEL_CHAIN_OTHER));
const joinList = (value) => (Array.isArray(value) ? value.join(', ') : text(value));

/** property.basic -> the wizard form (lists as "a, b" text; hotel chain split into the select + "Other" box). */
export function wizardBasicFromApi(b = {}, user) {
  const core = basicFromApi(b, user);
  const chain = text(b.hotelChain).trim();
  const care = Array.isArray(b.customerCareNumbers) ? b.customerCareNumbers : [];
  return {
    ...core,
    displayName: text(b.displayName) || core.propertyName,
    description: text(b.description),
    hotelChainChoice: !chain ? '' : CHAIN_VALUES.has(chain) ? chain : HOTEL_CHAIN_OTHER,
    hotelChainOther: chain && !CHAIN_VALUES.has(chain) && chain !== HOTEL_CHAIN_OTHER ? chain : '',
    floorCount: text(b.floorCount),
    restaurantCount: text(b.restaurantCount),
    currency: b.currency || 'INR',
    timezone: b.timezone || 'Asia/Kolkata',
    contactPersonName: text(b.contactPersonName),
    contactPersonDesignation: text(b.contactPersonDesignation),
    whatsappSameAsMobile: b.whatsappSameAsMobile !== false,
    whatsappMobile: text(b.whatsappMobile),
    // A new draft starts with the verified mobile as its customer care number.
    customerCareNumbers: care.length ? care.join(', ') : core.mobile,
    phones: joinList(b.phones),
    emails: joinList(b.emails),
    websites: joinList(b.websites),
  };
}

export const saveWizardBasic = (id, info) => partnerApi.put(`${base(id)}/basic`, {
  propertyName: info.propertyName,
  rating: Number(info.rating),
  builtYear: Number(info.builtYear),
  bookingSince: Number(info.bookingSince),
  channelManager: info.channelManager === 'yes',
  providerName: info.channelManager === 'yes' ? optional(info.providerName) : undefined,
  email: info.email,
  mobile: info.mobile,
  landline: optional(info.landline),
  displayName: optional(info.displayName) ?? String(info.propertyName ?? '').trim(),
  description: optional(info.description),
  hotelChain: info.hotelChainChoice === HOTEL_CHAIN_OTHER ? optional(info.hotelChainOther) : optional(info.hotelChainChoice),
  floorCount: numberOr(info.floorCount),
  restaurantCount: numberOr(info.restaurantCount),
  currency: info.currency || 'INR',
  timezone: info.timezone || 'Asia/Kolkata',
  whatsappSameAsMobile: info.whatsappSameAsMobile !== false,
  whatsappMobile: info.whatsappSameAsMobile === false ? optional(info.whatsappMobile) : undefined,
  customerCareNumbers: splitList(info.customerCareNumbers),
  phones: splitList(info.phones),
  emails: splitList(info.emails).map((email) => email.toLowerCase()),
  websites: splitList(info.websites),
  contactPersonName: String(info.contactPersonName ?? '').trim(),
  contactPersonDesignation: optional(info.contactPersonDesignation),
});

// ---------------------------------------------------------------- step 2: location + how to reach
export function saveWizardLocation(id, info) {
  const { apartmentName, area, pincode, country, state, city, addressConfirmed } = info;
  const hasPin = String(info.latitude ?? '') !== '' && String(info.longitude ?? '') !== '';
  return partnerApi.put(`${base(id)}/location`, {
    apartmentName, area, pincode, country, state, city, addressConfirmed,
    streetAddress: optional(info.streetAddress),
    landmark: optional(info.landmark),
    ...(hasPin ? { latitude: Number(info.latitude), longitude: Number(info.longitude) } : {}),
  });
}

/** information.reach -> the form. */
export const reachFromApi = (reach) => ({
  vehicleAccess: yesNo(reach?.vehicleReachesEntrance),
  vehicleTypeMode: reach?.allVehicleTypes === true ? 'all' : reach?.allVehicleTypes === false ? 'selected' : '',
  vehicleTypes: Array.isArray(reach?.vehicleTypes) ? reach.vehicleTypes : [],
  directions: text(reach?.directions),
  nearbyPlaces: (Array.isArray(reach?.nearbyPlaces) ? reach.nearbyPlaces : [])
    .map((place) => ({ kind: text(place.kind), name: text(place.name), distanceKm: text(place.distanceKm) })),
});

const REACH_FIELDS = { vehicleReachesEntrance: 'vehicleAccess', allVehicleTypes: 'vehicleTypeMode' };
export const saveWizardReach = (id, form) => withFieldNames(saveInformationReach(id, {
  vehicleReachesEntrance: form.vehicleAccess === 'yes',
  allVehicleTypes: form.vehicleTypeMode === 'all',
  vehicleTypes: form.vehicleTypeMode === 'all' ? [] : form.vehicleTypes,
  directions: String(form.directions ?? '').trim(),
  nearbyPlaces: (form.nearbyPlaces ?? []).map((place) => ({
    kind: place.kind, name: String(place.name).trim(), distanceKm: Number(place.distanceKm),
  })),
}), REACH_FIELDS);


export const restaurantFromApi = (row) => ({
  name: text(row.name), description: text(row.description), openingHours: text(row.openingHours),
  diningModes: row.diningModes ?? [], cuisines: row.cuisines ?? [],
});
export const restaurantBody = (form) => ({
  name: String(form.name).trim(),
  description: optional(form.description),
  openingHours: optional(form.openingHours),
  diningModes: form.diningModes,
  cuisines: form.cuisines ?? [],
});

// ---------------------------------------------------------------- step 4: rooms
const beds = (list) => (Array.isArray(list) ? list : []).map((bed) => ({ bedType: text(bed.bedType), count: text(bed.count || 1) }));

/** A saved room (property detail) -> the wizard's room form (same fields as Property Information > Edit Room). */
export function wizardRoomFromApi(room) {
  const ep = room.ratePlans?.find((plan) => plan.standard && plan.code === 'EP');
  const provided = new Set(room.amenities ?? []);
  return {
    roomType: text(room.roomType),
    roomView: text(room.roomView),
    roomSize: text(room.roomSize),
    roomSizeUnit: text(room.roomSizeUnit) || 'sqft',
    roomName: text(room.roomName),
    roomCount: text(room.roomCount),
    description: text(room.description),
    beds: room.beds?.length ? beds(room.beds) : [{ bedType: text(room.bedType), count: '1' }],
    alternateBeds: beds(room.alternateBeds),
    baseAdults: text(room.baseAdults ?? 2),
    maxAdults: text(room.maxAdults ?? room.maxGuests ?? 2),
    baseChildren: text(room.baseChildren ?? 0),
    maxChildren: text(room.maxChildren ?? 0),
    maxOccupancy: text(room.maxOccupancy ?? room.maxGuests),
    extraBedsAllowed: yesNo(room.extraBedsAllowed),
    maxExtraBeds: text(room.maxExtraBeds || 1),
    bathroomCount: text(room.bathroomCount),
    smokingAllowed: yesNo(room.smokingAllowed),
    mealOption: text(room.mealOption),
    pricePerGuest: text(room.pricePerGuest),
    extraAdultRate: text(ep?.extraAdultRate ?? 0),
    childRate: text(ep?.childRate ?? 0),
    minNights: text(room.minNights ?? 1),
    amenities: Object.fromEntries(ROOM_AMENITY_ITEMS.map((item) => [item.id, provided.has(item.id) ? 'yes' : 'no'])),
  };
}

const int = (v) => Number.parseInt(v, 10);
export function wizardRoomBody(info) {
  return {
    roomType: info.roomType,
    roomView: info.roomView,
    roomSize: Number(info.roomSize),
    roomSizeUnit: info.roomSizeUnit,
    roomName: String(info.roomName).trim(),
    description: optional(info.description),
    roomCount: int(info.roomCount),
    beds: info.beds.map((bed) => ({ bedType: bed.bedType, count: int(bed.count) })),
    alternateBeds: (info.alternateBeds ?? []).map((bed) => ({ bedType: bed.bedType, count: int(bed.count) })),
    extraBedsAllowed: info.extraBedsAllowed === 'yes',
    maxExtraBeds: info.extraBedsAllowed === 'yes' ? int(info.maxExtraBeds) : undefined,
    baseAdults: int(info.baseAdults),
    maxAdults: int(info.maxAdults),
    baseChildren: int(info.baseChildren),
    maxChildren: int(info.maxChildren),
    maxOccupancy: int(info.maxOccupancy),
    bathroomCount: int(info.bathroomCount),
    smokingAllowed: info.smokingAllowed === 'yes' ? true : info.smokingAllowed === 'no' ? false : undefined,
    mealOption: info.mealOption,
    pricePerGuest: Number(info.pricePerGuest),
    extraAdultRate: Number(info.extraAdultRate || 0),
    childRate: Number(info.childRate || 0),
    minNights: int(info.minNights),
    amenities: ROOM_AMENITY_ITEMS.filter((item) => info.amenities?.[item.id] === 'yes').map((item) => item.id),
  };
}

/** "beds.0.bedType" -> beds, "alternateBeds.1.count" -> alternateBeds. */
const ROOM_FIELDS = { bedType: 'beds', maxGuests: 'maxOccupancy' };
export const saveWizardRoom = (id, roomId, info) => withFieldNames(saveRoomFull(id, roomId, wizardRoomBody(info)), ROOM_FIELDS);

export const ratePlanBody = (form) => ({
  kind: form.kind,
  code: form.code,
  name: String(form.name).trim(),
  description: optional(form.description),
  dayUseHours: form.kind === 'DAY_USE' ? int(form.dayUseHours) : undefined,
  weekdayRate: Number(form.weekdayRate),
  weekendRate: numberOr(form.weekendRate),
});

// ---------------------------------------------------------------- step 5: photos
/** caption / roomTypeId / restaurantId of one gallery photo (null clears). */
export const saveMediaDetails = (id, mediaId, body) => updateMedia(id, mediaId, body);
/** Gallery order: every gallery photo and video id, first to last. */
export const saveGalleryOrder = (id, ids) => reorderMedia(id, ids);

// ---------------------------------------------------------------- step 6: policies
const POLICY_NUMBERS = [
  'breakfastPrice', 'lunchPrice', 'dinnerPrice', 'adultMattressCharge', 'childMattressCharge', 'petChargeAmount', 'maxPets',
  'freeMaxAge', 'paidMaxAge', 'graceHours', 'graceMinLeadDays', 'earlyCheckInFee', 'lateCheckOutFee', 'minCheckInAge',
  'securityDepositAmount',
];
const ALL_YES_NO = new Set([...POLICY_YES_NO_FIELDS, ...POLICY_EXTRA_YES_NO_FIELDS]);

/**
 * The wizard's policies (property detail) + the Rules & Policies view (GET .../information/rules, may be null) ->
 * one form. Both read the same columns; the rules view adds pets, infant food codes, child ages, grace period,
 * name change and house policies.
 */
export function wizardPoliciesFromApi(policies, rules) {
  const pr = rules?.propertyRules ?? {};
  const house = rules?.housePolicies ?? policies?.housePolicies ?? policies ?? {};
  const raw = {
    ...pr,
    ...(policies ?? {}),
    childrenAllowed: rules?.childAge?.childrenAllowed,
    freeMaxAge: rules?.childAge?.freeMaxAge,
    paidMaxAge: rules?.childAge?.paidMaxAge,
    allowGuestNameChange: rules?.postBooking?.allowGuestNameChange,
    graceEnabled: rules?.gracePeriod?.enabled,
    graceHours: rules?.gracePeriod?.hours,
    graceMinLeadDays: rules?.gracePeriod?.minLeadDays,
    earlyCheckInAllowed: house.earlyCheckInAllowed,
    earlyCheckInFee: house.earlyCheckInFee,
    lateCheckOutAllowed: house.lateCheckOutAllowed,
    lateCheckOutFee: house.lateCheckOutFee,
    minCheckInAge: house.minCheckInAge,
    securityDepositRequired: house.securityDepositRequired,
    securityDepositAmount: house.securityDepositAmount,
    paymentMethodsAtHotel: house.paymentMethodsAtHotel,
  };
  // Values the wizard answered but the rules view leaves null keep the wizard's answer.
  ['petsAllowed', 'includeInfant', 'extraBedIncluded', 'extraBedForAdults', 'extraBedForKids'].forEach((key) => {
    if (raw[key] == null && pr[key] != null) raw[key] = pr[key];
  });
  const form = Object.fromEntries(Object.entries(raw).map(([key, value]) => {
    if (ALL_YES_NO.has(key)) return [key, yesNo(value)];
    if (POLICY_NUMBERS.includes(key)) return [key, value == null ? '' : String(value)];
    return [key, Array.isArray(value) ? value : text(value)];
  }));
  return normalizePoliciesDraft(form);
}

const yes = (info, key) => info[key] === 'yes';
/** Infant food text the wizard API needs: what was typed, else the chosen items' names. */
const infantFoodText = (info) => optional(info.infantFoodItems)
  ?? (info.infantFoodOptions ?? []).map((code) => (MASTER_LISTS.infantFood ?? []).find(([value]) => value === code)?.[1] ?? code).join(', ');

/** PUT /partner/properties/:id/policies (wizard). */
const wizardPoliciesBody = (info) => ({
  checkInTime: info.checkInTime,
  checkOutTime: info.checkOutTime,
  cancellationPolicy: info.cancellationPolicy,
  unmarriedCouples: yes(info, 'unmarriedCouples'),
  below18: yes(info, 'below18'),
  maleGroupOnly: yes(info, 'maleGroupOnly'),
  identityProofs: info.identityProofs,
  smokingAllowed: yes(info, 'smokingAllowed'),
  privateParties: yes(info, 'privateParties'),
  wheelchairAccess: yes(info, 'wheelchairAccess'),
  outsideVisitors: yes(info, 'outsideVisitors'),
  petLivingOnProperty: yes(info, 'petLivingOnProperty'),
  petsAllowed: yes(info, 'petsAllowed'),
  has24HourPolicy: yes(info, 'has24HourPolicy'),
  includeInfant: yes(info, 'includeInfant'),
  infantFoodProvided: yes(info, 'includeInfant') ? yes(info, 'infantFoodProvided') : undefined,
  infantFoodItems: yes(info, 'includeInfant') && yes(info, 'infantFoodProvided') ? infantFoodText(info) : undefined,
  extraBedIncluded: yes(info, 'extraBedIncluded'),
  extraBedForAdults: yes(info, 'extraBedForAdults'),
  adultExtraBedType: yes(info, 'extraBedForAdults') ? info.adultExtraBedType : undefined,
  adultMattressCharge: yes(info, 'extraBedForAdults') ? Number(info.adultMattressCharge) : undefined,
  extraBedForKids: yes(info, 'extraBedForKids'),
  kidExtraBedType: yes(info, 'extraBedForKids') ? info.kidExtraBedType : undefined,
  childMattressCharge: yes(info, 'extraBedForKids') ? Number(info.childMattressCharge) : undefined,
  sameCityIdsAllowed: yes(info, 'sameCityIdsAllowed'),
  breakfastPrice: Number(info.breakfastPrice),
  lunchPrice: Number(info.lunchPrice),
  dinnerPrice: Number(info.dinnerPrice),
});

/** PUT .../information/rules/property-rules: the full Property Rules body (meal prices left out: the wizard saves them). */
const propertyRulesBody = (info) => {
  const pets = yes(info, 'petsAllowed');
  const charges = pets && yes(info, 'petChargesEnabled');
  const infant = yes(info, 'includeInfant');
  const infantFood = infant && yes(info, 'infantFoodProvided');
  return {
    unmarriedCouples: yes(info, 'unmarriedCouples'),
    below18: yes(info, 'below18'),
    maleGroupOnly: yes(info, 'maleGroupOnly'),
    identityProofs: info.identityProofs,
    sameCityIdsAllowed: yes(info, 'sameCityIdsAllowed'),
    smokingAllowed: yes(info, 'smokingAllowed'),
    privateParties: yes(info, 'privateParties'),
    wheelchairAccess: yes(info, 'wheelchairAccess'),
    outsideVisitors: yes(info, 'outsideVisitors'),
    petLivingOnProperty: yes(info, 'petLivingOnProperty'),
    petsAllowed: pets,
    petFoodAvailable: pets ? yes(info, 'petFoodAvailable') : undefined,
    petTypes: pets ? info.petTypes : undefined,
    petChargesEnabled: pets ? yes(info, 'petChargesEnabled') : undefined,
    petChargeAmount: charges ? Number(info.petChargeAmount) : undefined,
    petChargeFrequency: charges ? info.petChargeFrequency : undefined,
    petRestrictedAreas: pets ? info.petRestrictedAreas ?? [] : undefined,
    petLeashRequired: pets ? yes(info, 'petLeashRequired') : undefined,
    maxPets: pets ? Number(info.maxPets) : undefined,
    has24HourPolicy: yes(info, 'has24HourPolicy'),
    includeInfant: infant,
    infantCountedInOccupancy: infant ? yes(info, 'infantCountedInOccupancy') : undefined,
    infantFoodProvided: infant ? yes(info, 'infantFoodProvided') : undefined,
    infantFoodOptions: infantFood ? info.infantFoodOptions : undefined,
    extraBedIncluded: yes(info, 'extraBedIncluded'),
    extraBedInclusion: yes(info, 'extraBedIncluded') ? info.extraBedInclusion : undefined,
    extraBedForAdults: yes(info, 'extraBedForAdults'),
    adultExtraBedType: yes(info, 'extraBedForAdults') ? info.adultExtraBedType : undefined,
    adultMattressCharge: yes(info, 'extraBedForAdults') ? Number(info.adultMattressCharge) : undefined,
    extraBedForKids: yes(info, 'extraBedForKids'),
    kidExtraBedType: yes(info, 'extraBedForKids') ? info.kidExtraBedType : undefined,
    childMattressCharge: yes(info, 'extraBedForKids') ? Number(info.childMattressCharge) : undefined,
  };
};

export const saveHousePolicies = (id, body) => partnerApi.put(`${base(id)}/information/rules/house-policies`, body);
const housePoliciesBody = (info) => ({
  earlyCheckInAllowed: yes(info, 'earlyCheckInAllowed'),
  earlyCheckInFee: yes(info, 'earlyCheckInAllowed') ? Number(info.earlyCheckInFee) : null,
  lateCheckOutAllowed: yes(info, 'lateCheckOutAllowed'),
  lateCheckOutFee: yes(info, 'lateCheckOutAllowed') ? Number(info.lateCheckOutFee) : null,
  minCheckInAge: Number(info.minCheckInAge),
  securityDepositRequired: yes(info, 'securityDepositRequired'),
  securityDepositAmount: yes(info, 'securityDepositRequired') ? Number(info.securityDepositAmount) : null,
  paymentMethodsAtHotel: info.paymentMethodsAtHotel,
});

/**
 * Partial draft save for "Save & next" on a 3-category Policies page.
 * Persists any standalone Rules sub-endpoints present on the current page.
 */
export async function saveWizardPoliciesDraft(id, info, categoryIds = []) {
  const ids = new Set(categoryIds);
  if (ids.has('bookingChanges')) {
    await savePostBooking(id, { allowGuestNameChange: yes(info, 'allowGuestNameChange') });
    await withFieldNames(saveGracePeriod(id, {
      enabled: yes(info, 'graceEnabled'),
      hours: numberOr(info.graceHours, 24),
      minLeadDays: numberOr(info.graceMinLeadDays, 7),
    }), { enabled: 'graceEnabled', hours: 'graceHours', minLeadDays: 'graceMinLeadDays' });
  }
  if (ids.has('housePolicies')) {
    await saveHousePolicies(id, housePoliciesBody(info));
  }
  if (ids.has('childAge')) {
    const freeAge = /^\d+$/.test(info.freeMaxAge) ? Number(info.freeMaxAge) : 5;
    const paidAge = /^\d+$/.test(info.paidMaxAge) && Number(info.paidMaxAge) > freeAge ? Number(info.paidMaxAge) : Math.max(12, freeAge + 1);
    await saveChildAge(id, { childrenAllowed: yes(info, 'childrenAllowed'), freeMaxAge: freeAge, paidMaxAge: paidAge });
  }
}

/**
 * Saves the whole Policies step. The Rules & Policies saves go first, the wizard save last, so its answer (the
 * property detail, with completedSections) already counts the house policies.
 */
export async function saveWizardPolicies(id, info) {
  await savePropertyRules(id, propertyRulesBody(info));
  const freeAge = /^\d+$/.test(info.freeMaxAge) ? Number(info.freeMaxAge) : 5;
  const paidAge = /^\d+$/.test(info.paidMaxAge) && Number(info.paidMaxAge) > freeAge ? Number(info.paidMaxAge) : Math.max(12, freeAge + 1);
  await saveChildAge(id, { childrenAllowed: yes(info, 'childrenAllowed'), freeMaxAge: freeAge, paidMaxAge: paidAge });
  await savePostBooking(id, { allowGuestNameChange: yes(info, 'allowGuestNameChange') });
  await withFieldNames(saveGracePeriod(id, {
    enabled: yes(info, 'graceEnabled'),
    hours: numberOr(info.graceHours, 24),
    minLeadDays: numberOr(info.graceMinLeadDays, 7),
  }), { enabled: 'graceEnabled', hours: 'graceHours', minLeadDays: 'graceMinLeadDays' });
  await saveHousePolicies(id, housePoliciesBody(info));
  return partnerApi.put(`${base(id)}/policies`, wizardPoliciesBody(info));
}

export const noticeBody = (form) => ({
  category: form.category,
  scope: form.scope,
  roomTypeId: form.scope === 'ROOM' ? form.roomTypeId : undefined,
  restaurantId: form.scope === 'RESTAURANT' ? form.restaurantId : undefined,
  startsOn: form.startsOn,
  endsOn: form.endsOn,
  details: String(form.details).trim(),
});

// ---------------------------------------------------------------- step 7: financial & legal
export const saveWizardLegal = (id, form) => partnerApi.put(`${base(id)}/legal`, {
  legalName: form.legalName,
  pan: optional(form.pan),
  hasGst: form.hasGst === 'yes',
  gstin: form.hasGst === 'yes' ? optional(form.gstin) : undefined,
  accountHolder: form.accountHolder,
  bankName: form.bankName,
  accountNumber: optional(form.accountNumber),
  ifsc: form.ifsc,
  accountType: form.accountType,
  branch: optional(form.branch),
  declaration: form.declaration,
});

/** Hotel PAN and GST entity name (optional): saved only when one is filled. Answers the finance view, or null. */
export function saveWizardTaxExtras(id, form) {
  const hotelPan = compact(form.hotelPan);
  const entity = optional(form.gstEntityName);
  if (!hotelPan && !(form.hasGst === 'yes' && entity)) return Promise.resolve(null);
  return saveFinanceTax(id, {
    legalName: String(form.legalName).trim(),
    hasGst: form.hasGst === 'yes',
    hotelPan: hotelPan || undefined,
    // Required by the API with GST: the legal name unless another is given.
    gstEntityName: form.hasGst === 'yes' ? entity ?? String(form.legalName).trim() : undefined,
  });
}

export const complianceFromApi = (c) => ({
  hasTan: yesNo(c?.hasTan), tanNumber: text(c?.tanNumber),
  msmeRegistered: yesNo(c?.msmeRegistered), msmeCategory: text(c?.msmeCategory), msmeNumber: text(c?.msmeNumber),
  companyRegistered: yesNo(c?.companyRegistered), companyType: text(c?.companyType),
  companyRegistrationNumber: text(c?.companyRegistrationNumber), companyRegistrationName: text(c?.companyRegistrationName),
  companyRegisteredOn: text(c?.companyRegisteredOn),
});
export const saveWizardCompliance = (id, form) => saveFinanceCompliance(id, {
  hasTan: bool(form.hasTan),
  tanNumber: form.hasTan === 'yes' ? compact(form.tanNumber) : undefined,
  msmeRegistered: bool(form.msmeRegistered),
  msmeCategory: form.msmeRegistered === 'yes' ? form.msmeCategory : undefined,
  msmeNumber: form.msmeRegistered === 'yes' ? compact(form.msmeNumber) : undefined,
  companyRegistered: bool(form.companyRegistered),
  companyType: form.companyRegistered === 'yes' ? form.companyType : undefined,
  companyRegistrationNumber: form.companyRegistered === 'yes' ? compact(form.companyRegistrationNumber) : undefined,
  companyRegistrationName: form.companyRegistered === 'yes' ? String(form.companyRegistrationName).trim() : undefined,
  companyRegisteredOn: form.companyRegistered === 'yes' ? form.companyRegisteredOn : undefined,
});
