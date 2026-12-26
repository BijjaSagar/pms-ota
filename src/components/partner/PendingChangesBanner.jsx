import { useState } from 'react';
import { Clock3, Info, Undo2, XCircle } from 'lucide-react';
import '../../styles/partner-pending-changes.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

/** The core fields of each section, as the API names them (proposed / previous keys). */
export const CHANGE_FIELD_LABELS = {
  name: 'Property name',
  typeCode: 'Property type',
  starRating: 'Star rating',
  buildingName: 'Building / apartment',
  streetAddress: 'Street address',
  landmark: 'Landmark',
  area: 'Area',
  pincode: 'Pincode',
  city: 'City',
  state: 'State',
  country: 'Country',
  latitude: 'Latitude',
  longitude: 'Longitude',
};

/** "hotel name", "star rating", "address": for "Your change to the … was not approved". */
const CHANGE_FIELD_NOUNS = {
  name: 'hotel name', typeCode: 'property type', starRating: 'star rating',
  buildingName: 'address', streetAddress: 'address', landmark: 'address', area: 'address', pincode: 'address', city: 'address', state: 'address', country: 'address',
  latitude: 'map location', longitude: 'map location',
};

const SECTION_TITLES = { BASIC_DETAILS: 'name, type and star rating', LOCATION: 'address and map location' };

const dateText = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const listText = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** "hotel name and star rating" for the fields of one request. */
export const changedNouns = (values) => listText([...new Set(Object.keys(values ?? {}).map((field) => CHANGE_FIELD_NOUNS[field] ?? field))]);

/**
 * The latest REJECTED request of a section, unless a later one of the same section went live (APPROVED).
 * `requests` is GET .../change-requests (latest first).
 */
export function lastRejection(requests, section) {
  for (const request of requests ?? []) {
    if (request.section !== section) continue;
    if (request.status === 'APPROVED') return null;
    if (request.status === 'REJECTED') return request;
  }
  return null;
}

/**
 * "Changes under review" for the core details of a listed property: one card per pending request
 * (previous → proposed, sent date, Withdraw with an in-page confirmation), and the reason of the
 * latest rejection of each section shown.
 */
export function PendingChangesBanner({ sections, pendingChanges, requests, formatValue, onWithdraw }) {
  const [confirming, setConfirming] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const show = (field, value) => {
    const formatted = formatValue ? formatValue(field, value) : value;
    return formatted === null || formatted === undefined || formatted === '' ? '—' : String(formatted);
  };

  const pending = (pendingChanges ?? []).filter((change) => sections.includes(change.section));
  const rejections = sections
    .filter((section) => !pending.some((change) => change.section === section))
    .map((section) => lastRejection(requests, section))
    .filter(Boolean);
  if (!pending.length && !rejections.length) return null;

  const withdraw = async (change) => {
    setBusy(change.id);
    setError('');
    try {
      await onWithdraw(change);
      setConfirming('');
    } catch (problem) {
      setError(toUserMessage(problem, { fallback: 'Could not withdraw the change. Please try again.' }));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="ppc-stack">
      {pending.map((change) => (
        <section className="ppc-banner" key={change.id} aria-live="polite">
          <header className="ppc-head">
            <Clock3 size={18} aria-hidden="true" />
            <div>
              <h3>Changes under review — guests still see the approved details</h3>
              <p>
                Your new {SECTION_TITLES[change.section] ?? 'details'} {change.createdAt ? `were sent on ${dateText(change.createdAt)} and ` : ''}
                will go live once the TriponX team approves them.
              </p>
            </div>
          </header>
          <dl className="ppc-diff">
            {Object.keys(change.proposed ?? {}).map((field) => (
              <div key={field}>
                <dt>{CHANGE_FIELD_LABELS[field] ?? field}</dt>
                <dd>
                  <span className="ppc-old">{show(field, change.previous?.[field])}</span>
                  <span className="ppc-arrow" aria-label="changes to">→</span>
                  <strong className="ppc-new">{show(field, change.proposed[field])}</strong>
                </dd>
              </div>
            ))}
          </dl>
          {confirming === change.id ? (
            <div className="ppc-confirm" role="group" aria-label="Confirm withdrawal">
              <span>Withdraw this change? The listing keeps its approved details.</span>
              <div className="ppc-actions">
                <button type="button" className="ppc-btn is-danger" disabled={busy === change.id} onClick={() => withdraw(change)}>
                  {busy === change.id ? 'Withdrawing…' : 'Yes, withdraw'}
                </button>
                <button type="button" className="ppc-btn is-light" disabled={busy === change.id} onClick={() => setConfirming('')}>Keep it</button>
              </div>
            </div>
          ) : (
            <div className="ppc-actions">
              <button type="button" className="ppc-btn is-light" onClick={() => { setError(''); setConfirming(change.id); }}>
                <Undo2 size={14} aria-hidden="true" />Withdraw
              </button>
            </div>
          )}
        </section>
      ))}
      {rejections.map((request) => (
        <div className="ppc-rejected" role="status" key={request.id}>
          <XCircle size={16} aria-hidden="true" />
          <span>
            Your change to the {changedNouns(request.proposed) || 'listing details'} was not approved
            {request.reviewNote ? <>: <q>{request.reviewNote}</q></> : '.'}
          </span>
        </div>
      ))}
      {error ? <div className="ppc-error" role="alert"><Info size={16} aria-hidden="true" />{error}</div> : null}
    </div>
  );
}
