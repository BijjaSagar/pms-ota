import { Fragment, useEffect, useRef, useState } from 'react';
import { SIZES, photoProps } from '../lib/utils/photoSrc.js';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, BadgePercent, Briefcase, Building2, Headphones, ChevronDown, CreditCard, Heart, Info, Globe, Hotel, House, Lock, LogIn, LogOut, Menu, UserRound, X } from 'lucide-react';
import { Logo } from './Icons.jsx';
import { useWishlist } from '../lib/context/useWishlist.js';
import { useAuth } from '../lib/context/useAuth.js';
import { useLocale } from '../lib/utils/locale.js';
import { saveLocaleToAccount, useAccountLocaleSync } from '../lib/utils/localeSync.js';
import { monitoringTracker } from '../lib/analytics/monitoringTracker.js';

// `to`: where the logo links. Defaults to the site home; the Partner Hub keeps partners inside the hub.
// `trackAction`: tracking tag for the logo click (header vs footer).
export function Brand({ to = '/', trackAction = 'LOGO_CLICK' }) {
  return (
    <Link to={to} className="brand" data-track-action={trackAction} data-track-module="NAVIGATION" data-track-label="TriponX logo">
      <Logo />
      <span className="brand-word">Tripon<span className="brand-x">X</span></span>
    </Link>
  );
}

// ---------- Navbar (pms-ota navigation, TriponX glass styling) ----------
const NAV_LINKS = [
  { label: 'Home', to: '/', end: true, Icon: House },
  { label: 'Hotels', to: '/hotels', Icon: Hotel },
  { label: 'Offers', to: '/#offers', hash: true, Icon: BadgePercent },
  { label: 'Help & Support', to: '/#help-support', hash: true, Icon: Headphones },
];

function NavItem({ l }) {
  const content = l.iconOnly
    ? <l.Icon size={18} aria-hidden="true" />
    : l.sub
      ? <>{l.Icon && <l.Icon size={16} aria-hidden="true" />}<span className="nav-two-line"><span>{l.label}</span><small>{l.sub}</small></span></>
      : <>{l.Icon && <l.Icon size={16} aria-hidden="true" />}{l.label}</>;
  const props = {
    'data-track-action': 'NAV_CLICK',
    'data-track-module': 'NAVIGATION',
    'data-track-label': l.label,
    className: [l.cls, l.iconOnly && 'nav-icon-link'].filter(Boolean).join(' ') || undefined,
    'aria-label': l.iconOnly ? l.label : undefined,
    title: l.iconOnly ? l.label : undefined,
  };
  return l.hash
    ? <Link to={l.to} {...props}>{content}</Link>
    : <NavLink to={l.to} end={l.end} {...props} className={({ isActive }) => [props.className, isActive && 'active'].filter(Boolean).join(' ')}>{content}</NavLink>;
}

const ACCOUNT_LINKS = [
  { label: 'My profile', to: '/profile', Icon: UserRound },
  { label: 'Wishlist', to: '/wishlist', Icon: Heart },
  { label: 'My trips', to: '/trips', Icon: Briefcase },
  { label: 'Make a payment', to: '/make-a-payment', Icon: CreditCard },
];

const CURRENCIES = [['INR', 'Indian Rupee'], ['USD', 'US Dollar'], ['EUR', 'Euro'], ['GBP', 'British Pound'], ['AED', 'UAE Dirham'], ['SGD', 'Singapore Dollar'], ['AUD', 'Australian Dollar'], ['JPY', 'Japanese Yen']];
const LANGUAGES = [['en', 'English'], ['hi', 'Hindi'], ['fr', 'French'], ['de', 'German'], ['es', 'Spanish'], ['it', 'Italian'], ['ja', 'Japanese']];
const COUNTRY_CODES = 'AE AU BR CA CH CN DE ES FR GB GR ID IN IT JP KR LK MV MX MY NL NP NZ PH PT QA SA SG TH TR US VN ZA'.split(' ');
const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const COUNTRIES = COUNTRY_CODES.map((code) => ({ code, name: regionNames?.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
const flagOf = (code) => code.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(c.charCodeAt(0) + 127397));

function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return scrolled;
}

// Closes a popover on outside click / Escape.
function useDismiss(open, setOpen, ref) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, setOpen, ref]);
}

function mobileRouteMeta(pathname) {
  if (pathname.startsWith('/hotels/') && pathname.endsWith('/photos')) return { title: 'Photo Gallery', backTo: pathname.replace(/\/photos$/, '') };
  if (pathname.startsWith('/hotels/')) return { title: 'Stay Details', backTo: '/hotels' };
  if (pathname.startsWith('/checkout')) return { title: 'Review Booking', backTo: -1 };
  if (pathname.startsWith('/payment')) return { title: 'Secure Payment', backTo: '/checkout' };
  if (pathname.startsWith('/confirmation')) return { title: 'Booking Confirmed', backTo: '/trips' };
  if (pathname.startsWith('/make-a-payment')) return { title: 'Make a Payment', backTo: -1 };
  if (pathname === '/hotels') return { title: 'Explore Stays', backTo: null };
  if (pathname === '/wishlist') return { title: 'Saved Stays', backTo: null };
  if (pathname === '/trips') return { title: 'My Trips', backTo: null };
  if (pathname === '/profile') return { title: 'Profile', backTo: null };
  return { title: null, backTo: null };
}

export function Header({ children, overlay = false }) {
  const scrolled = useScrolled();
  const { pathname } = useLocation();
  const { count: wishlistCount } = useWishlist();
  const { user, openAuth, logout, travellerId } = useAuth();
  const navigate = useNavigate();
  const firstName = user?.name?.split(' ')[0] || 'Account';
  const handleLogout = () => {
    setAccountOpen(false); setMenuOpen(false);
    // Send the queued LOGOUT click (and the open page visit) while the session token is still valid.
    monitoringTracker.flushNow({ useKeepalive: true });
    navigate('/'); logout();
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [localeOpen, setLocaleOpen] = useState(false);
  const [locale, setLocale] = useLocale();
  // Signed-in travellers: their saved currency / language is applied, and picker changes are saved.
  useAccountLocaleSync(travellerId);
  const accountRef = useRef(null);
  const routeMeta = mobileRouteMeta(pathname);
  const handleMobileBack = () => {
    if (routeMeta.backTo === -1) navigate(-1);
    else if (routeMeta.backTo) navigate(routeMeta.backTo);
    else navigate(-1);
  };
  useDismiss(accountOpen, setAccountOpen, accountRef);
  useEffect(() => { setMenuOpen(false); setAccountOpen(false); }, [pathname]);

  return (
    <header className={`site-header ${overlay ? 'is-overlay' : ''} ${scrolled ? 'is-scrolled' : ''} ${routeMeta.backTo ? 'is-detail-route' : ''}`}>
      <div className="container">
        <div className="glass-nav">
          {routeMeta.backTo ? (
            <button type="button" className="mobile-app-back" aria-label="Go back" onClick={handleMobileBack}>
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          ) : null}
          <Brand />
          {routeMeta.title && (
            <span className="mobile-app-title" aria-hidden="true">{routeMeta.title}</span>
          )}
          {children ?? (
            <nav aria-label="Main navigation" className="primary-nav">
              {NAV_LINKS.map((l) => <NavItem key={l.label} l={l} />)}
            </nav>
          )}
          <div className="header-actions">
            <Link to="/list-property" target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-sm list-property-btn hide-sm" data-track-action="LIST_YOUR_PROPERTY" data-track-module="NAVIGATION" data-track-label="List your property"
              aria-label="List your property (opens in a new tab)" title="List your property">
              <Building2 size={16} aria-hidden="true" />
              <span className="nav-two-line"><span>List your property</span><small>Grow your business</small></span>
            </Link>
            <Link to="/wishlist" className="icon-btn glass-chip nav-heart" data-track-action="NAV_CLICK" data-track-module="NAVIGATION" data-track-label="Wishlist" aria-label={`Wishlist${wishlistCount ? `, ${wishlistCount} saved` : ''}`}>
              <Heart size={18} />
              {wishlistCount > 0 && <span className="nav-count">{wishlistCount}</span>}
            </Link>
            {!user ? (
              <button type="button" className="nav-signin" data-track-action="OPEN_SIGN_IN" data-track-module="AUTH" data-track-label="Sign in" onClick={() => openAuth('login')}>Sign in</button>
            ) : (
            <div className="account" ref={accountRef}>
              <button type="button" className="btn btn-dark btn-sm account-btn" data-track-action="OPEN_ACCOUNT_MENU" data-track-module="NAVIGATION" aria-haspopup="menu" aria-expanded={accountOpen} onClick={() => setAccountOpen((v) => !v)}>
                <UserRound size={16} /><span className="hide-xs">{firstName}</span><ChevronDown size={14} />
              </button>
              {accountOpen && (
                <div className="account-menu glass-pop" role="menu">
                  <div className="account-user">
                    <strong>{user.name || 'My account'}</strong>
                    <span>{user.email || `+91 ${user.phone}`}</span>
                  </div>
                  {ACCOUNT_LINKS.map(({ label, to, Icon }) => (
                    <Link key={label} to={to} role="menuitem" className="account-item" data-track-action="NAV_CLICK" data-track-module="NAVIGATION" data-track-label={label}><Icon size={16} />{label}</Link>
                  ))}
                  <button type="button" role="menuitem" className="account-item account-locale" data-track-action="OPEN_LOCALE_SETTINGS" data-track-module="NAVIGATION" onClick={() => { setAccountOpen(false); setLocaleOpen(true); }}>
                    <Globe size={16} />Region &amp; currency<span className="account-locale-val">{locale.currency} · {locale.language.toUpperCase()}</span>
                  </button>
                  <button type="button" role="menuitem" className="account-item account-logout" data-track-action="LOGOUT" data-track-module="AUTH" data-track-label="Log out" onClick={handleLogout}>
                    <LogOut size={16} />Log out
                  </button>
                </div>
              )}
            </div>
            )}
            <button type="button" className="btn glass-chip btn-sm locale-chip hide-md" data-track-action="OPEN_LOCALE_SETTINGS" data-track-module="NAVIGATION" onClick={() => setLocaleOpen(true)} aria-label="Currency and language settings">
              {locale.country} {locale.currency}
            </button>
            <button type="button" className="icon-btn glass-chip menu-btn" data-track-action="TOGGLE_MOBILE_MENU" data-track-module="NAVIGATION" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {menuOpen && (
<<<<<<< HEAD
          <>
            <div className="mobile-sheet-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />
            <div className="mobile-menu glass-pop" role="dialog" aria-label="App menu">
              <div className="mobile-sheet-handle" aria-hidden="true" />
              <div className="mobile-sheet-head">
                <strong>{user ? `Hi, ${firstName}` : 'TriponX'}</strong>
                <button type="button" className="icon-btn" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
                  <X size={16} />
                </button>
              </div>
              <nav aria-label="Mobile navigation">
                {NAV_LINKS.map(({ label, to, Icon }) => <Link key={label} to={to} className="mobile-menu-link"><Icon size={17} />{label}</Link>)}
              </nav>
              <nav aria-label="Account navigation" className="mobile-menu-account">
                {ACCOUNT_LINKS.map(({ label, to, Icon }) => <Link key={label} to={to} className="mobile-menu-link"><Icon size={17} />{label}</Link>)}
              </nav>
              <div className="mobile-sheet-actions">
                <Link to="/list-property" target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-sm" onClick={() => setMenuOpen(false)}>
                  <Building2 size={16} />List your property
                </Link>
                <button type="button" className="btn glass-chip btn-sm" onClick={() => { setMenuOpen(false); setLocaleOpen(true); }}>
                  {flagOf(locale.country)} {locale.currency} · {locale.language.toUpperCase()}
                </button>
                {user ? (
                  <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}><LogOut size={16} />Log out</button>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => { setMenuOpen(false); openAuth('login'); }}><LogIn size={16} />Sign in</button>
                )}
              </div>
            </div>
          </>
=======
          <div className="mobile-menu glass-pop">
            <nav aria-label="Mobile navigation">
              {NAV_LINKS.map(({ label, to, Icon }) => <Link key={label} to={to} className="mobile-menu-link" data-track-action="NAV_CLICK" data-track-module="NAVIGATION" data-track-label={label}><Icon size={16} />{label}</Link>)}
            </nav>
            <nav aria-label="Account navigation" className="mobile-menu-account">
              {ACCOUNT_LINKS.map(({ label, to, Icon }) => <Link key={label} to={to} className="mobile-menu-link" data-track-action="NAV_CLICK" data-track-module="NAVIGATION" data-track-label={label}><Icon size={16} />{label}</Link>)}
            </nav>
            <Link to="/list-property" target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-sm" data-track-action="LIST_YOUR_PROPERTY" data-track-module="NAVIGATION" data-track-label="List your property" onClick={() => setMenuOpen(false)}>
              <Building2 size={16} />List your property
            </Link>
            <button type="button" className="btn glass-chip btn-sm" data-track-action="OPEN_LOCALE_SETTINGS" data-track-module="NAVIGATION" onClick={() => { setMenuOpen(false); setLocaleOpen(true); }}>
              {flagOf(locale.country)} {locale.currency} · {locale.language.toUpperCase()}
            </button>
            {user ? (
              <button type="button" className="btn btn-outline btn-sm" data-track-action="LOGOUT" data-track-module="AUTH" data-track-label="Log out" onClick={handleLogout}><LogOut size={16} />Log out</button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" data-track-action="OPEN_SIGN_IN" data-track-module="AUTH" data-track-label="Sign in" onClick={() => { setMenuOpen(false); openAuth('login'); }}><LogIn size={16} />Sign in</button>
            )}
          </div>
>>>>>>> origin/main
        )}
      </div>

      {localeOpen && (
        <LocaleModal value={locale} onClose={() => setLocaleOpen(false)} onApply={(v) => { setLocale(v); setLocaleOpen(false); if (travellerId) void saveLocaleToAccount(v); }} />
      )}
    </header>
  );
}

function LocaleModal({ value, onClose, onApply }) {
  const [draft, setDraft] = useState(value);
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });
  return (
    <Modal title="Region & currency" onClose={onClose}>
      <div className="col-gap-14">
        <SelectField label="Country" value={draft.country} onChange={set('country')}
          options={COUNTRIES.map((c) => [c.code, `${flagOf(c.code)} ${c.name}`])} />
        <SelectField label="Currency" value={draft.currency} onChange={set('currency')} options={CURRENCIES} />
        <SelectField label="Language" value={draft.language} onChange={set('language')} options={LANGUAGES} />
      </div>
      <button type="button" className="btn btn-primary btn-block mt-14" data-track-action="APPLY_LOCALE_SETTINGS" data-track-module="NAVIGATION" data-track-label={`${draft.country} ${draft.currency} ${draft.language}`} onClick={() => onApply(draft)}>Apply</button>
    </Modal>
  );
}

// ---------- Shared UI primitives ----------
export function Modal({ title, onClose, children, wide = false }) {
  const boxRef = useRef(null);
  // The latest onClose, so the effect below runs once per opening: callers often pass an inline
  // function, and re-running it on every render would pull focus out of the field being typed in.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    boxRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal glass-pop ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}
        tabIndex={-1} ref={boxRef} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 className="h3">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SelectField({ label, value, onChange, options, error }) {
  return (
    <label className={`form-field ${error ? 'has-error' : ''}`}>
      {label}
      <span className="select-wrap">
        <select value={value} onChange={onChange}>
          {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select>
        <ChevronDown size={16} className="select-caret" aria-hidden="true" />
      </span>
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

export function TextField({ label, error, full, hint, as = 'input', ...props }) {
  const Tag = as;
  return (
    <label className={`form-field ${full ? 'span-all' : ''} ${error ? 'has-error' : ''}`}>
      {label}
      <Tag {...props} />
      {hint && !error && <span className="muted-xs">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

export function Stepper({ steps, current }) {
  return (
    <ol className="stepper-nav page-stepper" aria-label="Progress">
      {steps.map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <li aria-hidden="true" className={`step-line ${i <= current ? 'on' : ''}`} />}
          <li className={i < current ? 'done' : i === current ? 'current' : ''} aria-current={i === current ? 'step' : undefined}>
            <span>{i < current ? '✓' : i + 1}</span>{label}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

export function EmptyState({ icon: Icon = Info, title, text, action }) {
  return (
    <div className="card empty-state">
      <span className="empty-icon"><Icon size={22} /></span>
      <p className="h-card">{title}</p>
      {text && <p className="muted-sm mb-16">{text}</p>}
      {action}
    </div>
  );
}

// ---------- Footer (pms-ota content, TriponX styling) ----------
// The old newsletter form is gone: there is no newsletter backend, and "You're subscribed" sent nothing.
const FOOTER_COLUMNS = [
  { title: 'Explore', links: [['All stays', '/hotels'], ['Offers', '/#offers'], ['Destinations', '/#destinations'], ['Wishlist', '/wishlist']] },
  { title: 'Company', links: [['Why TriponX', '/#why-triponx'], ['List your property', '/list-property']] },
  { title: 'Support', links: [['Booking help', '/#help-support'], ['Cancellation policy', '/#help-support'], ['My trips', '/trips']] },
];

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand-col">
          <Brand trackAction="FOOTER_LINK_CLICK" />
          <p className="muted footer-blurb">Curated hotels, villas and stays, booked the calm way.</p>
        </div>
        {FOOTER_COLUMNS.map((col) => (
          <div key={col.title} className="footer-col">
            <p className="footer-h">{col.title}</p>
            {col.links.map(([label, to]) => <Link key={label} to={to} data-track-action="FOOTER_LINK_CLICK" data-track-module="NAVIGATION" data-track-label={label}>{label}</Link>)}
          </div>
        ))}
        <div className="footer-bottom span-all">
          <p className="muted-xs">© {new Date().getFullYear()} TriponX. All rights reserved.</p>
          <p className="muted-xs footer-credit">Designed and Developed by <strong>Triounity Technologies</strong></p>
          <p className="muted-xs footer-secure"><Lock size={12} />Secure sign-in · encrypted connection</p>
        </div>
      </div>
    </footer>
  );
}

// Real image when `src` is given (lazy-loaded); tinted placeholder with a label otherwise.
// eager: the first above-the-fold photo (fetchpriority="high"); hotel photos get a srcSet (lib/utils/photoSrc.js).
export function Photo({ src, label, tone = 'sage', className = '', eager = false, sizes = SIZES.card, children }) {
  return (
    <div className={`photo tone-${tone} ${src ? 'has-img' : ''} ${className}`} role="img" aria-label={label}>
      {src && <img className="photo-img" alt="" {...photoProps(src, { priority: eager, sizes })} />}
      {children}
      {!src && <span className="photo-label">Photo · {label}</span>}
    </div>
  );
}

// Extra props (e.g. data-track-* tags) go on the button.
export function Chip({ active, onClick, children, ...rest }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={`chip ${active ? 'is-active' : ''}`} {...rest}>
      {children}
    </button>
  );
}
