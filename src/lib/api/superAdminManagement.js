// Super Admin Management APIs: Relationship Managers (RMs), Partners, Properties, Settings.
import { superAdminApi } from './superAdminAuth.js';

const BASE = '/super-admin/manage';

function query(params) {
  const qs = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    qs.set(k, String(v));
  });
  const text = qs.toString();
  return text ? `?${text}` : '';
}

const enc = (value) => encodeURIComponent(String(value ?? ''));

// ---------- Relationship Managers ----------
export function listRms(params, opts) {
  return superAdminApi.get(`${BASE}/rms${query(params)}`, opts);
}

export function createRm(body, opts) {
  return superAdminApi.post(`${BASE}/rms`, body, opts);
}

export function updateRm(rmId, body, opts) {
  return superAdminApi.patch(`${BASE}/rms/${enc(rmId)}`, body, opts);
}

export function deleteRm(rmId, opts) {
  return superAdminApi.del(`${BASE}/rms/${enc(rmId)}`, opts);
}

export function moveRmPortfolio(rmId, targetRmId, opts) {
  return superAdminApi.post(`${BASE}/rms/${enc(rmId)}/move-portfolio`, { targetRmId: targetRmId || null }, opts);
}

export function getRmQuarterTargets(rmId, opts) {
  return superAdminApi.get(`${BASE}/rms/${enc(rmId)}/quarter-targets`, opts);
}

export function setRmQuarterTarget(rmId, body, opts) {
  return superAdminApi.put(`${BASE}/rms/${enc(rmId)}/quarter-targets`, body, opts);
}

// ---------- Partners ----------
export function listPartners(params, opts) {
  return superAdminApi.get(`${BASE}/partners${query(params)}`, opts);
}

export function exportPartners(params, opts) {
  return superAdminApi.post(`${BASE}/partners/export${query(params)}`, {}, opts);
}

export function getPartnerDetails(partnerId, opts) {
  return superAdminApi.get(`${BASE}/partners/${enc(partnerId)}`, opts);
}

export function assignPartnerRm(partnerId, rmId, opts) {
  return superAdminApi.patch(`${BASE}/partners/${enc(partnerId)}/rm`, { rmId: rmId || null }, opts);
}

export function updatePartnerStatus(partnerId, status, opts) {
  return superAdminApi.patch(`${BASE}/partners/${enc(partnerId)}/status`, { status }, opts);
}

export function addPartnerTeamMember(partnerId, body, opts) {
  return superAdminApi.post(`${BASE}/partners/${enc(partnerId)}/team`, body, opts);
}

export function removePartnerTeamMember(partnerId, memberId, opts) {
  return superAdminApi.del(`${BASE}/partners/${enc(partnerId)}/team/${enc(memberId)}`, opts);
}

export function createPartnerTicket(partnerId, body, opts) {
  return superAdminApi.post(`${BASE}/partners/${enc(partnerId)}/tickets`, body, opts);
}

export function updatePartnerTicket(partnerId, ticketId, body, opts) {
  return superAdminApi.patch(`${BASE}/partners/${enc(partnerId)}/tickets/${enc(ticketId)}`, body, opts);
}

// ---------- Properties ----------
export function listManagedProperties(params, opts) {
  return superAdminApi.get(`${BASE}/properties${query(params)}`, opts);
}

export function updateManagedProperty(propertyId, body, opts) {
  return superAdminApi.patch(`${BASE}/properties/${enc(propertyId)}`, body, opts);
}

/** Give one hotel to another Relationship Manager (null: back to the Super Admin). */
export function assignPropertyRm(propertyId, rmId, opts) {
  return superAdminApi.patch(`${BASE}/properties/${enc(propertyId)}/rm`, { rmId: rmId || null }, opts);
}

// ---------- Cities of Relationship Managers (one RM per hotel, by city) ----------
/** Cities hotels use: hotels, hotels without RM, RMs covering each. */
export function listRmCities(opts) {
  return superAdminApi.get(`${BASE}/rm-cities`, opts);
}

/** Replace the cities of an RM; hotels of added / removed cities are re-routed. */
export function setRmCities(rmId, cities, opts) {
  return superAdminApi.put(`${BASE}/rms/${enc(rmId)}/cities`, { cities }, opts);
}

/** Route every submitted hotel to one RM of its city now. */
export function routeAllHotels(opts) {
  return superAdminApi.post(`${BASE}/rm-cities/route`, undefined, opts);
}

// ---------- Monthly targets of Relationship Managers (RM09) ----------
/** Months that can be set (current -12..+12) and the targets set, newest first, with actuals. */
export function getRmTargets(rmId, opts) {
  return superAdminApi.get(`${BASE}/rms/${enc(rmId)}/targets`, opts);
}

/** Set or change one month: { month: 'YYYY-MM', newLiveHotels, bookings, revenue } (null = no target). */
export function setRmTarget(rmId, body, opts) {
  return superAdminApi.put(`${BASE}/rms/${enc(rmId)}/targets`, body, opts);
}

// ---------- Settings ----------
export function getPlatformSettings(opts) {
  return superAdminApi.get(`${BASE}/settings`, opts);
}

export function updatePlatformSettings(body, opts) {
  return superAdminApi.put(`${BASE}/settings`, body, opts);
}
