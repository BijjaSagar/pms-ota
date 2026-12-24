// Partner Hub routes in one place (pages link to each other; avoids page <-> page imports).
export const PARTNER_PATHS = {
  landing: '/list-property',                 // pitch + sign in / create account
  properties: '/list-property/properties',   // Your properties (home after sign-in)
  newProperty: '/list-property/new',         // Add a property (type picker, then details)
  payments: '/list-property/payments',       // Net earnings and payouts dashboard
  marginOffers: '/list-property/margin-offers',
  reports: '/list-property/reports',
  actionCenter: '/list-property/action-center',
};

// Modules that are not built yet open /list-property/module/<id> ("Coming soon").
export const moduleSoonPath = (id) => `/list-property/module/${id}`;

export const IN_PROGRESS_TAB = 'in-progress';
export const propertiesTab = (tab) => `${PARTNER_PATHS.properties}${tab ? `?tab=${tab}` : ''}`;

// Property URLs carry the public numeric Hotel ID (as on the traveller site), not the
// internal id. The partner's property list fills this two-way map.
const codeOfId = new Map();
const idOfCode = new Map();
export function registerPartnerProperties(items = []) {
  for (const p of items) {
    if (p?.id && p?.hotelCode) {
      codeOfId.set(p.id, String(p.hotelCode));
      idOfCode.set(String(p.hotelCode), p.id);
    }
  }
}
/** Internal property id for a route param that may be the Hotel ID (older links: the id itself). */
export const routePropertyId = (param) => (param && idOfCode.get(String(param))) || param;
/** What goes in the URL for a property: its Hotel ID when known. */
const urlKeyOf = (id) => (id && codeOfId.get(id)) || id;

/** One property; view = overview | bookings | rates-inventory | check-ins | staying | check-outs | earnings | reviews | analytics */
export const propertyDetailsPath = (id, view = 'overview') => `${PARTNER_PATHS.properties}/${encodeURIComponent(urlKeyOf(id))}?view=${view}`;

/** Overview of one property — the Home icon in the partner module row. */
export const propertyOverviewPath = (id) => propertyDetailsPath(id, 'overview');

// Pages without a property in the URL (Payments, More, …) link to the last property opened;
// before any is opened they use CURRENT_PROPERTY, which the property page swaps for the first property.
export const CURRENT_PROPERTY = 'current';
// Kept in module memory only (nothing in browser storage): the URL already carries the property,
// and after a reload the property page falls back to the first property.
let lastPropertyId = null;
try { window.sessionStorage.removeItem('triponx.partner.lastProperty'); } catch { /* older builds kept it here */ }
export function rememberProperty(id) {
  lastPropertyId = id ? String(id) : null;
}
export function currentPropertyId(id) {
  return id || lastPropertyId || CURRENT_PROPERTY;
}

export const propertyRatesSectionPath = (id, section) => `${propertyDetailsPath(id, 'rates-inventory')}&section=${encodeURIComponent(section)}`;

export const propertyInformationSectionPath = (id, section) => `${propertyDetailsPath(id, 'property-information')}&section=${encodeURIComponent(section)}`;

export const propertyAnalyticsSectionPath = (id, section) => `${propertyDetailsPath(id, 'analytics')}&section=${encodeURIComponent(section)}`;

/** Payments dashboard; tab = earnings | payouts, view = old | new. */
export const paymentsPath = (tab, view) => {
  const params = new URLSearchParams();
  if (tab) params.set('tab', tab);
  if (view) params.set('view', view);
  const query = params.toString();
  return `${PARTNER_PATHS.payments}${query ? `?${query}` : ''}`;
};

/** The wizard for one property (draft or changes needed). */
export const propertyPath = (id) => `${PARTNER_PATHS.newProperty}?property=${encodeURIComponent(id)}`;
