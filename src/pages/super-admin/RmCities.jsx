// Super Admin > Relationship Managers: the city each RM covers (one city of one state). A city can have several
// RMs; every hotel of the city still has exactly one RM (the one with the fewest hotels, skipping RMs who reached
// their hotel cap). "Route all hotels now" checks every submitted hotel.
import { useEffect, useMemo, useState } from 'react';
import { MapPin, RefreshCw } from 'lucide-react';
import { listRmCities, routeAllHotels } from '../../lib/api/superAdminManagement.js';
import { INDIA_CITIES, INDIA_STATES, cityKey, stateOfCity } from '../../lib/data/indiaCities.js';
import { errorText, isAbort } from './superAdminCommon.jsx';

/** Overview card: cities hotels use, how many have no RM, which RMs cover each. */
export function CitiesOverview({ reloadKey, onToast, onChanged }) {
  const [state, setState] = useState({ data: null, error: null });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    listRmCities({ signal: controller.signal })
      .then((data) => setState({ data, error: null }))
      .catch((error) => { if (!isAbort(error)) setState((s) => ({ ...s, error })); });
    return () => controller.abort();
  }, [reloadKey]);

  const routeAll = async () => {
    setBusy(true);
    try {
      const res = await routeAllHotels();
      onToast(res?.moved ? `${res.moved} propert${res.moved === 1 ? 'y' : 'ies'} got their city's Relationship Manager.` : 'Every property already has the right Relationship Manager.');
      onChanged();
    } catch (error) {
      onToast(errorText(error, 'Could not route the properties.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const items = state.data?.items ?? [];
  const withoutRm = items.filter((c) => c.hotels > 0 && c.rms.length === 0);
  // Hotels wait with no RM although the city has RMs: every one of them is full.
  const full = items.filter((c) => c.withoutRm > 0 && c.rms.length > 0 && c.room === 0);
  return (
    <section className="sa-card sa-cities-card" aria-label="Cities and Relationship Managers">
      <div className="sa-cities-head">
        <div>
          <h2 className="sa-side-title">Cities</h2>
          <p className="sa-muted-txt">
            Each property goes to one Relationship Manager of its city. Properties of a city without an RM stay in your Partner Approvals.
          </p>
        </div>
        <button type="button" className="sa-outline-btn" onClick={routeAll} disabled={busy}>
          <RefreshCw size={13} aria-hidden="true" /> {busy ? 'Routing…' : 'Route all properties now'}
        </button>
      </div>
      {state.error && <div className="sa-inline-error" role="alert">{errorText(state.error, 'Could not load the cities.')}</div>}
      {items.length === 0 && !state.error ? (
        <p className="sa-muted-txt">{state.data ? 'No submitted properties yet.' : 'Loading…'}</p>
      ) : (
        <ul className="sa-city-list">
          {items.map((c) => (
            <li key={c.city} className={c.withoutRm > 0 ? 'is-open' : ''}>
              <strong><MapPin size={12} aria-hidden="true" /> {c.label}{c.state ? <em>, {c.state}</em> : null}</strong>
              <span>{c.hotels} hotel{c.hotels === 1 ? '' : 's'}{c.withoutRm ? ` · ${c.withoutRm} without RM` : ''}</span>
              <small>
                {c.rms.length
                  ? c.rms.map((r) => `${r.name} ${r.hotels}/${r.maxHotels}${r.status === 'ACTIVE' ? '' : ' (suspended)'}`).join(', ')
                  : 'No RM'}
              </small>
              {c.rms.length > 0 && <small>Room for {c.room} more propert{c.room === 1 ? 'y' : 'ies'}</small>}
            </li>
          ))}
        </ul>
      )}
      {withoutRm.length > 0 && (
        <p className="sa-cities-warn">
          {withoutRm.length} {withoutRm.length === 1 ? 'city has' : 'cities have'} properties but no Relationship Manager: {withoutRm.map((c) => c.label).join(', ')}.
        </p>
      )}
      {full.length > 0 && (
        <p className="sa-cities-warn">
          Every Relationship Manager of {full.map((c) => c.label).join(', ')} is full, so properties without an RM ({full.reduce((n, c) => n + c.withoutRm, 0)}) wait in your Partner Approvals. Add an RM for the city or raise a Max Properties limit.
        </p>
      )}
    </section>
  );
}

const OTHER = '__other__';

/** Loads the cities hotels use (with hotel counts and the RMs of each) for the picker. */
export function useKnownCities(enabled = true) {
  const [known, setKnown] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    listRmCities({ signal: controller.signal })
      .then((data) => setKnown(data?.items ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, [enabled]);
  return known;
}

/**
 * State + city dropdowns for one Relationship Manager (one city of one state). The city list is
 * India's main cities of the state plus the cities our hotels use there (with hotel counts), and
 * "Other city" for a town not on the list.
 */
export function StateCityPicker({ state, city, onChange, known = [], disabled = false, rmId = null }) {
  const knownByKey = useMemo(() => new Map(known.map((c) => [c.city, c])), [known]);
  const options = useMemo(() => {
    if (!state) return [];
    const seen = new Map();
    // Cities hotels use in this state first (by hotel count), then the list A to Z.
    for (const c of known) {
      const st = c.state || stateOfCity(c.label);
      if (st === state && c.hotels > 0) seen.set(c.city, c.label);
    }
    for (const label of [...(INDIA_CITIES[state] ?? [])].sort((a, b) => a.localeCompare(b))) {
      if (!seen.has(cityKey(label))) seen.set(cityKey(label), label);
    }
    return [...seen.entries()].map(([k, label]) => ({ key: k, label }));
  }, [state, known]);

  const onList = !city || options.some((o) => o.key === cityKey(city));
  const [typing, setTyping] = useState(!onList);
  const selectValue = typing ? OTHER : onList && city ? cityKey(city) : '';

  const describe = (k) => {
    const info = knownByKey.get(k);
    if (!info) return '';
    const others = info.rms.filter((r) => r.id !== rmId);
    const bits = [];
    if (info.hotels) bits.push(`${info.hotels} propert${info.hotels === 1 ? 'y' : 'ies'}`);
    if (others.length) bits.push(`${others.length} RM${others.length === 1 ? '' : 's'}`);
    return bits.length ? ` (${bits.join(', ')})` : '';
  };

  const chosen = city ? knownByKey.get(cityKey(city)) : null;
  const otherRms = chosen ? chosen.rms.filter((r) => r.id !== rmId) : [];

  return (
    <>
      <label className="sa-mgmt-field">
        <span>State <span className="req-mark" aria-hidden="true">*</span></span>
        <select
          value={state}
          disabled={disabled}
          onChange={(e) => { setTyping(false); onChange({ state: e.target.value, city: '' }); }}
        >
          <option value="">Choose a state</option>
          {INDIA_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <label className="sa-mgmt-field">
        <span>City <span className="req-mark" aria-hidden="true">*</span></span>
        <select
          value={selectValue}
          disabled={disabled || !state}
          onChange={(e) => {
            const v = e.target.value;
            if (v === OTHER) { setTyping(true); onChange({ state, city: '' }); return; }
            setTyping(false);
            onChange({ state, city: options.find((o) => o.key === v)?.label ?? '' });
          }}
        >
          <option value="">{state ? 'Choose a city' : 'Choose a state first'}</option>
          {options.map((o) => <option key={o.key} value={o.key}>{o.label}{describe(o.key)}</option>)}
          {state && <option value={OTHER}>Other city (type it)</option>}
        </select>
      </label>
      {typing && (
        <label className="sa-mgmt-field sa-city-other">
          <span>City name <span className="req-mark" aria-hidden="true">*</span></span>
          <input
            type="text"
            value={city}
            maxLength={80}
            disabled={disabled}
            autoFocus
            onChange={(e) => onChange({ state, city: e.target.value })}
            placeholder="Type the city as partners write it"
          />
        </label>
      )}
      {state && city.trim().length >= 2 && (
        <p className="sa-city-hint">
          <MapPin size={12} aria-hidden="true" />
          {chosen?.hotels
            ? `${chosen.hotels} propert${chosen.hotels === 1 ? 'y' : 'ies'} in ${chosen.label}`
            : `No property in ${city.trim()} yet`}
          {otherRms.length
            ? ` · also covered by ${otherRms.map((r) => r.name).join(', ')}. Each property still gets one RM.`
            : ' · this RM will be the only one for the city.'}
        </p>
      )}
    </>
  );
}
