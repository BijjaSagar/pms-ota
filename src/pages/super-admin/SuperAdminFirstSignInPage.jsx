// PL02 — First sign-in: own password and second factor (6 fields: current/temp password, new password,
// confirm password, second-factor method, authenticator/passkey verification code, recovery acknowledgement).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const RECOVERY_CODES = [
  'TPX-4821-9A7C',
  'TPX-7390-4D2E',
  'TPX-1546-8F1B',
  'TPX-6082-3C9A',
];

export default function SuperAdminFirstSignInPage() {
  const navigate = useNavigate();
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();

  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    secondFactorMethod: 'AUTHENTICATOR_APP',
    verificationCode: '',
    recoverySaved: false,
  });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const checks = [
    { label: 'At least 14 characters', ok: form.newPassword.length >= 14 },
    { label: 'Uppercase & lowercase letter', ok: /[A-Z]/.test(form.newPassword) && /[a-z]/.test(form.newPassword) },
    { label: 'At least one number & symbol', ok: /\d/.test(form.newPassword) && /[^A-Za-z0-9]/.test(form.newPassword) },
    { label: 'Passwords match', ok: Boolean(form.newPassword) && form.newPassword === form.confirmPassword },
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!form.currentPassword.trim()) {
      setError('Enter your current or temporary password.');
      return;
    }
    if (checks.some((c) => !c.ok)) {
      setError('New password must satisfy all security requirements and match confirmation.');
      return;
    }
    if (form.secondFactorMethod === 'AUTHENTICATOR_APP' && !/^\d{6}$/.test(form.verificationCode.trim())) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    if (!form.recoverySaved) {
      setError('Confirm that you have saved your recovery codes.');
      return;
    }
    setSaved(true);
    setToast('Own password and second factor configured. Session timeout: 15 min idle · 12 hr max.');
  };

  return (
    <SuperAdminShell
      active="dashboard"
      crumbs={[{ label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') }, { label: 'Own account & second factor' }]}
      helpText="Set your own strong password and bind an authenticator app or passkey. Sessions expire after 15 minutes of inactivity and after 12 hours at the latest."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">First Sign-In: Password &amp; Second Factor</h1>
          <p className="sa-queue-sub">
            Configure your personal password and bind an authenticator app or passkey for{' '}
            <strong>{admin?.email || 'superadmin@triponx.local'}</strong>.
          </p>
        </div>
        <span className="sa-pill sa-pill-green">
          <ShieldCheck size={13} aria-hidden="true" /> Session: 15m idle · 12h max
        </span>
      </section>

      {saved ? (
        <section className="sa-card sa-confirm-panel">
          <div className="sa-confirm-icon"><CheckCircle2 size={24} aria-hidden="true" /></div>
          <h2>Account security updated</h2>
          <p>
            Your personal password and{' '}
            {form.secondFactorMethod === 'PASSKEY' ? 'hardware / device passkey' : 'authenticator app (TOTP)'}{' '}
            are active for future sign-ins.
          </p>
          <div className="sa-inline-actions">
            <button type="button" className="sa-primary-btn" onClick={() => navigate('/super-admin/dashboard')}>
              Go to Dashboard
            </button>
            <button type="button" className="sa-outline-btn" onClick={() => setSaved(false)}>
              Edit security settings
            </button>
          </div>
        </section>
      ) : (
        <form className="sa-two-col-grid" onSubmit={handleSubmit} noValidate>
          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2><KeyRound size={17} aria-hidden="true" /> 1. Set your own password</h2>
              <p>Replace your temporary password with a private 14+ character passphrase.</p>
            </div>

            {error && <div className="sa-form-error" role="alert">{error}</div>}

            <div className="sa-form-grid">
              <label className="sa-field sa-field-full">
                <span>Current / temporary password <strong className="sa-req">*</strong></span>
                <div className="sa-pw-wrap">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={form.currentPassword}
                    onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                  />
                  <button type="button" className="sa-pw-eye" aria-label="Toggle current password" onClick={() => setShowCurrent((v) => !v)}>
                    {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>

              <label className="sa-field sa-field-full">
                <span>New password <strong className="sa-req">*</strong></span>
                <div className="sa-pw-wrap">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={form.newPassword}
                    onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))}
                    placeholder="Minimum 14 characters"
                    autoComplete="new-password"
                  />
                  <button type="button" className="sa-pw-eye" aria-label="Toggle new password" onClick={() => setShowNew((v) => !v)}>
                    {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>

              <label className="sa-field sa-field-full">
                <span>Confirm new password <strong className="sa-req">*</strong></span>
                <div className="sa-pw-wrap">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                  />
                  <button type="button" className="sa-pw-eye" aria-label="Toggle confirm password" onClick={() => setShowConfirm((v) => !v)}>
                    {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>
            </div>

            <ul className="sa-checklist">
              {checks.map((c) => (
                <li key={c.label} className={c.ok ? 'is-ok' : ''}>
                  <CheckCircle2 size={14} aria-hidden="true" /> {c.label}
                </li>
              ))}
            </ul>
          </section>

          <section className="sa-card sa-form-card">
            <div className="sa-card-head">
              <h2><ShieldCheck size={17} aria-hidden="true" /> 2. Bind second factor</h2>
              <p>Required on every sign-in. Choose an authenticator app or hardware passkey.</p>
            </div>

            <div className="sa-method-grid" role="radiogroup" aria-label="Second factor method">
              <button
                type="button"
                role="radio"
                aria-checked={form.secondFactorMethod === 'AUTHENTICATOR_APP'}
                className={`sa-method-card ${form.secondFactorMethod === 'AUTHENTICATOR_APP' ? 'is-selected' : ''}`}
                onClick={() => setForm((f) => ({ ...f, secondFactorMethod: 'AUTHENTICATOR_APP' }))}
              >
                <Smartphone size={18} aria-hidden="true" />
                <strong>Authenticator app</strong>
                <span>Google Authenticator, Authy or 1Password (TOTP)</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={form.secondFactorMethod === 'PASSKEY'}
                className={`sa-method-card ${form.secondFactorMethod === 'PASSKEY' ? 'is-selected' : ''}`}
                onClick={() => setForm((f) => ({ ...f, secondFactorMethod: 'PASSKEY' }))}
              >
                <Fingerprint size={18} aria-hidden="true" />
                <strong>Passkey</strong>
                <span>Windows Hello, Touch ID or YubiKey (WebAuthn)</span>
              </button>
            </div>

            {form.secondFactorMethod === 'AUTHENTICATOR_APP' ? (
              <div className="sa-totp-box">
                <div className="sa-totp-key">
                  <span>Manual setup key</span>
                  <code>JBSW Y3DP EHPK 3PXP TPX2 026A</code>
                </div>
                <label className="sa-field sa-field-full">
                  <span>6-digit verification code <strong className="sa-req">*</strong></span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={form.verificationCode}
                    onChange={(e) => setForm((f) => ({ ...f, verificationCode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                    placeholder="Enter 6-digit code"
                  />
                </label>
              </div>
            ) : (
              <div className="sa-totp-box">
                <p className="sa-muted-sm">
                  Click <strong>Save &amp; activate security</strong> to register a device passkey for this Super Admin account.
                </p>
              </div>
            )}

            <div className="sa-recovery-box">
              <span className="sa-field-label">One-time recovery codes (store offline)</span>
              <div className="sa-recovery-grid">
                {RECOVERY_CODES.map((code) => <code key={code}>{code}</code>)}
              </div>
              <label className="sa-check-row">
                <input
                  type="checkbox"
                  checked={form.recoverySaved}
                  onChange={(e) => setForm((f) => ({ ...f, recoverySaved: e.target.checked }))}
                />
                <span>I have stored my recovery codes safely.</span>
              </label>
            </div>

            <div className="sa-form-actions">
              <button type="button" className="sa-outline-btn" onClick={() => navigate('/super-admin/dashboard')}>
                Cancel
              </button>
              <button type="submit" className="sa-primary-btn">
                Save &amp; activate security
              </button>
            </div>
          </section>
        </form>
      )}
    </SuperAdminShell>
  );
}
