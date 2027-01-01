// RM04 "Button Edit" (/api/v1/rm/properties/:id/edit/*): the manager edits the sections of an assigned property the
// partner allowed (Action Center permission), until the permission ends. Same bodies and rules as the Partner Hub
// wizard steps; the server answers 403 for a section without a valid permission and logs every change under the
// manager's name. Every save answers with the property as saved (no legal data, RM photo links).
import { rmApi } from './rmAuth.js';

const enc = encodeURIComponent;
const base = (id) => `/rm/properties/${enc(id)}/edit`;

function formWith(file, fields = {}) {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v)); // fields go before the file
  form.append('file', file);
  return form;
}

/** { property: { id, name, status, editable }, access: { basic: { permissionId, validUntil } ... }, detail, masters, edits, serverTime } */
export const getRmEdit = (id, opts) => rmApi.get(base(id), opts);
export const rmSaveBasic = (id, body) => rmApi.put(`${base(id)}/basic`, body);
export const rmSaveLocation = (id, body) => rmApi.put(`${base(id)}/location`, body);
export const rmSaveAmenities = (id, amenities) => rmApi.put(`${base(id)}/amenities`, { amenities });
export const rmSavePolicies = (id, body) => rmApi.put(`${base(id)}/policies`, body);
export const rmSaveRoom = (id, roomId, body) => (roomId
  ? rmApi.put(`${base(id)}/rooms/${enc(roomId)}`, body)
  : rmApi.post(`${base(id)}/rooms`, body));
export const rmRemoveRoom = (id, roomId) => rmApi.del(`${base(id)}/rooms/${enc(roomId)}`);
export const rmUploadImage = (id, file, use = 'gallery') => rmApi.post(`${base(id)}/images`, undefined, { form: formWith(file, { use }), timeoutMs: 120_000 });
export const rmUploadVideo = (id, file) => rmApi.post(`${base(id)}/videos`, undefined, { form: formWith(file), timeoutMs: 600_000 });
export const rmSetCover = (id, mediaId) => rmApi.put(`${base(id)}/cover`, { mediaId });
export const rmTagMedia = (id, mediaId, tag) => rmApi.patch(`${base(id)}/media/${enc(mediaId)}`, { tag });
export const rmReorderMedia = (id, ids) => rmApi.put(`${base(id)}/media-order`, { ids });
export const rmRemoveMedia = (id, mediaId) => rmApi.del(`${base(id)}/media/${enc(mediaId)}`);

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
