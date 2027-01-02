// Relationship Manager console frame (/rm/*): left menu (RM01-RM09), top bar, own account.
// Guards: not signed in -> /rm/login; temporary password -> /rm/first-sign-in.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BadgeCheck,
  Bell,
  BarChart3,
  Building2,
  ClipboardList,
  FilePenLine,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  NotebookPen,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import { rmHome } from './rmHome.js';
import RmBell from './RmBell.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import './rm.css';

// The RM screens of the PDF (pages 32-37).
export const RM_MENU = [
  { id: 'portfolio', label: 'Portfolio', path: '/rm', Icon: LayoutDashboard, ready: true },
  { id: 'approvals', label: 'Partner approvals', path: '/rm/approvals', Icon: BadgeCheck, ready: true },
  { id: 'changes', label: 'Change requests', path: '/rm/change-requests', Icon: FilePenLine, ready: true },
  { id: 'partners', label: 'My partners', path: '/rm/partners', Icon: Users, ready: true },
  { id: 'alerts', label: 'Alerts', path: '/rm/alerts', Icon: Bell, ready: true },
  { id: 'tasks', label: 'Tasks for partners', path: '/rm/tasks', Icon: ClipboardList, ready: true },
  { id: 'notes', label: 'Notes on calls & visits', path: '/rm/notes', Icon: NotebookPen, ready: true },
  { id: 'onboarding', label: 'Register a partner', path: '/rm/onboarding', Icon: UserPlus, ready: true },
  { id: 'reports', label: 'Reports', path: '/rm/reports', Icon: BarChart3, ready: true },
  { id: 'activity', label: 'Activity', path: '/rm/activity', Icon: Activity, ready: true },
];

function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] ?? ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase() || 'RM';
}

export default function RmShell({ title, children }) {
  const { admin, authReady, isAuthenticated, logout } = useRmAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);

  useEffect(() => { setMenuOpen(false); setAccountOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!accountOpen) return undefined;
    const onDown = (e) => { if (accountRef.current && !accountRef.current.contains(e.target)) setAccountOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [accountOpen]);

  if (!authReady) return <RouteLoading />;
  if (!isAuthenticated) return <Navigate to="/rm/login" state={{ from: location }} replace />;
  if (admin?.mustChangePassword) return <Navigate to={rmHome(admin)} replace />;

  const signOut = async () => {
    await logout();
    navigate('/rm/login', { replace: true });
  };

  return (
    <div className={`rm-app ${menuOpen ? 'is-menu-open' : ''}`}>
      <aside className="rm-sidebar" aria-label="Relationship Manager menu">
        <div className="rm-brand">
          <span className="rm-brand-mark" aria-hidden="true">T</span>
          <div>
            <strong>TriponX</strong>
            <span>Relationship Manager</span>
          </div>
          <button type="button" className="rm-icon-btn rm-only-mobile" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="rm-nav">
          {RM_MENU.map(({ id, label, path, Icon, ready }) => (
            ready ? (
              <NavLink key={id} to={path} end={path === '/rm'} className={({ isActive }) => `rm-nav-item ${isActive ? 'is-active' : ''}`}>
                <Icon size={16} aria-hidden="true" /> <span>{label}</span>
              </NavLink>
            ) : (
              <span key={id} className="rm-nav-item is-soon" aria-disabled="true" title="Coming in the next step">
                <Icon size={16} aria-hidden="true" /> <span>{label}</span> <small>Soon</small>
              </span>
            )
          ))}
        </nav>
        <div className="rm-sidebar-foot">
          <Building2 size={14} aria-hidden="true" /> Only the hotels of your cities
        </div>
      </aside>
      {menuOpen && <button type="button" className="rm-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}

      <div className="rm-main">
        <header className="rm-topbar">
          <button type="button" className="rm-icon-btn rm-only-mobile" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <h1 className="rm-topbar-title">{title}</h1>
          <RmBell />
          <div className="rm-account" ref={accountRef}>
            <button
              type="button"
              className="rm-account-btn"
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen((v) => !v)}
            >
              <span className="rm-avatar" aria-hidden="true">{initials(admin?.fullName)}</span>
              <span className="rm-account-name">{admin?.fullName}</span>
            </button>
            {accountOpen && (
              <div className="rm-account-menu" role="menu">
                <div className="rm-account-who">
                  <strong>{admin?.fullName}</strong>
                  <span>{admin?.email}</span>
                </div>
                <Link role="menuitem" to="/rm/change-password" className="rm-menu-item">
                  <KeyRound size={14} aria-hidden="true" /> Change password
                </Link>
                <button role="menuitem" type="button" className="rm-menu-item" onClick={signOut}>
                  <LogOut size={14} aria-hidden="true" /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="rm-content">{children}</main>
      </div>
    </div>
  );
}
