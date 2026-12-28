// "Changes needed" flags sent by the TriponX review team (Super Admin) with a partner property.
// The API adds `review` to the property detail and the summaries while the property is CHANGES_REQUESTED or REJECTED:
//   review: { status, round, decision: 'REQUEST_CHANGES' | 'REJECT', message, decidedAt,
//             flags: [{ fieldKey, step, label, note }] } | null
// fieldKey = `<step>.<formKey>` (the wizard form key). Rooms: `rooms.<roomTypeId>.<formKey>` (or `rooms.<roomTypeId>`),
// photos: `photos.cover` / `photos.<mediaId>`, amenities: `amenities.<categoryCode>`, documents: `legal.documents.<TYPE>`.

export const REVIEW_STEPS = ['basic', 'location', 'amenities', 'rooms', 'photos', 'policies', 'legal'];
const REVIEW_STATUSES = new Set(['CHANGES_REQUESTED', 'REJECTED']);

// Other spellings of a key -> the key the wizard looks up (one field on screen shows several API values).
const ALIASES = {
  'basic.hotelChainChoice': 'basic.hotelChain',
  'basic.hotelChainOther': 'basic.hotelChain',
  'basic.starRating': 'basic.rating',
  'basic.whatsappSameAsMobile': 'basic.whatsappMobile',
  'location.latitude': 'location.pin',
  'location.longitude': 'location.pin',
};
const canonical = (key) => ALIASES[key] ?? key;

const stepOfKey = (key) => String(key ?? '').split('.')[0];

/** The property's review when it should be shown (Changes needed / Rejected), else null. */
export function reviewOf(property) {
  const review = property?.review;
  if (!review || !REVIEW_STATUSES.has(property.status)) return null;
  return review;
}

/** Clean list of flags: [{ fieldKey, step, label, note }] (only for a REQUEST_CHANGES decision). */
export function reviewFlags(review) {
  if (!review || review.decision === 'REJECT' || !Array.isArray(review.flags)) return [];
  return review.flags
    .filter((flag) => flag && typeof flag.fieldKey === 'string' && flag.fieldKey)
    .map((flag) => {
      const fieldKey = canonical(flag.fieldKey.trim());
      const step = REVIEW_STEPS.includes(flag.step) ? flag.step : stepOfKey(fieldKey);
      return { fieldKey, step: REVIEW_STEPS.includes(step) ? step : 'other', label: flag.label || fieldKey, note: flag.note || '' };
    });
}

/** { basic: [flag], location: [...], …, other: [...] } — every step key is present. */
export function flagsByStep(review) {
  const groups = Object.fromEntries([...REVIEW_STEPS, 'other'].map((step) => [step, []]));
  reviewFlags(review).forEach((flag) => groups[flag.step].push(flag));
  return groups;
}

/** The flag of one field (`basic.propertyName`, `rooms.<id>.roomName`, `photos.cover`…) or null. */
export function flagFor(review, fieldKey) {
  const key = canonical(fieldKey);
  return reviewFlags(review).find((flag) => flag.fieldKey === key) ?? null;
}

/** Flags whose key starts with `prefix.` (e.g. every flag of one room: `rooms.<id>`), the bare prefix included. */
export function flagsUnder(review, prefix) {
  return reviewFlags(review).filter((flag) => flag.fieldKey === prefix || flag.fieldKey.startsWith(`${prefix}.`));
}

/** Lookup bound to one step: `const flag = stepFlagger(review, 'basic'); flag('propertyName')`. */
export function stepFlagger(review, prefix) {
  const flags = new Map(reviewFlags(review).map((flag) => [flag.fieldKey, flag]));
  return (formKey) => flags.get(canonical(`${prefix}.${formKey}`)) ?? null;
}

/** CSS class for a flagged element ('' when not flagged). */
export const flagClass = (flag) => (flag ? 'has-flag' : '');
