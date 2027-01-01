// Partner Approvals + Change Requests API factory, shared by two consoles:
// - Super Admin: /super-admin/property-approvals, /super-admin/change-requests (superAdminApprovals.js);
// - Relationship Manager: /rm/approvals, /rm/change-requests (rmConsole.js), same screens, own hotels only.
import { API_BASE } from './client.js';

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

/**
 * One approvals API bound to a session. `approvals` / `changes`: route bases; `filePrefix`: the path private
 * files start with (so public CDN urls are loaded by the browser as they are).
 */
export function makeApprovalsApi({ session, approvals, changes, filePrefix, console: consoleName, testDelete = null }) {
  const toFilePath = (url) => {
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
    return path.startsWith(filePrefix) ? path : null;
  };
  return {
    console: consoleName,
    /** Testing only: Delete buttons (null: none). */
    testDelete,
    /** Queue. params: { tab, type, q, sort, page, pageSize, rm } */
    list(params, opts) {
      const q = typeof params?.q === 'string' ? params.q.trim().slice(0, 100) : undefined;
      return session.get(`${approvals}${query({ ...params, q })}`, opts);
    },
    get: (propertyId, opts) => session.get(`${approvals}/${id(propertyId)}`, opts),
    /** fields: { [fieldKey]: { state: 'OK'|'FLAGGED'|null, note? } } */
    saveMarks: (propertyId, { round, fields }, opts) => session.put(`${approvals}/${id(propertyId)}/review`, { round, fields }, opts),
    assign: (propertyId, adminId, opts) => session.post(`${approvals}/${id(propertyId)}/assign`, { adminId: adminId || null }, opts),
    /** action: 'approve' | 'request-changes' | 'reject' */
    decide(propertyId, { round, action, messageToPartner, internalNote }, opts) {
      const body = { round, action };
      if (messageToPartner && messageToPartner.trim()) body.messageToPartner = messageToPartner.trim();
      if (internalNote && internalNote.trim()) body.internalNote = internalNote.trim();
      return session.post(`${approvals}/${id(propertyId)}/decision`, body, opts);
    },
    /** field: 'pan' | 'hotelPan' | 'gstin' | 'account' (audited, rate limited) */
    reveal: (propertyId, field, opts) => session.post(`${approvals}/${id(propertyId)}/reveal`, { field }, opts),
    reportSuspicious: (propertyId, note, opts) => session.post(`${approvals}/${id(propertyId)}/suspicious`, { note: String(note ?? '').trim() }, opts),
    clearSuspicious: (propertyId, opts) => session.post(`${approvals}/${id(propertyId)}/suspicious/clear`, undefined, opts),
    mediaPath: (propertyId, mediaId) => `${approvals}/${id(propertyId)}/media/${id(mediaId)}`,
    documentPath: (propertyId, type) => `${approvals}/${id(propertyId)}/documents/${id(type)}`,
    toFilePath,
    /** A private file fetched with the Bearer token, as a Blob (caller makes / revokes the object URL). */
    async fetchFile(path, opts) {
      const res = await session.raw(path, { timeoutMs: 60_000, ...opts });
      if (res && typeof res.blob === 'function') return res.blob();
      throw new Error('Unexpected file response');
    },
    /** params { status, section, q, page, pageSize } */
    listChangeRequests(params, opts) {
      const q = typeof params?.q === 'string' ? params.q.trim().slice(0, 100) : undefined;
      return session.get(`${changes}${query({ ...params, q })}`, opts);
    },
    getChangeRequest: (requestId, opts) => session.get(`${changes}/${id(requestId)}`, opts),
    getRequestedChange(propertyId, opts, round = null) {
      const suffix = round ? `?round=${encodeURIComponent(round)}` : '';
      return session.get(`${changes}/properties/${id(propertyId)}${suffix}`, opts);
    },
    decideRequestedChange(propertyId, { action, round, note, flagged, accepted }, opts) {
      const body = { action, round };
      if (note && note.trim()) body.note = note.trim();
      if (Array.isArray(flagged)) body.flagged = flagged;
      if (Array.isArray(accepted)) body.accepted = accepted;
      return session.post(`${changes}/properties/${id(propertyId)}/decision`, body, opts);
    },
    /** action 'approve' | 'reject'; note required (10-1000) for reject. */
    decideChangeRequest(requestId, { action, note }, opts) {
      const body = { action };
      if (note && note.trim()) body.note = note.trim();
      return session.post(`${changes}/${id(requestId)}/decision`, body, opts);
    },
  };
}
