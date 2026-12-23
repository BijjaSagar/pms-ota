// Super Admin Monitoring & Audit API (/api/v1/admin/monitoring/*).
import { API_BASE, ApiError } from './client.js';
import { adminApi, ensureAdminAccessToken } from './adminClient.js';

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'ALL') {
      qs.set(key, String(value));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const getMonitoringOverview = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/overview${buildQuery(params)}`, opts);

export const listActivityLogs = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/activities${buildQuery(params)}`, opts);

export const getActivityTimeline = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/timeline${buildQuery(params)}`, opts);

export const listLoginHistory = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/logins${buildQuery(params)}`, opts);

export const listMonitoringSessions = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/sessions${buildQuery(params)}`, opts);

/**
 * Revokes an active User, Partner, or Admin session immediately.
 * Supports either:
 *   revokeMonitoringSession(sessionId, { actorType, reason }, opts)
 *   revokeMonitoringSession(actorType, sessionId, { reason }, opts)
 */
export const revokeMonitoringSession = (first, second = {}, third, fourth) => {
  const isActorFirst =
    typeof first === 'string' && ['USER', 'PARTNER', 'ADMIN'].includes(first.toUpperCase());
  const actorType = isActorFirst
    ? first.toUpperCase()
    : String(second?.actorType || 'USER').toUpperCase();
  const sessionId = isActorFirst ? second : first;
  const rawBody = isActorFirst ? third : second;
  const opts = isActorFirst ? fourth : third;
  const payload = rawBody?.reason ? { reason: String(rawBody.reason).slice(0, 250) } : {};

  return adminApi.post(
    `/admin/monitoring/sessions/${encodeURIComponent(actorType)}/${encodeURIComponent(sessionId)}/revoke`,
    payload,
    opts,
  );
};

export const getPageVisitAnalytics = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/page-visits${buildQuery(params)}`, opts);

export const listSecurityAuditLogs = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/security-logs${buildQuery(params)}`, opts);

export const getIpDeviceHistory = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/ip-devices${buildQuery(params)}`, opts);

export const listSuspiciousAlerts = (params = {}, opts) =>
  adminApi.get(`/admin/monitoring/alerts${buildQuery(params)}`, opts);

export const updateSuspiciousAlert = (alertId, payload = {}, opts) =>
  adminApi.patch(`/admin/monitoring/alerts/${encodeURIComponent(alertId)}`, payload, opts);

function parseFilename(disposition, fallbackName) {
  if (!disposition) return fallbackName;
  const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      return utf8Match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  const plainMatch = /filename="?([^";\n]+)"?/i.exec(disposition);
  if (plainMatch?.[1]) return plainMatch[1].trim();
  return fallbackName;
}

/**
 * Downloads a CSV or Excel (.xls) monitoring report directly from the backend
 * using the isolated Super Admin Bearer token + credentials cookie, respecting
 * the server's Content-Disposition filename.
 */
export async function downloadMonitoringReport(reportType, format = 'csv', params = {}) {
  const normalizedFormat = format === 'xls' || format === 'excel' ? 'xls' : 'csv';
  const query = buildQuery({ ...params, format: normalizedFormat });
  const url = `${API_BASE}/admin/monitoring/reports/${encodeURIComponent(reportType)}/export${query}`;

  const fetchWithToken = async (token) => {
    const headers = {
      Accept: normalizedFormat === 'xls'
        ? 'application/vnd.ms-excel, text/csv, */*'
        : 'text/csv, application/vnd.ms-excel, */*',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, {
      method: 'GET',
      headers,
      credentials: 'include',
    });
  };

  let token = await ensureAdminAccessToken();
  let response;
  try {
    response = await fetchWithToken(token);
  } catch {
    throw new ApiError(0);
  }

  if (response.status === 401) {
    const refreshed = await adminApi.refresh();
    token = refreshed?.accessToken ?? null;
    try {
      response = await fetchWithToken(token);
    } catch {
      throw new ApiError(0);
    }
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const errBody = contentType.includes('application/json')
      ? await response.json().catch(() => ({}))
      : {};
    throw new ApiError(response.status, errBody);
  }

  const blob = await response.blob();
  const stamp = new Date().toISOString().slice(0, 10);
  const ext = normalizedFormat === 'xls' ? 'xls' : 'csv';
  const fallback = `triponx-${reportType}-${stamp}.${ext}`;
  const filename = parseFilename(response.headers.get('content-disposition'), fallback);

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  return { filename, size: blob.size };
}

/** Old → new change history of one business record (newest first). */
export const getRecordHistory = (recordType, recordId, params = {}, opts) =>
  adminApi.get(
    `/admin/monitoring/records/${encodeURIComponent(recordType)}/${encodeURIComponent(recordId)}/history${buildQuery(params)}`,
    opts,
  );

/** Engagement summaries keyed by sessionId (max 100 ids per call). */
export const getSessionSummaries = (sessionIds = [], opts) => {
  const ids = [...new Set(sessionIds.filter(Boolean))].slice(0, 100);
  if (!ids.length) return Promise.resolve({});
  return adminApi.get(
    `/admin/monitoring/sessions/summary${buildQuery({ sessionIds: ids.join(',') })}`,
    opts,
  );
};

export const getSessionSummary = (sessionId, opts) =>
  adminApi.get(`/admin/monitoring/sessions/${encodeURIComponent(sessionId)}/summary`, opts);

/** Audit pipeline health: { status: 'ok'|'degraded', outbox: { queued, dead } }. */
export const getMonitoringHealth = (opts) => adminApi.get('/admin/monitoring/health', opts);
