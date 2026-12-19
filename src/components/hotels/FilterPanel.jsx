// Hotels list filters. Every group and option comes from the stays really listed (GET /hotels), with a
// live count: how many stays you would see if you ticked it now. The rules live in
// lib/utils/hotelFilters.js, shared with the results. Used by both page designs (Classic and Luxe).
// Props: { filters, onChange, destination, onDestinationChange, pool, className }
//   pool: the stays the filters apply to (the page passes those matching the destination).
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCatalogue } from '../../lib/context/useCatalogue.js';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { filterFacets, priceBounds } from '../../lib/utils/hotelFilters.js';
import '../../styles/hotels.css';

const BUCKETS = 10;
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
  const matching = term ? ordered.filter((o) => String(o.value).toLowerCase().includes(term)) : ordered;
  const visible = expanded || term ? matching : matching.slice(0, SHOWN);
  const hidden = matching.length - SHOWN;
  return (
    <div>
      {options.length > 12 ? (
        <input type="search" className="fp-mini-search" placeholder={`Search ${options.length} options`} value={query}
          onChange={(e) => setQuery(e.target.value)} aria-label="Search options" />
      ) : null}
      {visible.map((o) => (
        <CheckRow key={o.value} label={o.value} checked={selected.includes(o.value)} onChange={() => onToggle(o.value)} count={o.count} />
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

function ChipGroup({ options, selected, onToggle, format = (v) => v }) {
  return (
    <div className="row-gap-8 wrap">
      {options.map((o) => {
        const on = selected.includes(o.value);
        const empty = o.count === 0 && !on;
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={empty}
            className={`chip chip-sm ${on ? 'is-active' : ''} ${empty ? 'is-empty' : ''}`} onClick={() => onToggle(o.value)}>
            {format(o.value)} <span className="fp-chip-count">{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}

function BudgetCard({ facet, filters, onChange }) {
  const { lo, hi, step } = priceBounds(facet.min, facet.max);
  const min = filters.minPrice ?? lo;
  const max = filters.maxPrice ?? hi;
  const span = hi - lo || 1;
  const bars = Array.from({ length: BUCKETS }, (_, i) => facet.all.filter((p) => Math.min(BUCKETS - 1, Math.floor(((p - lo) / span) * BUCKETS)) === i).length);
  const top = Math.max(1, ...bars);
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
      <div className="hist" aria-hidden="true">
        {bars.map((n, i) => {
          const from = lo + (i / BUCKETS) * span;
          const to = lo + ((i + 1) / BUCKETS) * span;
          return <span key={i} style={{ height: `${n ? Math.max(18, (n / top) * 100) : 8}%` }} className={to > min && from < max ? 'on' : ''} />;
        })}
      </div>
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

export function FilterPanel({ filters, onChange, destination, onDestinationChange, pool, className = '' }) {
  const { hotels } = useCatalogue();
  const stays = pool ?? hotels;
  const facets = useMemo(() => filterFacets(stays, filters), [stays, filters]);
  const toggleIn = (key, value) => {
    const list = filters[key];
    onChange({ ...filters, [key]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] });
  };

  return (
    <div className={`fp-cards ${className}`}>
      <div className="card">
        <label className="fp-search">
          <Search size={16} className="fp-search-icon" aria-hidden="true" />
          <span className="sr-only">Search by locality or hotel name</span>
          <input type="search" value={destination} onChange={(e) => onDestinationChange(e.target.value)} placeholder="Search for locality / hotel name" />
        </label>
      </div>

      {facets.price ? <BudgetCard facet={facets.price} filters={filters} onChange={onChange} /> : null}

      {facets.deals.length ? (
        <div className="card">
          <h2 className="h-filter">Deals &amp; flexibility</h2>
          {facets.deals.map((d) => (
            <CheckRow key={d.id} label={d.label} checked={filters.deals.includes(d.id)} onChange={() => toggleIn('deals', d.id)} count={d.count} />
          ))}
        </div>
      ) : null}

      <div className="card">
        <h2 className="h-filter">Guest rating</h2>
        {facets.ratings.length ? (
          <div className="row-gap-8 wrap">
            <button type="button" aria-pressed={filters.minRating === 0}
              className={`square-btn ${filters.minRating === 0 ? 'is-active' : ''}`} onClick={() => onChange({ ...filters, minRating: 0 })}>Any</button>
            {facets.ratings.map(({ value, count }) => {
              const on = filters.minRating === value;
              return (
                <button key={value} type="button" aria-pressed={on} disabled={count === 0 && !on}
                  className={`square-btn ${on ? 'is-active' : ''}`} onClick={() => onChange({ ...filters, minRating: value })}>
                  {value}+ <span className="fp-chip-count">{count}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="muted-sm fp-note">These stays are new on TriponX and have no guest reviews yet.</p>
        )}
      </div>

      {facets.stars.length ? (
        <div className="card">
          <h2 className="h-filter">Star category</h2>
          <ChipGroup options={facets.stars} selected={filters.starCategories} onToggle={(v) => toggleIn('starCategories', v)} format={(v) => `${v} ★`} />
        </div>
      ) : null}

      {facets.propertyTypes.length ? (
        <div className="card">
          <h2 className="h-filter">Property type</h2>
          <ChipGroup options={facets.propertyTypes} selected={filters.propertyTypes} onToggle={(v) => toggleIn('propertyTypes', v)} />
        </div>
      ) : null}

      {facets.amenities.length ? (
        <div className="card">
          <h2 className="h-filter">Amenities</h2>
          <ExpandableCheckRows options={facets.amenities} selected={filters.amenities} onToggle={(v) => toggleIn('amenities', v)} />
        </div>
      ) : null}

      {facets.timings.length ? (
        <div className="card">
          <h2 className="h-filter">Check-in &amp; check-out</h2>
          {facets.timings.map((t) => (
            <CheckRow key={t.id} label={t.label} checked={filters.timings.includes(t.id)} onChange={() => toggleIn('timings', t.id)} count={t.count} />
          ))}
        </div>
      ) : null}

      {facets.houseRules.length ? (
        <div className="card">
          <h2 className="h-filter">House rules</h2>
          <ExpandableCheckRows options={facets.houseRules} selected={filters.houseRules} onToggle={(v) => toggleIn('houseRules', v)} />
        </div>
      ) : null}
    </div>
  );
}
