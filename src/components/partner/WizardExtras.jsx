// Optional blocks of the "Add a property" wizard (collapsible so the steps stay light): nearby places, bed rows,
// restaurants, extra rate plans + inclusions of a room, and notices. Same look as the wizard (pi-* classes).
import { useId, useState } from 'react';
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { TextField } from '../Layout.jsx';
import { ResponsiveSelectField } from './ResponsiveSelectField.jsx';
import { FlagNote } from './ReviewFlags.jsx';
import {
  BED_TYPE_OPTIONS, EMPTY_NOTICE, EMPTY_RATE_PLAN, EMPTY_RESTAURANT, EXTRA_PLAN_KINDS, MASTER_LISTS, MAX_BED_ROWS,
  MAX_NEARBY_PLACES, NEARBY_PLACE_KINDS, NOTICE_SCOPES, PLAN_MEAL_CODES, masterLabel, validateNotice, validateRatePlan,
  validateRestaurant,
} from '../../lib/data/partner.js';
import {
  createNotice, createRatePlan, createRestaurant, deleteNotice, deleteRatePlan, deleteRestaurant, noticeBody, ratePlanBody,
  restaurantBody, restaurantFromApi, setPlanInclusions, updateRestaurant,
} from '../../lib/api/propertyWizardExtras.js';
import { formErrors } from '../../lib/api/properties.js';
import { toUserMessage } from '../../lib/api/userMessage.js';
import '../../styles/partnerWizard.css';

const errorsFrom = (problem) => formErrors(problem, {});
// These panels sit inside a step's <form>: Enter in their boxes must not submit the step.
const stopEnter = (event) => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault(); };
const rupees = (value) => `₹${Number(value ?? 0).toLocaleString('en-IN')}`;

/** A block that opens on demand. `badge`: short state shown in the head (e.g. "2 added"). */
/** `forceOpen`: kept open while it holds a problem, so the highlighted field can be seen. */
export function Collapsible({ title, subtitle, badge, defaultOpen = false, forceOpen = false, children }) {
  const [openState, setOpen] = useState(defaultOpen);
  const open = openState || forceOpen;
  const id = useId();
  return (
    <div className={`pwx-collapse ${open ? 'is-open' : ''}`}>
      <button type="button" className="pwx-collapse-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="pwx-collapse-text">
          <strong>{title}</strong>
          {subtitle && <small>{subtitle}</small>}
        </span>
        {badge && <span className="pwx-badge">{badge}</span>}
        <ChevronDown size={18} aria-hidden="true" className="pwx-chevron" />
      </button>
      {open && <div className="pwx-collapse-body" id={id}>{children}</div>}
    </div>
  );
}

/** Checkbox chips (pi-policy-check look). options: [[value, label]]. */
export function ChipChecks({ legend, options, value = [], onChange, error, flag, required = false, className = '' }) {
  const toggle = (option) => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  return (
    <fieldset className={`pi-field pi-policy-check-field span-all ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''} ${className}`}>
      <legend className="pi-label">{legend}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</legend>
      <div className="pi-policy-check-grid">
        {options.map(([option, label]) => (
          <label key={option} className={`pi-policy-check ${value.includes(option) ? 'is-on' : ''}`}>
            <input type="checkbox" checked={value.includes(option)} onChange={() => toggle(option)} aria-invalid={Boolean(error)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error && <span className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </fieldset>
  );
}

/** Bed type + count rows. */
export function BedRows({ label, hint, rows, onChange, error, flag, allowEmpty = false }) {
  const setRow = (index, key, value) => onChange(rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  return (
    <div className={`pwx-rows span-all ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''}`}>
      <div className="pwx-rows-head">
        <span className="pi-label">{label}</span>
        {hint && <small className="muted-xs">{hint}</small>}
      </div>
      {rows.map((row, index) => (
        <div className="pwx-row pwx-bed-row" key={index}>
          <ResponsiveSelectField label={`Bed type ${index + 1}`} value={row.bedType} onChange={(event) => setRow(index, 'bedType', event.target.value)} options={BED_TYPE_OPTIONS} />
          <TextField label="Count" type="number" min="1" max="20" inputMode="numeric" value={row.count}
            onChange={(event) => setRow(index, 'count', event.target.value.replace(/\D/g, '').slice(0, 2))} />
          <button type="button" className="pi-photo-remove pwx-row-remove" aria-label={`Remove bed row ${index + 1}`}
            disabled={!allowEmpty && rows.length === 1} onClick={() => onChange(rows.filter((_, i) => i !== index))}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
      {rows.length < MAX_BED_ROWS && (
        <button type="button" className="btn btn-light pwx-add" onClick={() => onChange([...rows, { bedType: '', count: '1' }])}>
          <Plus size={15} aria-hidden="true" />Add bed type
        </button>
      )}
      {error && <span className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </div>
  );
}

/** Nearby places (kind, name, distance km), at most 15. errors: `nearby-<i>-<field>`. */
export function NearbyPlacesEditor({ places, errors, onChange }) {
  const setPlace = (index, key, value) => onChange(places.map((place, i) => (i === index ? { ...place, [key]: value } : place)));
  const kindOptions = [['', 'Select kind'], ...NEARBY_PLACE_KINDS];
  return (
    <div className="pwx-rows">
      {places.length === 0 && <p className="pi-photo-empty">No nearby places added yet. This is optional.</p>}
      {places.map((place, index) => (
        <div className={`pwx-row pwx-place-row ${Object.keys(errors).some((key) => key.startsWith(`nearby-${index}-`)) ? 'has-error' : ''}`} key={index}>
          <ResponsiveSelectField label="Kind" required value={place.kind} onChange={(event) => setPlace(index, 'kind', event.target.value)} options={kindOptions} error={errors[`nearby-${index}-kind`]} />
          <TextField label="Name" required value={place.name} maxLength={100} onChange={(event) => setPlace(index, 'name', event.target.value)} placeholder="e.g. Pune Junction" error={errors[`nearby-${index}-name`]} />
          <TextField label="Distance (km)" required inputMode="decimal" value={place.distanceKm} maxLength={5}
            onChange={(event) => setPlace(index, 'distanceKm', event.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="e.g. 2.5" error={errors[`nearby-${index}-distanceKm`]} />
          <button type="button" className="pi-photo-remove pwx-row-remove" aria-label={`Remove nearby place ${index + 1}`} onClick={() => onChange(places.filter((_, i) => i !== index))}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
      {errors.nearbyPlaces && <span className="field-error" role="alert">{errors.nearbyPlaces}</span>}
      {places.length < MAX_NEARBY_PLACES && (
        <button type="button" className="btn btn-light pwx-add" onClick={() => onChange([...places, { kind: '', name: '', distanceKm: '' }])}>
          <Plus size={15} aria-hidden="true" />Add nearby place
        </button>
      )}
    </div>
  );
}

function PanelNotice({ notice }) {
  if (!notice) return null;
  return <p className={notice.kind === 'error' ? 'field-error' : 'pwx-ok'} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>;
}

// ------------------------------------------------------------------ restaurants
/** Restaurants of the property (add / edit / remove). onChange gets the amenities view the API answers with. */
export function RestaurantsPanel({ propertyId, restaurants, onChange }) {
  const [editing, setEditing] = useState(null); // null | 'new' | id
  const [form, setForm] = useState(EMPTY_RESTAURANT);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const cuisines = (MASTER_LISTS.cuisine ?? []).filter(([code]) => code);
  const diningModes = (MASTER_LISTS.diningMode ?? []).filter(([code]) => code);

  const open = (row) => { setForm(row ? restaurantFromApi(row) : { ...EMPTY_RESTAURANT }); setErrors({}); setNotice(null); setEditing(row ? row.id : 'new'); };
  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors(({ [key]: _removed, ...rest }) => rest); };
  const run = async (work, success) => {
    setBusy(true);
    setNotice(null);
    try {
      const view = await work();
      onChange(view);
      setNotice({ kind: 'success', text: success });
      return true;
    } catch (problem) {
      const found = errorsFrom(problem);
      setErrors(found);
      setNotice({ kind: 'error', text: Object.keys(found).length ? 'Fix the highlighted fields.' : toUserMessage(problem, { fallback: 'Could not save the restaurant.' }) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    const found = validateRestaurant(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    const ok = await run(() => (editing === 'new'
      ? createRestaurant(propertyId, restaurantBody(form))
      : updateRestaurant(propertyId, editing, restaurantBody(form))), `${form.name.trim()} saved.`);
    if (ok) setEditing(null);
  };
  const remove = (row) => {
    if (!window.confirm(`Remove ${row.name}?`)) return;
    run(() => deleteRestaurant(propertyId, row.id), `${row.name} removed.`);
  };

  return (
    <div className="pwx-panel" onKeyDown={stopEnter}>
      <PanelNotice notice={notice} />
      {restaurants.length > 0 && (
        <ul className="pi-room-list">
          {restaurants.map((row) => (
            <li key={row.id} className="pi-video-row">
              <div className="pi-video-meta">
                <strong>{row.name}</strong>
                <small>{[row.openingHours, (row.diningModes ?? []).map((code) => masterLabel('diningMode', code)).join(', ')].filter(Boolean).join(' · ')}</small>
              </div>
              <button type="button" className="btn btn-light" onClick={() => open(row)} disabled={busy}><Pencil size={14} aria-hidden="true" />Edit</button>
              <button type="button" className="pi-photo-remove" onClick={() => remove(row)} disabled={busy} aria-label={`Remove ${row.name}`}><Trash2 size={14} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <div className="pwx-subform">
          <div className="pi-grid">
            <TextField full label="Restaurant name" required value={form.name} maxLength={80} onChange={(event) => set('name', event.target.value)} error={errors.name} placeholder="e.g. The Courtyard Kitchen" />
            <TextField full as="textarea" rows={3} label="Description (optional)" value={form.description} maxLength={1000} onChange={(event) => set('description', event.target.value)} error={errors.description} hint={`${form.description.length} / 1000`} />
            <TextField label="Opening hours (optional)" value={form.openingHours} maxLength={60} onChange={(event) => set('openingHours', event.target.value)} error={errors.openingHours} placeholder="07:00 – 23:00" />
            <ChipChecks legend="Dining modes" required options={diningModes} value={form.diningModes} onChange={(value) => set('diningModes', value)} error={errors.diningModes} />
            <ChipChecks legend="Cuisines (optional)" options={cuisines} value={form.cuisines} onChange={(value) => set('cuisines', value)} error={errors.cuisines} />
          </div>
          <div className="pwx-subform-actions">
            <button type="button" className="btn btn-light" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save restaurant'}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-light pwx-add" onClick={() => open(null)} disabled={busy}><Plus size={15} aria-hidden="true" />Add restaurant</button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ rate plans of one room
/**
 * Extra plans (package / promotional / day use) of a saved room and the inclusions of each plan.
 * inclusions: GET .../information/inclusions (catalogue + plans) or null; onInclusions gets that view after a change.
 */
export function RoomRatePlansPanel({ propertyId, room, onPropertyChange, inclusions, onInclusions }) {
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [picking, setPicking] = useState(null); // plan id whose inclusions are open
  const [picked, setPicked] = useState([]);
  const plans = (room.ratePlans ?? []).filter((plan) => !plan.standard);
  const catalogue = inclusions?.catalogue ?? [];
  const planInclusions = (planId) => inclusions?.rooms?.find((item) => item.id === room.id)?.plans?.find((plan) => plan.id === planId)?.inclusions ?? [];

  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors(({ [key]: _removed, ...rest }) => rest); };
  const run = async (work, success) => {
    setBusy(true);
    setNotice(null);
    try {
      await work();
      setNotice({ kind: 'success', text: success });
      return true;
    } catch (problem) {
      const found = errorsFrom(problem);
      setErrors(found);
      setNotice({ kind: 'error', text: Object.keys(found).length ? 'Fix the highlighted fields.' : toUserMessage(problem, { fallback: 'That did not work. Please try again.' }) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    const found = validateRatePlan(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    const ok = await run(async () => onPropertyChange(await createRatePlan(propertyId, room.id, ratePlanBody(form))), `${form.name.trim()} added.`);
    if (ok) setForm(null);
  };
  const remove = (plan) => {
    if (!window.confirm(`Remove ${plan.name}?`)) return;
    run(async () => onPropertyChange(await deleteRatePlan(propertyId, room.id, plan.id)), `${plan.name} removed.`);
  };
  const openInclusions = (plan) => { setPicking(plan.id); setPicked(planInclusions(plan.id).map((row) => row.code)); setNotice(null); };
  const saveInclusions = async () => {
    const ok = await run(async () => onInclusions(await setPlanInclusions(propertyId, picking, picked)), 'Inclusions saved.');
    if (ok) setPicking(null);
  };

  return (
    <div className="pwx-panel" onKeyDown={stopEnter}>
      <PanelNotice notice={notice} />
      {plans.length > 0 ? (
        <ul className="pi-room-list">
          {plans.map((plan) => (
            <li key={plan.id} className="pwx-plan">
              <div className="pi-video-row">
                <div className="pi-video-meta">
                  <strong>{plan.name}</strong>
                  <small>
                    {EXTRA_PLAN_KINDS.find(([kind]) => kind === plan.kind)?.[1] ?? plan.kind} · {plan.code}
                    {plan.dayUseHours ? ` · ${plan.dayUseHours} h` : ''} · {rupees(plan.weekdayRate)} weekday · {rupees(plan.weekendRate)} weekend
                    {planInclusions(plan.id).length ? ` · ${planInclusions(plan.id).length} inclusion(s)` : ''}
                  </small>
                </div>
                {inclusions && <button type="button" className="btn btn-light" onClick={() => openInclusions(plan)} disabled={busy}>Inclusions</button>}
                <button type="button" className="pi-photo-remove" onClick={() => remove(plan)} disabled={busy} aria-label={`Remove ${plan.name}`}><Trash2 size={14} aria-hidden="true" /></button>
              </div>
              {picking === plan.id && (
                <div className="pwx-subform">
                  {catalogue.length
                    ? <ChipChecks legend={`What ${plan.name} includes`} options={catalogue.map((item) => [item.code, item.name])} value={picked} onChange={setPicked} />
                    : <p className="pi-photo-empty">No inclusions to choose from yet.</p>}
                  <div className="pwx-subform-actions">
                    <button type="button" className="btn btn-light" onClick={() => setPicking(null)} disabled={busy}>Cancel</button>
                    <button type="button" className="btn btn-primary" onClick={saveInclusions} disabled={busy || picked.length > 40}>{busy ? 'Saving…' : 'Save inclusions'}</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pi-photo-empty">Only the standard plans (room only and meal plans) so far. Extra plans are optional.</p>
      )}
      {form ? (
        <div className="pwx-subform">
          <div className="pi-grid">
            <ResponsiveSelectField label="Kind of plan" required value={form.kind} onChange={(event) => set('kind', event.target.value)} options={EXTRA_PLAN_KINDS} error={errors.kind} />
            <ResponsiveSelectField label="Meals" required value={form.code} onChange={(event) => set('code', event.target.value)} options={PLAN_MEAL_CODES} error={errors.code} />
            <TextField full label="Plan name" required value={form.name} maxLength={60} onChange={(event) => set('name', event.target.value)} error={errors.name} placeholder="e.g. Weekend Getaway Package" />
            {form.kind === 'DAY_USE' && (
              <TextField label="Hours of the stay" required type="number" min="1" max="23" value={form.dayUseHours} onChange={(event) => set('dayUseHours', event.target.value.replace(/\D/g, '').slice(0, 2))} error={errors.dayUseHours} />
            )}
            <TextField label="Weekday rate (₹, Sun–Thu)" required type="number" min="1" inputMode="decimal" value={form.weekdayRate} onChange={(event) => set('weekdayRate', event.target.value)} error={errors.weekdayRate} />
            <TextField label="Weekend rate (₹, Fri–Sat, optional)" type="number" min="1" inputMode="decimal" value={form.weekendRate} onChange={(event) => set('weekendRate', event.target.value)} error={errors.weekendRate} hint="Empty = same as weekday" />
            <TextField full as="textarea" rows={2} label="Description (optional)" value={form.description} maxLength={500} onChange={(event) => set('description', event.target.value)} error={errors.description} />
          </div>
          <div className="pwx-subform-actions">
            <button type="button" className="btn btn-light" onClick={() => setForm(null)} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Add plan'}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-light pwx-add" onClick={() => { setForm({ ...EMPTY_RATE_PLAN }); setErrors({}); setNotice(null); }} disabled={busy}>
          <Plus size={15} aria-hidden="true" />Add rate plan
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ notices
/** Notices for guests (optional). onChange gets the rules view the API answers with. */
export function NoticesPanel({ propertyId, notices, rooms, restaurants, today, onChange }) {
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const categories = [['', 'Select category'], ...(MASTER_LISTS.noticeCategory ?? []).filter(([code]) => code)];
  const roomOptions = [['', 'Select room type'], ...rooms.map((room) => [room.id, room.roomName ?? room.name])];
  const restaurantOptions = [['', 'Select restaurant'], ...restaurants.map((row) => [row.id, row.name])];

  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors(({ [key]: _removed, ...rest }) => rest); };
  const run = async (work, success) => {
    setBusy(true);
    setNotice(null);
    try {
      onChange(await work());
      setNotice({ kind: 'success', text: success });
      return true;
    } catch (problem) {
      const found = errorsFrom(problem);
      setErrors(found);
      setNotice({ kind: 'error', text: Object.keys(found).length ? 'Fix the highlighted fields.' : toUserMessage(problem, { fallback: 'Could not save the notice.' }) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    const found = validateNotice(form, today);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (await run(() => createNotice(propertyId, noticeBody(form)), 'Notice added.')) setForm(null);
  };
  const remove = (item) => {
    if (!window.confirm('Remove this notice?')) return;
    run(() => deleteNotice(propertyId, item.id), 'Notice removed.');
  };

  return (
    <div className="pwx-panel" onKeyDown={stopEnter}>
      <PanelNotice notice={notice} />
      {notices.length > 0 && (
        <ul className="pi-room-list">
          {notices.map((item) => (
            <li key={item.id} className="pi-video-row">
              <div className="pi-video-meta">
                <strong>{masterLabel('noticeCategory', item.category)} · {item.startsOn} to {item.endsOn}</strong>
                <small>{item.details}</small>
              </div>
              <button type="button" className="pi-photo-remove" onClick={() => remove(item)} disabled={busy} aria-label="Remove notice"><Trash2 size={14} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      {form ? (
        <div className="pwx-subform">
          <div className="pi-grid">
            <ResponsiveSelectField label="Category" required value={form.category} onChange={(event) => set('category', event.target.value)} options={categories} error={errors.category} />
            <ResponsiveSelectField label="Applies to" required value={form.scope} onChange={(event) => set('scope', event.target.value)} options={NOTICE_SCOPES} error={errors.scope} />
            {form.scope === 'ROOM' && <ResponsiveSelectField label="Room type" required value={form.roomTypeId} onChange={(event) => set('roomTypeId', event.target.value)} options={roomOptions} error={errors.roomTypeId} />}
            {form.scope === 'RESTAURANT' && <ResponsiveSelectField label="Restaurant" required value={form.restaurantId} onChange={(event) => set('restaurantId', event.target.value)} options={restaurantOptions} error={errors.restaurantId} />}
            <TextField label="From" required type="date" min={today} value={form.startsOn} onChange={(event) => set('startsOn', event.target.value)} error={errors.startsOn} />
            <TextField label="To" required type="date" min={form.startsOn || today} value={form.endsOn} onChange={(event) => set('endsOn', event.target.value)} error={errors.endsOn} />
            <TextField full as="textarea" rows={3} label="Notice text" required value={form.details} maxLength={500} onChange={(event) => set('details', event.target.value)} error={errors.details}
              hint={`${form.details.trim().length} / 500 · at least 10`} placeholder="e.g. The swimming pool is closed for maintenance." />
          </div>
          <div className="pwx-subform-actions">
            <button type="button" className="btn btn-light" onClick={() => setForm(null)} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Add notice'}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-light pwx-add" onClick={() => { setForm({ ...EMPTY_NOTICE }); setErrors({}); setNotice(null); }} disabled={busy}>
          <Plus size={15} aria-hidden="true" />Add notice
        </button>
      )}
    </div>
  );
}
