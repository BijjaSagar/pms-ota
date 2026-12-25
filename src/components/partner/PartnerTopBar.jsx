// Partner Hub top bar, shared by the landing page and the signed-in pages.
// Signed out: Visit TriponX.
// Signed in: avatar "Hi, Name ▾" menu (email, Visit TriponX, Change password, Sign out).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, KeyRound, LogOut, Menu, X } from 'lucide-react';
import { Brand } from '../Layout.jsx';
import { MORE_MODULES, PARTNER_MODULES, PROPERTY_LIST_MODULES } from './partnerModules.js';
import {
  PARTNER_PATHS,
  currentPropertyId,
  moduleSoonPath,
  propertyInformationSectionPath,
  propertyRatesSectionPath,
  routePropertyId,
} from './paths.js';
import { RATES_INVENTORY_SECTIONS } from '../../lib/data/ratesInventorySections.js';
import { PROPERTY_INFO_NAV_SECTIONS } from '../../lib/data/propertyInformationSections.js';
import { ChangePasswordDialog } from './ChangePasswordDialog.jsx';
import '../../styles/partner.css';

export const PARTNER_SUPPORT_EMAIL = 'partners@triponx.travel';

function initials(user) {
  const parts = (user.name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length) return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
  return (user.email || 'P')[0].toUpperCase();
}

function AccountMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const ref = useRef(null);
  const firstName = (user.name || '').trim().split(/\s+/)[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="pt-account" ref={ref}>
      <button type="button" className="pt-account-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="pt-avatar" aria-hidden="true">{initials(user)}</span>
        <span className="pt-hi">Hi, {firstName || 'Partner'}</span>
        <ChevronDown size={16} aria-hidden="true" className={open ? 'is-open' : ''} />
      </button>
      {open && (
        <div className="pt-menu glass-pop" role="menu">
          <div className="pt-menu-who">
            <strong>{user.name || 'Partner account'}</strong>
            <span>{user.email || (user.phone ? `+91 ${user.phone}` : '')}</span>
          </div>
          <Link to="/" role="menuitem" className="pt-menu-item" onClick={() => setOpen(false)}>
            <ArrowUpRight size={16} aria-hidden="true" />Visit TriponX
          </Link>
          <button type="button" role="menuitem" className="pt-menu-item" onClick={() => { setOpen(false); setChangingPassword(true); }}
            data-track-action="OPEN_CHANGE_PASSWORD" data-track-module="PARTNER_AUTH">
            <KeyRound size={16} aria-hidden="true" />Change password
          </button>
          <button type="button" role="menuitem" className="pt-menu-item" onClick={() => { setOpen(false); onSignOut(); }}
            data-track-action="LOGOUT" data-track-module="PARTNER_AUTH">
            <LogOut size={16} aria-hidden="true" />Sign out
          </button>
        </div>
      )}
      {changingPassword && (
        <ChangePasswordDialog
          onClose={() => setChangingPassword(false)}
          onSignedOut={() => { setChangingPassword(false); onSignOut(); }}
        />
      )}
    </div>
  );
}

function PartnerMobileDrawer({ open, onClose, user, onSignOut }) {
  const { pathname } = useLocation();
  const { propertyId: routeParam } = useParams();
  const propertyId = routePropertyId(routeParam);
  const [params] = useSearchParams();
  const activeView = params.get('view') ?? 'overview';
  const activeSection = params.get('section');
  const [expandedGroup, setExpandedGroup] = useState(null);

  const onPropertyPage = pathname.startsWith(`${PARTNER_PATHS.properties}/`);
  const onPropertyListFlow =
    pathname === PARTNER_PATHS.properties ||
    pathname === PARTNER_PATHS.newProperty ||
    pathname === moduleSoonPath('inbox');
  const modules = onPropertyListFlow ? PROPERTY_LIST_MODULES : PARTNER_MODULES;
  const property = currentPropertyId(propertyId);
  const belongsTo = (path) => pathname === path || pathname.startsWith(`${path}/`);

  useEffect(() => {
    onClose();
  }, [pathname, activeView, activeSection]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const subMenus = {
    'rates-inventory': RATES_INVENTORY_SECTIONS.map((s) => ({
      id: s.id,
      label: s.label,
      to: propertyRatesSectionPath(property, s.id),
      active: onPropertyPage && activeView === 'rates-inventory' && activeSection === s.id,
    })),
    'property-information': PROPERTY_INFO_NAV_SECTIONS.map((s) => ({
      id: s.id,
      label: s.label,
      to: propertyInformationSectionPath(property, s.id),
      active: onPropertyPage && activeView === 'property-information' && activeSection === s.id,
    })),
    more: MORE_MODULES.map((m) => ({
      id: m.id,
      label: m.label,
      to: m.href,
      active: belongsTo(m.href),
    })),
  };

  const moduleActive = ({ id, view, also = [] }, isActive = false) => (
    view
      ? (onPropertyPage ? activeView === view : id === 'home' && pathname === PARTNER_PATHS.properties)
      : (isActive || also.some(belongsTo))
  );

  return createPortal(
    <>
      <div className="pt-drawer-backdrop" aria-hidden="true" onClick={onClose} />
      <aside className="pt-drawer" role="dialog" aria-modal="true" aria-label="Partner Hub navigation">
        <div className="pt-drawer-head">
          <div className="pt-drawer-user">
            <span className="pt-avatar" aria-hidden="true">{initials(user)}</span>
            <div style={{ minWidth: 0 }}>
              <strong>{user.name || 'Partner account'}</strong>
              <span>{user.email || (user.phone ? `+91 ${user.phone}` : 'Partner Hub')}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close navigation" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="pt-drawer-nav" aria-label="Partner modules drawer">
          {modules.map((mod) => {
            const { id, label, Icon, href, hrefFor } = mod;
            const children = subMenus[id];
            if (children) {
              const isOpen = expandedGroup === id || children.some((c) => c.active);
              return (
                <div key={id} className="pt-drawer-group">
                  <button
                    type="button"
                    className={`pt-drawer-link ${children.some((c) => c.active) ? 'is-active' : ''}`}
                    aria-expanded={isOpen}
                    onClick={() => setExpandedGroup((cur) => (cur === id ? null : id))}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{label}</span>
                    <ChevronDown size={16} aria-hidden="true" className={`pt-drawer-caret ${isOpen ? 'is-open' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="pt-drawer-sub">
                      {children.map((item) => (
                        <NavLink
                          key={item.id}
                          to={item.to}
                          className={`pt-drawer-sublink ${item.active ? 'is-active' : ''}`}
                          onClick={onClose}
                        >
                          {item.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <NavLink
                key={id}
                to={hrefFor ? hrefFor({ propertyId }) : href}
                className={({ isActive }) => `pt-drawer-link ${moduleActive(mod, isActive) ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="pt-drawer-foot">
          <Link to="/" className="pt-drawer-link" onClick={onClose}>
            <ArrowUpRight size={18} aria-hidden="true" />
            <span>Visit TriponX</span>
          </Link>
          <button
            type="button"
            className="pt-drawer-link pt-drawer-logout"
            onClick={() => { onClose(); onSignOut(); }}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>,
    document.body,
  );
}

// Section navigation lives in PartnerModuleNav (the row under this bar), not here.
export function PartnerTopBar({ user, onSignOut }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <header className="lp-topbar">
      <div className="lp-topbar-inner">
        <div className="lp-topbar-brand">
          {user && (
            <button
              type="button"
              className="pt-drawer-trigger"
              aria-label="Open Partner Hub menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          )}
          {/* Logo stays inside the Partner Hub: Your properties when signed in, the hub's sign-in page otherwise */}
          <Brand to={user ? PARTNER_PATHS.properties : PARTNER_PATHS.landing} />
          <span className="lp-hub-tag">Partner Hub</span>
        </div>
        <nav className="lp-topbar-actions" aria-label="Account">
          {user ? <AccountMenu user={user} onSignOut={onSignOut} /> : (
            <Link to="/" className="btn btn-light btn-sm">Visit TriponX<ArrowUpRight size={15} aria-hidden="true" /></Link>
          )}
        </nav>
      </div>
      {user && (
        <PartnerMobileDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          user={user}
          onSignOut={onSignOut}
        />
      )}
    </header>
  );
}
