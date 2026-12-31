// PL08 Second-person approvals + PL17 Commission (proposals wait for a second person).
import { superAdminApi } from './superAdminAuth.js';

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

/** { items, page, pageSize, total, counts: { pending, decided, approved, refused } } — tab: PENDING | DECIDED | ALL */
export function listApprovals(params, opts) {
  return superAdminApi.get(`/super-admin/approvals${query(params)}`, opts);
}

/** decision: 'APPROVE' | 'REFUSE'; note needed (10-500 characters) to refuse. */
export function decideApproval(id, body, opts) {
  return superAdminApi.post(`/super-admin/approvals/${enc(id)}/decision`, body, opts);
}

/** { defaultRatePercent, items: [{ propertyId, property, partner, nowPercent, next }] } */
export function listCommission(params, opts) {
  return superAdminApi.get(`/super-admin/commission${query(params)}`, opts);
}

/** body: { propertyIds, ratePercent, startsOn (YYYY-MM-DD), reason } */
export function proposeCommission(body, opts) {
  return superAdminApi.post('/super-admin/commission/proposals', body, opts);
}
