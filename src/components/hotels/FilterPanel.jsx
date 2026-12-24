// Hotels list filters. Groups, options and counts come from the server's search facets
// (GET /hotels/search -> facets): each count is how many stays match with that option.
// The filter model lives in lib/utils/hotelFilters.js. Used by both page designs (Classic and Luxe).
// Props: { filters, onChange, destination, onDestinationChange, facets, className }
import { Search } from 'lucide-react';
import { useState } from 'react';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { RATING_STEPS, priceBounds } from '../../lib/utils/hotelFilters.js';
import '../../styles/hotels.css';

const SHOWN = 6;

function CheckRow({ label, checked, onChange, count }) {
  const empty = count === 0 && !checked;
  return (
    <label className={`check-row ${empty ? 'is-empty' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} disabled={empty} />
      <span className="grow">{label}</span>
      {count != null && <span className="muted-sm fp-count">{count}</span>}
    </label>
  );
}

function ExpandableCheckRows({ options, selected, onToggle }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  // Ticked options stay on top so they never disappear behind "Show more".
  const ordered = [...options.filter((o) => selected.includes(o.value)), ...options.filter((o) => !selected.includes(o.value))];
  const matching = term ? ordered.filter((o) => String(o.label ?? o.value).toLowerCase().includes(term)) : ordered;
  const visible = expanded || term ? matching : matching.slice(0, SHOWN);
  const hidden = matching.length - SHOWN;
  return (
    <div>
      {options.length > 12 ? (
        <input type="search" className="fp-mini-search" placeholder={`Search ${options.length} options`} value={query}
          onChange={(e) => setQuery(e.target.value)} aria-label="Search options" />
      ) : null}
      {visible.map((o) => (
        <CheckRow key={o.value} label={o.label ?? o.value} checked={selected.includes(o.value)} onChange={() => onToggle(o.value)} count={o.count} />
      ))}
      {term && matching.length === 0 ? <p className="muted-sm">No match for “{query}”.</p> : null}
      {!term && hidden > 0 && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="fp-more">
          {expanded ? 'Show fewer' : `Show ${hidden} more`}
        </button>
      )}
    </div>
  );
}

function ChipGroup({ options, selected, onToggle, format = (o) => o.label ?? o.value }) {
  return (
    <div className="row-gap-8 wrap">
      {options.map((o) => {
        const on = selected.includes(o.value);
        const empty = o.count === 0 && !on;
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={empty}
            className={`chip chip-sm ${on ? 'is-active' : ''} ${empty ? 'is-empty' : ''}`} onClick={() => onToggle(o.value)}>
            {format(o)} {o.count != null ? <span className="fp-chip-count">{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function BudgetCard({ facet, filters, onChange }) {
  // The chosen ends stay inside the slider even when the server's range narrows.
  const { lo, hi, step } = priceBounds(
    Math.min(facet.min, filters.minPrice ?? facet.min),
    Math.max(facet.max, filters.maxPrice ?? facet.max),
  );
  const min = filters.minPrice ?? lo;
  const max = filters.maxPrice ?? hi;
  const span = hi - lo || 1;
  // null = that end is at the edge (no limit), so new, pricier stays still show up.
  const set = (nextMin, nextMax) => onChange({
    ...filters,
    minPrice: nextMin <= lo ? null : nextMin,
    maxPrice: nextMax >= hi ? null : nextMax,
  });
  const pct = (v) => ((v - lo) / span) * 100;
  return (
    <div className="card">
      <h2 className="h-filter">Your budget <span className="fp-sub">per night</span></h2>
      <div className="fp-dual" style={{ '--from': `${pct(min)}%`, '--to': `${pct(max)}%` }}>
        <input type="range" min={lo} max={hi} step={step} value={min} aria-label="Minimum nightly budget"
          onChange={(e) => set(Math.min(Number(e.target.value), max - step), max)} />
        <input type="range" min={lo} max={hi} step={step} value={max} aria-label="Maximum nightly budget"
          onChange={(e) => set(min, Math.max(Number(e.target.value), min + step))} />
      </div>
      <div className="row-gap-8">
        <div className="mini-field"><span>MIN</span><strong>{formatCurrency(min)}</strong></div>
        <div className="mini-field"><span>MAX / NIGHT</span><strong>{formatCurrency(max)}{filters.maxPrice === null ? '+' : ''}</strong></div>
      </div>
    </div>
  );
}

const NO_FACETS = { stars: [], types: [], amenities: [], price: null };

export function FilterPanel({ filters, onChange, destination, onDestinationChange, facets: given, className = '' }) {
  const facets = { ...NO_FACETS, ...(given ?? {}) };
  const toggleIn = (key, value) => {
    const list = filters[key];
    onChange({ ...filters, [key]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] });
  };
  const priceFacet = facets.price && Number.isFinite(facets.price.min) && Number.isFinite(facets.price.max) && facets.price.max > 0
    ? facets.price : null;

  return (
    <div className={`fp-cards ${className}`}>
      <div className="card">
        <label className="fp-search">
          <Search size={16} className="fp-search-icon" aria-hidden="true" />
          <span className="sr-only">Search by locality or hotel name</span>
          <input type="search" value={destination} onChange={(e) => onDestinationChange(e.target.value)} placeholder="Search for locality / hotel name" />
        </label>
      </div>

      {priceFacet ? <BudgetCard facet={priceFacet} filters={filters} onChange={onChange} /> : null}

      <div className="card">
        <h2 className="h-filter">Deals &amp; offers</h2>
        <CheckRow label="Only stays with a deal" checked={filters.deals} onChange={() => onChange({ ...filters, deals: !filters.deals })} />
      </div>

      <div className="card">
        <h2 className="h-filter">Guest rating</h2>
        <div className="row-gap-8 wrap">
          <button type="button" aria-pressed={filters.minRating === 0}
            className={`square-btn ${filters.minRating === 0 ? 'is-active' : ''}`} onClick={() => onChange({ ...filters, minRating: 0 })}>Any</button>
          {RATING_STEPS.map((value) => {
            const on = filters.minRating === value;
            return (
              <button key={value} type="button" aria-pressed={on}
                className={`square-btn ${on ? 'is-active' : ''}`} onClick={() => onChange({ ...filters, minRating: value })}>
                {value}+
              </button>
            );
          })}
        </div>
      </div>

      {facets.stars.length ? (
        <div className="card">
          <h2 className="h-filter">Star category</h2>
          <ChipGroup options={facets.stars} selected={filters.starCategories} onToggle={(v) => toggleIn('starCategories', v)} format={(o) => `${o.value} ★`} />
        </div>
      ) : null}

      {facets.types.length ? (
        <div className="card">
          <h2 className="h-filter">Property type</h2>
          <ChipGroup options={facets.types} selected={filters.propertyTypes} onToggle={(v) => toggleIn('propertyTypes', v)} />
        </div>
      ) : null}

      {facets.amenities.length ? (
        <div className="card">
          <h2 className="h-filter">Amenities</h2>
          <ExpandableCheckRows options={facets.amenities} selected={filters.amenities} onToggle={(v) => toggleIn('amenities', v)} />
        </div>
      ) : null}
    </div>
  );
}
