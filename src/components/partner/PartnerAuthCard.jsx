// Partner Hub sign-in card (List your property), backed by /api/v1/partner/auth/*.
//   Sign in:         email + password  -> code popup -> signed in
//   Create account:  name + email + password + confirm -> code popup (confirms email) -> account created + signed in
//   Forgot password: email -> code popup -> new password + confirm -> back to Sign in
// Partner accounts are separate from main-site guest accounts.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { Modal } from '../Layout.jsx';
import { OtpInput, emptyOtp } from '../auth/OtpInput.jsx';
import { useAuth } from '../../lib/context/useAuth.js';
import { OTP_LENGTH } from '../../lib/utils/otp.js';
import { EMAIL_MAX, OTP_RE, isValidEmail } from '../../lib/utils/validation.js';
import { PASSWORD_INPUT_MAX, PASSWORD_MAX, PASSWORD_MIN, PASSWORD_RULES, isStrongPassword } from '../../lib/utils/password.js';
import { revealFirstError } from '../../lib/utils/revealError.js';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import '../../styles/auth.css';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { dismissIdleNotice, readIdleNotice } from '../../lib/auth/idleSignOut.js';

const RESEND_SECONDS = 60;
const PASSWORD_HINT = `Use ${PASSWORD_MIN}-${PASSWORD_MAX} characters with a letter, a number and a special character, and no spaces.`;

// API field names -> this form's field names.
const FIELD_MAP = { fullName: 'name', email: 'email', password: 'newPassword', confirmPassword: 'confirm' };
const LABELS = { name: 'Name', email: 'Email', newPassword: 'Password', confirm: 'Confirm password' };

// An API error -> { field: message } for this form (falls back to a form-level message).
function formErrors(error, { passwordField = 'newPassword' } = {}) {
  const out = {};
  for (const [apiField, msg] of Object.entries(error?.fieldErrors ?? {})) {
    const field = apiField === 'password' ? passwordField : FIELD_MAP[apiField];
    if (!field) continue;
    out[field] = /^[A-Z]/.test(msg) ? msg : `${LABELS[field] ?? 'This'} ${msg}.`.replace(/\.\.$/, '.');
  }
  if (!Object.keys(out).length) out.form = toUserMessage(error, { fallback: 'Something went wrong. Please try again.', context: 'auth' });
  return out;
}

// ---------- small pieces ----------
export function PasswordField({ label, value, onChange, error, placeholder, autoComplete, hint, required = false, children }) {
  const [show, setShow] = useState(false);
  return (
    <label className={`form-field ${error ? 'has-error' : ''}`}>
      <span>{label}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</span>
      <span className="pw-field">
        <input type={show ? 'text' : 'password'} value={value} onChange={onChange} placeholder={placeholder}
          autoComplete={autoComplete} maxLength={PASSWORD_INPUT_MAX} aria-invalid={Boolean(error)} />
        <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </span>
      {hint && !error && <span className="muted-xs">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
      {children}
    </label>
  );
}

export function PasswordChecklist({ password }) {
  if (!password) return null;
  return (
    <ul className="pw-rules" aria-label="Password requirements">
      {PASSWORD_RULES.map(([test, label]) => {
        const ok = test(password);
        return <li key={label} className={ok ? 'ok' : ''}><Check size={13} aria-hidden="true" />{label}</li>;
      })}
    </ul>
  );
}

function Field({ label, error, hint, required = false, ...props }) {
  return (
    <label className={`form-field ${error ? 'has-error' : ''}`}>
      <span>{label}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</span>
      <input {...props} aria-invalid={Boolean(error)} />
      {hint && !error && <span className="muted-xs">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

// ---------- code popup ----------
const OTP_TITLES = { signin: 'Enter verification code', signup: 'Confirm your email', forgot: 'Verify it’s you' };

// onVerify(code) / onResend() return promises; a rejected onVerify shows its message here.
function OtpDialog({ purpose, destination, resendAfter, onVerify, onResend, onClose }) {
  const [code, setCode] = useState(emptyOtp);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(resendAfter || RESEND_SECONDS);
  const [otpKey, setOtpKey] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const value = code.join('');
    if (!OTP_RE.test(value)) { setError(`Enter the ${OTP_LENGTH}-digit code.`); return; }
    setBusy(true);
    const formName = `PARTNER_OTP_${String(purpose).toUpperCase()}`;
    try {
      await onVerify(value);
      trackFormSubmit({ formName, moduleName: 'PARTNER_AUTH', success: true });
    } catch (err) {
      trackFormSubmit({ formName, moduleName: 'PARTNER_AUTH', success: false, errorCount: 1, reason: `API_${err?.status ?? 'ERROR'}` });
      setError(err?.fieldErrors?.otp ? 'That code is wrong or has expired. Check it or ask for a new one.' : (toUserMessage(err, { fallback: 'That code didn’t work. Please try again.', context: 'auth' })));
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onResend();
      setCode(emptyOtp()); setError(''); setOtpKey((k) => k + 1);
      setResendIn(res?.resendAfterSeconds || RESEND_SECONDS);
    } catch (err) {
      setError(toUserMessage(err, { fallback: 'Could not send a new code. Please try again.', context: 'auth' }));
      if (err?.retryAfterSeconds) setResendIn(err.retryAfterSeconds);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <Modal title={OTP_TITLES[purpose]} onClose={onClose}>
      <form className="auth auth-form" onSubmit={submit} noValidate>
        <p className="auth-sub">Enter the {OTP_LENGTH}-digit code sent to <strong>{destination}</strong>.</p>
        <OtpInput key={otpKey} value={code} onChange={(next) => { setCode(next); setError(''); }} invalid={Boolean(error)} />
        {error && <p className="field-error auth-center" role="alert">{error}</p>}
        <button type="submit" className="btn btn-dark btn-block auth-cta" disabled={busy || !OTP_RE.test(code.join(''))} aria-busy={busy}>
          {busy ? 'Checking…' : purpose === 'signin' ? 'Verify & sign in' : 'Verify'}
        </button>
        <div className="auth-otp-links">
          {resendIn > 0
            ? <span className="muted-xs">Resend code in {resendIn}s</span>
            : <button type="button" className="auth-link" data-track-action="RESEND_OTP" data-track-module="PARTNER_AUTH" data-track-label={purpose} onClick={resend} disabled={busy}>Resend code</button>}
        </div>
      </form>
    </Modal>,
    document.body,
  );
}

// ---------- card ----------
export function PartnerAuthCard() {
  const { partner } = useAuth();
  const [view, setView] = useState('signin'); // 'signin' | 'signup' | 'forgot' | 'reset'
  const [form, setForm] = useState({ identifier: '', password: '', name: '', email: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  // Signed out after inactivity: say so on the sign-in card.
  const [notice, setNotice] = useState(() => readIdleNotice('partner'));
  useEffect(() => { dismissIdleNotice('partner'); }, []);
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState(null); // { purpose, destination, resendAfter, onVerify, onResend }
  const [resetToken, setResetToken] = useState(null);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => (er[key] || er.form ? { ...er, [key]: undefined, form: undefined } : er));
  };
  const go = (next) => { setView(next); setErrors({}); setNotice(''); };
  const closeOtp = useCallback(() => setOtp(null), []); // stable: Modal re-focuses when onClose changes
  // Partner auth telemetry: form name + error COUNT only — never the email, name or password.
  const trackForm = (formName, success, errorCount = 0, reason) => trackFormSubmit({
    formName, moduleName: 'PARTNER_AUTH', success, errorCount, reason,
  });
  const fail = (er, formName, reason = 'VALIDATION') => {
    setErrors(er);
    revealFirstError();
    if (formName) trackForm(formName, false, Object.keys(er).length, reason);
  };

  // ----- Sign in: email + password, then a code -----
  const signIn = async (e) => {
    e.preventDefault();
    if (busy) return;
    const er = {};
    if (!isValidEmail(form.identifier)) er.identifier = 'Enter the email address you signed up with.';
    if (!form.password) er.password = 'Enter your password.';
    if (Object.keys(er).length) { fail(er, 'PARTNER_SIGN_IN'); return; }
    setBusy(true);
    try {
      const email = form.identifier.trim().toLowerCase();
      const challenge = await partner.login(email, form.password);
      setErrors({});
      trackForm('PARTNER_SIGN_IN', true);
      setOtp({
        purpose: 'signin',
        destination: challenge.destination,
        resendAfter: challenge.resendAfterSeconds,
        onVerify: (code) => partner.verifyLogin(challenge.challengeId, code), // signs in -> page redirects
        onResend: () => partner.resendOtp('login', { challengeId: challenge.challengeId }),
      });
    } catch (err) {
      // Same message for unknown email and wrong password (the API does the same), so accounts can't be probed.
      fail(err.status === 401 || err.status === 400 ? { form: toUserMessage(err, { fallback: 'Incorrect email or password.', context: 'auth' }) } : { form: toUserMessage(err, { context: 'auth' }) }, 'PARTNER_SIGN_IN', `API_${err?.status ?? 'ERROR'}`);
    } finally {
      setBusy(false);
    }
  };

  // ----- Create account: details, then a code to confirm the email -----
  const signUp = async (e) => {
    e.preventDefault();
    if (busy) return;
    const er = {};
    const fullName = form.name.trim().replace(/\s+/g, ' ');
    if (fullName.length < 2 || fullName.length > 60 || !/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(fullName)) er.name = 'Enter your full name (letters, spaces, . \' - only; 2-60 characters).';
    if (!isValidEmail(form.email)) er.email = 'Enter a valid email address.';
    if (!isStrongPassword(form.newPassword)) er.newPassword = PASSWORD_HINT;
    if (!form.confirm) er.confirm = 'Confirm your password.';
    else if (form.confirm !== form.newPassword) er.confirm = 'Passwords do not match.';
    if (Object.keys(er).length) { fail(er, 'PARTNER_SIGN_UP'); return; }
    setBusy(true);
    const email = form.email.trim().toLowerCase();
    try {
      const sent = await partner.signup({ fullName, email, password: form.newPassword, confirmPassword: form.confirm });
      setErrors({});
      trackForm('PARTNER_SIGN_UP', true);
      // signupId ties the code to this sign-up attempt: verify and resend must send it back.
      const signupId = sent?.signupId;
      setOtp({
        purpose: 'signup',
        destination: sent?.destination || email,
        resendAfter: sent?.resendAfterSeconds,
        onVerify: (code) => partner.verifySignup(email, code, signupId), // account created + signed in
        onResend: () => partner.resendOtp('signup', { email, signupId }),
      });
    } catch (err) {
      fail(formErrors(err), 'PARTNER_SIGN_UP', `API_${err?.status ?? 'ERROR'}`);
    } finally {
      setBusy(false);
    }
  };

  // ----- Forgot password: the code proves the email, then set a new password -----
  const forgot = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!isValidEmail(form.email)) { fail({ email: 'Enter a valid email address.' }, 'PARTNER_FORGOT_PASSWORD'); return; }
    const email = form.email.trim().toLowerCase();
    setBusy(true);
    try {
      const sent = await partner.forgotPassword(email);
      setErrors({});
      trackForm('PARTNER_FORGOT_PASSWORD', true);
      setOtp({
        purpose: 'forgot',
        destination: sent?.destination || email,
        resendAfter: sent?.resendAfterSeconds,
        onVerify: async (code) => {
          const res = await partner.verifyResetOtp(email, code);
          setResetToken(res.resetToken);
          setOtp(null);
          setForm((f) => ({ ...f, newPassword: '', confirm: '' }));
          go('reset');
        },
        onResend: () => partner.forgotPassword(email),
      });
    } catch (err) {
      fail(formErrors(err), 'PARTNER_FORGOT_PASSWORD', `API_${err?.status ?? 'ERROR'}`);
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    if (busy) return;
    const er = {};
    if (!isStrongPassword(form.newPassword)) er.newPassword = PASSWORD_HINT;
    if (!form.confirm) er.confirm = 'Confirm your password.';
    else if (form.confirm !== form.newPassword) er.confirm = 'Passwords do not match.';
    if (Object.keys(er).length) { fail(er, 'PARTNER_RESET_PASSWORD'); return; }
    setBusy(true);
    try {
      await partner.resetPassword(resetToken, form.newPassword, form.confirm);
      const email = form.email.trim().toLowerCase();
      setResetToken(null);
      trackForm('PARTNER_RESET_PASSWORD', true);
      setForm((f) => ({ ...f, identifier: email, password: '', newPassword: '', confirm: '' }));
      go('signin');
      setNotice('Password updated. Sign in with your new password.');
    } catch (err) {
      if (err.status === 400 && err.fieldErrors?.resetToken) {
        go('forgot');
        setErrors({ email: 'That reset link has expired. Ask for a new code.' });
      } else {
        fail(formErrors(err), 'PARTNER_RESET_PASSWORD', `API_${err?.status ?? 'ERROR'}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const title = {
    signin: 'Sign in to manage your property',
    signup: 'Create your partner account',
    forgot: 'Forgot your password?',
    reset: 'Set a new password',
  }[view];
  const sub = {
    signin: 'Welcome back! Please enter your details.',
    signup: 'List your property on TriponX in a few minutes.',
    forgot: 'Enter the email you signed up with. We’ll send a code to reset your password.',
    reset: `Choose a new password for ${form.email.trim().toLowerCase()}.`,
  }[view];

  return (
    <div className="partner-auth">
      <h2 className="lp-panel-title">{title}</h2>
      <p className="muted-sm lp-panel-sub">{sub}</p>
      {notice && <p className="lp-notice" role="status"><CheckCircle2 size={16} aria-hidden="true" />{notice}</p>}

      {view === 'signin' && (
        <form className="auth-form" onSubmit={signIn} noValidate>
          <Field label="Email address" required type="email" inputMode="email" placeholder="Enter your email address" autoComplete="username" maxLength={EMAIL_MAX}
            value={form.identifier} onChange={set('identifier')} error={errors.identifier} />
          <PasswordField label="Password" required placeholder="Enter your password" autoComplete="current-password"
            value={form.password} onChange={set('password')} error={errors.password} />
          <button type="button" className="auth-link lp-forgot" data-track-action="OPEN_FORGOT_PASSWORD" data-track-module="PARTNER_AUTH" onClick={() => { setForm((f) => ({ ...f, email: f.identifier.includes('@') ? f.identifier : f.email })); go('forgot'); }}>
            Forgot your password?
          </button>
          {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
          <button type="submit" className="btn btn-dark btn-block auth-cta" disabled={busy} aria-busy={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
          <p className="auth-switch">New to TriponX?<button type="button" className="auth-link" data-track-action="SWITCH_TO_SIGN_UP" data-track-module="PARTNER_AUTH" onClick={() => go('signup')}>Create an account</button></p>
        </form>
      )}

      {view === 'signup' && (
        <form className="auth-form" onSubmit={signUp} noValidate>
          <Field label="Your name" required placeholder="First and last name" autoComplete="name" maxLength={60}
            value={form.name} onChange={set('name')} error={errors.name} />
          <Field label="Email address" required type="email" inputMode="email" placeholder="Enter your email address" autoComplete="email" maxLength={EMAIL_MAX}
            value={form.email} onChange={set('email')} error={errors.email} hint="We will send a confirmation code to your email." />
          <PasswordField label="Password" required placeholder={`Enter at least ${PASSWORD_MIN} characters`} autoComplete="new-password"
            value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword}
            hint="Use letters, numbers, and special characters.">
            <PasswordChecklist password={form.newPassword} />
          </PasswordField>
          <PasswordField label="Confirm new password" required placeholder="Re-enter your password" autoComplete="new-password"
            value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
          {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
          <button type="submit" className="btn btn-dark btn-block auth-cta" disabled={busy} aria-busy={busy}>{busy ? 'Creating…' : 'Create account'}</button>
          <p className="auth-switch">Already have an account?<button type="button" className="auth-link" data-track-action="SWITCH_TO_SIGN_IN" data-track-module="PARTNER_AUTH" onClick={() => go('signin')}>Sign in</button></p>
        </form>
      )}

      {view === 'forgot' && (
        <form className="auth-form" onSubmit={forgot} noValidate>
          <Field label="Email address" required type="email" inputMode="email" placeholder="Enter your email address" autoComplete="email" maxLength={EMAIL_MAX}
            value={form.email} onChange={set('email')} error={errors.email} />
          {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
          <button type="submit" className="btn btn-dark btn-block auth-cta" disabled={busy} aria-busy={busy}>{busy ? 'Sending…' : 'Send code'}</button>
          <button type="button" className="auth-back auth-center" onClick={() => go('signin')}><ArrowLeft size={15} />Back to sign in</button>
        </form>
      )}

      {view === 'reset' && (
        <form className="auth-form" onSubmit={resetPassword} noValidate>
          <PasswordField label="New password" required placeholder={`Enter at least ${PASSWORD_MIN} characters`} autoComplete="new-password"
            value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword}
            hint="Use letters, numbers, and special characters.">
            <PasswordChecklist password={form.newPassword} />
          </PasswordField>
          <PasswordField label="Confirm new password" required placeholder="Re-enter your password" autoComplete="new-password"
            value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
          {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
          <button type="submit" className="btn btn-dark btn-block auth-cta" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Update password'}</button>
        </form>
      )}

      {otp && (
        <OtpDialog purpose={otp.purpose} destination={otp.destination} resendAfter={otp.resendAfter}
          onVerify={otp.onVerify} onResend={otp.onResend} onClose={closeOtp} />
      )}
    </div>
  );
}
