// RM first sign-in (/rm/first-sign-in): replace the temporary password from the Super Admin with your own,
// before anything else works (the API answers PASSWORD_CHANGE_REQUIRED until then). Also the RM's own
// "Change password" page (/rm/change-password) later. On success the server ends every other session and
// returns a fresh one, and the RM lands on the console (/rm).
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Circle, Eye, EyeOff, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import { fieldMessage } from '../../lib/api/client.js';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { PASSWORD_INPUT_MAX, PASSWORD_RULES, isStrongPassword } from '../../lib/utils/password.js';
import { rmHome } from './rmHome.js';
import { RouteLoading } from '../../components/AppStatus.jsx';
import '../../styles/admin-monitoring.css';
import '../admin/adminLogin.css';
import './rm.css';

function PasswordBox({ label, name, value, onChange, show, onToggle, autoComplete, error, disabled }) {
  return (
    <label className="adm-field">
      <span>{label} <span className="req-mark" aria-hidden="true">*</span></span>
      <div className={`adm-password-wrap ${error ? 'is-invalid' : ''}`}>
        <input
          type={show ? 'text' : 'password'}
          name={name}
          autoComplete={autoComplete}
          maxLength={PASSWORD_INPUT_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required
          aria-invalid={Boolean(error) || undefined}
        />
        <button type="button" className="adm-password-toggle" onClick={onToggle} aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <small className="adm-field-error">{error}</small>}
    </label>
  );
}

export default function RmPasswordPage() {
  const { admin, authReady, isAuthenticated, changePassword, logout } = useRmAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const forced = Boolean(admin?.mustChangePassword);

  useEffect(() => {
    const prev = document.title;
    document.title = `${forced ? 'Set your password' : 'Change password'} · TriponX RM`;
    return () => { document.title = prev; };
  }, [forced]);

  if (!authReady) return <RouteLoading />;
  if (!isAuthenticated) return <Navigate to="/rm/login" replace />;

  const confirmError = confirm && confirm !== next ? 'The two new passwords are not the same.' : '';
  const sameAsCurrent = next && current && next === current;

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    if (!current || !next || !confirm) { setError({ message: 'Fill in all three password fields.' }); return; }
    if (!isStrongPassword(next)) { setError({ message: 'The new password does not meet every rule below.' }); return; }
    if (sameAsCurrent) { setError({ message: forced ? 'Choose a password different from the temporary one.' : 'Choose a password different from the current one.' }); return; }
    if (next !== confirm) { setError({ message: 'The two new passwords are not the same.' }); return; }
    setSaving(true);
    try {
      const profile = await changePassword({ currentPassword: current, newPassword: next });
      navigate(rmHome(profile), { replace: true, state: { passwordChanged: true } });
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    await logout();
    navigate('/rm/login', { replace: true });
  };

  // The server names the field "Current password"; on first sign-in the box is the temporary password.
  const currentErr = error?.fieldErrors?.currentPassword
    ? `The ${forced ? 'temporary' : 'current'} password is not correct.`
    : '';
  const banner = currentErr || (error instanceof Error
    ? toUserMessage(error, { fallback: 'Could not change the password. Please try again.', context: 'auth' })
    : error?.message);
  const newErr = fieldMessage(error, 'newPassword', 'New password');

  return (
    <div className="adm-login-page">
      <div className="adm-login-shell">
        <section className="adm-login-aside" aria-label="TriponX Relationship Manager">
          <div className="adm-login-brand">
            <span className="adm-brand-mark" aria-hidden="true"><ShieldCheck size={22} /></span>
            <div>
              <strong>TriponX</strong>
              <span>Relationship Manager</span>
            </div>
          </div>
          <div className="adm-login-copy">
            <span className="adm-eyebrow-light">{forced ? 'First sign-in' : 'Your account'}</span>
            <h1>{forced ? 'Choose your own password' : 'Change your password'}</h1>
            <p>
              {forced
                ? 'Your Super Admin gave you a temporary password. Replace it with one only you know before you open your partners.'
                : 'After the change, you stay signed in here and every other device is signed out.'}
            </p>
          </div>
          <ul className="adm-login-pillars">
            <li><strong>Only you know it</strong><span>The temporary password stops working as soon as you set yours.</span></li>
            <li><strong>Other devices signed out</strong><span>Every other session ends, so nobody else stays signed in with the old password.</span></li>
          </ul>
        </section>

        <section className="adm-login-card-wrap">
          <div className="adm-login-card">
            <div className="adm-login-card-head">
              <span className="adm-pill adm-pill-accent"><KeyRound size={13} aria-hidden="true" /> {forced ? 'Step 1 of 1' : 'Security'}</span>
              <h2>{forced ? `Welcome, ${admin?.fullName?.split(' ')[0] || 'there'}` : 'Change password'}</h2>
              <p>{forced ? 'Paste the temporary password, then choose your own.' : 'Enter your current password, then the new one twice.'}</p>
            </div>

            {banner && (
              <div className="adm-alert-banner is-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{banner}</span>
              </div>
            )}

            <form className="adm-login-form" onSubmit={submit} noValidate>
              <PasswordBox
                label={forced ? 'Temporary password' : 'Current password'}
                name="currentPassword"
                value={current}
                onChange={setCurrent}
                show={show.current}
                onToggle={() => setShow((s) => ({ ...s, current: !s.current }))}
                autoComplete="current-password"
                error={currentErr}
                disabled={saving}
              />
              <PasswordBox
                label="New password"
                name="newPassword"
                value={next}
                onChange={setNext}
                show={show.next}
                onToggle={() => setShow((s) => ({ ...s, next: !s.next }))}
                autoComplete="new-password"
                error={newErr || (sameAsCurrent ? 'Must be different from the one above.' : '')}
                disabled={saving}
              />
              <ul className="rm-pw-rules" aria-label="Password rules">
                {PASSWORD_RULES.map(([test, label]) => {
                  const ok = test(next);
                  return (
                    <li key={label} className={ok ? 'is-ok' : ''}>
                      {ok ? <CheckCircle2 size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />} {label}
                    </li>
                  );
                })}
              </ul>
              <PasswordBox
                label="Confirm new password"
                name="confirmPassword"
                value={confirm}
                onChange={setConfirm}
                show={show.confirm}
                onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
                autoComplete="new-password"
                error={confirmError}
                disabled={saving}
              />
              <button type="submit" className="adm-btn adm-btn-primary adm-btn-lg" disabled={saving}>
                {saving ? 'Saving…' : forced ? 'Set password and continue' : 'Change password'}
              </button>
            </form>

            <div className="adm-login-foot">
              {forced ? (
                <button type="button" className="adm-back-link" onClick={signOut} style={{ background: 'none', border: 0, cursor: 'pointer' }}>
                  <LogOut size={14} aria-hidden="true" /> Sign out
                </button>
              ) : (
                <Link to="/rm" className="adm-back-link">Back to the console</Link>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
