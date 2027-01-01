// Relationship Manager console: bell (PL03) and the RM view of the activity logs (PL37).
// RM session only; the server answers only for the signed-in manager's own partners and hotels.
import { rmApi } from './rmAuth.js';

const query = (params = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== false && String(value).trim() !== '') q.set(key, String(value).trim());
  });
  const s = q.toString();
  return s ? `?${s}` : '';
};

// PL03 bell: messages of the last 30 days, unread counted.
export const getBell = (opts) => rmApi.get('/rm/bell', opts);
/** Marks the messages up to `upTo` (time of the newest message shown) as read; answers the fresh feed. */
export const markBellSeen = (upTo) => rmApi.post('/rm/bell/seen', upTo ? { upTo } : {});

// PL37 activity logs (read only).
export const listRmActivity = (params, opts) => rmApi.get(`/rm/activity${query(params)}`, opts);
export const getRmActivityChoices = (opts) => rmApi.get('/rm/activity/choices', opts);
