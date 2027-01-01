// RM04 "Button Edit" (PDF page 43): on /rm/properties/:id the manager edits the sections the partner allowed, until
// the permission ends. Each form sends the Partner Hub's own step body (same server rules); the server answers 403
// once the permission has ended, and logs every change under the manager's name (the partner sees it in the Action
// Center). Editing closes by itself the moment a permission ends (clock synced to the server time).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Camera, Clock3, History, ImagePlus, KeyRound, Pencil, Plus, Star, Trash2, Video,
} from 'lucide-react';
import { dateTime, inr, SECTION_LABEL } from '../../lib/api/rmConsole.js';
import {
  getRmEdit, IMAGE_MAX_BYTES, IMAGE_TYPES, rmRemoveMedia, rmRemoveRoom, rmReorderMedia, rmSaveAmenities, rmSaveBasic,
  rmSaveLocation, rmSavePolicies, rmSaveRoom, rmSetCover, rmTagMedia, rmUploadImage, rmUploadVideo, VIDEO_MAX_BYTES, VIDEO_TYPES,
} from '../../lib/api/rmEdit.js';
import { Empty, ErrorState, Field, Modal, Notice, RmImage, errorText, useRmData } from './rmUi.jsx';
import './rm-edit.css';

const SECTION_ORDER = ['basic', 'location', 'amenities', 'rooms', 'photos', 'policies'];
const SECTION_HINT = {
  basic: 'Name, star rating, description and contacts',
  location: 'Address and map pin',
  amenities: 'What the property offers',
  rooms: 'Room types, beds, occupancy and price',
  photos: 'Gallery, cover, tags and videos',
  policies: 'Check-in, house rules, extra beds and meals',
};
const REVIEWED = ['LIVE', 'DEACTIVATED'];

// ---------------------------------------------------------------- time

/**
 * Now on the server's clock, ticking every 15 seconds and exactly at `nextAt` (the next permission end), so a
 * permission that ends closes editing at once.
 */
export function useServerNow(serverTime, nextAt) {
  const offset = useMemo(() => (serverTime ? Date.parse(serverTime) - Date.now() : 0), [serverTime]);
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const tick = setInterval(() => setNow(Date.now() + offset), 15_000);
    return () => clearInterval(tick);
  }, [offset]);
  useEffect(() => {
    if (!nextAt) return undefined;
    const wait = Date.parse(nextAt) - (Date.now() + offset);
    if (wait <= 0 || wait > 2 ** 31 - 1) return undefined;
    const timer = setTimeout(() => setNow(Date.now() + offset), wait + 50);
    return () => clearTimeout(timer);
  }, [nextAt, offset]);
  return now;
}

const timeLeft = (until, now) => {
  const ms = Date.parse(until) - now;
  if (ms <= 0) return 'ended';
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `${Math.floor(h / 24)} days left`;
  if (h >= 1) return `${h} h left`;
  return `${Math.max(1, Math.ceil(ms / 60_000))} min left`;
};

// ---------------------------------------------------------------- small form pieces

const text = (v) => (v === null || v === undefined ? '' : String(v));
const opt = (v) => { const t = String(v ?? '').trim(); return t || undefined; };
const numOrUndefined = (v) => (String(v ?? '').trim() === '' ? undefined : Number(v));
const listOf = (v) => String(v ?? '').split(',').map((x) => x.trim()).filter(Boolean);

function YesNo({ label, value, onChange, error, hint }) {
  return (
    <div className={`rm-field ${error ? 'has-error' : ''}`} role="group" aria-label={label}>
      <span className="rm-field-label">{label}</span>
      <div className="rm-seg rme-yn">
        <button type="button" className={value === true ? 'is-on' : ''} aria-pressed={value === true} onClick={() => onChange(true)}>Yes</button>
        <button type="button" className={value === false ? 'is-on' : ''} aria-pressed={value === false} onClick={() => onChange(false)}>No</button>
      </div>
      {error ? <span className="rm-field-error">{error}</span> : hint ? <span className="rm-field-hint">{hint}</span> : null}
    </div>
  );
}

function Select({ value, onChange, options, placeholder = 'Choose…' }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
    </select>
  );
}

/** Field errors of a 400 ({ field: message }) plus one line for the rest. */
function useSave(onSaved, onEnded) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const run = useCallback(async (call, done) => {
    setBusy(true);
    setErrors({});
    setMessage('');
    try {
      const detail = await call();
      onSaved(detail, done);
      return detail;
    } catch (error) {
      if (error?.status === 403) { onEnded(errorText(error)); return null; }
      const fields = error?.fieldErrors ?? {};
      setErrors(fields);
      setMessage(Object.keys(fields).length ? 'Please check the marked fields.' : errorText(error));
      return null;
    } finally {
      setBusy(false);
    }
  }, [onSaved, onEnded]);
  return { busy, errors, message, setMessage, run };
}

const err = (errors, ...keys) => keys.map((k) => errors[k]).find(Boolean);

function FormFoot({ busy, onClose, form, label = 'Save changes' }) {
  return (
    <>
      <button type="button" className="rm-btn is-ghost" onClick={onClose} disabled={busy}>Cancel</button>
      <button type="submit" form={form} className="rm-btn is-primary" disabled={busy}>{busy ? 'Saving…' : label}</button>
    </>
  );
}

function UntilNote({ until, now, live, reviewed }) {
  return (
    <p className="rm-form-note rme-until">
      <Clock3 size={13} aria-hidden="true" /> The partner allowed this until {dateTime(until)} ({timeLeft(until, now)}). Your change is saved in your name and the partner sees it.
      {live && reviewed ? ` ${reviewed}` : ''}
    </p>
  );
}

// ---------------------------------------------------------------- Basic info

function BasicForm({ ctx }) {
  const b = ctx.detail.basic;
  const [f, setF] = useState(() => ({
    propertyName: text(b.propertyName), rating: text(b.rating), builtYear: text(b.builtYear), bookingSince: text(b.bookingSince),
    channelManager: b.channelManager ?? false, providerName: text(b.providerName), landline: text(b.landline),
    displayName: text(b.displayName), description: text(b.description), hotelChain: text(b.hotelChain),
    floorCount: text(b.floorCount), restaurantCount: text(b.restaurantCount),
    whatsappSameAsMobile: b.whatsappSameAsMobile ?? true, whatsappMobile: text(b.whatsappMobile),
    customerCareNumbers: (b.customerCareNumbers ?? []).join(', '), phones: (b.phones ?? []).join(', '),
    emails: (b.emails ?? []).join(', '), websites: (b.websites ?? []).join(', '),
    contactPersonName: text(b.contactPersonName), contactPersonDesignation: text(b.contactPersonDesignation),
  }));
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const e = s.errors;
  const unverified = !b.email || !b.mobile || b.email !== b.verifiedEmail || b.mobile !== b.verifiedMobile;
  const submit = (ev) => {
    ev.preventDefault();
    s.run(() => rmSaveBasic(ctx.propertyId, {
      propertyName: f.propertyName.trim(), rating: Number(f.rating), builtYear: Number(f.builtYear), bookingSince: Number(f.bookingSince),
      channelManager: f.channelManager, providerName: f.channelManager ? opt(f.providerName) : undefined,
      email: b.email ?? '', mobile: b.mobile ?? '', landline: opt(f.landline),
      displayName: opt(f.displayName), description: opt(f.description), hotelChain: opt(f.hotelChain),
      floorCount: numOrUndefined(f.floorCount), restaurantCount: numOrUndefined(f.restaurantCount),
      whatsappSameAsMobile: f.whatsappSameAsMobile, whatsappMobile: f.whatsappSameAsMobile ? undefined : opt(f.whatsappMobile),
      customerCareNumbers: listOf(f.customerCareNumbers), phones: listOf(f.phones), emails: listOf(f.emails), websites: listOf(f.websites),
      contactPersonName: f.contactPersonName.trim(), contactPersonDesignation: opt(f.contactPersonDesignation),
    }), 'close');
  };
  return (
    <Modal title="Edit basic info" wide onClose={ctx.onClose} footer={<FormFoot busy={s.busy} onClose={ctx.onClose} form="rme-basic" />}>
      <form id="rme-basic" className="rm-form" onSubmit={submit} noValidate>
        <UntilNote until={ctx.until} now={ctx.now} live={ctx.live} reviewed="This hotel is listed: a new name or star rating waits for TriponX review; guests keep seeing the approved ones." />
        {s.message && <Notice tone="bad">{s.message}</Notice>}
        <div className="rm-form-row">
          <Field label="Property name" error={err(e, 'propertyName')}><input value={f.propertyName} onChange={set('propertyName')} maxLength={100} /></Field>
          <Field label="Star rating" error={err(e, 'rating')}>
            <select value={f.rating} onChange={set('rating')}>
              <option value="">Choose…</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
            </select>
          </Field>
        </div>
        <div className="rm-form-row">
          <Field label="Name shown to guests" hint="The property name when left empty." error={err(e, 'displayName')}><input value={f.displayName} onChange={set('displayName')} maxLength={100} /></Field>
          <Field label="Hotel chain" error={err(e, 'hotelChain')}><input value={f.hotelChain} onChange={set('hotelChain')} maxLength={100} /></Field>
        </div>
        <Field label="Description" hint="100 to 500 words when given; empty clears it." error={err(e, 'description')}>
          <textarea rows={5} value={f.description} onChange={set('description')} maxLength={5000} />
        </Field>
        <div className="rm-form-row">
          <Field label="Built in (year)" error={err(e, 'builtYear')}><input inputMode="numeric" value={f.builtYear} onChange={set('builtYear')} maxLength={4} /></Field>
          <Field label="Taking bookings since (year)" error={err(e, 'bookingSince')}><input inputMode="numeric" value={f.bookingSince} onChange={set('bookingSince')} maxLength={4} /></Field>
        </div>
        <div className="rm-form-row">
          <Field label="Floors" error={err(e, 'floorCount')}><input inputMode="numeric" value={f.floorCount} onChange={set('floorCount')} /></Field>
          <Field label="Restaurants" error={err(e, 'restaurantCount')}><input inputMode="numeric" value={f.restaurantCount} onChange={set('restaurantCount')} /></Field>
        </div>
        <div className="rm-form-row">
          <YesNo label="Uses a channel manager?" value={f.channelManager} onChange={set('channelManager')} error={err(e, 'channelManager')} />
          {f.channelManager && <Field label="Channel manager" error={err(e, 'providerName')}><input value={f.providerName} onChange={set('providerName')} maxLength={100} /></Field>}
        </div>
        <h4 className="rme-sub">Contacts</h4>
        <div className="rm-form-row">
          <Field label="Contact e-mail" hint="Changing it needs a code sent to it: the partner does that in the Partner Hub."><input value={text(b.email)} readOnly disabled /></Field>
          <Field label="Contact mobile" hint="Changing it needs a code sent to it: the partner does that."><input value={text(b.mobile)} readOnly disabled /></Field>
        </div>
        {unverified && <Notice tone="bad">The contact e-mail or mobile of this property is not verified. The partner must verify it in the Partner Hub before basic info can be saved.</Notice>}
        <div className="rm-form-row">
          <Field label="Contact person" error={err(e, 'contactPersonName')}><input value={f.contactPersonName} onChange={set('contactPersonName')} maxLength={100} /></Field>
          <Field label="Designation" error={err(e, 'contactPersonDesignation')}><input value={f.contactPersonDesignation} onChange={set('contactPersonDesignation')} maxLength={100} /></Field>
        </div>
        <div className="rm-form-row">
          <Field label="Customer care numbers" hint="1 to 5 mobile numbers, separated by commas." error={err(e, 'customerCareNumbers')}><input value={f.customerCareNumbers} onChange={set('customerCareNumbers')} /></Field>
          <Field label="Landline" error={err(e, 'landline')}><input value={f.landline} onChange={set('landline')} maxLength={25} /></Field>
        </div>
        <div className="rm-form-row">
          <YesNo label="WhatsApp on the contact mobile?" value={f.whatsappSameAsMobile} onChange={set('whatsappSameAsMobile')} />
          {!f.whatsappSameAsMobile && <Field label="WhatsApp number" error={err(e, 'whatsappMobile')}><input inputMode="numeric" value={f.whatsappMobile} onChange={set('whatsappMobile')} maxLength={10} /></Field>}
        </div>
        <Field label="More phone numbers" hint="Separated by commas." error={err(e, 'phones')}><input value={f.phones} onChange={set('phones')} /></Field>
        <Field label="More e-mail addresses" hint="Separated by commas." error={err(e, 'emails')}><input value={f.emails} onChange={set('emails')} /></Field>
        <Field label="Websites" hint="Links starting with https://, separated by commas." error={err(e, 'websites')}><input value={f.websites} onChange={set('websites')} /></Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Location

const LOCATION_FIELDS = [
  ['apartmentName', 'Building / apartment', 150], ['streetAddress', 'Street address', 200], ['landmark', 'Landmark', 150],
  ['area', 'Area', 150], ['pincode', 'Pincode', 6], ['city', 'City', 80], ['state', 'State', 80], ['country', 'Country', 80],
];

function LocationForm({ ctx }) {
  const l = ctx.detail.location;
  const [f, setF] = useState(() => ({
    ...Object.fromEntries(LOCATION_FIELDS.map(([k]) => [k, text(l[k])])),
    latitude: text(l.latitude), longitude: text(l.longitude), addressConfirmed: false,
  }));
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const submit = (ev) => {
    ev.preventDefault();
    const pin = f.latitude.trim() !== '' || f.longitude.trim() !== '';
    s.run(() => rmSaveLocation(ctx.propertyId, {
      apartmentName: f.apartmentName.trim(), area: f.area.trim(), pincode: f.pincode.trim(), country: f.country.trim(),
      state: f.state.trim(), city: f.city.trim(), addressConfirmed: f.addressConfirmed,
      streetAddress: opt(f.streetAddress), landmark: opt(f.landmark),
      ...(pin ? { latitude: numOrUndefined(f.latitude), longitude: numOrUndefined(f.longitude) } : {}),
    }), 'close');
  };
  return (
    <Modal title="Edit location" wide onClose={ctx.onClose} footer={<FormFoot busy={s.busy} onClose={ctx.onClose} form="rme-location" />}>
      <form id="rme-location" className="rm-form" onSubmit={submit} noValidate>
        <UntilNote until={ctx.until} now={ctx.now} live={ctx.live} reviewed="This hotel is listed: a new address or map pin waits for TriponX review; guests keep seeing the approved address." />
        {s.message && <Notice tone="bad">{s.message}</Notice>}
        <div className="rm-form-row">
          {LOCATION_FIELDS.map(([k, label, max]) => (
            <Field key={k} label={label} error={s.errors[k]} hint={k === 'streetAddress' || k === 'landmark' ? 'Optional' : undefined}>
              <input value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} maxLength={max} inputMode={k === 'pincode' ? 'numeric' : undefined} />
            </Field>
          ))}
          <Field label="Latitude" hint="Optional; both or neither." error={s.errors.latitude}><input inputMode="decimal" value={f.latitude} onChange={(e) => setF((x) => ({ ...x, latitude: e.target.value }))} /></Field>
          <Field label="Longitude" error={s.errors.longitude}><input inputMode="decimal" value={f.longitude} onChange={(e) => setF((x) => ({ ...x, longitude: e.target.value }))} /></Field>
        </div>
        <label className={`rm-check rme-confirm ${f.addressConfirmed ? 'is-on' : ''}`}>
          <input type="checkbox" checked={f.addressConfirmed} onChange={(e) => setF((x) => ({ ...x, addressConfirmed: e.target.checked }))} />
          The address is correct
        </label>
        {s.errors.addressConfirmed && <span className="rm-field-error">Confirm that the address is correct.</span>}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Amenities

function AmenitiesForm({ ctx }) {
  const [yes, setYes] = useState(() => new Set(ctx.detail.amenities ?? []));
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const categories = ctx.masters.amenityCategories ?? [];
  const toggle = (code) => setYes((cur) => { const next = new Set(cur); if (next.has(code)) next.delete(code); else next.add(code); return next; });
  const submit = (ev) => { ev.preventDefault(); s.run(() => rmSaveAmenities(ctx.propertyId, [...yes]), 'close'); };
  return (
    <Modal title="Edit amenities" wide onClose={ctx.onClose} footer={<FormFoot busy={s.busy} onClose={ctx.onClose} form="rme-amenities" label={`Save ${yes.size} amenities`} />}>
      <form id="rme-amenities" className="rm-form" onSubmit={submit}>
        <UntilNote until={ctx.until} now={ctx.now} />
        <p className="rm-form-note">Marked = Yes, the property has it. Not marked = No.</p>
        {s.message && <Notice tone="bad">{s.message}</Notice>}
        {categories.length === 0 && <Empty title="No amenity lists">TriponX has not set up the amenity lists yet.</Empty>}
        {categories.map((c) => (
          <fieldset key={c.code} className="rme-group">
            <legend>{c.label} <small>{c.items.filter((i) => yes.has(i.code)).length} / {c.items.length}</small></legend>
            <div className="rm-checks">
              {c.items.map((i) => (
                <label key={i.code} className={`rm-check ${yes.has(i.code) ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={yes.has(i.code)} onChange={() => toggle(i.code)} /> {i.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Rooms

const EMPTY_ROOM = {
  roomName: '', roomType: '', roomView: '', roomSize: '', roomSizeUnit: '', roomCount: '1', beds: [{ bedType: '', count: '1' }],
  alternateBeds: [], baseAdults: '2', maxAdults: '2', baseChildren: '0', maxChildren: '0', maxOccupancy: '2',
  extraBedsAllowed: false, maxExtraBeds: '1', bathroomCount: '1', smokingAllowed: false, mealOption: '', pricePerGuest: '',
  minNights: '1', description: '', amenities: [],
};

const roomToForm = (r) => ({
  ...EMPTY_ROOM,
  ...Object.fromEntries(['roomName', 'roomType', 'roomView', 'roomSize', 'roomSizeUnit', 'roomCount', 'baseAdults', 'maxAdults', 'baseChildren',
    'maxChildren', 'maxOccupancy', 'maxExtraBeds', 'bathroomCount', 'mealOption', 'pricePerGuest', 'minNights', 'description'].map((k) => [k, text(r[k])])),
  beds: (r.beds ?? []).map((b) => ({ bedType: b.bedType, count: text(b.count) })),
  alternateBeds: (r.alternateBeds ?? []).map((b) => ({ bedType: b.bedType, count: text(b.count) })),
  extraBedsAllowed: Boolean(r.extraBedsAllowed),
  smokingAllowed: Boolean(r.smokingAllowed),
  amenities: r.amenities ?? [],
});

function BedRows({ label, rows, onChange, bedTypes, error, optional }) {
  const update = (i, k, v) => onChange(rows.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  return (
    <div className={`rm-field ${error ? 'has-error' : ''}`}>
      <span className="rm-field-label">{label}{optional && <small className="rm-field-count">Optional</small>}</span>
      {rows.map((row, i) => (
        <div key={i} className="rme-bed">
          <Select value={row.bedType} onChange={(v) => update(i, 'bedType', v)} options={bedTypes} placeholder="Bed type…" />
          <input aria-label="How many" inputMode="numeric" value={row.count} onChange={(e) => update(i, 'count', e.target.value)} />
          <button type="button" className="rm-icon-btn" aria-label="Remove bed" onClick={() => onChange(rows.filter((_, j) => j !== i))} disabled={!optional && rows.length === 1}><Trash2 size={14} /></button>
        </div>
      ))}
      {rows.length < 6 && <button type="button" className="rm-btn is-ghost is-small rme-add" onClick={() => onChange([...rows, { bedType: '', count: '1' }])}><Plus size={13} /> Add a bed</button>}
      {error && <span className="rm-field-error">{error}</span>}
    </div>
  );
}

function RoomForm({ ctx, room, onBack }) {
  const o = ctx.masters.options ?? {};
  const [f, setF] = useState(() => (room ? roomToForm(room) : EMPTY_ROOM));
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const e = s.errors;
  const beds = (rows) => rows.filter((r) => r.bedType).map((r) => ({ bedType: r.bedType, count: Number(r.count) }));
  const submit = (ev) => {
    ev.preventDefault();
    s.run(() => rmSaveRoom(ctx.propertyId, room?.id, {
      roomName: f.roomName.trim(), roomType: f.roomType, roomView: f.roomView, roomSize: Number(f.roomSize), roomSizeUnit: f.roomSizeUnit,
      roomCount: Number(f.roomCount), beds: beds(f.beds), alternateBeds: beds(f.alternateBeds),
      baseAdults: Number(f.baseAdults), maxAdults: Number(f.maxAdults), baseChildren: Number(f.baseChildren),
      maxChildren: Number(f.maxChildren), maxOccupancy: Number(f.maxOccupancy),
      extraBedsAllowed: f.extraBedsAllowed, maxExtraBeds: f.extraBedsAllowed ? Number(f.maxExtraBeds) : undefined,
      bathroomCount: Number(f.bathroomCount), smokingAllowed: f.smokingAllowed, mealOption: f.mealOption,
      pricePerGuest: Number(f.pricePerGuest), minNights: numOrUndefined(f.minNights), description: opt(f.description),
      amenities: f.amenities,
    }), 'back').then((saved) => { if (saved) onBack(room ? `${f.roomName.trim()} saved.` : `${f.roomName.trim()} added.`); });
  };
  const toggleAmenity = (code) => setF((x) => ({ ...x, amenities: x.amenities.includes(code) ? x.amenities.filter((c) => c !== code) : [...x.amenities, code] }));
  const num = (k, label, hint) => <Field label={label} hint={hint} error={e[k]}><input inputMode="numeric" value={f[k]} onChange={set(k)} /></Field>;
  return (
    <form id="rme-room" className="rm-form" onSubmit={submit} noValidate>
      <button type="button" className="rm-back rme-back" onClick={() => onBack('')}><ArrowLeft size={14} aria-hidden="true" /> All rooms</button>
      {s.message && <Notice tone="bad">{s.message}</Notice>}
      <div className="rm-form-row">
        <Field label="Room name" error={e.roomName}><input value={f.roomName} onChange={set('roomName')} maxLength={100} /></Field>
        <Field label="Room type" error={e.roomType}><Select value={f.roomType} onChange={set('roomType')} options={o.roomType ?? []} /></Field>
        <Field label="View" error={e.roomView}><Select value={f.roomView} onChange={set('roomView')} options={o.roomView ?? []} /></Field>
        <div className="rme-pair">
          <Field label="Room size" error={e.roomSize}><input inputMode="decimal" value={f.roomSize} onChange={set('roomSize')} /></Field>
          <Field label="Unit" error={e.roomSizeUnit}><Select value={f.roomSizeUnit} onChange={set('roomSizeUnit')} options={o.roomSizeUnit ?? []} placeholder="Unit…" /></Field>
        </div>
        {num('roomCount', 'Rooms of this type')}
        {num('bathroomCount', 'Bathrooms')}
      </div>
      <div className="rm-form-row">
        <BedRows label="Beds" rows={f.beds} onChange={set('beds')} bedTypes={o.bedType ?? []} error={err(e, 'beds', 'beds.0.bedType', 'beds.0.count')} />
        <BedRows label="Other way to make up the room" optional rows={f.alternateBeds} onChange={set('alternateBeds')} bedTypes={o.bedType ?? []} error={err(e, 'alternateBeds', 'alternateBeds.0.bedType')} />
      </div>
      <h4 className="rme-sub">Occupancy</h4>
      <div className="rm-form-row rme-three">
        {num('baseAdults', 'Adults in the base rate')}
        {num('maxAdults', 'Most adults')}
        {num('baseChildren', 'Children in the base rate')}
        {num('maxChildren', 'Most children')}
        {num('maxOccupancy', 'Most guests')}
        {num('minNights', 'Minimum stay (nights)', '1 to 30')}
      </div>
      <div className="rm-form-row">
        <YesNo label="Extra beds allowed?" value={f.extraBedsAllowed} onChange={set('extraBedsAllowed')} error={e.extraBedsAllowed} />
        {f.extraBedsAllowed ? num('maxExtraBeds', 'Most extra beds') : <span />}
        <YesNo label="Smoking room?" value={f.smokingAllowed} onChange={set('smokingAllowed')} />
      </div>
      <h4 className="rme-sub">Price</h4>
      <div className="rm-form-row">
        <Field label="Meal plan" error={e.mealOption}><Select value={f.mealOption} onChange={set('mealOption')} options={o.mealOption ?? []} /></Field>
        <Field label="Room-only price per night (₹)" hint="Default rates of the plans are worked out from it." error={e.pricePerGuest}><input inputMode="decimal" value={f.pricePerGuest} onChange={set('pricePerGuest')} /></Field>
      </div>
      <Field label="Description" hint="Optional" error={e.description}><textarea rows={3} value={f.description} onChange={set('description')} maxLength={2000} /></Field>
      {(ctx.masters.roomAmenities ?? []).length > 0 && (
        <fieldset className="rme-group">
          <legend>Room amenities <small>{f.amenities.length} / {ctx.masters.roomAmenities.length}</small></legend>
          <div className="rm-checks">
            {ctx.masters.roomAmenities.map((a) => (
              <label key={a.code} className={`rm-check ${f.amenities.includes(a.code) ? 'is-on' : ''}`}>
                <input type="checkbox" checked={f.amenities.includes(a.code)} onChange={() => toggleAmenity(a.code)} /> {a.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="rm-form-actions">
        <button type="button" className="rm-btn is-ghost" onClick={() => onBack('')} disabled={s.busy}>Back</button>
        <button type="submit" className="rm-btn is-primary" disabled={s.busy}>{s.busy ? 'Saving…' : room ? 'Save room' : 'Add room'}</button>
      </div>
    </form>
  );
}

function RoomsEditor({ ctx }) {
  const [editing, setEditing] = useState(null); // null = list, 'new' or a room
  const [confirm, setConfirm] = useState(null);
  const [done, setDone] = useState('');
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const rooms = ctx.detail.rooms;
  const label = (list, code) => (list ?? []).find((x) => x.code === code)?.label ?? code;
  const remove = async (room) => {
    const saved = await s.run(() => rmRemoveRoom(ctx.propertyId, room.id), 'stay');
    setConfirm(null);
    if (saved) setDone(`${room.roomName} removed.`);
  };
  return (
    <Modal title={editing ? (editing === 'new' ? 'Add a room' : `Edit ${editing.roomName}`) : 'Edit rooms'} wide onClose={ctx.onClose}
      footer={editing ? null : <button type="button" className="rm-btn" onClick={ctx.onClose}>Close</button>}>
      {editing ? (
        <RoomForm ctx={ctx} room={editing === 'new' ? null : rooms.find((r) => r.id === editing.id) ?? editing} onBack={(msg) => { setEditing(null); setDone(msg); }} />
      ) : (
        <div className="rm-form">
          <UntilNote until={ctx.until} now={ctx.now} />
          {done && <Notice onClose={() => setDone('')}>{done}</Notice>}
          {s.message && <Notice tone="bad">{s.message}</Notice>}
          {rooms.length === 0 && <Empty title="No rooms yet">Add the first room type of this property.</Empty>}
          <ul className="rme-rooms">
            {rooms.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.roomName}</strong>
                  <span>{label(ctx.masters.options?.roomType, r.roomType)} · {r.roomCount} rooms · up to {r.maxOccupancy} guests · {inr(r.pricePerGuest)} / night{r.active === false ? ' · off sale' : ''}</span>
                </div>
                {confirm === r.id ? (
                  <div className="rme-row-actions">
                    <span className="rm-muted-text">Remove this room type?</span>
                    <button type="button" className="rm-btn is-ghost is-small" onClick={() => setConfirm(null)} disabled={s.busy}>Keep</button>
                    <button type="button" className="rm-btn is-danger is-small" onClick={() => remove(r)} disabled={s.busy}>{s.busy ? 'Removing…' : 'Remove'}</button>
                  </div>
                ) : (
                  <div className="rme-row-actions">
                    <button type="button" className="rm-btn is-small" onClick={() => { setDone(''); setEditing(r); }}><Pencil size={13} /> Edit</button>
                    <button type="button" className="rm-btn is-ghost is-small" onClick={() => setConfirm(r.id)} aria-label={`Remove ${r.roomName}`}><Trash2 size={13} /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div><button type="button" className="rm-btn is-primary" onClick={() => { setDone(''); setEditing('new'); }}><Plus size={14} /> Add a room</button></div>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- Photos & videos

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function PhotosEditor({ ctx }) {
  const { images, videos, cover } = ctx.detail.photos;
  const tags = ctx.masters.options?.photoTag ?? [];
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const [upload, setUpload] = useState('');
  const imageInput = useRef(null);
  const videoInput = useRef(null);
  const gallery = images;
  const pickImages = async (files) => {
    const list = [...files];
    for (let i = 0; i < list.length; i += 1) {
      const file = list[i];
      if (!IMAGE_TYPES.includes(file.type)) { s.setMessage(`${file.name}: upload a JPEG, PNG or WebP image.`); continue; }
      if (file.size > IMAGE_MAX_BYTES) { s.setMessage(`${file.name}: photos can be up to 10 MB.`); continue; }
      setUpload(`Uploading ${i + 1} of ${list.length}…`);
      const saved = await s.run(() => rmUploadImage(ctx.propertyId, file, 'gallery'), 'stay');
      if (!saved) break;
    }
    setUpload('');
  };
  const pickVideo = async (file) => {
    if (!file) return;
    if (!VIDEO_TYPES.includes(file.type)) { s.setMessage('Upload an MP4, MOV or WebM video.'); return; }
    if (file.size > VIDEO_MAX_BYTES) { s.setMessage('Videos can be up to 100 MB.'); return; }
    setUpload('Uploading the video…');
    await s.run(() => rmUploadVideo(ctx.propertyId, file), 'stay');
    setUpload('');
  };
  const move = (index, by) => {
    const ids = gallery.map((m) => m.id);
    const j = index + by;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    s.run(() => rmReorderMedia(ctx.propertyId, ids), 'stay');
  };
  const busy = s.busy || Boolean(upload);
  return (
    <Modal title="Edit photos & videos" wide onClose={ctx.onClose} footer={<button type="button" className="rm-btn" onClick={ctx.onClose} disabled={busy}>Done</button>}>
      <div className="rm-form">
        <UntilNote until={ctx.until} now={ctx.now} />
        {s.message && <Notice tone="bad" onClose={() => s.setMessage('')}>{s.message}</Notice>}
        {upload && <Notice tone="info">{upload}</Notice>}
        <div className="rme-upload">
          <button type="button" className="rm-btn is-primary" onClick={() => imageInput.current?.click()} disabled={busy}><ImagePlus size={15} /> Add photos</button>
          <button type="button" className="rm-btn" onClick={() => videoInput.current?.click()} disabled={busy}><Video size={15} /> Add a video</button>
          <span className="rm-field-hint">Photos: JPEG, PNG or WebP up to 10 MB (at most 50). Videos: MP4, MOV or WebM up to 100 MB. A cover must be landscape.</span>
          <input ref={imageInput} type="file" hidden multiple accept={IMAGE_TYPES.join(',')} onChange={(e) => { pickImages(e.target.files ?? []); e.target.value = ''; }} />
          <input ref={videoInput} type="file" hidden accept={VIDEO_TYPES.join(',')} onChange={(e) => { pickVideo(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {gallery.length === 0 ? <Empty title="No photos yet">Add the first photos of this property.</Empty> : (
          <ul className="rme-photos">
            {gallery.map((m, i) => {
              const isCover = cover?.id === m.id;
              const landscape = (m.width ?? 0) > (m.height ?? 0);
              return (
                <li key={m.id} className={isCover ? 'is-cover' : ''}>
                  <div className="rme-photo"><RmImage url={m.url} alt={m.name} />{isCover && <span className="rme-cover-badge"><Star size={11} /> Cover</span>}</div>
                  <select aria-label="Tag" value={m.tag ?? ''} onChange={(e) => s.run(() => rmTagMedia(ctx.propertyId, m.id, e.target.value), 'stay')} disabled={busy || !tags.length}>
                    <option value="" disabled>Tag…</option>
                    {tags.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
                  </select>
                  <div className="rme-photo-actions">
                    <button type="button" className="rm-icon-btn" aria-label="Move left" onClick={() => move(i, -1)} disabled={busy || i === 0}><ArrowLeft size={14} /></button>
                    <button type="button" className="rm-icon-btn" aria-label="Move right" onClick={() => move(i, 1)} disabled={busy || i === gallery.length - 1}><ArrowRight size={14} /></button>
                    <button type="button" className="rm-icon-btn" aria-label={isCover ? 'Remove as cover' : 'Use as cover'} title={landscape ? '' : 'A cover must be landscape'}
                      onClick={() => s.run(() => rmSetCover(ctx.propertyId, isCover ? null : m.id), 'stay')} disabled={busy || (!isCover && !landscape)}><Camera size={14} /></button>
                    <button type="button" className="rm-icon-btn is-danger" aria-label="Delete photo" onClick={() => s.run(() => rmRemoveMedia(ctx.propertyId, m.id), 'stay')} disabled={busy}><Trash2 size={14} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {cover && !gallery.some((m) => m.id === cover.id) && (
          <ul className="rme-rooms"><li><div><strong>Cover photo</strong><span>{cover.name} (not in the gallery)</span></div>
            <div className="rme-row-actions"><button type="button" className="rm-btn is-ghost is-small" onClick={() => s.run(() => rmSetCover(ctx.propertyId, null), 'stay')} disabled={busy}>Remove cover</button></div></li></ul>
        )}
        <h4 className="rme-sub">Videos</h4>
        {videos.length === 0 ? <p className="rm-form-note">No videos.</p> : (
          <ul className="rme-rooms">
            {videos.map((v) => (
              <li key={v.id}>
                <div><strong>{v.name}</strong><span>{mb(v.sizeBytes)}</span></div>
                <div className="rme-row-actions"><button type="button" className="rm-btn is-ghost is-small" aria-label={`Delete ${v.name}`} onClick={() => s.run(() => rmRemoveMedia(ctx.propertyId, v.id), 'stay')} disabled={busy}><Trash2 size={13} /> Delete</button></div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Rules & policies

const POLICY_QUESTIONS = [
  ['unmarriedCouples', 'Are unmarried couples allowed?'],
  ['below18', 'Are guests below 18 years allowed?'],
  ['maleGroupOnly', 'Are groups of only men allowed?'],
  ['sameCityIdsAllowed', 'Are IDs from the same city as the property accepted?'],
  ['smokingAllowed', 'Is smoking allowed in the property?'],
  ['privateParties', 'Are private parties or events allowed?'],
  ['wheelchairAccess', 'Is the property wheelchair accessible?'],
  ['outsideVisitors', 'Are outside visitors allowed in rooms?'],
  ['petLivingOnProperty', 'Do pets live at the property?'],
  ['petsAllowed', 'Are guests’ pets allowed?'],
  ['has24HourPolicy', 'Do you offer 24-hour check-in?'],
  ['extraBedIncluded', 'Is an extra bed included in the extra-guest rate?'],
];

function PoliciesForm({ ctx }) {
  const p = ctx.detail.policies ?? {};
  const o = ctx.masters.options ?? {};
  const [f, setF] = useState(() => ({
    checkInTime: text(p.checkInTime || '12:00'), checkOutTime: text(p.checkOutTime || '11:00'), cancellationPolicy: text(p.cancellationPolicy),
    identityProofs: p.identityProofs ?? [],
    ...Object.fromEntries(POLICY_QUESTIONS.map(([k]) => [k, typeof p[k] === 'boolean' ? p[k] : null])),
    includeInfant: typeof p.includeInfant === 'boolean' ? p.includeInfant : null,
    infantFoodProvided: typeof p.infantFoodProvided === 'boolean' ? p.infantFoodProvided : null,
    infantFoodItems: text(p.infantFoodItems),
    extraBedForAdults: typeof p.extraBedForAdults === 'boolean' ? p.extraBedForAdults : null,
    adultExtraBedType: text(p.adultExtraBedType), adultMattressCharge: text(p.adultMattressCharge),
    extraBedForKids: typeof p.extraBedForKids === 'boolean' ? p.extraBedForKids : null,
    kidExtraBedType: text(p.kidExtraBedType), childMattressCharge: text(p.childMattressCharge),
    breakfastPrice: text(p.breakfastPrice ?? 0), lunchPrice: text(p.lunchPrice ?? 0), dinnerPrice: text(p.dinnerPrice ?? 0),
  }));
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const s = useSave(ctx.onSaved, ctx.onEnded);
  const e = s.errors;
  const unanswered = [...POLICY_QUESTIONS.map(([k]) => k), 'includeInfant', 'extraBedForAdults', 'extraBedForKids'].filter((k) => f[k] === null);
  const submit = (ev) => {
    ev.preventDefault();
    if (unanswered.length || (f.includeInfant && f.infantFoodProvided === null)) { s.setMessage('Answer every Yes / No question.'); return; }
    s.run(() => rmSavePolicies(ctx.propertyId, {
      checkInTime: f.checkInTime, checkOutTime: f.checkOutTime, cancellationPolicy: f.cancellationPolicy, identityProofs: f.identityProofs,
      ...Object.fromEntries(POLICY_QUESTIONS.map(([k]) => [k, f[k]])),
      includeInfant: f.includeInfant,
      infantFoodProvided: f.includeInfant ? f.infantFoodProvided : undefined,
      infantFoodItems: f.includeInfant && f.infantFoodProvided ? opt(f.infantFoodItems) : undefined,
      extraBedForAdults: f.extraBedForAdults,
      adultExtraBedType: f.extraBedForAdults ? opt(f.adultExtraBedType) : undefined,
      adultMattressCharge: f.extraBedForAdults ? numOrUndefined(f.adultMattressCharge) : undefined,
      extraBedForKids: f.extraBedForKids,
      kidExtraBedType: f.extraBedForKids ? opt(f.kidExtraBedType) : undefined,
      childMattressCharge: f.extraBedForKids ? numOrUndefined(f.childMattressCharge) : undefined,
      breakfastPrice: Number(f.breakfastPrice), lunchPrice: Number(f.lunchPrice), dinnerPrice: Number(f.dinnerPrice),
    }), 'close');
  };
  const toggleProof = (code) => setF((x) => ({ ...x, identityProofs: x.identityProofs.includes(code) ? x.identityProofs.filter((c) => c !== code) : [...x.identityProofs, code] }));
  return (
    <Modal title="Edit rules & policies" wide onClose={ctx.onClose} footer={<FormFoot busy={s.busy} onClose={ctx.onClose} form="rme-policies" />}>
      <form id="rme-policies" className="rm-form" onSubmit={submit} noValidate>
        <UntilNote until={ctx.until} now={ctx.now} />
        {s.message && <Notice tone="bad">{s.message}</Notice>}
        <div className="rm-form-row rme-three">
          <Field label="Check-in from" error={e.checkInTime}><input type="time" value={f.checkInTime} onChange={set('checkInTime')} /></Field>
          <Field label="Check-out by" error={e.checkOutTime}><input type="time" value={f.checkOutTime} onChange={set('checkOutTime')} /></Field>
          <Field label="Cancellation policy" error={e.cancellationPolicy}><Select value={f.cancellationPolicy} onChange={set('cancellationPolicy')} options={o.cancellationPolicy ?? []} /></Field>
        </div>
        <fieldset className={`rme-group ${e.identityProofs ? 'has-error' : ''}`}>
          <legend>Acceptable identity proofs</legend>
          <div className="rm-checks">
            {(o.identityProof ?? []).map((x) => (
              <label key={x.code} className={`rm-check ${f.identityProofs.includes(x.code) ? 'is-on' : ''}`}>
                <input type="checkbox" checked={f.identityProofs.includes(x.code)} onChange={() => toggleProof(x.code)} /> {x.label}
              </label>
            ))}
          </div>
          {e.identityProofs && <span className="rm-field-error">{e.identityProofs}</span>}
        </fieldset>
        <div className="rm-form-row">
          {POLICY_QUESTIONS.map(([k, label]) => <YesNo key={k} label={label} value={f[k]} onChange={set(k)} error={e[k] || (s.message && f[k] === null ? 'Answer Yes or No.' : '')} />)}
        </div>
        <h4 className="rme-sub">Infants</h4>
        <div className="rm-form-row">
          <YesNo label="Are infants (0–2 years) allowed?" value={f.includeInfant} onChange={set('includeInfant')} error={e.includeInfant} />
          {f.includeInfant && <YesNo label="Is complimentary infant food provided?" value={f.infantFoodProvided} onChange={set('infantFoodProvided')} error={e.infantFoodProvided} />}
          {f.includeInfant && f.infantFoodProvided && <Field label="Which infant food?" error={e.infantFoodItems}><input value={f.infantFoodItems} onChange={set('infantFoodItems')} maxLength={300} /></Field>}
        </div>
        <h4 className="rme-sub">Extra beds</h4>
        <div className="rm-form-row">
          <YesNo label="Do you provide an extra bed for adults?" value={f.extraBedForAdults} onChange={set('extraBedForAdults')} error={e.extraBedForAdults} />
          {f.extraBedForAdults && (
            <div className="rme-pair">
              <Field label="Bed type" error={e.adultExtraBedType}><Select value={f.adultExtraBedType} onChange={set('adultExtraBedType')} options={o.extraBedType ?? []} /></Field>
              <Field label="Charge per night (₹)" error={e.adultMattressCharge}><input inputMode="decimal" value={f.adultMattressCharge} onChange={set('adultMattressCharge')} /></Field>
            </div>
          )}
          <YesNo label="Do you provide an extra bed for children?" value={f.extraBedForKids} onChange={set('extraBedForKids')} error={e.extraBedForKids} />
          {f.extraBedForKids && (
            <div className="rme-pair">
              <Field label="Bed type" error={e.kidExtraBedType}><Select value={f.kidExtraBedType} onChange={set('kidExtraBedType')} options={o.extraBedType ?? []} /></Field>
              <Field label="Charge per night (₹)" error={e.childMattressCharge}><input inputMode="decimal" value={f.childMattressCharge} onChange={set('childMattressCharge')} /></Field>
            </div>
          )}
        </div>
        <h4 className="rme-sub">Meal prices per room per night (₹, 0 = not served)</h4>
        <div className="rm-form-row rme-three">
          <Field label="Breakfast" error={e.breakfastPrice}><input inputMode="decimal" value={f.breakfastPrice} onChange={set('breakfastPrice')} /></Field>
          <Field label="Lunch" error={e.lunchPrice}><input inputMode="decimal" value={f.lunchPrice} onChange={set('lunchPrice')} /></Field>
          <Field label="Dinner" error={e.dinnerPrice}><input inputMode="decimal" value={f.dinnerPrice} onChange={set('dinnerPrice')} /></Field>
        </div>
      </form>
    </Modal>
  );
}

const FORMS = { basic: BasicForm, location: LocationForm, amenities: AmenitiesForm, rooms: RoomsEditor, photos: PhotosEditor, policies: PoliciesForm };

// ---------------------------------------------------------------- the panel on RM04

/**
 * "Assisted editing" on RM04: an Edit button per section the partner allowed (and only those), the time left, and
 * the manager's own recent changes. `onSaved()` lets the page reload its read-only view.
 */
export default function RmEditPanel({ propertyId, onSaved }) {
  const { data, error, loading, reload } = useRmData((signal) => getRmEdit(propertyId, { signal }), [propertyId]);
  const [open, setOpen] = useState(null);
  const [detail, setDetail] = useState(null);
  const [notice, setNotice] = useState(null);
  useEffect(() => { setDetail(data?.detail ?? null); }, [data]);

  const access = data?.access ?? {};
  const ends = Object.values(access).map((a) => a.validUntil).filter(Boolean).sort();
  const now = useServerNow(data?.serverTime, ends.find((t) => Date.parse(t) > Date.now()) ?? ends[0]);
  const openSections = SECTION_ORDER.filter((id) => access[id] && Date.parse(access[id].validUntil) > now);
  const editable = data?.property?.editable !== false;

  // The partner may end a permission early ("End now"): read the open sections again every minute.
  const anyOpen = openSections.length > 0;
  useEffect(() => {
    if (!anyOpen) return undefined;
    const timer = setInterval(() => reload(), 60_000);
    return () => clearInterval(timer);
  }, [anyOpen, reload]);

  // A permission that ends while its form is open closes the form at once.
  useEffect(() => {
    if (open && !openSections.includes(open)) {
      setOpen(null);
      setNotice({ tone: 'bad', text: `The partner's permission for ${SECTION_LABEL[open]} has ended. Editing is closed; ask the partner again on the partner page.` });
      reload();
    }
  }, [open, openSections, reload]);

  const handleSaved = useCallback((saved, how) => {
    if (saved) setDetail(saved);
    if (how === 'close') {
      setNotice({ tone: 'ok', text: saved?.pendingChanges?.length && REVIEWED.includes(saved.status)
        ? 'Saved. A name, star rating or address change now waits for TriponX review.' : 'Saved. The partner can see your change.' });
      setOpen(null);
    }
    onSaved?.();
    reload();
  }, [onSaved, reload]);
  const handleEnded = useCallback((message) => {
    setOpen(null);
    setNotice({ tone: 'bad', text: message });
    reload();
    onSaved?.();
  }, [onSaved, reload]);

  if (!data && loading) return null;
  if (error && !data) return <section className="rm-card rme-panel"><ErrorState error={error} onRetry={reload} /></section>;
  if (!data || (openSections.length === 0 && data.edits.length === 0 && !notice)) return null;

  const Form = open ? FORMS[open] : null;
  const ctx = Form && detail && data.masters ? {
    propertyId, detail, masters: data.masters, until: access[open].validUntil, now, live: REVIEWED.includes(detail.status),
    onClose: () => setOpen(null), onSaved: handleSaved, onEnded: handleEnded,
  } : null;

  return (
    <section className="rm-card rme-panel" aria-labelledby="rme-title">
      <header className="rm-card-head is-wrap">
        <h3 id="rme-title"><KeyRound size={16} aria-hidden="true" /> Assisted editing</h3>
        <span className="rm-muted-text">On the partner's permission · every change is saved in your name</span>
      </header>
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      {openSections.length > 0 && !editable && (
        <Notice tone="bad">This property is read-only in its status ({data.property.status.toLowerCase().replace('_', ' ')}), so nothing can be changed right now.</Notice>
      )}
      {openSections.length === 0 ? (
        <p className="rm-form-note rme-closed">No section is open for editing now. Ask the partner for a permission on the partner page.</p>
      ) : (
        <ul className="rme-sections">
          {openSections.map((id) => (
            <li key={id}>
              <div>
                <strong>{SECTION_LABEL[id]}</strong>
                <span>{SECTION_HINT[id]}</span>
                <small><Clock3 size={11} aria-hidden="true" /> Until {dateTime(access[id].validUntil)} · {timeLeft(access[id].validUntil, now)}</small>
              </div>
              <button type="button" className="rm-btn is-primary is-small" onClick={() => { setNotice(null); setOpen(id); }} disabled={!editable || !detail}>
                <Pencil size={13} aria-hidden="true" /> Edit
              </button>
            </li>
          ))}
        </ul>
      )}
      {data.edits.length > 0 && (
        <details className="rme-history">
          <summary><History size={13} aria-hidden="true" /> Your recent changes ({data.edits.length})</summary>
          <ul>
            {data.edits.map((x, i) => (
              <li key={`${x.at}-${i}`}><time dateTime={x.at}>{dateTime(x.at)}</time><span>{x.description}</span></li>
            ))}
          </ul>
        </details>
      )}
      {Form && ctx && <Form key={open} ctx={ctx} />}
    </section>
  );
}
