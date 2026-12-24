// Classic / Luxe page design, shared by the hotels list and the hotel page (default: Luxe).
// A design toggle: the choice lives in memory for this visit only (nothing in browser storage).
import { useCallback, useSyncExternalStore } from 'react';
import '../../styles/design-switch.css';

let currentDesign = 'luxe';
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const getDesign = () => currentDesign;

// Remove the key older builds left in localStorage (once per load).
try { window.localStorage.removeItem('triponx.hotelsDesign'); } catch { /* storage blocked */ }

export function useDesign() {
  const design = useSyncExternalStore(subscribe, getDesign, () => 'luxe');
  const setDesign = useCallback((next) => {
    const value = next === 'classic' ? 'classic' : 'luxe';
    if (value === currentDesign) return;
    currentDesign = value;
    listeners.forEach((fn) => fn());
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
