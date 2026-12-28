// Super Admin: Partner Approvals + Change Requests (/api/v1/super-admin/property-approvals, /change-requests).
// Every call goes through superAdminApi (superAdminAuth.js): in-memory Bearer token, refreshed through the
// HttpOnly refresh cookie before it runs out and once more after a 401. Nothing is stored in the browser.
import { API_BASE } from './client.js';
import { superAdminApi } from './superAdminAuth.js';

const APPROVALS = '/super-admin/property-approvals';
const CHANGES = '/super-admin/change-requests';

function query(params) {
  const qs = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    qs.set(key, String(value));
  });
  const text = qs.toString();
  return text ? `?${text}` : '';
}

const id = (value) => encodeURIComponent(String(value ?? ''));

// ---------- Partner Approvals ----------

/** Route 1: queue. params: { tab, type, q, sort, page, pageSize } */
export function listPropertyApprovals(params, opts) {
  const q = typeof params?.q === 'string' ? params.q.trim().slice(0, 100) : undefined;
  return superAdminApi.get(`${APPROVALS}${query({ ...params, q })}`, opts);
}

/** Route 2: full review detail of one property. */
export function getPropertyApproval(propertyId, opts) {
  return superAdminApi.get(`${APPROVALS}/${id(propertyId)}`, opts);
}

/** Route 3: partial upsert of marks. fields: { [fieldKey]: { state: 'OK'|'FLAGGED'|null, note? } } */
export function savePropertyReviewMarks(propertyId, { round, fields }, opts) {
  return superAdminApi.put(`${APPROVALS}/${id(propertyId)}/review`, { round, fields }, opts);
}

/** Route 4: assign the review to a SUPER_ADMIN (null = unassign). */
export function assignPropertyReview(propertyId, adminId, opts) {
  return superAdminApi.post(`${APPROVALS}/${id(propertyId)}/assign`, { adminId: adminId || null }, opts);
}

/** Route 5: decision. action: 'approve' | 'request-changes' | 'reject' */
export function decidePropertyApproval(propertyId, { round, action, messageToPartner, internalNote }, opts) {
  const body = { round, action };
  if (messageToPartner && messageToPartner.trim()) body.messageToPartner = messageToPartner.trim();
  if (internalNote && internalNote.trim()) body.internalNote = internalNote.trim();
  return superAdminApi.post(`${APPROVALS}/${id(propertyId)}/decision`, body, opts);
}

/** Route 7: reveal one masked value (audited, rate limited). field: 'pan' | 'hotelPan' | 'gstin' | 'account' */
export function revealPropertyField(propertyId, field, opts) {
  return superAdminApi.post(`${APPROVALS}/${id(propertyId)}/reveal`, { field }, opts);
}

/** Route 6 paths (relative to the API root). */
export const approvalMediaPath = (propertyId, mediaId) => `${APPROVALS}/${id(propertyId)}/media/${id(mediaId)}`;
export const approvalDocumentPath = (propertyId, type) => `${APPROVALS}/${id(propertyId)}/documents/${id(type)}`;

/**
 * Turns a url from the API into a path for superAdminApi, or null when it is a public URL
 * (e.g. a CDN photo) that the browser can load as-is.
 */
export function toAdminFilePath(url) {
  if (typeof url !== 'string' || !url) return null;
  let path = url;
  try {
    const parsed = new URL(url, window.location.origin);
    path = `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
  const base = API_BASE.startsWith('http') ? new URL(API_BASE).pathname.replace(/\/+$/, '') : API_BASE;
  if (base && path.startsWith(`${base}/`)) path = path.slice(base.length);
  return path.startsWith('/super-admin/') ? path : null;
}

/** Route 6: private file fetched with the Bearer token. Returns a Blob (caller makes / revokes the object URL). */
export async function fetchAdminFile(path, opts) {
  const res = await superAdminApi.raw(path, { timeoutMs: 60_000, ...opts });
  if (res && typeof res.blob === 'function') return res.blob();
  throw new Error('Unexpected file response');
}

// ---------- Change Requests ----------

/** Route 8: params { status, section, q, page, pageSize } */
export function listChangeRequests(params, opts) {
  const q = typeof params?.q === 'string' ? params.q.trim().slice(0, 100) : undefined;
  return superAdminApi.get(`${CHANGES}${query({ ...params, q })}`, opts);
}

/** Route 9 */
export function getChangeRequest(requestId, opts) {
  return superAdminApi.get(`${CHANGES}/${id(requestId)}`, opts);
}

/** A property sent back for changes ("Changes requested" tab): flagged fields, value when flagged -> now. */
export function getRequestedChange(propertyId, opts, round = null) {
  const suffix = round ? `?round=${encodeURIComponent(round)}` : ''; // a decided round (history view)
  return superAdminApi.get(`${CHANGES}/properties/${id(propertyId)}${suffix}`, opts);
}

/**
 * Decide a "Changes requested" property. approve: the property goes live (`accepted` = flagged keys accepted
 * although unchanged). reject: back to the partner with `note` (10-2000) and the keys still `flagged`.
 */
export function decideRequestedChange(propertyId, { action, round, note, flagged, accepted }, opts) {
  const body = { action, round };
  if (note && note.trim()) body.note = note.trim();
  if (Array.isArray(flagged)) body.flagged = flagged;
  if (Array.isArray(accepted)) body.accepted = accepted;
  return superAdminApi.post(`${CHANGES}/properties/${id(propertyId)}/decision`, body, opts);
}

/** Route 10: action 'approve' | 'reject'; note required (10–1000) for reject. */
export function decideChangeRequest(requestId, { action, note }, opts) {
  const body = { action };
  if (note && note.trim()) body.note = note.trim();
  return superAdminApi.post(`${CHANGES}/${id(requestId)}/decision`, body, opts);
}
