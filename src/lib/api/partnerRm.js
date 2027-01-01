// Partner Hub side of the Relationship Manager console: the manager's tasks (RM07) and permission
// requests (RM03) shown in the Action Center. GET marks the tasks shown as "seen" for the manager.
import { partnerApi } from '../context/AuthProvider.jsx';

const enc = encodeURIComponent;

export const getManagerItems = (propertyId, opts) =>
  partnerApi.get(`/partner/rm${propertyId ? `?propertyId=${enc(propertyId)}` : ''}`, opts);
export const markManagerTaskDone = (taskId) => partnerApi.post(`/partner/rm/tasks/${enc(taskId)}/done`);
export const decidePermission = (permissionId, allow) =>
  partnerApi.post(`/partner/rm/permissions/${enc(permissionId)}/decision`, { allow });
export const revokePermission = (permissionId) => partnerApi.post(`/partner/rm/permissions/${enc(permissionId)}/revoke`);
