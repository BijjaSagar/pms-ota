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
  return superAdminApi.delete(`${BASE}/rms/${enc(rmId)}`, opts);
}

// ---------- Partners ----------
export function listPartners(params, opts) {
  return superAdminApi.get(`${BASE}/partners${query(params)}`, opts);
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
  return superAdminApi.delete(`${BASE}/partners/${enc(partnerId)}/team/${enc(memberId)}`, opts);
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

// ---------- Settings ----------
export function getPlatformSettings(opts) {
  return superAdminApi.get(`${BASE}/settings`, opts);
}

export function updatePlatformSettings(body, opts) {
  return superAdminApi.put(`${BASE}/settings`, body, opts);
}
