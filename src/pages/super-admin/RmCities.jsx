// Super Admin > Relationship Managers: the cities each RM covers. A city can be on several RMs; every hotel of
// the city still has exactly one RM (the one with the fewest hotels when it is routed). Saving re-routes the
// hotels of the cities added or removed; "Route all hotels now" checks every submitted hotel.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, MapPin, RefreshCw, X } from 'lucide-react';
import { listRmCities, routeAllHotels, setRmCities } from '../../lib/api/superAdminManagement.js';
import { errorText, isAbort } from './superAdminCommon.jsx';

const clean = (label) => label.trim().replace(/\s+/g, ' ');
const key = (label) => clean(label).toLowerCase();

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
      onToast(res?.moved ? `${res.moved} hotel${res.moved === 1 ? '' : 's'} got their city's Relationship Manager.` : 'Every hotel already has the right Relationship Manager.');
      onChanged();
    } catch (error) {
      onToast(errorText(error, 'Could not route the hotels.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const items = state.data?.items ?? [];
  const withoutRm = items.filter((c) => c.hotels > 0 && c.rms.length === 0);
  return (
    <section className="sa-card sa-cities-card" aria-label="Cities and Relationship Managers">
      <div className="sa-cities-head">
        <div>
          <h2 className="sa-side-title">Cities</h2>
          <p className="sa-muted-txt">
            Each hotel goes to one Relationship Manager of its city. Hotels of a city without an RM stay in your Partner Approvals.
          </p>
        </div>
        <button type="button" className="sa-outline-btn" onClick={routeAll} disabled={busy}>
          <RefreshCw size={13} aria-hidden="true" /> {busy ? 'Routing…' : 'Route all hotels now'}
        </button>
      </div>
      {state.error && <div className="sa-inline-error" role="alert">{errorText(state.error, 'Could not load the cities.')}</div>}
      {items.length === 0 && !state.error ? (
        <p className="sa-muted-txt">{state.data ? 'No submitted hotels yet.' : 'Loading…'}</p>
      ) : (
        <ul className="sa-city-list">
          {items.map((c) => (
            <li key={c.city} className={c.hotels > 0 && c.rms.length === 0 ? 'is-open' : ''}>
              <strong><MapPin size={12} aria-hidden="true" /> {c.label}</strong>
              <span>{c.hotels} hotel{c.hotels === 1 ? '' : 's'}{c.withoutRm ? ` · ${c.withoutRm} without RM` : ''}</span>
              <small>{c.rms.length ? c.rms.map((r) => r.name + (r.status === 'ACTIVE' ? '' : ' (suspended)')).join(', ') : 'No RM'}</small>
            </li>
          ))}
        </ul>
      )}
      {withoutRm.length > 0 && (
        <p className="sa-cities-warn">
          {withoutRm.length} {withoutRm.length === 1 ? 'city has' : 'cities have'} hotels but no Relationship Manager: {withoutRm.map((c) => c.label).join(', ')}.
        </p>
      )}
    </section>
  );
}

/** Popup to set the cities of one RM (typed or picked from the cities hotels use). */
export function RmCitiesDialog({ rm, onClose, onSaved }) {
  const [cities, setCities] = useState(() => (rm.cities ?? []).map((c) => c.label));
  const [text, setText] = useState('');
  const [known, setKnown] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listRmCities({ signal: controller.signal })
      .then((data) => setKnown(data?.items ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const keys = useMemo(() => new Set(cities.map(key)), [cities]);
  const suggestions = known.filter((c) => !keys.has(c.city));

  const add = (label) => {
    const value = clean(label);
    if (value.length < 2) return;
    if (keys.has(key(value))) { setText(''); return; }
    setCities((list) => [...list, value.slice(0, 80)]);
    setText('');
  };
  const remove = (label) => setCities((list) => list.filter((c) => key(c) !== key(label)));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const all = text.trim() ? [...cities, clean(text)] : cities;
      const res = await setRmCities(rm.id, all);
      onSaved(res);
    } catch (err) {
      setError(errorText(err, 'Could not save the cities.'));
      setSaving(false);
    }
  };

  return createPortal(
    <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !saving && onClose()}>
      <div className="sa-modal" role="dialog" aria-modal="true" aria-label={`Cities of ${rm.fullName}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sa-modal-head">
          <div>
            <h2>Cities of {rm.fullName}</h2>
            <p>Hotels of these cities go to {rm.fullName} (or another RM of the same city with fewer hotels).</p>
          </div>
          <button type="button" className="sa-modal-close" aria-label="Close" disabled={saving} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="sa-modal-body sa-mgmt-form">
          {error && <div className="sa-inline-error" role="alert">{error}</div>}
          <div className="sa-city-chips" aria-label="Chosen cities">
            {cities.length === 0 && <span className="sa-muted-txt">No city yet.</span>}
            {cities.map((c) => (
              <span key={key(c)} className="sa-city-chip">
                {c}
                <button type="button" aria-label={`Remove ${c}`} onClick={() => remove(c)} disabled={saving}><X size={12} /></button>
              </span>
            ))}
          </div>
          <form className="sa-city-add" onSubmit={(e) => { e.preventDefault(); add(text); }}>
            <label className="sa-mgmt-field">
              <span>Add a city</span>
              <input value={text} maxLength={80} list="sa-known-cities" onChange={(e) => setText(e.target.value)} placeholder="e.g. Solapur" disabled={saving} />
              <datalist id="sa-known-cities">
                {suggestions.map((c) => <option key={c.city} value={c.label} />)}
              </datalist>
            </label>
            <button type="submit" className="sa-outline-btn" disabled={saving || clean(text).length < 2}>Add</button>
          </form>
          {suggestions.length > 0 && (
            <div className="sa-city-suggest">
              <span className="sa-muted-txt">Cities with hotels:</span>
              {suggestions.slice(0, 12).map((c) => (
                <button key={c.city} type="button" className="sa-filter-pill" onClick={() => add(c.label)} disabled={saving}>
                  {c.label} <span className="sa-pill-count">{c.hotels}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="sa-modal-foot">
          <button type="button" className="sa-outline-btn" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="button" className="sa-primary-cta sa-inline-cta" disabled={saving} onClick={save}>
            <Check size={14} aria-hidden="true" /> {saving ? 'Saving…' : 'Save cities'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
