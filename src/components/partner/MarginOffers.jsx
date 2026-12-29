// Partner Hub > More > Margin Offers. Basic deals: a % off the room rate for every night in a stay
// window, funded from the hotel's margin. Saved through lib/api/offers.js; an active offer lowers the
// price guests see and pay straight away (server price + hotel page, same rule: lib/utils/offers.js).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, BadgePercent, Building2, CalendarRange, CheckCircle2, Clock, Pause, Pencil, Play, Plus, RefreshCw, Search, Trash2, X,
} from 'lucide-react';
import { createOffer, deleteOffer, listOffers, setOfferStatus, updateOffer } from '../../lib/api/offers.js';
import { cachedProperties, listProperties } from '../../lib/api/properties.js';
import { fieldMessage } from '../../lib/api/client.js';
import { useAuth } from '../../lib/context/useAuth.js';
import { CURRENT_PROPERTY, PARTNER_PATHS, currentPropertyId } from './paths.js';
import '../../styles/partner.css';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import '../../styles/partner-offers.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const QUICK_PERCENTS = [10, 15, 20, 25];
const STATE_LABELS = { live: 'Live', scheduled: 'Scheduled', paused: 'Paused', ended: 'Ended' };
const propertyLabel = (p) => p?.propertyName || p?.basic?.propertyName || p?.name || 'Untitled property';

const DAY_MS = 24 * 60 * 60 * 1000;
const nightsIn = (from, to) => (from && to && to >= from
  ? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1
  : 0);
const shiftIso = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const prettyDate = (iso) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${iso}T00:00:00Z`));

const emptyForm = (today) => ({
  name: '',
  discountPercent: '15',
  stayFrom: today,
  stayTo: shiftIso(today, 29),
  allRooms: true,
  roomTypeIds: [],
  // Booking window (optional): when guests must book to get the offer.
  limitBooking: false,
  bookFrom: '',
  bookTo: '',
});

function checkForm(form, limits) {
  const errors = {};
  const name = form.name.trim();
  if (name.length < 3) errors.name = 'Give the offer a name (at least 3 characters).';
  else if (name.length > 60) errors.name = 'Keep the name under 60 characters.';
  const pct = Number(form.discountPercent);
  if (!/^\d+$/.test(String(form.discountPercent).trim())) errors.discountPercent = 'Enter a whole number.';
  else if (pct < limits.minPercent || pct > limits.maxPercent) errors.discountPercent = `Choose between ${limits.minPercent}% and ${limits.maxPercent}%.`;
  if (!form.stayFrom) errors.stayFrom = 'Choose the first night.';
  if (!form.stayTo) errors.stayTo = 'Choose the last night.';
  else if (form.stayFrom && form.stayTo < form.stayFrom) errors.stayTo = 'The last night must be on or after the first night.';
  else if (nightsIn(form.stayFrom, form.stayTo) > limits.maxDays) errors.stayTo = `An offer can cover at most ${limits.maxDays} nights.`;
  if (!form.allRooms && form.roomTypeIds.length === 0) errors.roomTypeIds = 'Pick at least one room type, or choose all room types.';
  if (form.limitBooking) {
    if (!form.bookFrom && !form.bookTo) errors.bookTo = 'Choose a booking start or end date, or turn the booking window off.';
    if (form.bookFrom && form.stayTo && form.bookFrom > form.stayTo) errors.bookFrom = 'Bookings must open on or before the last night of the stay.';
    if (form.bookTo) {
      if (form.bookFrom && form.bookTo < form.bookFrom) errors.bookTo = 'The booking end must be on or after the booking start.';
      else if (form.stayTo && form.bookTo > form.stayTo) errors.bookTo = 'Bookings must close on or before the last night of the stay.';
    }
  }
  return errors;
}

function OfferEditor({ data, editing, saving, serverError, onCancel, onSave }) {
  const [form, setForm] = useState(() => (editing
    ? {
      name: editing.name,
      discountPercent: String(editing.discountPercent),
      stayFrom: editing.stayFrom,
      stayTo: editing.stayTo,
      allRooms: editing.allRooms,
      roomTypeIds: editing.roomTypeIds,
      limitBooking: Boolean(editing.bookFrom || editing.bookTo),
      bookFrom: editing.bookFrom ?? '',
      bookTo: editing.bookTo ?? '',
    }
    : emptyForm(data.today)));
  const [showErrors, setShowErrors] = useState(false);
  const firstRef = useRef(null);
  useEffect(() => { firstRef.current?.focus(); }, []);

  const errors = checkForm(form, data.limits);
  const errorFor = (field, label, serverField = field) => (showErrors && errors[field]) || fieldMessage(serverError, serverField, label);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const toggleRoom = (id) => setForm((current) => ({
    ...current,
    roomTypeIds: current.roomTypeIds.includes(id) ? current.roomTypeIds.filter((r) => r !== id) : [...current.roomTypeIds, id],
  }));
  const nights = nightsIn(form.stayFrom, form.stayTo);
  const pct = Number(form.discountPercent) || 0;

  const submit = (event) => {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(errors).length) {
      trackFormSubmit({ formName: 'MARGIN_OFFER', moduleName: 'PARTNER_OFFERS', success: false, errorCount: Object.keys(errors).length, reason: 'VALIDATION' });
      return;
    }
    onSave({
      name: form.name.trim(),
      discountPercent: Number(form.discountPercent),
      stayFrom: form.stayFrom,
      stayTo: form.stayTo,
      roomTypeIds: form.allRooms ? [] : form.roomTypeIds,
      bookFrom: form.limitBooking && form.bookFrom ? form.bookFrom : null,
      bookTo: form.limitBooking && form.bookTo ? form.bookTo : null,
    });
  };

  return (
    <form className="mo-editor" onSubmit={submit} noValidate aria-labelledby="mo-editor-title">
      <div className="mo-editor-head">
        <div>
          <h3 id="mo-editor-title">{editing ? 'Edit offer' : 'New basic deal'}</h3>
          <p>A % off the room rate for every night in the stay window. Funded from your margin.</p>
        </div>
        <button type="button" className="mo-icon-btn" onClick={onCancel} aria-label="Close">
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <fieldset disabled={saving} className="mo-fields">
        <label className="mo-field mo-span-2">
          <span>Offer name <span className="req-mark" aria-hidden="true">*</span></span>
          <input ref={firstRef} type="text" maxLength={60} placeholder="e.g. Winter deal" value={form.name}
            aria-invalid={Boolean(errorFor('name', 'Name'))} onChange={(event) => set('name', event.target.value)} />
          {errorFor('name', 'Name') ? <em className="mo-error" role="alert">{errorFor('name', 'Name')}</em> : null}
        </label>

        <div className="mo-field mo-span-2">
          <span id="mo-pct-label">Discount <span className="req-mark" aria-hidden="true">*</span></span>
          <div className="mo-pct-row">
            <div className="mo-pct-input">
              <input type="number" min={data.limits.minPercent} max={data.limits.maxPercent} step={1} inputMode="numeric"
                aria-labelledby="mo-pct-label" aria-invalid={Boolean(errorFor('discountPercent', 'Discount'))}
                value={form.discountPercent} onChange={(event) => set('discountPercent', event.target.value)} />
              <b aria-hidden="true">% off</b>
            </div>
            <div className="mo-chips" role="group" aria-label="Quick discounts">
              {QUICK_PERCENTS.map((value) => (
                <button type="button" key={value} className={`mo-chip ${pct === value ? 'is-on' : ''}`}
                  aria-pressed={pct === value} onClick={() => set('discountPercent', String(value))}>{value}%</button>
              ))}
            </div>
          </div>
          {errorFor('discountPercent', 'Discount') ? <em className="mo-error" role="alert">{errorFor('discountPercent', 'Discount')}</em> : null}
        </div>

        <label className="mo-field">
          <span>First night <span className="req-mark" aria-hidden="true">*</span></span>
          <input type="date" value={form.stayFrom} min={editing && editing.stayFrom < data.today ? undefined : data.today}
            aria-invalid={Boolean(errorFor('stayFrom', 'First night'))} onChange={(event) => set('stayFrom', event.target.value)} />
          {errorFor('stayFrom', 'First night') ? <em className="mo-error" role="alert">{errorFor('stayFrom', 'First night')}</em> : null}
        </label>
        <label className="mo-field">
          <span>Last night <span className="req-mark" aria-hidden="true">*</span></span>
          <input type="date" value={form.stayTo} min={form.stayFrom || data.today}
            aria-invalid={Boolean(errorFor('stayTo', 'Last night'))} onChange={(event) => set('stayTo', event.target.value)} />
          {errorFor('stayTo', 'Last night') ? <em className="mo-error" role="alert">{errorFor('stayTo', 'Last night')}</em> : null}
        </label>

        <fieldset className="mo-field mo-span-2 mo-booking">
          <legend>Booking window</legend>
          <label className="mo-check">
            <input type="checkbox" checked={form.limitBooking} onChange={(event) => set('limitBooking', event.target.checked)} />
            <span>Only for guests who book between certain dates <small>(e.g. an early-bird sale)</small></span>
          </label>
          {form.limitBooking ? (
            <div className="mo-booking-row">
              <label className="mo-field">
                <span>Book from <small>optional</small></span>
                <input type="date" value={form.bookFrom} min={editing?.bookFrom && editing.bookFrom < data.today ? undefined : data.today}
                  max={form.stayTo || undefined} aria-invalid={Boolean(errorFor('bookFrom', 'Book from'))}
                  onChange={(event) => set('bookFrom', event.target.value)} />
                {errorFor('bookFrom', 'Book from') ? <em className="mo-error" role="alert">{errorFor('bookFrom', 'Book from')}</em> : null}
              </label>
              <label className="mo-field">
                <span>Book by <small>optional</small></span>
                <input type="date" value={form.bookTo} min={form.bookFrom || data.today} max={form.stayTo || undefined}
                  aria-invalid={Boolean(errorFor('bookTo', 'Book by'))} onChange={(event) => set('bookTo', event.target.value)} />
                {errorFor('bookTo', 'Book by') ? <em className="mo-error" role="alert">{errorFor('bookTo', 'Book by')}</em> : null}
              </label>
            </div>
          ) : (
            <p className="mo-hint">Off: guests get the offer whenever they book.</p>
          )}
        </fieldset>

        <fieldset className="mo-field mo-span-2 mo-rooms">
          <legend>Room types</legend>
          <label className="mo-check">
            <input type="checkbox" checked={form.allRooms} onChange={(event) => set('allRooms', event.target.checked)} />
            <span>All room types <small>(also rooms you add later)</small></span>
          </label>
          {!form.allRooms ? (
            <div className="mo-room-grid">
              {data.roomTypes.map((room) => (
                <label key={room.id} className={`mo-room ${form.roomTypeIds.includes(room.id) ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={form.roomTypeIds.includes(room.id)} onChange={() => toggleRoom(room.id)} />
                  <span>{room.name}</span>
                </label>
              ))}
            </div>
          ) : null}
          {errorFor('roomTypeIds', 'Room types') ? <em className="mo-error" role="alert">{errorFor('roomTypeIds', 'Room types')}</em> : null}
        </fieldset>
      </fieldset>

      <div className="mo-preview" aria-live="polite">
        <BadgePercent size={18} aria-hidden="true" />
        <span>
          {pct > 0 && nights > 0
            ? <>Guests save <strong>{pct}%</strong> on the room rate for <strong>{nights} {nights === 1 ? 'night' : 'nights'}</strong>
              {form.stayFrom && form.stayTo ? <> ({prettyDate(form.stayFrom)} – {prettyDate(form.stayTo)})</> : null}. A ₹2,000 room shows as <strong>₹{Math.round(2000 * (1 - pct / 100)).toLocaleString('en-IN')}</strong>.
              {form.limitBooking && (form.bookFrom || form.bookTo) ? <> Only for bookings made {form.bookFrom ? <>from <strong>{prettyDate(form.bookFrom)}</strong></> : null}{form.bookFrom && form.bookTo ? ' ' : null}{form.bookTo ? <>until <strong>{prettyDate(form.bookTo)}</strong></> : null}.</> : null}</>
            : 'Choose a discount and dates to see what guests get.'}
        </span>
      </div>

      {serverError && !Object.keys(serverError.fieldErrors ?? {}).length ? (
        <div className="pi-notice is-error" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{toUserMessage(serverError, { fallback: 'Could not save the offer. Please try again.' })}</span></div>
      ) : null}

      <div className="mo-editor-actions">
        <button type="button" className="btn btn-light btn-sm" data-track-action="CANCEL_OFFER_EDITOR" data-track-module="PARTNER_OFFERS" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-dark btn-sm" disabled={saving}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Create offer'}
        </button>
      </div>
    </form>
  );
}

function OfferCard({ offer, busy, onEdit, onToggle, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const ended = offer.state === 'ended';
  return (
    <article className={`mo-offer is-${offer.state}`}>
      <div className="mo-offer-pct" aria-hidden="true"><strong>{offer.discountPercent}%</strong><span>off</span></div>
      <div className="mo-offer-main">
        <div className="mo-offer-title">
          <h4>{offer.name}</h4>
          <span className={`mo-state is-${offer.state}`}>{STATE_LABELS[offer.state]}</span>
        </div>
        <p className="mo-offer-meta">
          <span><CalendarRange size={14} aria-hidden="true" />{prettyDate(offer.stayFrom)} – {prettyDate(offer.stayTo)} · {offer.nights} {offer.nights === 1 ? 'night' : 'nights'}</span>
          <span><Building2 size={14} aria-hidden="true" />{offer.allRooms ? 'All room types' : offer.rooms.join(', ') || 'No room types'}</span>
          {offer.bookFrom || offer.bookTo ? (
            <span><Clock size={14} aria-hidden="true" />
              {offer.bookFrom && offer.bookTo ? `Book ${prettyDate(offer.bookFrom)} – ${prettyDate(offer.bookTo)}`
                : offer.bookFrom ? `Bookable from ${prettyDate(offer.bookFrom)}` : `Book by ${prettyDate(offer.bookTo)}`}
            </span>
          ) : null}
        </p>
      </div>
      <div className="mo-offer-actions">
        {confirming ? (
          <>
            <span className="mo-confirm-text">Delete this offer?</span>
            <button type="button" className="btn btn-light btn-sm" data-track-action="KEEP_OFFER" data-track-module="PARTNER_OFFERS" data-track-record-type="OFFER" data-track-record-id={offer.id} disabled={busy} onClick={() => setConfirming(false)}>Keep</button>
            <button type="button" className="btn btn-sm mo-danger" disabled={busy} onClick={onDelete}>Delete</button>
          </>
        ) : (
          <>
            {!ended ? (
              <button type="button" className="mo-icon-btn" disabled={busy} onClick={onToggle}
                aria-label={offer.status === 'PAUSED' ? `Resume ${offer.name}` : `Pause ${offer.name}`}
                title={offer.status === 'PAUSED' ? 'Resume' : 'Pause'}>
                {offer.status === 'PAUSED' ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
              </button>
            ) : null}
            {!ended ? (
              <button type="button" className="mo-icon-btn" data-track-action="EDIT_OFFER" data-track-module="PARTNER_OFFERS" data-track-record-type="OFFER" data-track-record-id={offer.id} disabled={busy} onClick={onEdit} aria-label={`Edit ${offer.name}`} title="Edit">
                <Pencil size={15} aria-hidden="true" />
              </button>
            ) : null}
            <button type="button" className="mo-icon-btn" data-track-action="DELETE_OFFER_CLICKED" data-track-module="PARTNER_OFFERS" data-track-record-type="OFFER" data-track-record-id={offer.id} disabled={busy} onClick={() => setConfirming(true)} aria-label={`Delete ${offer.name}`} title="Delete">
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </article>
  );
}

export function MarginOffers() {
  const { user } = useAuth();
  const account = user?.id;
  const [properties, setProperties] = useState(() => cachedProperties(account));
  const [propertiesError, setPropertiesError] = useState('');
  // Only the property open in Partner Hub (as in Rates & Inventory); before one is opened, your first.
  const opened = currentPropertyId();
  const propertyId = properties?.some((p) => p.id === opened) ? opened : (properties?.[0]?.id ?? null);
  const property = properties?.find((p) => p.id === propertyId) ?? null;
  const hasProperty = Boolean(propertyId) && propertyId !== CURRENT_PROPERTY;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [editor, setEditor] = useState(null); // null | { offer?: offer }
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const loadRef = useRef(0);

  useEffect(() => {
    let active = true;
    listProperties(account)
      .then((found) => { if (active) { setProperties(found ?? []); setPropertiesError(''); } })
      .catch((problem) => { if (active) setPropertiesError(toUserMessage(problem, { fallback: 'Could not load your properties.' })); });
    return () => { active = false; };
  }, [account]);

  const load = useCallback(async () => {
    if (!hasProperty) return;
    const id = ++loadRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await listOffers(propertyId);
      if (id === loadRef.current) setData(result);
    } catch (problem) {
      if (id === loadRef.current) setLoadError(toUserMessage(problem, { fallback: 'Could not load your offers.' }));
    } finally {
      if (id === loadRef.current) setLoading(false);
    }
  }, [propertyId, hasProperty]);

  useEffect(() => { setData(null); setEditor(null); setNotice(''); setSearch(''); load(); }, [load]);

  const save = async (body) => {
    setSaving(true);
    setServerError(null);
    try {
      const isEdit = Boolean(editor?.offer);
      if (isEdit) await updateOffer(propertyId, editor.offer.id, body);
      else await createOffer(propertyId, body);
      // The backend writes the OFFER_CREATED / OFFER_UPDATED row (with old → new values),
      // so a successful save adds no extra frontend row. Failures are still tracked below.
      setNotice(editor?.offer ? `“${body.name}” updated. Guest prices use it straight away.` : `“${body.name}” created. Guests see ${body.discountPercent}% off on those nights straight away.`);
      setEditor(null);
      await load();
    } catch (problem) {
      trackFormSubmit({
        formName: editor?.offer ? 'EDIT_MARGIN_OFFER' : 'CREATE_MARGIN_OFFER', moduleName: 'PARTNER_OFFERS', success: false,
        errorCount: Object.keys(problem?.fieldErrors ?? {}).length || 1, reason: `API_${problem?.status ?? 'ERROR'}`,
        recordType: 'OFFER', recordId: editor?.offer?.id,
      });
      setServerError(problem);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (offer) => {
    setBusyId(offer.id);
    setNotice('');
    try {
      await setOfferStatus(propertyId, offer.id, offer.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED');
      setNotice(offer.status === 'PAUSED' ? `“${offer.name}” resumed.` : `“${offer.name}” paused. Guests no longer get it.`);
      await load();
    } catch (problem) {
      setLoadError(toUserMessage(problem, { fallback: 'Could not change the offer.' }));
    } finally {
      setBusyId('');
    }
  };

  const remove = async (offer) => {
    setBusyId(offer.id);
    setNotice('');
    try {
      await deleteOffer(propertyId, offer.id);
      setNotice(`“${offer.name}” deleted. Bookings already made keep their price.`);
      await load();
    } catch (problem) {
      setLoadError(toUserMessage(problem, { fallback: 'Could not delete the offer.' }));
    } finally {
      setBusyId('');
    }
  };

  // Tabs: Active = live + scheduled (guests can get them now or soon); Inactive = paused + ended.
  const [tab, setTab] = useState('active');
  const groups = useMemo(() => {
    const offers = data?.offers ?? [];
    const q = search.trim().toLowerCase();
    const matches = (o) => {
      if (!q) return true;
      const hay = `${o.name} ${o.discountPercent}% ${(o.rooms ?? []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    };
    return {
      active: offers.filter((o) => (o.state === 'live' || o.state === 'scheduled') && matches(o)),
      inactive: offers.filter((o) => (o.state === 'paused' || o.state === 'ended') && matches(o)),
    };
  }, [data, search]);
  const shown = groups[tab];
  const atLimit = (data?.offers?.length ?? 0) >= (data?.limits?.maxOffers ?? 20);

  return (
    <div className="mo-page">
      <header className="mo-head">
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent-dark)' }}>
            Growth &amp; Promotions
          </span>
          <h1 className="mo-title">Margin Offers</h1>
          <p className="mo-sub">
            {property ? <><strong>{propertyLabel(property)}</strong>{property.city ? ` · ${property.city}` : ''}. </> : null}
            Give guests a discount funded from your margin. An active offer lowers the price guests see and pay for those nights, straight away.
          </p>
        </div>
        <button type="button" className="btn btn-dark btn-sm" data-track-action="CREATE_OFFER_CLICKED" data-track-module="PARTNER_OFFERS" disabled={!data || Boolean(editor) || atLimit}
          title={atLimit ? 'Delete an old offer to add a new one' : undefined}
          onClick={() => { setServerError(null); setNotice(''); setEditor({}); }}>
          <Plus size={15} aria-hidden="true" />Create offer
        </button>
      </header>

      <div className="mo-toolbar">
        {data ? (
          <dl className="mo-stats">
            <div><dt>Live now</dt><dd>{data.summary.live}</dd></div>
            <div><dt>Scheduled</dt><dd>{data.summary.scheduled}</dd></div>
            <div><dt>Paused</dt><dd>{data.summary.paused}</dd></div>
            <div><dt>Best live discount</dt><dd>{data.summary.bestLivePercent ? `${data.summary.bestLivePercent}%` : '—'}</dd></div>
          </dl>
        ) : null}
      </div>

      {propertiesError ? <div className="pi-notice is-error" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{propertiesError}</span></div> : null}
      {properties && properties.length === 0 ? (
        <div className="pi-notice is-info" role="status"><AlertCircle size={16} aria-hidden="true" /><span>Add a property first. <Link to={PARTNER_PATHS.properties}>Your properties</Link></span></div>
      ) : null}
      {loadError ? (
        <div className="pi-notice is-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" /><span>{loadError}</span>
          <button type="button" className="btn btn-light btn-sm" onClick={load} style={{ marginLeft: 'auto' }}><RefreshCw size={14} aria-hidden="true" />Retry</button>
        </div>
      ) : null}
      {notice ? <div className="pi-notice is-success" role="status"><CheckCircle2 size={16} aria-hidden="true" /><span>{notice}</span></div> : null}

      {editor && data ? (
        <OfferEditor key={editor.offer?.id ?? 'new'} data={data} editing={editor.offer ?? null} saving={saving}
          serverError={serverError} onCancel={() => { setEditor(null); setServerError(null); }} onSave={save} />
      ) : null}

      {!data && loading ? <div className="mo-empty" role="status">Loading offers…</div> : null}

      {data && (data.offers.length > 0 || tab === 'inactive') ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div className="mo-tabs" role="tablist" aria-label="Offers">
            {[['active', 'Active offers'], ['inactive', 'Inactive offers']].map(([id, label]) => (
              <button type="button" role="tab" key={id} id={`mo-tab-${id}`} aria-selected={tab === id} aria-controls="mo-tabpanel"
                data-track-action="OFFERS_TAB" data-track-module="PARTNER_OFFERS" data-track-label={label}
                className={`mo-tab ${tab === id ? 'is-on' : ''}`} onClick={() => setTab(id)}>
                {label}<span className="mo-tab-count">{groups[id].length}</span>
              </button>
            ))}
          </div>
          {data.offers.length > 0 ? (
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', minWidth: 220, flex: '0 1 280px' }}>
              <Search size={14} aria-hidden="true" style={{ position: 'absolute', left: 10, color: 'var(--muted)', pointerEvents: 'none' }} />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search offers or room types…"
                aria-label="Search margin offers"
                style={{
                  width: '100%',
                  height: 38,
                  padding: '0 10px 0 32px',
                  border: '1px solid var(--line-input)',
                  borderRadius: 10,
                  background: '#fff',
                  color: 'var(--ink)',
                  font: 'inherit',
                  fontSize: 13,
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {data && data.offers.length === 0 && !editor ? (
        <div className="mo-empty">
          <span className="mo-empty-icon"><BadgePercent size={24} aria-hidden="true" /></span>
          <h3>No offers yet</h3>
          <p>Create a basic deal, for example 15% off for the next 30 nights, to stand out in search and fill quiet dates.</p>
          <button type="button" className="btn btn-dark btn-sm" data-track-action="CREATE_OFFER_CLICKED" data-track-module="PARTNER_OFFERS" onClick={() => setEditor({})}><Plus size={15} aria-hidden="true" />Create your first offer</button>
        </div>
      ) : null}

      {data && data.offers.length > 0 ? (
        <section className="mo-list" id="mo-tabpanel" role="tabpanel" aria-labelledby={`mo-tab-${tab}`}>
          {shown.length === 0 ? (
            <p className="mo-tab-empty">
              {search.trim()
                ? `No offers match “${search.trim()}”.`
                : tab === 'active'
                  ? 'No active offers. Resume a paused one from Inactive offers, or create a new one.'
                  : 'No paused or ended offers.'}
            </p>
          ) : shown.map((offer) => (
            <OfferCard key={offer.id} offer={offer} busy={busyId === offer.id || saving}
              onEdit={() => { setServerError(null); setNotice(''); setEditor({ offer }); }}
              onToggle={() => toggle(offer)} onDelete={() => remove(offer)} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
