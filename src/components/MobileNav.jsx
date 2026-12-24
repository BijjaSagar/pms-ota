import { NavLink, useLocation } from 'react-router-dom';
import { BedDouble, House, UserRound } from 'lucide-react';
import { HeartIcon, CalendarIcon } from './Icons.jsx';
import { useWishlist } from '../lib/context/useWishlist.js';

// Native docked bottom tab bar, shown on mobile screens (styled in src/styles/mobile-app.css).
// Automatically hides on focused booking/payment flows so sticky action bars sit cleanly at the bottom.
export default function MobileNav() {
  const { pathname } = useLocation();
  const { count: wishlistCount } = useWishlist();

  const hideOnFocusedFlow =
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/payment') ||
    (pathname.startsWith('/hotels/') && pathname.endsWith('/photos'));

  if (hideOnFocusedFlow) return null;

  const items = [
    { to: '/', label: 'Home', Icon: House, end: true },
    { to: '/hotels', label: 'Explore', Icon: BedDouble },
    { to: '/wishlist', label: 'Saved', Icon: HeartIcon, badge: wishlistCount },
    { to: '/trips', label: 'Trips', Icon: CalendarIcon },
    { to: '/profile', label: 'Profile', Icon: UserRound },
  ];

  return (
<<<<<<< HEAD
    <nav aria-label="App navigation" className="mobile-nav">
      {items.map(({ to, label, Icon, end, badge }) => (
        <NavLink
          key={label}
          to={to}
          end={end}
          aria-label={badge > 0 ? `${label} (${badge})` : label}
          title={label}
          className={({ isActive }) => `mobile-nav-tab ${isActive ? 'is-active' : ''}`}
        >
          <span className="mobile-nav-icon-wrap" aria-hidden="true">
            <Icon size={22} />
            {badge > 0 && (
              <span className="mobile-nav-badge">{badge > 9 ? '9+' : badge}</span>
            )}
          </span>
          <span className="mobile-nav-label">{label}</span>
=======
    <nav aria-label="App" className="mobile-nav">
      {items.map(({ to, label, Icon, end }) => (
        <NavLink key={label} to={to} end={end} data-track-action="NAV_CLICK" data-track-module="NAVIGATION" data-track-label={label} className={({ isActive }) => (isActive ? 'is-active' : '')}>
          <Icon size={22} />
          {label}
>>>>>>> origin/main
        </NavLink>
      ))}
    </nav>
  );
}
