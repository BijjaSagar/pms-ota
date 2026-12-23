// Profile sections from pms-ota (ProfileNav.tsx) as a TriponX pill segmented control.
import { MonitorSmartphone, UserRound, Users } from 'lucide-react';

// section ids: 'profile' | 'travellers' | 'devices' (travellers sign in with a code, so there is no password to reset)
const items = [
  { id: 'profile', label: 'My profile', icon: UserRound },
  { id: 'travellers', label: 'Co-travellers', icon: Users },
  { id: 'devices', label: 'Logged-in devices', icon: MonitorSmartphone },
];

export function ProfileNav({ active, onChange }) {
  return (
    <nav aria-label="Profile sections" className="seg-tabs prof-tabs">
      {items.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" onClick={() => onChange(id)} data-track-action="PROFILE_TAB" data-track-module="PROFILE" data-track-label={id} aria-current={active === id ? 'page' : undefined}
          className={`seg-tab ${active === id ? 'is-active' : ''}`}>
          <Icon size={15} aria-hidden="true" />{label}
        </button>
      ))}
    </nav>
  );
}
