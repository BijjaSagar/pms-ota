// Partner Hub > a property > Rates & Inventory. Every figure comes from the partner rates API
// (lib/api/rates.js); edits are saved through it. Sections with no backend support say "Coming soon".
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Trash2,
} from 'lucide-react';
import { currentPropertyId, routePropertyId } from './paths.js';
import { ComingSoon } from './ComingSoon.jsx';
import { RATES_INVENTORY_SECTIONS } from '../../lib/data/ratesInventorySections.js';
import { formatStayDate, inr } from '../../lib/data/sampleBookings.js';
import {
  MAX_RATE, addExtrasBlackout, apiProblem, getRateDefaults, getRateExtras, getRatesCalendar,
  removeExtrasBlackout, saveRateDefaults, saveRateExtras, saveRatesCalendar,
} from '../../lib/api/rates.js';
import { fieldMessage } from '../../lib/api/client.js';
import { todayISO } from '../../lib/utils/date.js';
import '../../styles/partner-properties.css';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import '../../styles/partner-rates-inventory.css';

// Rates telemetry: form name, outcome and counts only (prices themselves are audited server-side as old -> new).
// Only failures are sent: successful saves are logged by the backend (CALENDAR_UPDATED,
// RATES_DEFAULTS_UPDATED, RATES_EXTRAS_UPDATED, BLACKOUT_ADDED/REMOVED…), so a frontend
// success row would duplicate them.
const trackRatesForm = (formName, propertyId, success, errorCount = 0, reason) => {
  if (success) return;
  trackFormSubmit({ formName, moduleName: 'PARTNER_RATES', success, errorCount, reason, recordType: 'PROPERTY_RATES', recordId: propertyId });
};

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
      trackRatesForm('RATES_CALENDAR', propertyId, true);
      setRateDrafts({});
      setInvDrafts({});
      setNotice({ tone: 'success', text: `Saved ${plural(changeCount, 'change')}.` });
      reload();
    } catch (problem) {
      trackRatesForm('RATES_CALENDAR', propertyId, false, Object.keys(problem?.fieldErrors ?? {}).length || 1, `API_${problem?.status ?? 'ERROR'}`);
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
            data-track-action="RATES_SELECT_CHANNEL" data-track-module="PARTNER_RATES" data-track-label={code}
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
          <button type="button" className="btn btn-light btn-sm" data-track-action="RATES_PREVIOUS_WEEK" data-track-module="PARTNER_RATES" aria-label="Previous 7 nights"
            disabled={!canGoBack || navLocked || loading} onClick={() => goWeek(-1)}>
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-light btn-sm" data-track-action="RATES_NEXT_WEEK" data-track-module="PARTNER_RATES" aria-label="Next 7 nights"
            disabled={!data || navLocked || loading} onClick={() => goWeek(1)}>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-light btn-sm" onClick={toggleAll} disabled={!rooms.length}>
            {allExpanded ? 'Collapse All Rooms & Rate Plans' : 'Expand All Rooms & Rate Plans'}
          </button>
        </div>
      </div>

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
            <button type="button" className="btn btn-light btn-sm" data-track-action="RATES_DISCARD_CHANGES" data-track-module="PARTNER_RATES" disabled={CALENDAR_READ_ONLY || !dirty || saving} onClick={discard}>Discard</button>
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
    if (Object.keys(errors).length) {
      trackRatesForm('RATES_EXTRAS', propertyId, false, Object.keys(errors).length, 'VALIDATION');
      return;
    }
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
      trackRatesForm('RATES_EXTRAS', propertyId, true);
      setData(saved);
      setShowErrors(false);
      setNotice({ tone: 'success', text: 'Paid early check-in / late check-out settings saved.' });
    } catch (problem) {
      setServerError(problem);
      trackRatesForm('RATES_EXTRAS', propertyId, false, 1, `API_${problem?.status ?? 'ERROR'}`);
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

// "EP (European Plan)" -> "European Plan" (the code shows beside it).
const planTitle = ({ name, code }) => /^[A-Z]+\s*\((.+)\)$/.exec(name ?? '')?.[1] ?? (name || code);

/** headSlot: the page heading's right-hand spot, where the weekday/weekend tags and Expand all sit. */
function DefaultRatesPanel({ propertyId, headSlot }) {
  const { data, setData, loading, error, reload } = useApiLoad(
    (signal) => getRateDefaults(propertyId, { signal }),
    [propertyId],
  );
  const [rows, setRows] = useState(null);
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ tone: 'success', text: '' });
  const formRef = useRef(null);
  const [openRooms, setOpenRooms] = useState(() => new Set([0]));
  const toggleRoom = (i) => setOpenRooms((current) => {
    const next = new Set(current);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  const saved = useMemo(() => (data ? defaultsForm(data) : null), [data]);
  useEffect(() => { if (saved) setRows(saved); }, [saved]);

  const errors = useMemo(() => (rows ? defaultsProblems(rows) : {}), [rows]);
  const errorCount = Object.keys(errors).length;
  const errorFor = (field, label) => (showErrors && errors[field]) || fieldMessage(serverError, field, label);

  // Which fields differ from what is saved: they get a highlight and count towards "unsaved changes".
  const changed = useMemo(() => {
    const set = new Set();
    if (!rows || !saved) return set;
    rows.forEach((row, i) => {
      const before = saved[i];
      if (!before) return;
      ['totalRooms', 'defaultInventory', 'minNights'].forEach((field) => {
        if (String(row[field]).trim() !== String(before[field])) set.add(`${i}.${field}`);
      });
      row.plans.forEach((plan, j) => ['weekdayRate', 'weekendRate', 'singleRate'].forEach((field) => {
        if (String(plan[field]).trim() !== String(before.plans[j]?.[field] ?? '')) set.add(`${i}.${j}.${field}`);
      }));
    });
    return set;
  }, [rows, saved]);
  const dirty = changed.size > 0;
  const locked = DEFAULTS_READ_ONLY || saving;

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const touch = () => { setNotice({ tone: 'success', text: '' }); setServerError(null); };
  const updateRow = (i, field, value) => {
    setRows((current) => current.map((row, index) => (index === i ? { ...row, [field]: value } : row)));
    touch();
  };
  const updatePlan = (i, j, field, value) => {
    setRows((current) => current.map((row, index) => (index === i
      ? { ...row, plans: row.plans.map((plan, k) => (k === j ? { ...plan, [field]: value } : plan)) }
      : row)));
    touch();
  };
  const discard = () => {
    setRows(saved);
    setShowErrors(false);
    setServerError(null);
    setNotice({ tone: 'success', text: '' });
  };

  const save = async (event) => {
    event.preventDefault();
    if (DEFAULTS_READ_ONLY || !rows?.length || saving || !dirty) return;
    setShowErrors(true);
    if (errorCount) {
      trackRatesForm('RATES_DEFAULTS', propertyId, false, errorCount, 'VALIDATION');
      setOpenRooms((current) => new Set([...current, ...Object.keys(errors).map((key) => Number(key.split('.')[1]))]));
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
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
            singleRate: String(plan.singleRate).trim() === '' ? null : Number(plan.singleRate),
          })),
        })),
      });
      setShowErrors(false);
      trackRatesForm('RATES_DEFAULTS', propertyId, true);
      setNotice({ tone: 'success', text: `Saved ${plural(changed.size, 'change')} to your default rates & inventory.` });
      const fresh = await getRateDefaults(propertyId).catch(() => null);
      if (fresh) setData(fresh);
    } catch (problem) {
      setServerError(problem);
      trackRatesForm('RATES_DEFAULTS', propertyId, false, 1, `API_${problem?.status ?? 'ERROR'}`);
      setNotice({ tone: 'error', text: apiProblem(problem, 'Could not save the defaults. Please try again.') });
    } finally {
      setSaving(false);
    }
  };

  const weekendNights = data?.weekendNights?.join(' & ') || 'Friday & Saturday';
  const isChanged = (key) => (changed.has(key) ? 'is-changed' : '');
  const roomHasError = (i) => showErrors && Object.keys(errors).some((key) => key.startsWith(`rooms.${i}.`));
  const allOpen = rows?.length > 0 && openRooms.size === rows.length;

  const field = ({ id, label, hint, value, message, changedKey, min, max, step = '1', prefix, suffix, placeholder, onChange }) => (
    <div className="rd-field">
      <label className="rd-label" htmlFor={id}>
        {label}{hint ? <span className="rd-label-hint">{hint}</span> : null}
      </label>
      <div className={`rd-input ${message ? 'is-invalid' : ''} ${locked ? 'is-locked' : ''} ${isChanged(changedKey)}`}>
        {prefix ? <span className="rd-affix" aria-hidden="true">{prefix}</span> : null}
        <input id={id} type="number" min={min} max={max} step={step} inputMode={step === '1' ? 'numeric' : 'decimal'}
          value={value} placeholder={placeholder} aria-invalid={Boolean(message)} disabled={locked}
          onChange={(event) => onChange(event.target.value)} />
        {suffix ? <span className="rd-affix is-suffix" aria-hidden="true">{suffix}</span> : null}
      </div>
      {message ? <span className="rd-error" role="alert">{message}</span> : null}
    </div>
  );

  return (
    <div className="rd">
      {!rows ? <LoadState loading={loading} error={error} onRetry={reload} label="default rates" /> : null}
      {rows && !rows.length ? <p className="ri-empty">{NO_ROOMS}</p> : null}

      {rows && rows.length > 0 ? (
        <form ref={formRef} onSubmit={save} noValidate className="rd-form">
          {headSlot ? createPortal(
            <div className="rd-top-meta">
              <span className="rd-tag"><span className="rd-dot" />Weekday · Sun–Thu</span>
              <span className="rd-tag is-weekend"><span className="rd-dot" />Weekend · {weekendNights}</span>
              <button type="button" className="rd-text-btn" onClick={() => setOpenRooms(allOpen ? new Set() : new Set(rows.map((_, i) => i)))}>
                {allOpen ? 'Collapse all' : 'Expand all'}
              </button>
            </div>,
            headSlot,
          ) : null}

          <div className="rd-rooms">
            {rows.map((row, i) => {
              const open = openRooms.has(i);
              const total = Number(row.totalRooms) || 0;
              const selling = Math.min(Number(row.defaultInventory) || 0, total);
              const share = total ? Math.round((selling / total) * 100) : 0;
              const prices = row.plans.map((plan) => Number(plan.weekdayRate)).filter((n) => n > 0);
              const from = prices.length ? Math.min(...prices) : null;
              const edited = [...changed].some((key) => key.startsWith(`${i}.`));
              const bodyId = `rd-room-${row.roomTypeId}`;
              return (
                <section key={row.roomTypeId}
                  className={`rd-room ${open ? 'is-open' : ''} ${edited ? 'is-edited' : ''} ${roomHasError(i) ? 'has-error' : ''}`}>
                  <button type="button" className="rd-room-toggle" aria-expanded={open} aria-controls={bodyId}
                    onClick={() => toggleRoom(i)}>
                    <span className="rd-room-main">
                      <span className="rd-room-name">
                        {row.name}
                        {edited ? <span className="rd-badge is-edited">Unsaved</span> : null}
                        {roomHasError(i) ? <span className="rd-badge is-error">Check values</span> : null}
                      </span>
                      <span className="rd-room-summary">
                        <span className={selling === 0 ? 'is-off' : ''}>{selling === 0 ? 'Not on sale' : `${selling} of ${total} on sale`}</span>
                        <span aria-hidden="true">·</span>
                        <span>Min {plural(Number(row.minNights) || 1, 'night')}</span>
                        {from !== null ? <><span aria-hidden="true">·</span><span>From <strong>{inr(from)}</strong></span></> : null}
                      </span>
                    </span>
                    <ChevronDown size={18} className="rd-chevron" aria-hidden="true" />
                  </button>

                  {open && (
                    <div className="rd-room-body" id={bodyId}>
                      <div className="rd-inventory">
                        <h6 className="rd-section-title">Inventory</h6>
                        {field({
                          id: `${bodyId}-total`, label: 'Total rooms', hint: 'At the property', value: row.totalRooms, min: 1, max: 5000,
                          message: errorFor(`rooms.${i}.roomCount`, 'Total rooms'), changedKey: `${i}.totalRooms`,
                          onChange: (value) => updateRow(i, 'totalRooms', value),
                        })}
                        {field({
                          id: `${bodyId}-sell`, label: 'Rooms to sell', hint: 'Per night', value: row.defaultInventory, min: 0, max: total,
                          suffix: `/ ${total}`, message: errorFor(`rooms.${i}.defaultInventory`, 'Rooms to sell'), changedKey: `${i}.defaultInventory`,
                          onChange: (value) => updateRow(i, 'defaultInventory', value),
                        })}
                        <div className="rd-meter" aria-hidden="true"><span style={{ width: `${share}%` }} /></div>
                        {field({
                          id: `${bodyId}-min`, label: 'Minimum stay', value: row.minNights, min: 1, max: 30,
                          suffix: Number(row.minNights) === 1 ? 'night' : 'nights',
                          message: errorFor(`rooms.${i}.minNights`, 'Min nights'), changedKey: `${i}.minNights`,
                          onChange: (value) => updateRow(i, 'minNights', value),
                        })}
                      </div>

                      <div className="rd-rates">
                        <h6 className="rd-section-title">Nightly rates <span>for 2 guests</span></h6>
                        {row.plans.length === 0 ? (
                          <p className="rd-empty">No active rate plan for this room type.</p>
                        ) : row.plans.map((plan, j) => {
                          const base = `${bodyId}-${plan.code}`;
                          return (
                            <div className="rd-plan" key={plan.code}>
                              <div className="rd-plan-head">
                                <span className="rd-code">{plan.code}</span>
                                <strong>{planTitle(plan)}</strong>
                              </div>
                              <div className="rd-plan-fields">
                                {field({
                                  id: `${base}-weekday`, label: 'Weekday', value: plan.weekdayRate, min: 1, max: MAX_RATE, step: '0.01', prefix: '₹',
                                  message: errorFor(`rooms.${i}.plans.${j}.weekdayRate`, 'Weekday rate'), changedKey: `${i}.${j}.weekdayRate`,
                                  onChange: (value) => updatePlan(i, j, 'weekdayRate', value),
                                })}
                                {field({
                                  id: `${base}-weekend`, label: 'Weekend', value: plan.weekendRate, min: 1, max: MAX_RATE, step: '0.01', prefix: '₹',
                                  message: errorFor(`rooms.${i}.plans.${j}.weekendRate`, 'Weekend rate'), changedKey: `${i}.${j}.weekendRate`,
                                  onChange: (value) => updatePlan(i, j, 'weekendRate', value),
                                })}
                                {field({
                                  id: `${base}-single`, label: 'Single guest', hint: 'Optional', value: plan.singleRate, min: 1, max: MAX_RATE, step: '0.01', prefix: '₹',
                                  placeholder: 'Same as 2 guests',
                                  message: errorFor(`rooms.${i}.plans.${j}.singleRate`, '1-guest rate'), changedKey: `${i}.${j}.singleRate`,
                                  onChange: (value) => updatePlan(i, j, 'singleRate', value),
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <Notice tone={notice.tone}>{notice.text}</Notice>

          <div className={`rd-savebar ${dirty ? 'is-dirty' : ''}`} aria-live="polite">
            <span className="rd-savebar-text">
              {DEFAULTS_READ_ONLY ? 'View only'
                : saving ? 'Saving your changes…'
                  : dirty
                    ? <><span className="rd-pulse" aria-hidden="true" /><strong>{plural(changed.size, 'unsaved change')}</strong>
                      {showErrors && errorCount ? <span className="rd-savebar-err"> · Fix {plural(errorCount, 'field')} to save</span> : null}</>
                    : <><CheckCircle2 size={15} aria-hidden="true" />All changes saved</>}
            </span>
            <span className="rd-savebar-actions">
              <button type="button" className="btn btn-light btn-sm" data-track-action="RATES_DISCARD_CHANGES" data-track-module="PARTNER_RATES" disabled={locked || !dirty} onClick={discard}>Discard</button>
              <button type="submit" className="btn btn-dark btn-sm" disabled={locked || !dirty}>{saving ? 'Saving…' : 'Save changes'}</button>
            </span>
          </div>
        </form>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- page

export function PropertyRatesInventory({ property }) {
  const [params] = useSearchParams();
  const { propertyId: routeParam } = useParams();
  const routeId = routePropertyId(routeParam);
  const selected = RATES_INVENTORY_SECTIONS.find((section) => section.id === params.get('section'))
    ?? RATES_INVENTORY_SECTIONS[0];
  const propertyId = property?.id ?? currentPropertyId(routeId);
  const [headSlot, setHeadSlot] = useState(null);

  return (
    <div className="ri-page">
      {/* The section you are on is the page heading. */}
      <div className="ri-head">
        <div>
          <h2 className="ri-title">{selected.label}</h2>
          <p className="ri-sub">{selected.detail}</p>
        </div>
        <div className="ri-head-aside" ref={setHeadSlot} />
      </div>

      <div className="ri-panel">
        {selected.id === 'manage' && <ManageRatesPanel key={propertyId} propertyId={propertyId} />}
        {selected.id === 'extras' && <PaidExtrasPanel key={propertyId} propertyId={propertyId} />}
        {selected.id === 'default' && <DefaultRatesPanel key={propertyId} propertyId={propertyId} headSlot={headSlot} />}
        {selected.soon && (
          <ComingSoon headingLevel={4}>
            {selected.label} aren’t available on TriponX yet. Rates and rooms for full-night stays are managed in the calendar.
          </ComingSoon>
        )}
      </div>
    </div>
  );
}
