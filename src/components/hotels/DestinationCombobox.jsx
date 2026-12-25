// Destination field with live suggestions (GET /hotels/suggest): ARIA 1.2 combobox + listbox.
// Types 2+ characters -> suggestions after 200 ms (older requests are cancelled). ↑ / ↓ move, Enter picks,
// Esc closes; mouse / touch pick too. The typed part of each suggestion is highlighted and every row shows
// what it is (city, area or hotel). With nothing highlighted, Enter submits the surrounding form as before.
// The list is positioned against the nearest positioned ancestor (the search field), so it spans the field.
// Props: { id, value, onChange(text), onPick(suggestion), placeholder, inputClassName, placement: 'down'|'up', onFocus }
import { Building2, Hotel, Loader2, MapPin } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { suggestDestinations } from '../../lib/api/catalogue.js';
import '../../styles/hotels.css';

const DEBOUNCE_MS = 200;
const MIN_CHARS = 2;
const TYPE = {
  city: { Icon: Building2, label: 'City' },
  area: { Icon: MapPin, label: 'Area' },
  hotel: { Icon: Hotel, label: 'Hotel' },
};

/** The label with the typed text wrapped in <mark> (first match, case-insensitive). */
function Highlight({ text, term }) {
  const value = String(text ?? '');
  const at = term ? value.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (at < 0) return value;
  return (
    <>
      {value.slice(0, at)}<mark className="dc-mark">{value.slice(at, at + term.length)}</mark>{value.slice(at + term.length)}
    </>
  );
}

export function DestinationCombobox({
  id, value, onChange, onPick, placeholder, inputClassName = 'sb-input', placement = 'down', onFocus, onBlur,
}) {
  const listId = `${useId()}-list`;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const typed = useRef(false); // suggestions only after the guest types (not for a prefilled value)
  const term = String(value ?? '').trim();

  useEffect(() => {
    if (!typed.current) return undefined;
    if (term.length < MIN_CHARS) { setItems([]); setStatus('idle'); setActiveIndex(-1); return undefined; }
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(() => {
      suggestDestinations(term, { signal: controller.signal })
        .then((found) => { setItems(found.slice(0, 10)); setStatus('done'); setActiveIndex(-1); })
        .catch((error) => {
          if (controller.signal.aborted || error?.name === 'AbortError') return;
          // Suggestions are a help, not a must: typed text still searches.
          setItems([]); setStatus('error');
        });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term]);

  const showList = open && term.length >= MIN_CHARS && (items.length > 0 || status === 'done' || status === 'loading');
  const optionId = (i) => `${listId}-opt-${i}`;

  const pick = (item) => {
    typed.current = false;
    setOpen(false);
    setActiveIndex(-1);
    setItems([]);
    onPick(item);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      if (items.length) setActiveIndex((i) => (i + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      if (items.length) setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (event.key === 'Enter') {
      if (showList && activeIndex >= 0 && items[activeIndex]) {
        event.preventDefault();
        pick(items[activeIndex]);
      } else {
        setOpen(false);
      }
    } else if (event.key === 'Escape') {
      if (showList) { event.preventDefault(); event.stopPropagation(); }
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        value={value}
        onChange={(e) => { typed.current = true; setOpen(true); onChange(e.target.value); }}
        onKeyDown={onKeyDown}
        onFocus={(e) => { if (items.length) setOpen(true); onFocus?.(e); }}
        onBlur={(e) => { setOpen(false); onBlur?.(e); }}
        placeholder={placeholder}
        className={inputClassName}
        autoComplete="off"
        spellCheck={false}
      />
      <ul id={listId} role="listbox" aria-label="Destinations and stays"
        className={`dc-list glass-pop ${placement === 'up' ? 'is-up' : ''}`} hidden={!showList}>
        {items.map((item, i) => {
          const { Icon, label } = TYPE[item.type] ?? TYPE.city;
          return (
            <li key={`${item.type}-${item.hotelCode ?? item.slug ?? item.locusId ?? item.label}-${i}`} id={optionId(i)}
              role="option" aria-selected={i === activeIndex} className={`dc-option ${i === activeIndex ? 'is-active' : ''}`}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActiveIndex(i)} onClick={() => pick(item)}>
              <span className={`dc-icon is-${item.type}`} aria-hidden="true"><Icon size={16} /></span>
              <span className="dc-text">
                <span className="dc-label"><Highlight text={item.label} term={term} /></span>
                {item.sublabel ? <span className="dc-sub">{item.sublabel}</span> : null}
              </span>
              <span className="dc-type">{label}</span>
            </li>
          );
        })}
        {status === 'loading' && !items.length ? (
          <li className="dc-note" role="presentation"><Loader2 size={14} className="dc-spin" aria-hidden="true" />Searching…</li>
        ) : null}
        {status === 'done' && !items.length ? (
          <li className="dc-note" role="presentation">No matching places or stays. Press Enter to search “{term}”.</li>
        ) : null}
      </ul>
      <span className="sr-only" aria-live="polite">
        {showList && status === 'done' ? (items.length ? `${items.length} suggestions. Use up and down arrows to choose.` : 'No suggestions.') : ''}
      </span>
    </>
  );
}
