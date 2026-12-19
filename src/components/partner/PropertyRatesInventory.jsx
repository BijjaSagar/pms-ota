// Partner Hub > a property > Rates & Inventory. Every figure comes from the partner rates API
// (lib/api/rates.js); edits are saved through it. Sections with no backend support say "Coming soon".
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, AlertTriangle, BedDouble, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, RefreshCw, Tag, Trash2,
} from 'lucide-react';
import { currentPropertyId, propertyRatesSectionPath } from './paths.js';
import { ComingSoon } from './ComingSoon.jsx';
import { RATES_INVENTORY_SECTIONS } from '../../lib/data/ratesInventorySections.js';
import { formatStayDate, inr } from '../../lib/data/sampleBookings.js';
import {
  MAX_RATE, addExtrasBlackout, addRatesInventory, apiProblem, getRateDefaults, getRateExtras, getRatesCalendar,
  removeExtrasBlackout, saveRateDefaults, saveRateExtras, saveRatesCalendar,
} from '../../lib/api/rates.js';
import { fieldMessage } from '../../lib/api/client.js';
import { todayISO } from '../../lib/utils/date.js';
import '../../styles/partner-properties.css';
import '../../styles/partner-rates-inventory.css';

const DEFAULT_BENEFITS = [
  'Avoid missing advance booking demand because a night has no rates or rooms.',
  'Keep every future night bookable on TriponX without updating the calendar day by day.',
  'Update the latest rates and inventory anytime through the calendar screen.',
  'Once rates and inventory are updated on the calendar for a particular night, the defaults are no longer used for that night.',
];

const CHANNEL_LABELS = {
  B2C: 'B2C',
  MYBIZ: 'MYBIZ',
  B2B: 'B2B',
  CORPORATE_REP: 'CORPORATE REP',
  BUNDLES: 'BUNDLES',
  GCC: 'GCC',
  POS: 'POS',
  MY_PARTNER: 'MY PARTNER',
  MYPARTNER_CUG: 'MYPARTNER CUG',
};
const channelLabel = (code) => CHANNEL_LABELS[code] ?? String(code).replace(/_/g, ' ');

const EARLY_TIMES = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00'];
const LATE_TIMES = ['12:00', '13:00', '14:00', '15:00', '16:00'];
const EXTRA_STEPS = [
  { id: 'ri-extra-time', title: 'Configure Time', description: 'Set early check-in and late checkout timings.' },
  { id: 'ri-extra-price', title: 'Define Price', description: 'Assign flat rates or day-rate percentages.' },
  { id: 'ri-extra-rooms', title: 'Set Room & Inventory Controls', description: 'Configure room availability and inventory controls.' },
];

const CALENDAR_DAYS = 7;
// The calendar is view-only for now: every field shows its value but can't be changed or saved.
const CALENDAR_READ_ONLY = true;
// Default rates & inventory stay editable.
const DEFAULTS_READ_ONLY = false;
const MAX_EXTRA_PRICE = 100000;
const MAX_DAILY_SLOTS = 999;
const MAX_ADD_UNITS = 999;

// ---------------------------------------------------------------- helpers

const utcDate = (iso) => new Date(`${iso}T00:00:00Z`);
const shiftIso = (iso, days) => {
  const date = utcDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const weekdayOf = (iso) => new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' }).format(utcDate(iso));
const longLabelOf = (iso) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(utcDate(iso));
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const isBlank = (value) => value === '' || value === null || value === undefined;
const isAbort = (error) => error?.name === 'AbortError';

/** Rupees: 1 .. MAX_RATE with at most 2 decimals. Returns '' when fine. */
function rateProblem(value, label, { min = 1, max = MAX_RATE } = {}) {
  if (isBlank(value)) return `Enter the ${label}.`;
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return `${label} must be a number with at most 2 decimals.`;
  const amount = Number(text);
  if (amount < min) return `${label} must be at least ${inr(min)}.`;
  if (amount > max) return `${label} must not be more than ${inr(max)}.`;
  return '';
}

/** Whole number min .. max. Returns '' when fine. */
function intProblem(value, label, min, max) {
  if (isBlank(value)) return `Enter ${label}.`;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return `${label} must be a whole number.`;
  const amount = Number(text);
  if (amount < min) return `${label} must be at least ${min}.`;
  if (amount > max) return `${label} must not be more than ${max}.`;
  return '';
}

/**
 * Loads `fetcher(signal)` when `deps` change; aborts the previous request and ignores stale answers.
 * Returns { data, setData, loading, error, reload }.
 */
function useApiLoad(fetcher, deps) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const requestRef = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fetcher, deps);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestRef.current;
    const stale = () => controller.signal.aborted || requestId !== requestRef.current;
    setLoading(true);
    setError('');
    run(controller.signal)
      .then((result) => { if (!stale()) setData(result); })
      .catch((problem) => { if (!stale() && !isAbort(problem)) setError(apiProblem(problem, 'Unable to load this right now.')); })
      .finally(() => { if (!stale()) setLoading(false); });
    return () => controller.abort();
  }, [run, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { data, setData, loading, error, reload };
}

// ---------------------------------------------------------------- small UI pieces

function YesNoRadioGroup({ name, label, value, onChange, disabled }) {
  return (
    <fieldset className="ri-yesno" disabled={disabled}>
      <legend>{label}</legend>
      <div className="ri-segments">
        {[{ option: 'Yes', checked: true }, { option: 'No', checked: false }].map(({ option, checked }) => (
          <label key={option} className={`ri-segment ${value === checked ? 'is-on' : ''}`}>
            <input type="radio" className="sr-only" name={name} checked={value === checked}
              onChange={() => onChange(checked)} />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TextNumberField({ label, value, onChange, error, min, max, step, placeholder, id }) {
  return (
    <label className="ri-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} className="ri-input" type="number" inputMode="decimal" min={min} max={max} step={step}
        placeholder={placeholder} value={value ?? ''} aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)} />
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </label>
  );
}

function PanelHeader({ title, description, action }) {
  return (
    <div className="ri-panel-head">
      <div className="ri-panel-head-copy">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {action ? <div className="ri-panel-head-action">{action}</div> : null}
    </div>
  );
}

function LoadState({ loading, error, onRetry, label }) {
  if (error) {
    return (
      <div className="pi-notice is-error" role="alert">
        <AlertCircle size={16} aria-hidden="true" />
        <span>{error}</span>
        <button type="button" className="btn btn-light btn-sm" onClick={onRetry} style={{ marginLeft: 'auto' }}>
          <RefreshCw size={14} aria-hidden="true" />Retry
        </button>
      </div>
    );
  }
  if (loading) return <p className="ri-empty" role="status">Loading {label}…</p>;
  return null;
}

function Notice({ tone = 'success', children }) {
  if (!children) return null;
  const Icon = tone === 'error' ? AlertCircle : CheckCircle2;
  return (
    <div className={`pi-notice is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={16} aria-hidden="true" /><span>{children}</span>
    </div>
  );
}

const NO_ROOMS = 'Add a room type with an active rate plan in Property Information > Rooms & rate plans first.';

// ---------------------------------------------------------------- calendar

const rateKey = (planId, date) => `${planId}|${date}`;
const invKey = (roomId, date) => `${roomId}|${date}`;

function ManageRatesPanel({ propertyId }) {
  const [channel, setChannel] = useState('B2C');
  const [from, setFrom] = useState(null); // null: the API's today
  const [selectedDate, setSelectedDate] = useState('');
  const [expandedRooms, setExpandedRooms] = useState(() => new Set());
  const [rateDrafts, setRateDrafts] = useState({}); // key -> { rate?, singleRate? } (strings)
  const [invDrafts, setInvDrafts] = useState({}); // key -> { rooms?, stopSell? }
  const [serverErrors, setServerErrors] = useState({}); // `${kind}|${key}|${field}` -> message
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ tone: 'success', text: '' });
  const [adding, setAdding] = useState(false);
  const [addUnits, setAddUnits] = useState('1');
  const [addError, setAddError] = useState('');

  const { data, loading, error, reload } = useApiLoad(
    (signal) => getRatesCalendar(propertyId, { from: from ?? undefined, days: CALENDAR_DAYS, channel }, { signal }),
    [propertyId, from, channel],
  );

  const dates = data?.dates ?? [];
  const rooms = data?.rooms ?? [];
  const channels = data?.channels?.length ? data.channels : Object.keys(CHANNEL_LABELS);
  const today = data?.today ?? todayISO();

  // Keep the highlighted date on an editable night of the week on screen.
  useEffect(() => {
    if (!dates.length) return;
    if (!dates.some((d) => d.date === selectedDate && d.editable)) {
      setSelectedDate((dates.find((d) => d.editable) ?? dates[0]).date);
    }
  }, [dates, selectedDate]);

  const rateIndex = useMemo(() => {
    const map = new Map();
    rooms.forEach((room) => room.plans.forEach((plan) => plan.rates.forEach((night) => {
      map.set(rateKey(plan.id, night.date), { night, plan, room });
    })));
    return map;
  }, [rooms]);
  const invIndex = useMemo(() => {
    const map = new Map();
    rooms.forEach((room) => room.inventory.forEach((night) => map.set(invKey(room.id, night.date), { night, room })));
    return map;
  }, [rooms]);

  const changeCount = Object.values(rateDrafts).reduce((n, d) => n + Object.keys(d).length, 0)
    + Object.values(invDrafts).reduce((n, d) => n + Object.keys(d).length, 0);
  const dirty = changeCount > 0;

  // Client-side checks, the same rules the API applies.
  const clientErrors = useMemo(() => {
    const errors = {};
    Object.entries(rateDrafts).forEach(([key, draft]) => {
      const entry = rateIndex.get(key);
      if (!entry) return;
      const rate = draft.rate ?? String(entry.night.rate);
      const single = draft.singleRate ?? String(entry.night.singleRate);
      const rateMsg = rateProblem(rate, '2-guest rate');
      const singleMsg = rateProblem(single, '1-guest rate');
      if (rateMsg) errors[`rate|${key}|rate`] = rateMsg;
      if (singleMsg) errors[`rate|${key}|singleRate`] = singleMsg;
      else if (!rateMsg && Number(single) > Number(rate)) errors[`rate|${key}|singleRate`] = 'The 1-guest rate must not be more than the 2-guest rate.';
    });
    Object.entries(invDrafts).forEach(([key, draft]) => {
      const entry = invIndex.get(key);
      if (!entry || draft.rooms === undefined) return;
      const msg = intProblem(draft.rooms, 'rooms to sell', 0, entry.room.roomCount);
      if (msg) errors[`inv|${key}|rooms`] = msg;
      else if (Number(draft.rooms) < entry.night.held) {
        errors[`inv|${key}|rooms`] = `${plural(entry.night.held, 'room')} already booked that night; you can’t sell fewer.`;
      }
    });
    return errors;
  }, [rateDrafts, invDrafts, rateIndex, invIndex]);
  const hasClientErrors = Object.keys(clientErrors).length > 0;
  const errorFor = (id) => clientErrors[id] || serverErrors[id] || '';

  const clearServerError = (id) => setServerErrors((current) => {
    if (!current[id]) return current;
    const next = { ...current };
    delete next[id];
    return next;
  });

  const editRate = (planId, date, field, value) => {
    const key = rateKey(planId, date);
    const original = String(rateIndex.get(key)?.night[field] ?? '');
    setRateDrafts((current) => {
      const draft = { ...(current[key] ?? {}) };
      if (value === original) delete draft[field];
      else draft[field] = value;
      const next = { ...current };
      if (Object.keys(draft).length) next[key] = draft; else delete next[key];
      return next;
    });
    clearServerError(`rate|${key}|${field}`);
    setNotice({ tone: 'success', text: '' });
  };

  const editInventory = (roomId, date, field, value) => {
    const key = invKey(roomId, date);
    const night = invIndex.get(key)?.night;
    const original = field === 'stopSell' ? Boolean(night?.stopSell) : String(night?.rooms ?? '');
    setInvDrafts((current) => {
      const draft = { ...(current[key] ?? {}) };
      if (value === original) delete draft[field];
      else draft[field] = value;
      const next = { ...current };
      if (Object.keys(draft).length) next[key] = draft; else delete next[key];
      return next;
    });
    clearServerError(`inv|${key}|${field}`);
    setNotice({ tone: 'success', text: '' });
  };

  const discard = () => {
    setRateDrafts({});
    setInvDrafts({});
    setServerErrors({});
    setNotice({ tone: 'success', text: '' });
  };

  const save = async () => {
    if (CALENDAR_READ_ONLY || !dirty || hasClientErrors || saving) return;
    const rateKeys = Object.keys(rateDrafts);
    const invKeys = Object.keys(invDrafts);
    const body = {
      channel,
      rates: rateKeys.map((key) => {
        const { night, plan } = rateIndex.get(key);
        const draft = rateDrafts[key];
        return {
          ratePlanId: plan.id,
          date: night.date,
          rate: Number(draft.rate ?? night.rate),
          singleRate: Number(draft.singleRate ?? night.singleRate),
        };
      }),
      inventory: invKeys.map((key) => {
        const { night, room } = invIndex.get(key);
        const draft = invDrafts[key];
        return {
          roomTypeId: room.id,
          date: night.date,
          ...(draft.rooms !== undefined ? { rooms: Number(draft.rooms) } : {}),
          ...(draft.stopSell !== undefined ? { stopSell: Boolean(draft.stopSell) } : {}),
        };
      }),
    };
    if (!body.rates.length) delete body.rates;
    if (!body.inventory.length) delete body.inventory;

    setSaving(true);
    setNotice({ tone: 'success', text: '' });
    setServerErrors({});
    try {
      await saveRatesCalendar(propertyId, body);
      setRateDrafts({});
      setInvDrafts({});
      setNotice({ tone: 'success', text: `Saved ${plural(changeCount, 'change')}.` });
      reload();
    } catch (problem) {
      // Field errors come back as rates.<i>.<field> / inventory.<i>.<field>: put them under the right cell.
      const mapped = {};
      Object.entries(problem?.fieldErrors ?? {}).forEach(([field, message]) => {
        const match = /^(rates|inventory)\.(\d+)\.?(\w+)?$/.exec(field);
        if (!match) return;
        const [, kind, index, name] = match;
        const key = kind === 'rates' ? rateKeys[Number(index)] : invKeys[Number(index)];
        if (!key) return;
        const known = ['rate', 'singleRate', 'rooms'].includes(name);
        const cellField = known ? name : (kind === 'rates' ? 'rate' : 'rooms');
        const label = { rate: '2-guest rate', singleRate: '1-guest rate', rooms: 'Rooms' }[name] ?? 'This night';
        mapped[`${kind === 'rates' ? 'rate' : 'inv'}|${key}|${cellField}`] = /^[A-Z]/.test(message) ? message : `${label} ${message}`;
      });
      setServerErrors(mapped);
      setNotice({ tone: 'error', text: apiProblem(problem, 'Could not save your changes. Please try again.') });
    } finally {
      setSaving(false);
    }
  };

  const addInventory = async (event) => {
    event.preventDefault();
    if (CALENDAR_READ_ONLY) return;
    const msg = intProblem(addUnits, 'rooms to add', 1, MAX_ADD_UNITS);
    if (msg) { setAddError(msg); return; }
    setAddError('');
    setSaving(true);
    setNotice({ tone: 'success', text: '' });
    try {
      const result = await addRatesInventory(propertyId, { dates: [selectedDate], units: Number(addUnits) });
      const capped = (result?.updated ?? []).filter((row) => row.capped).map((row) => row.name);
      setNotice({
        tone: 'success',
        text: `Added ${plural(Number(addUnits), 'room')} on ${longLabelOf(selectedDate)}.${capped.length ? ` ${capped.join(', ')} reached the number of rooms the property has.` : ''}`,
      });
      setAdding(false);
      setAddUnits('1');
      reload();
    } catch (problem) {
      setAddError(apiProblem(problem, 'Could not add inventory. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleRoom = (roomId) => setExpandedRooms((previous) => {
    const next = new Set(previous);
    if (next.has(roomId)) next.delete(roomId); else next.add(roomId);
    return next;
  });
  const allExpanded = rooms.length > 0 && expandedRooms.size === rooms.length;
  const toggleAll = () => setExpandedRooms(allExpanded ? new Set() : new Set(rooms.map(({ id }) => id)));

  const shownFrom = data?.from ?? from ?? today;
  const canGoBack = Boolean(data) && shownFrom > today;
  const navLocked = dirty || saving;
  const goWeek = (direction) => {
    const next = shiftIso(shownFrom, direction * CALENDAR_DAYS);
    setFrom(next < today ? today : next);
  };

  return (
    <section className="ri-card ri-calendar">
      <div className="ri-card-head">
        <div>
          <h4>Rooms &amp; rates calendar</h4>
          <p>
            {data ? `${formatStayDate(data.from)} – ${formatStayDate(data.to)}. ` : ''}
            Past nights are read-only. Rooms to sell apply to every sales category.
          </p>
        </div>
        <span className="ri-badge">{channelLabel(channel)}</span>
      </div>
      <div className="ri-chip-row" role="group" aria-label="Sales categories">
        {channels.map((code) => (
          <button key={code} type="button"
            className={`ri-chip ${channel === code ? 'is-on' : ''}`}
            aria-pressed={channel === code}
            disabled={navLocked && channel !== code}
            onClick={() => setChannel(code)}>
            {channelLabel(code)}
          </button>
        ))}
      </div>

      <div className="ri-cal-toolbar">
        <span className="ri-cal-hint">
          {selectedDate ? <>Highlighted date: <strong>{longLabelOf(selectedDate)}</strong></> : null}
          {navLocked && dirty ? <> · Save or discard your changes to switch week or category.</> : null}
        </span>
        <div className="ri-cal-actions">
          <button type="button" className="btn btn-light btn-sm" aria-label="Previous 7 nights"
            disabled={!canGoBack || navLocked || loading} onClick={() => goWeek(-1)}>
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-light btn-sm" aria-label="Next 7 nights"
            disabled={!data || navLocked || loading} onClick={() => goWeek(1)}>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-light btn-sm" onClick={toggleAll} disabled={!rooms.length}>
            {allExpanded ? 'Collapse All Rooms & Rate Plans' : 'Expand All Rooms & Rate Plans'}
          </button>
          <button type="button" className="btn btn-dark btn-sm" aria-expanded={adding}
            disabled={CALENDAR_READ_ONLY || !rooms.length || !selectedDate || navLocked}
            onClick={() => { setAdding((open) => !open); setAddError(''); }}>
            Add Inventory on Highlighted Date
          </button>
        </div>
      </div>

      {adding && (
        <form className="ri-add-form" onSubmit={addInventory} noValidate>
          <TextNumberField id="ri-add-units" label={`Rooms to add on ${longLabelOf(selectedDate)} (every room type)`}
            value={addUnits} min={1} max={MAX_ADD_UNITS} step={1} error={addError}
            onChange={(value) => { setAddUnits(value); setAddError(''); }} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            {saving ? 'Adding…' : 'Add inventory'}
          </button>
          <button type="button" className="btn btn-light btn-sm" disabled={saving} onClick={() => setAdding(false)}>Cancel</button>
        </form>
      )}

      <Notice tone={notice.tone}>{notice.text}</Notice>
      <LoadState loading={loading && !data} error={error} onRetry={reload} label="rates & inventory" />

      {data && !rooms.length ? <p className="ri-empty">{NO_ROOMS}</p> : null}

      {data && rooms.length > 0 ? (
        <div className="ri-table-wrap" aria-busy={loading || saving}>
          <table className="ri-table ri-calendar-table">
            <thead>
              <tr>
                <th scope="col">Room / rate plan</th>
                {dates.map(({ date, editable }) => (
                  <th scope="col" key={date} className={selectedDate === date ? 'is-selected' : ''}>
                    <button type="button" className="ri-date-head-btn"
                      aria-pressed={selectedDate === date} disabled={!editable}
                      onClick={() => setSelectedDate(date)}>
                      <span className="ri-date-weekday">{weekdayOf(date)}</span>
                      <span className="ri-cell-sub">{formatStayDate(date)}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => {
                const expanded = expandedRooms.has(room.id);
                return (
                  <Fragment key={room.id}>
                    <tr className="ri-room-date-row">
                      <th scope="row" data-label="Room / rate plan">
                        <button type="button" className="ri-room-btn" aria-expanded={expanded}
                          aria-controls={`room-rates-${room.id}`}
                          onClick={() => toggleRoom(room.id)}>
                          <span>
                            <strong>{room.name}</strong>
                            <span className="ri-cell-sub">{plural(room.roomCount, 'room')} · min {plural(room.minNights, 'night')}</span>
                          </span>
                          <span className="ri-room-chevron" aria-hidden="true">{expanded ? '−' : '+'}</span>
                        </button>
                      </th>
                      {room.inventory.map((night) => (
                        <td data-label={formatStayDate(night.date)} key={night.date}>
                          <span className={`ri-inv-cell ${night.available === 0 ? 'is-zero' : ''}`}>
                            <span className="ri-inv-main">
                              {night.available === 0 && <AlertTriangle size={13} className="ri-inv-warn" aria-label="No rooms available" />}
                              <strong>{night.available}</strong>
                            </span>
                            <span className="ri-date-sub">{night.stopSell ? 'Stop sell' : `${night.sold} sold`}</span>
                          </span>
                        </td>
                      ))}
                    </tr>
                    {expanded && (
                      <tr className="ri-room-detail-row" id={`room-rates-${room.id}`}>
                        <td colSpan={dates.length + 1}>
                          <div className="ri-plan-stack">
                            <section className="ri-plan-block" aria-label={`${room.name} inventory`}>
                              <div className="ri-plan-bar">
                                <span className="ri-plan-name">Inventory (all sales categories)</span>
                                <span className="ri-status-chip is-editable">Up to {plural(room.roomCount, 'room')}</span>
                              </div>
                              <div className="ri-rate-line">
                                <span className="ri-rate-label">Rooms to sell</span>
                                {room.inventory.map((night) => {
                                  const key = invKey(room.id, night.date);
                                  const editable = dates.find((d) => d.date === night.date)?.editable;
                                  const value = invDrafts[key]?.rooms ?? String(night.rooms);
                                  const cellError = errorFor(`inv|${key}|rooms`);
                                  return (
                                    <span className="ri-rate-cell" key={night.date} data-label={formatStayDate(night.date)}>
                                      {editable ? (
                                        <>
                                          <input className="ri-input ri-price-input" type="number" min={Math.max(0, night.held)}
                                            max={room.roomCount} step={1} inputMode="numeric" disabled={CALENDAR_READ_ONLY || saving}
                                            aria-label={`${room.name} rooms to sell ${formatStayDate(night.date)}`}
                                            aria-invalid={Boolean(cellError)}
                                            value={value}
                                            onChange={(event) => editInventory(room.id, night.date, 'rooms', event.target.value)} />
                                          {cellError ? <span className="field-error" role="alert">{cellError}</span> : null}
                                        </>
                                      ) : <span className="ri-price">{night.rooms}</span>}
                                    </span>
                                  );
                                })}
                              </div>
                              <div className="ri-rate-line">
                                <span className="ri-rate-label">Stop sell</span>
                                {room.inventory.map((night) => {
                                  const key = invKey(room.id, night.date);
                                  const editable = dates.find((d) => d.date === night.date)?.editable;
                                  const checked = invDrafts[key]?.stopSell ?? Boolean(night.stopSell);
                                  return (
                                    <span className="ri-rate-cell" key={night.date} data-label={formatStayDate(night.date)}>
                                      <input type="checkbox" checked={checked} disabled={CALENDAR_READ_ONLY || !editable || saving}
                                        aria-label={`${room.name} stop sell ${formatStayDate(night.date)}`}
                                        onChange={(event) => editInventory(room.id, night.date, 'stopSell', event.target.checked)} />
                                    </span>
                                  );
                                })}
                              </div>
                            </section>
                            {room.plans.length === 0 ? (
                              <p className="ri-empty">No active rate plan for this room type.</p>
                            ) : room.plans.map((plan) => (
                              <section className="ri-plan-block" key={plan.id} aria-label={`${plan.name} rates`}>
                                <div className="ri-plan-bar">
                                  <span className="ri-plan-name">{plan.name || plan.code}</span>
                                  <span className="ri-status-chip is-editable">{channelLabel(channel)}</span>
                                </div>
                                {[
                                  { field: 'rate', label: '2 Guests – Base Rate' },
                                  { field: 'singleRate', label: '1 Guest' },
                                ].map(({ field, label }) => (
                                  <div className="ri-rate-line" key={field}>
                                    <span className="ri-rate-label">{label}</span>
                                    {plan.rates.map((night) => {
                                      const key = rateKey(plan.id, night.date);
                                      const editable = dates.find((d) => d.date === night.date)?.editable;
                                      const value = rateDrafts[key]?.[field] ?? String(night[field]);
                                      const cellError = errorFor(`rate|${key}|${field}`);
                                      return (
                                        <span className="ri-rate-cell" key={night.date} data-label={formatStayDate(night.date)}>
                                          {editable ? (
                                            <>
                                              <input className="ri-input ri-price-input" type="number" min="1" max={MAX_RATE}
                                                step="0.01" inputMode="decimal" disabled={CALENDAR_READ_ONLY || saving}
                                                aria-label={`${room.name} ${plan.name} ${label} ${formatStayDate(night.date)}`}
                                                aria-invalid={Boolean(cellError)}
                                                title={night.source === 'default' ? 'From your default rates' : 'Set on the calendar'}
                                                value={value}
                                                onChange={(event) => editRate(plan.id, night.date, field, event.target.value)} />
                                              {cellError ? <span className="field-error" role="alert">{cellError}</span> : null}
                                            </>
                                          ) : <span className="ri-price">{inr(night[field])}</span>}
                                        </span>
                                      );
                                    })}
                                  </div>
                                ))}
                              </section>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {data && rooms.length > 0 ? (
        <div className="ri-cal-toolbar">
          <span className="ri-cal-hint">
            {dirty ? `${plural(changeCount, 'unsaved change')}` : 'No unsaved changes.'}
            {hasClientErrors ? ' Fix the highlighted values to save.' : ''}
          </span>
          <div className="ri-cal-actions">
            <button type="button" className="btn btn-light btn-sm" disabled={CALENDAR_READ_ONLY || !dirty || saving} onClick={discard}>Discard</button>
            <button type="button" className="btn btn-dark btn-sm" disabled={CALENDAR_READ_ONLY || !dirty || hasClientErrors || saving} onClick={save}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------- paid early / late

const EXTRA_KEYS = [
  'earlyEnabled', 'earlyTime', 'earlyPriceMode', 'earlyFlatPrice', 'earlyPercent', 'earlyDailySlots',
  'lateEnabled', 'lateTime', 'latePriceMode', 'lateFlatPrice', 'latePercent', 'lateDailySlots',
];

const extrasForm = (data) => ({
  ...Object.fromEntries(EXTRA_KEYS.map((key) => [key, typeof data[key] === 'number' ? String(data[key]) : data[key]])),
  roomLimits: (data.roomLimits ?? []).map((room) => ({ ...room, value: room.rooms === null ? '' : String(room.rooms) })),
});

function extrasProblems(form) {
  const errors = {};
  ['early', 'late'].forEach((side) => {
    if (form[`${side}PriceMode`] === 'flat') {
      const msg = rateProblem(form[`${side}FlatPrice`], 'Flat rate', { min: 0, max: MAX_EXTRA_PRICE });
      if (msg) errors[`${side}FlatPrice`] = msg;
    } else {
      const msg = intProblem(form[`${side}Percent`], 'Percentage', 1, 100);
      if (msg) errors[`${side}Percent`] = msg;
    }
    const slots = intProblem(form[`${side}DailySlots`], 'Slots per day', 0, MAX_DAILY_SLOTS);
    if (slots) errors[`${side}DailySlots`] = slots;
  });
  form.roomLimits.forEach((room, index) => {
    if (room.value === '' && room.rooms === null) return; // no limit, unchanged
    const msg = intProblem(room.value, 'Rooms', 0, room.roomCount);
    if (msg) errors[`roomLimits.${index}.rooms`] = msg;
  });
  return errors;
}

function PaidExtrasPanel({ propertyId }) {
  const { data, setData, loading, error, reload } = useApiLoad(
    (signal) => getRateExtras(propertyId, { signal }),
    [propertyId],
  );
  const [form, setForm] = useState(null);
  const [activeStep, setActiveStep] = useState(EXTRA_STEPS[0].id);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ tone: 'success', text: '' });
  const [draft, setDraft] = useState({ from: '', to: '', reason: '' });
  const [blackoutError, setBlackoutError] = useState('');
  const [blackoutBusy, setBlackoutBusy] = useState('');
  const [blackouts, setBlackouts] = useState([]);

  // A load or a save resets the form; blackouts are kept apart so adding one never drops unsaved settings.
  useEffect(() => {
    if (!data) return;
    setForm(extrasForm(data));
    setBlackouts(data.blackouts ?? []);
  }, [data]);

  const errors = useMemo(() => (form ? extrasProblems(form) : {}), [form]);
  const errorFor = (field, label) => (showErrors && errors[field]) || fieldMessage(serverError, field, label);

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice({ tone: 'success', text: '' });
  };
  const updateLimit = (index, value) => {
    setForm((current) => ({
      ...current,
      roomLimits: current.roomLimits.map((room, i) => (i === index ? { ...room, value } : room)),
    }));
    setNotice({ tone: 'success', text: '' });
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form || saving) return;
    setShowErrors(true);
    if (Object.keys(errors).length) return;
    const body = {
      earlyEnabled: Boolean(form.earlyEnabled),
      earlyTime: form.earlyTime,
      earlyPriceMode: form.earlyPriceMode,
      earlyFlatPrice: Number(form.earlyFlatPrice),
      earlyPercent: Number(form.earlyPercent),
      earlyDailySlots: Number(form.earlyDailySlots),
      lateEnabled: Boolean(form.lateEnabled),
      lateTime: form.lateTime,
      latePriceMode: form.latePriceMode,
      lateFlatPrice: Number(form.lateFlatPrice),
      latePercent: Number(form.latePercent),
      lateDailySlots: Number(form.lateDailySlots),
      roomLimits: form.roomLimits
        .filter((room) => room.value !== '')
        .map((room) => ({ roomTypeId: room.roomTypeId, rooms: Number(room.value) })),
    };
    setSaving(true);
    setServerError(null);
    setNotice({ tone: 'success', text: '' });
    try {
      const saved = await saveRateExtras(propertyId, body);
      setData(saved);
      setShowErrors(false);
      setNotice({ tone: 'success', text: 'Paid early check-in / late check-out settings saved.' });
    } catch (problem) {
      setServerError(problem);
      setNotice({ tone: 'error', text: apiProblem(problem, 'Could not save the settings. Please try again.') });
    } finally {
      setSaving(false);
    }
  };

  const addBlackout = async (event) => {
    event.preventDefault();
    if (!draft.from || !draft.to) { setBlackoutError('Choose both a from and a to date.'); return; }
    if (draft.from < todayISO()) { setBlackoutError('The from date must be today or later.'); return; }
    if (draft.to < draft.from) { setBlackoutError('The to date must be on or after the from date.'); return; }
    if (draft.reason.trim().length > 100) { setBlackoutError('Keep the reason under 100 characters.'); return; }
    setBlackoutBusy('add');
    setBlackoutError('');
    try {
      const created = await addExtrasBlackout(propertyId, {
        from: draft.from, to: draft.to, ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
      });
      setBlackouts((current) => [...current, created].sort((a, b) => a.from.localeCompare(b.from)));
      setDraft({ from: '', to: '', reason: '' });
    } catch (problem) {
      setBlackoutError(fieldMessage(problem, 'from', 'From date') || fieldMessage(problem, 'to', 'To date')
        || fieldMessage(problem, 'reason', 'Reason') || apiProblem(problem, 'Could not add the blackout dates.'));
    } finally {
      setBlackoutBusy('');
    }
  };

  const removeBlackout = async (id) => {
    setBlackoutBusy(id);
    setBlackoutError('');
    try {
      await removeExtrasBlackout(propertyId, id);
      setBlackouts((current) => current.filter((b) => b.id !== id));
    } catch (problem) {
      setBlackoutError(apiProblem(problem, 'Could not remove the blackout dates.'));
    } finally {
      setBlackoutBusy('');
    }
  };

  if (!form) return <LoadState loading={loading} error={error} onRetry={reload} label="paid early check-in / late check-out settings" />;

  const pricePreview = (side, dayLabel, timeLabel) => (form[`${side}PriceMode`] === 'flat'
    ? { value: rateProblem(form[`${side}FlatPrice`], 'x', { min: 0, max: MAX_EXTRA_PRICE }) ? '–' : inr(Number(form[`${side}FlatPrice`])), note: `Flat charge · ${timeLabel}` }
    : { value: `${form[`${side}Percent`] || '–'}%`, note: `of the ${dayLabel} day's room rate · ${timeLabel}` });
  const earlyPreview = pricePreview('early', 'check-in', `arrival ${form.earlyTime}`);
  const latePreview = pricePreview('late', 'check-out', `departure ${form.lateTime}`);

  return (
    <div className="ri-stack">
    <form className="ri-stack" onSubmit={save} noValidate>
      {!data?.configured ? (
        <div className="pi-notice is-info" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <span>You haven’t saved your own settings yet, so the standard TriponX prices shown below apply. Save to use your own.</span>
        </div>
      ) : null}

      <div className="ri-steps" role="group" aria-label="Setup in 3 easy steps">
        {EXTRA_STEPS.map((step, index) => (
          <a key={step.id} href={`#${step.id}`}
            className={`ri-step ${activeStep === step.id ? 'is-current' : ''}`}
            aria-current={activeStep === step.id ? 'step' : undefined}
            onClick={() => setActiveStep(step.id)}>
            <span className="ri-step-num">{index + 1}</span>
            <span className="ri-step-copy">
              <strong>{step.title}</strong>
              <span>{step.description}</span>
            </span>
          </a>
        ))}
      </div>

      <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'contents' }}>
        <section className="ri-card ri-extra-section" id="ri-extra-time">
          <div className="ri-card-head">
            <div><h4>Configure time</h4><p>Enable paid extra hours and choose arrival and departure times.</p></div>
            <span className="ri-badge">Step 1</span>
          </div>
          <div className="ri-grid-2 ri-extra-grid">
            {[
              { side: 'early', title: 'Set early check-in', label: 'Paid early check-in', timeLabel: 'Early check-in time', times: EARLY_TIMES },
              { side: 'late', title: 'Set late check-out', label: 'Paid late check-out', timeLabel: 'Late check-out time', times: LATE_TIMES },
            ].map(({ side, title, label, timeLabel, times }) => (
              <div className={`ri-extra-block ${form[`${side}Enabled`] ? '' : 'is-off'}`} key={side}>
                <div className="ri-extra-block-head">
                  <h5>{title}</h5>
                  <YesNoRadioGroup name={`${side}-enabled`} label={label} value={form[`${side}Enabled`]}
                    onChange={(enabled) => update(`${side}Enabled`, enabled)} />
                </div>
                <label className="ri-field">
                  <span>{timeLabel}</span>
                  <select className="ri-input" value={form[`${side}Time`]} disabled={!form[`${side}Enabled`]}
                    onChange={(event) => update(`${side}Time`, event.target.value)}>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
              </div>
            ))}
          </div>
        </section>

        <section className="ri-card ri-extra-section" id="ri-extra-price">
          <div className="ri-card-head">
            <div><h4>Define price</h4><p>Choose a flat rate or a percentage of the applicable day rate.</p></div>
            <span className="ri-badge">Step 2</span>
          </div>
          <div className="ri-grid-2 ri-extra-grid">
            {[
              { side: 'early', title: 'Early check-in price', day: 'Check-in', preview: earlyPreview },
              { side: 'late', title: 'Late check-out price', day: 'Check-out', preview: latePreview },
            ].map(({ side, title, day, preview }) => (
              <div className={`ri-extra-block ${form[`${side}Enabled`] ? '' : 'is-off'}`} key={side}>
                <h5>{title}</h5>
                <fieldset className="ri-extra-price-fields" disabled={!form[`${side}Enabled`]}>
                  <div className="ri-price-modes" role="group" aria-label={`${title} method`}>
                    <label className={`ri-price-mode ${form[`${side}PriceMode`] === 'flat' ? 'is-on' : ''}`}>
                      <input className="sr-only" type="radio" name={`${side}-price-mode`} checked={form[`${side}PriceMode`] === 'flat'}
                        onChange={() => update(`${side}PriceMode`, 'flat')} />
                      <span>Flat rate</span>
                    </label>
                    <label className={`ri-price-mode ${form[`${side}PriceMode`] === 'percent' ? 'is-on' : ''}`}>
                      <input className="sr-only" type="radio" name={`${side}-price-mode`} checked={form[`${side}PriceMode`] === 'percent'}
                        onChange={() => update(`${side}PriceMode`, 'percent')} />
                      <span>Percentage of ({day}) day rate</span>
                    </label>
                  </div>
                  {form[`${side}PriceMode`] === 'flat' ? (
                    <TextNumberField id={`ri-${side}-flat`} label="Flat rate (₹)" min={0} max={MAX_EXTRA_PRICE} step="0.01"
                      value={form[`${side}FlatPrice`]} error={errorFor(`${side}FlatPrice`, 'Flat rate')}
                      onChange={(value) => update(`${side}FlatPrice`, value)} />
                  ) : (
                    <TextNumberField id={`ri-${side}-percent`} label="Percentage (%)" min={1} max={100} step={1}
                      value={form[`${side}Percent`]} error={errorFor(`${side}Percent`, 'Percentage')}
                      onChange={(value) => update(`${side}Percent`, value)} />
                  )}
                </fieldset>
                <div className="ri-preview">
                  <strong>{preview.value}</strong>
                  <span className="ri-preview-note">{preview.note}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="ri-card ri-extra-section" id="ri-extra-rooms">
          <div className="ri-card-head">
            <div><h4>Room &amp; inventory controls</h4><p>Configure how many paid early / late stays you can take.</p></div>
            <span className="ri-badge">Step 3</span>
          </div>
          <button type="button" className="ri-disclosure-btn" aria-expanded={controlsOpen}
            aria-controls="ri-extra-controls-body" onClick={() => setControlsOpen((open) => !open)}>
            <span>{controlsOpen ? 'Hide room availability controls' : 'Configure room availability'}</span>
            <span className="ri-room-chevron" aria-hidden="true">{controlsOpen ? '−' : '+'}</span>
          </button>
          <div className="ri-disclosure-body" id="ri-extra-controls-body" hidden={!controlsOpen}>
            <div className="ri-field-grid">
              <TextNumberField id="ri-early-slots" label="Paid early arrivals per day (all rooms)" min={0} max={MAX_DAILY_SLOTS} step={1}
                value={form.earlyDailySlots} error={errorFor('earlyDailySlots', 'Early check-in slots')}
                onChange={(value) => update('earlyDailySlots', value)} />
              <TextNumberField id="ri-late-slots" label="Paid late departures per day (all rooms)" min={0} max={MAX_DAILY_SLOTS} step={1}
                value={form.lateDailySlots} error={errorFor('lateDailySlots', 'Late check-out slots')}
                onChange={(value) => update('lateDailySlots', value)} />
            </div>
            {form.roomLimits.length === 0 ? <p className="ri-empty">{NO_ROOMS}</p> : (
              <div className="ri-step-list">
                {form.roomLimits.map((room, index) => (
                  <div className="ri-step-row" key={room.roomTypeId}>
                    <div><strong>{room.name}</strong><span className="ri-cell-sub">Rooms per day for early / late stays (of {room.roomCount}){room.rooms === null ? ' · blank = no limit' : ''}</span></div>
                    <TextNumberField id={`ri-limit-${room.roomTypeId}`} label={`${room.name} rooms`} min={0} max={room.roomCount} step={1}
                      placeholder="No limit" value={room.value}
                      error={errorFor(`roomLimits.${index}.rooms`, 'Rooms')}
                      onChange={(value) => updateLimit(index, value)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </fieldset>

      <Notice tone={notice.tone}>{notice.text}</Notice>
      <div className="ri-cal-actions" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-light btn-sm" disabled={saving}
          onClick={() => { setForm(extrasForm(data)); setShowErrors(false); setServerError(null); setNotice({ tone: 'success', text: '' }); }}>
          Reset
        </button>
        <button type="submit" className="btn btn-dark btn-sm" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
      </div>
    </form>

      <section className="ri-card ri-extra-section" id="ri-extra-blackout">
        <div className="ri-card-head">
          <div><h4>Blackout dates</h4><p>No paid early check-in or late check-out on these days.</p></div>
        </div>
        <form className="ri-blackout-form" onSubmit={addBlackout} noValidate>
          <label className="ri-field"><span>From</span><input className="ri-input" type="date" min={todayISO()} value={draft.from}
            onChange={(event) => { setDraft((previous) => ({ ...previous, from: event.target.value })); setBlackoutError(''); }} /></label>
          <label className="ri-field"><span>To</span><input className="ri-input" type="date" min={draft.from || todayISO()}
            value={draft.to}
            onChange={(event) => { setDraft((previous) => ({ ...previous, to: event.target.value })); setBlackoutError(''); }} /></label>
          <label className="ri-field ri-field-grow"><span>Reason</span><input className="ri-input" type="text" maxLength={100}
            placeholder="e.g. Peak demand" value={draft.reason}
            onChange={(event) => setDraft((previous) => ({ ...previous, reason: event.target.value }))} /></label>
          <button type="submit" className="btn btn-dark btn-sm" disabled={blackoutBusy !== ''}>
            {blackoutBusy === 'add' ? 'Adding…' : 'Add blackout'}
          </button>
        </form>
        {blackoutError && <p className="ri-form-error" role="alert">{blackoutError}</p>}
        <div className="ri-tag-list" aria-live="polite">
          {blackouts.length ? blackouts.map((item) => (
            <span className="ri-tag" key={item.id}>
              {formatStayDate(item.from)} – {formatStayDate(item.to)}
              {item.reason ? ` · ${item.reason}` : ''}
              <button type="button" className="ri-tag-remove" aria-label={`Remove blackout ${formatStayDate(item.from)} – ${formatStayDate(item.to)}`}
                disabled={blackoutBusy !== ''} onClick={() => removeBlackout(item.id)}>
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </span>
          )) : <p className="ri-empty">No blackout dates set.</p>}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- defaults

const defaultsForm = (data) => (data?.rooms ?? []).map((room) => {
  const seen = new Set();
  return {
    roomTypeId: room.roomTypeId,
    name: room.name,
    roomCount: room.roomCount,
    totalRooms: String(room.roomCount ?? 1),
    defaultInventory: String(room.defaultInventory ?? 0),
    minNights: String(room.minNights ?? 1),
    // One default per meal-plan code (packages share the code of their standard plan).
    plans: room.plans.filter((plan) => (seen.has(plan.code) ? false : seen.add(plan.code))).map((plan) => ({
      code: plan.code,
      name: plan.name || plan.code,
      weekdayRate: String(plan.weekdayRate),
      weekendRate: String(plan.weekendRate),
      singleRate: plan.singleRate === null ? '' : String(plan.singleRate),
    })),
  };
});

function defaultsProblems(rows) {
  const errors = {};
  rows.forEach((row, i) => {
    const total = intProblem(row.totalRooms, 'Total rooms', 1, 5000);
    if (total) errors[`rooms.${i}.roomCount`] = total;
    const inv = intProblem(row.defaultInventory, 'Rooms to sell', 0, total ? row.roomCount : Number(row.totalRooms));
    if (inv) errors[`rooms.${i}.defaultInventory`] = inv;
    const min = intProblem(row.minNights, 'Min nights', 1, 30);
    if (min) errors[`rooms.${i}.minNights`] = min;
    row.plans.forEach((plan, j) => {
      const at = `rooms.${i}.plans.${j}`;
      const weekday = rateProblem(plan.weekdayRate, 'Weekday rate');
      const weekend = rateProblem(plan.weekendRate, 'Weekend rate');
      if (weekday) errors[`${at}.weekdayRate`] = weekday;
      if (weekend) errors[`${at}.weekendRate`] = weekend;
      if (plan.singleRate !== '') {
        const single = rateProblem(plan.singleRate, '1-guest rate');
        if (single) errors[`${at}.singleRate`] = single;
        else if (!weekday && !weekend && Number(plan.singleRate) > Math.min(Number(plan.weekdayRate), Number(plan.weekendRate))) {
          errors[`${at}.singleRate`] = 'The 1-guest rate must not be more than the 2-guest rates.';
        }
      }
    });
  });
  return errors;
}

function DefaultRatesPanel({ propertyId }) {
  const { data, setData, loading, error, reload } = useApiLoad(
    (signal) => getRateDefaults(propertyId, { signal }),
    [propertyId],
  );
  const [rows, setRows] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ tone: 'success', text: '' });

  useEffect(() => { if (data) setRows(defaultsForm(data)); }, [data]);

  const errors = useMemo(() => (rows ? defaultsProblems(rows) : {}), [rows]);
  const errorFor = (field, label) => (showErrors && errors[field]) || fieldMessage(serverError, field, label);

  const updateRow = (i, field, value) => {
    setRows((current) => current.map((row, index) => (index === i ? { ...row, [field]: value } : row)));
    setNotice({ tone: 'success', text: '' });
  };
  const updatePlan = (i, j, field, value) => {
    setRows((current) => current.map((row, index) => (index === i
      ? { ...row, plans: row.plans.map((plan, k) => (k === j ? { ...plan, [field]: value } : plan)) }
      : row)));
    setNotice({ tone: 'success', text: '' });
  };

  const save = async (event) => {
    event.preventDefault();
    if (DEFAULTS_READ_ONLY || !rows?.length || saving) return;
    setShowErrors(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setServerError(null);
    setNotice({ tone: 'success', text: '' });
    try {
      await saveRateDefaults(propertyId, {
        rooms: rows.map((row) => ({
          roomTypeId: row.roomTypeId,
          roomCount: Number(row.totalRooms),
          defaultInventory: Number(row.defaultInventory),
          minNights: Number(row.minNights),
          plans: row.plans.map((plan) => ({
            code: plan.code,
            weekdayRate: Number(plan.weekdayRate),
            weekendRate: Number(plan.weekendRate),
            singleRate: plan.singleRate === '' ? null : Number(plan.singleRate),
          })),
        })),
      });
      setShowErrors(false);
      setNotice({ tone: 'success', text: 'Default rates & inventory saved.' });
      const fresh = await getRateDefaults(propertyId).catch(() => null);
      if (fresh) setData(fresh);
    } catch (problem) {
      setServerError(problem);
      setNotice({ tone: 'error', text: apiProblem(problem, 'Could not save the defaults. Please try again.') });
    } finally {
      setSaving(false);
    }
  };

  const totalRooms = rows?.reduce((sum, row) => sum + (Number(row.defaultInventory) || 0), 0) ?? 0;
  const weekdayRates = rows?.flatMap((row) => row.plans.map((plan) => Number(plan.weekdayRate))).filter((n) => n > 0) ?? [];
  const lowestRate = weekdayRates.length ? Math.min(...weekdayRates) : null;
  const weekendNights = data?.weekendNights?.join(' & ') || 'Friday & Saturday';
  const locked = DEFAULTS_READ_ONLY || saving;

  const money = ({ id, value, label, placeholder, message, onChange }) => (
    <div className="ri-dr-field">
      <div className={`ri-money ${message ? 'is-invalid' : ''}`}>
        <span className="ri-money-sign" aria-hidden="true">₹</span>
        <input id={id} type="number" min="1" max={MAX_RATE} step="0.01" inputMode="decimal" value={value}
          placeholder={placeholder} aria-label={label} aria-invalid={Boolean(message)} disabled={locked}
          onChange={(event) => onChange(event.target.value)} />
      </div>
      {message ? <span className="field-error" role="alert">{message}</span> : null}
    </div>
  );

  return (
    <div className="ri-stack">
      <section className="ri-card ri-dr-hero">
        <div className="ri-default-art" aria-hidden="true">
          <span className="ri-default-art-tile"><CalendarDays size={22} /></span>
          <span className="ri-default-art-line" />
          <span className="ri-default-art-tile"><BedDouble size={22} /></span>
          <span className="ri-default-art-line" />
          <span className="ri-default-art-tile"><Tag size={22} /></span>
        </div>
        <div className="ri-dr-hero-copy">
          <h4>Default Rates &amp; Inventory</h4>
          <p>Any night without rates and rooms on the calendar is sold using these defaults.</p>
          <ul className="ri-dr-benefits">
            {DEFAULT_BENEFITS.map((benefit) => (
              <li key={benefit}><CheckCircle2 size={14} aria-hidden="true" /><span>{benefit}</span></li>
            ))}
          </ul>
        </div>
        <button type="button" className="btn btn-dark btn-sm" aria-expanded={detailsOpen}
          aria-controls="ri-default-details" onClick={() => setDetailsOpen((open) => !open)}>
          {detailsOpen ? 'Hide Details' : 'See Details'}
        </button>
      </section>

      {detailsOpen && (
        <section className="ri-card ri-default-details" id="ri-default-details">
          <div className="ri-card-head">
            <div>
              <h4>Fallback rates &amp; inventory</h4>
              <p>Weekday = Sunday–Thursday nights · Weekend = {weekendNights} nights. A blank 1-guest rate charges the 2-guest rate.</p>
            </div>
            <span className={`ri-badge ${DEFAULTS_READ_ONLY ? 'is-view' : ''}`}>{DEFAULTS_READ_ONLY ? 'View only' : 'Defaults'}</span>
          </div>

          {!rows ? <LoadState loading={loading} error={error} onRetry={reload} label="default rates" /> : null}
          {rows && !rows.length ? <p className="ri-empty">{NO_ROOMS}</p> : null}

          {rows && rows.length > 0 ? (
            <form onSubmit={save} noValidate className="ri-stack">
              <div className="ri-dr-stats">
                <div className="ri-dr-stat"><span>Room types</span><strong>{rows.length}</strong></div>
                <div className="ri-dr-stat"><span>Rooms to sell / night</span><strong>{totalRooms}</strong></div>
                <div className="ri-dr-stat"><span>Lowest weekday rate</span><strong>{lowestRate === null ? '—' : inr(lowestRate)}</strong></div>
                <div className="ri-dr-stat"><span>Weekend nights</span><strong>{weekendNights}</strong></div>
              </div>

              {rows.map((row, i) => {
                const invMsg = errorFor(`rooms.${i}.defaultInventory`, 'Rooms to sell');
                const minMsg = errorFor(`rooms.${i}.minNights`, 'Min nights');
                const totalMsg = errorFor(`rooms.${i}.roomCount`, 'Total rooms');
                return (
                  <article className="ri-dr-room" key={row.roomTypeId}>
                    <header className="ri-dr-room-head">
                      <div className="ri-dr-room-title">
                        <span className="ri-dr-room-icon" aria-hidden="true"><BedDouble size={18} /></span>
                        <div>
                          <h5>{row.name}</h5>
                          <span className="ri-cell-sub">{plural(row.roomCount, 'room')} at the property · {plural(row.plans.length, 'rate plan')}</span>
                        </div>
                      </div>
                      <div className="ri-dr-room-controls">
                        <label className="ri-dr-mini">
                          <span>Rooms to sell</span>
                          <input className="ri-input" type="number" min="0" max={row.roomCount} step="1" value={row.defaultInventory}
                            disabled={locked} aria-invalid={Boolean(invMsg)} aria-label={`${row.name} default rooms to sell`}
                            onChange={(event) => updateRow(i, 'defaultInventory', event.target.value)} />
                          <em>of</em>
                          <input className="ri-input" type="number" min="1" max="5000" step="1" value={row.totalRooms}
                            disabled={locked} aria-invalid={Boolean(totalMsg)} aria-label={`${row.name} total rooms at the property`}
                            title="Total rooms of this type at the property"
                            onChange={(event) => updateRow(i, 'totalRooms', event.target.value)} />
                        </label>
                        <label className="ri-dr-mini">
                          <span>Min nights</span>
                          <input className="ri-input" type="number" min="1" max="30" step="1" value={row.minNights}
                            disabled={locked} aria-invalid={Boolean(minMsg)} aria-label={`${row.name} minimum nights`}
                            onChange={(event) => updateRow(i, 'minNights', event.target.value)} />
                        </label>
                      </div>
                    </header>
                    {totalMsg ? <span className="field-error" role="alert">{totalMsg}</span> : null}
                    {invMsg ? <span className="field-error" role="alert">{invMsg}</span> : null}
                    {minMsg ? <span className="field-error" role="alert">{minMsg}</span> : null}

                    {row.plans.length === 0 ? (
                      <p className="ri-empty">No active rate plan for this room type.</p>
                    ) : (
                      <div className="ri-dr-plans" role="table" aria-label={`${row.name} default rates`}>
                        <div className="ri-dr-plan-row is-head" role="row">
                          <span role="columnheader">Rate plan</span>
                          <span role="columnheader">Weekday · 2 guests</span>
                          <span role="columnheader">Weekend · 2 guests</span>
                          <span role="columnheader">1 guest</span>
                        </div>
                        {row.plans.map((plan, j) => (
                          <div className="ri-dr-plan-row" role="row" key={`${row.roomTypeId}-${plan.code}`}>
                            <span className="ri-dr-plan-name" role="cell">
                              <strong>{plan.name}</strong>
                              {plan.name !== plan.code ? <span className="ri-dr-code">{plan.code}</span> : null}
                            </span>
                            {[
                              { field: 'weekdayRate', label: 'Weekday rate' },
                              { field: 'weekendRate', label: 'Weekend rate' },
                              { field: 'singleRate', label: '1-guest rate' },
                            ].map(({ field, label }) => (
                              <span role="cell" data-label={label} key={field}>
                                {money({
                                  id: `ri-dr-${row.roomTypeId}-${plan.code}-${field}`,
                                  value: plan[field],
                                  label: `${row.name} ${plan.name} ${label}`,
                                  placeholder: field === 'singleRate' ? 'Same as 2 guests' : undefined,
                                  message: errorFor(`rooms.${i}.plans.${j}.${field}`, label),
                                  onChange: (value) => updatePlan(i, j, field, value),
                                })}
                              </span>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}

              <Notice tone={notice.tone}>{notice.text}</Notice>
              <div className="ri-dr-actions">
                <span className="ri-cal-hint">
                  {DEFAULTS_READ_ONLY ? 'Defaults are view only.' : 'Changes apply to every night not set on the calendar.'}
                </span>
                <div className="ri-cal-actions">
                  <button type="button" className="btn btn-light btn-sm" disabled={locked}
                    onClick={() => { setRows(defaultsForm(data)); setShowErrors(false); setServerError(null); setNotice({ tone: 'success', text: '' }); }}>
                    Reset
                  </button>
                  <button type="submit" className="btn btn-dark btn-sm" disabled={locked}>{saving ? 'Saving…' : 'Save defaults'}</button>
                </div>
              </div>
            </form>
          ) : null}
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- page

export function PropertyRatesInventory({ property }) {
  const [params] = useSearchParams();
  const { propertyId: routeId } = useParams();
  const selected = RATES_INVENTORY_SECTIONS.find((section) => section.id === params.get('section'))
    ?? RATES_INVENTORY_SECTIONS[0];
  const propertyName = property?.propertyName ?? property?.name ?? 'this property';
  const propertyId = property?.id ?? currentPropertyId(routeId);

  return (
    <div className="ri-page">
      <div className="ri-head">
        <div>
          <span className="ri-eyebrow">Property controls</span>
          <h2 className="ri-title">Rates &amp; Inventory for {propertyName}</h2>
          <p className="ri-sub">{selected.description}</p>
        </div>
      </div>

      <div className="ri-panel">
        <PanelHeader
          title={selected.label}
          description={selected.detail}
          action={selected.id === 'default' ? (
            <Link className="btn btn-light btn-sm" to={propertyRatesSectionPath(propertyId, 'manage')}>
              Calendar View
            </Link>
          ) : undefined}
        />
        {selected.id === 'manage' && <ManageRatesPanel key={propertyId} propertyId={propertyId} />}
        {selected.id === 'extras' && <PaidExtrasPanel key={propertyId} propertyId={propertyId} />}
        {selected.id === 'default' && <DefaultRatesPanel key={propertyId} propertyId={propertyId} />}
        {selected.soon && (
          <ComingSoon headingLevel={4}>
            {selected.label} aren’t available on TriponX yet. Rates and rooms for full-night stays are managed in the calendar.
          </ComingSoon>
        )}
      </div>
    </div>
  );
}
