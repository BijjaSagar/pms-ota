// Relationship Manager console data (/api/v1/rm/*, RM01-RM09). Uses the RM session only (lib/api/rmAuth.js),
// never the Super Admin one. The server returns only the partners assigned to the signed-in manager.
import { rmApi } from './rmAuth.js';
import { makeApprovalsApi } from './approvalsApi.js';
import { makeTestDeleteApi } from './testDelete.js';

const enc = encodeURIComponent;
const query = (params = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') q.set(key, String(value).trim());
  });
  const s = q.toString();
  return s ? `?${s}` : '';
};

// RM01-RM04
export const getPortfolio = (opts) => rmApi.get('/rm/portfolio', opts);
export const listMyPartners = (params, opts) => rmApi.get(`/rm/partners${query(params)}`, opts);
export const getMyPartner = (id, opts) => rmApi.get(`/rm/partners/${enc(id)}`, opts);
export const getRmProperty = (id, opts) => rmApi.get(`/rm/properties/${enc(id)}`, opts);
export const getRmCalendar = (id, params, opts) => rmApi.get(`/rm/properties/${enc(id)}/calendar${query(params)}`, opts);
export const askEditPermission = (propertyId, body) => rmApi.post(`/rm/properties/${enc(propertyId)}/permissions`, body);
export const cancelEditPermission = (id) => rmApi.post(`/rm/permissions/${enc(id)}/cancel`);

/** A photo of an assigned property as a Blob (the caller makes and revokes the object URL). */
export async function fetchRmFile(url, opts) {
  const path = String(url).replace(/^.*?\/api\/v1(?=\/rm\/)/, '');
  if (!path.startsWith('/rm/')) throw new Error('Not an RM file');
  const res = await rmApi.raw(path, { timeoutMs: 60_000, ...opts });
  if (res && typeof res.blob === 'function') return res.blob();
  throw new Error('Unexpected file response');
}

// RM06
export const listAlerts = (params, opts) => rmApi.get(`/rm/alerts${query(params)}`, opts);
export const markAlertDone = (id, note) => rmApi.post(`/rm/alerts/${enc(id)}/done`, { note });
export const reopenAlert = (id) => rmApi.post(`/rm/alerts/${enc(id)}/reopen`);

// RM07 / RM08
export const getChoices = (opts) => rmApi.get('/rm/choices', opts);
export const listTasks = (params, opts) => rmApi.get(`/rm/tasks${query(params)}`, opts);
export const createTask = (body) => rmApi.post('/rm/tasks', body);
export const withdrawTask = (id) => rmApi.post(`/rm/tasks/${enc(id)}/withdraw`);
export const listNotes = (params, opts) => rmApi.get(`/rm/notes${query(params)}`, opts);
export const createNote = (body) => rmApi.post('/rm/notes', body);
export const reminderDone = (id) => rmApi.post(`/rm/notes/${enc(id)}/reminder-done`);

// RM05
export const getPropertyTypes = (opts) => rmApi.get('/rm/onboarding/property-types', opts);
export const listOnboarding = (opts) => rmApi.get('/rm/onboarding', opts);
export const registerPartner = (body) => rmApi.post('/rm/onboarding', body);
export const resendInvite = (id) => rmApi.post(`/rm/onboarding/${enc(id)}/resend`);
export const cancelInvite = (id) => rmApi.post(`/rm/onboarding/${enc(id)}/cancel`);

// RM09
export const listReportKinds = (opts) => rmApi.get('/rm/reports', opts);
/** The own target of the current month (set by the Super Admin) against what was reached so far. */
export const getMyTarget = (opts) => rmApi.get('/rm/targets/current', opts);
export const previewReport = (kind, params, opts) => rmApi.get(`/rm/reports/${enc(kind)}${query({ ...params, format: 'json' })}`, opts);
export async function downloadReport(kind, params) {
  const res = await rmApi.raw(`/rm/reports/${enc(kind)}${query({ ...params, format: 'csv' })}`, { timeoutMs: 120_000 });
  if (!res || typeof res.blob !== 'function') throw new Error('Unexpected file response');
  const blob = await res.blob();
  const disposition = res.headers?.get?.('Content-Disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `triponx-${kind}.csv`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

// ---------- display helpers shared by the RM pages ----------

export const inr = (n) => (n === null || n === undefined ? '—' : `₹${Math.round(Number(n)).toLocaleString('en-IN')}`);
export const num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-IN'));
export function day(iso, withYear = true) {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}
export function dateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
/** "+12%" / "-5%" / "new" against the period before. */
export function change(now, before) {
  if (!before) return now ? 'new' : null;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct > 0 ? '+' : ''}${pct}%`;
}
/** Today in India as YYYY-MM-DD (the server's hotel day). */
export function todayIst(offsetDays = 0) {
  const d = new Date(Date.now() + 5.5 * 3600_000 + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export const PROPERTY_STATUS = {
  DRAFT: 'Draft',
  UNDER_REVIEW: 'Under review',
  CHANGES_REQUESTED: 'Changes requested',
  LIVE: 'Live',
  REJECTED: 'Rejected',
  SUSPENDED: 'Off sale (TriponX)',
  DEACTIVATED: 'Off sale (partner)',
};
export const TASK_STATE = { OPEN: 'Open', SEEN: 'Seen', LATE: 'Late', DONE: 'Done', WITHDRAWN: 'Withdrawn' };
export const NOTE_KIND = { CALL: 'Call', VISIT: 'Visit', EMAIL: 'E-mail', OTHER: 'Other' };
export const ALERT_STATE = { OPEN: 'Open', IN_WORK: 'In work', DONE: 'Done' };
export const TASK_LINK_LABEL = {
  overview: 'Property overview',
  bookings: 'Bookings',
  rates: 'Rates & inventory',
  'property-information': 'Property information',
  reviews: 'Reviews',
  analytics: 'Analytics',
  payments: 'Payments',
  promotions: 'Margin offers',
  reports: 'Reports',
};
export const SECTION_LABEL = {
  basic: 'Basic info',
  location: 'Location',
  amenities: 'Amenities',
  rooms: 'Rooms & rate plans',
  photos: 'Photos & videos',
  policies: 'Rules & policies',
};

// RM06b/RM06c Partner approvals and Change requests: the Super Admin review screens with the RM session.
export const rmApprovalsApi = makeApprovalsApi({
  session: rmApi,
  approvals: '/rm/approvals',
  changes: '/rm/change-requests',
  filePrefix: '/rm/',
  console: 'rm',
  testDelete: makeTestDeleteApi(rmApi, '/rm/test-delete'),
});

/** Testing only: Delete buttons of the RM console (own items only, see testDelete.js). */
export const rmTestDeleteApi = makeTestDeleteApi(rmApi, '/rm/test-delete');
