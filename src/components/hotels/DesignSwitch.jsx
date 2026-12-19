// Classic / Luxe page design, shared by the hotels list and the hotel page. The guest's choice is
// remembered in this browser (default: Luxe).
import { useCallback, useState } from 'react';

const DESIGN_KEY = 'triponx.hotelsDesign';

const readDesign = () => {
  try { return window.localStorage.getItem(DESIGN_KEY) === 'classic' ? 'classic' : 'luxe'; } catch { return 'luxe'; }
};

export function useDesign() {
  const [design, setDesignState] = useState(readDesign);
  const setDesign = useCallback((next) => {
    setDesignState(next);
    try { window.localStorage.setItem(DESIGN_KEY, next); } catch { /* storage blocked: the choice lasts this visit */ }
  }, []);
  return [design, setDesign];
}

export function DesignSwitch({ value, onChange }) {
  return (
    <div className="design-switch" role="group" aria-label="Page design">
      {[['classic', 'Classic'], ['luxe', 'Luxe']].map(([id, label]) => (
        <button key={id} type="button" aria-pressed={value === id} className={value === id ? 'is-on' : ''}
          onClick={() => onChange(id)}>{label}</button>
      ))}
    </div>
  );
}
