// Super Admin Platform Configuration APIs:
// - Masters (PL22): /super-admin/config/masters
// - Site Content (PL25): /super-admin/config/site-content
// - Switches, Fees, Taxes & 2nd-Person Limits (PL23): /super-admin/config/governance
import { superAdminApi } from './superAdminAuth.js';

const BASE = '/super-admin/config';

function query(params) {
  const qs = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || v === 'ALL') return;
    qs.set(k, String(v));
  });
  const text = qs.toString();
  return text ? `?${text}` : '';
}

const enc = (value) => encodeURIComponent(String(value ?? ''));

// ---------- Masters (PL22) ----------
export function listMasters(params, opts) {
  return superAdminApi.get(`${BASE}/masters${query(params)}`, opts);
}

export function createMasterEntry(body, opts) {
  return superAdminApi.post(`${BASE}/masters`, body, opts);
}

export function toggleMasterEntry(source, id, active, opts) {
  return superAdminApi.patch(`${BASE}/masters/${enc(source)}/${enc(id)}`, { active }, opts);
}

export function deleteMasterEntry(source, id, opts) {
  return superAdminApi.delete(`${BASE}/masters/${enc(source)}/${enc(id)}`, opts);
}

// ---------- Site Content (PL25) ----------
export function listSiteContent(params, opts) {
  return superAdminApi.get(`${BASE}/site-content${query(params)}`, opts);
}

export function upsertSiteContent(body, opts) {
  return superAdminApi.post(`${BASE}/site-content`, body, opts);
}

export function deleteSiteContent(id, opts) {
  return superAdminApi.delete(`${BASE}/site-content/${enc(id)}`, opts);
}

// ---------- Governance: Switches, Fees, Tax, 2nd-Person Limits (PL23) ----------
export function getGovernanceConfig(opts) {
  return superAdminApi.get(`${BASE}/governance`, opts);
}

export function savePlatformSwitches(body, opts) {
  return superAdminApi.put(`${BASE}/governance/switches`, body, opts);
}

export function createPlatformFeeRule(body, opts) {
  return superAdminApi.post(`${BASE}/governance/fees`, body, opts);
}

export function deletePlatformFeeRule(id, opts) {
  return superAdminApi.delete(`${BASE}/governance/fees/${enc(id)}`, opts);
}

export function savePlatformTaxConfig(body, opts) {
  return superAdminApi.put(`${BASE}/governance/tax`, body, opts);
}

export function savePlatformApprovalLimits(body, opts) {
  return superAdminApi.put(`${BASE}/governance/limits`, body, opts);
}
