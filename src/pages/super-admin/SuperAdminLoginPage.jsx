// Isolated Super Admin Sign-In Page (/super-admin/login).
// Backed by real NestJS AdminAuthModule (/api/v1/admin/auth/*):
//   - Step 1: Email + password (scrypt) -> 2FA challenge (today's date DDMMYY in OTP_MODE=date)
//   - Step 2: 6-digit OTP verification -> 15-min in-memory JWT + httpOnly refresh cookie (tpx_admin_rt)
//   - Never writes tokens to localStorage or sessionStorage.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { MAX_SESSION_NOTICE_KEY, useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { fieldMessage } from '../../lib/api/client.js';
import { OtpInput, emptyOtp } from '../../components/auth/OtpInput.jsx';
import { OTP_LENGTH } from '../../lib/utils/otp.js';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { dismissIdleNotice, readIdleNotice } from '../../lib/auth/idleSignOut.js';
import '../../styles/admin-monitoring.css';
import '../admin/adminLogin.css';

const DEFAULT_RESEND_SECONDS = 60;
const EXPIRED_MESSAGE = 'Your sign-in code has expired. Please sign in again.';

function challengeEnded(err) {
  return err?.status === 400 && Boolean(err?.fieldErrors?.challengeId);
}

function endedMessage(err) {
  const msg = String(err?.message ?? '');
  return !msg || msg.startsWith('challengeId')
    ? EXPIRED_MESSAGE
    : toUserMessage(err, { fallback: EXPIRED_MESSAGE, context: 'auth' });
}

function errorLine(error) {
  if (!error) return '';
  if (error instanceof Error) {
    return toUserMessage(error, { fallback: 'Sign-in failed. Please try again.', context: 'auth' });
  }
  return typeof error.message === 'string' ? error.message : '';
}

export default function SuperAdminLoginPage() {
  const { isAuthenticated, authReady, login, verifyLogin, resendLoginCode } = useSuperAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(() => {
    const idleMsg = readIdleNotice('admin');
    if (idleMsg) return { message: idleMsg };
    try {
      if (window.sessionStorage?.getItem(MAX_SESSION_NOTICE_KEY) === '1') {
        return { message: 'Your 12-hour session limit was reached. Please sign in again.' };
      }
    } catch { /* ignore */ }
    return null;
  });
  useEffect(() => {
    dismissIdleNotice('admin');
    try {
      window.sessionStorage?.removeItem(MAX_SESSION_NOTICE_KEY);
    } catch { /* ignore */ }
  }, []);

  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState(emptyOtp);
  const [otpKey, setOtpKey] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const [notice, setNotice] = useState('');
  const verifyingRef = useRef(false);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Super Admin Sign In · TriponX';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const redirectTo =
    location.state?.from?.pathname &&
    location.state.from.pathname.startsWith('/super-admin') &&
    location.state.from.pathname !== '/super-admin/login'
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : '/super-admin/dashboard';

  const backToPassword = useCallback((err = null) => {
    setStep('password');
    setChallenge(null);
    setCode(emptyOtp());
    setNotice('');
    setResendIn(0);
    setError(err);
  }, []);

  const submitCode = useCallback(
    async (digits) => {
      if (!challenge || verifyingRef.current) return;
      if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(digits)) {
        setError({ message: `Enter the ${OTP_LENGTH}-digit code from the email.` });
        return;
      }
      verifyingRef.current = true;
      setSubmitting(true);
      setError(null);
      setNotice('');
      try {
        const profile = await verifyLogin({ challengeId: challenge.challengeId, code: digits });
        navigate(profile?.mustChangePassword ? '/super-admin/first-signin' : redirectTo, { replace: true });
      } catch (err) {
        if (challengeEnded(err)) {
          backToPassword({ message: endedMessage(err) });
        } else {
          setError(err);
          setCode(emptyOtp());
          setOtpKey((k) => k + 1);
        }
      } finally {
        verifyingRef.current = false;
        setSubmitting(false);
      }
    },
    [challenge, verifyLogin, navigate, redirectTo, backToPassword],
  );

  if (authReady && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError({ message: 'Please enter both your admin email and password.' });
      return;
    }
    setSubmitting(true);
    try {
      const result = await login({ email: trimmedEmail, password });
      if (result?.twoFactorRequired) {
        setChallenge(result);
        setCode(emptyOtp());
        setOtpKey((k) => k + 1);
        setResendIn(result.resendAfterSeconds ?? DEFAULT_RESEND_SECONDS);
        setPassword('');
        setShowPassword(false);
        setStep('code');
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCodeChange = (next) => {
    setCode(next);
    if (error) setError(null);
    if (next.every((d) => d !== '') && !next.every((d, i) => d === code[i])) {
      submitCode(next.join(''));
    }
  };

  const handleCodeSubmit = (e) => {
    e.preventDefault();
    submitCode(code.join(''));
  };

  const handleResend = async () => {
    if (!challenge || resendIn > 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    setNotice('');
    try {
      const sent = await resendLoginCode({ challengeId: challenge.challengeId });
      setChallenge((c) => ({ ...c, ...sent }));
      setResendIn(sent?.resendAfterSeconds ?? DEFAULT_RESEND_SECONDS);
      setCode(emptyOtp());
      setOtpKey((k) => k + 1);
      setNotice(sent?.message || 'We sent you a new code.');
    } catch (err) {
      if (challengeEnded(err)) {
        backToPassword({ message: endedMessage(err) });
      } else {
        if (err?.status === 429 && err.retryAfterSeconds) {
          setResendIn(Math.ceil(err.retryAfterSeconds));
        }
        setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const emailErr = fieldMessage(error, 'email', 'Email');
  const passwordErr = fieldMessage(error, 'password', 'Password');
  const codeFilled = code.every((d) => d !== '');

  return (
    <div className="adm-login-page">
      <div className="adm-login-shell">
        <section className="adm-login-aside" aria-label="TriponX Super Admin Console">
          <div className="adm-login-brand">
            <span className="adm-brand-mark" aria-hidden="true">
              <ShieldCheck size={22} />
            </span>
            <div>
              <strong>TriponX</strong>
              <span>Super Admin Console</span>
            </div>
          </div>

          <div className="adm-login-copy">
            <span className="adm-eyebrow-light">Isolated Operations Plane</span>
            <h1>Property Approvals, Partner Governance &amp; Platform Operations</h1>
            <p>
              Centralized Super Admin workspace to review partner property submissions, flag missing
              categories, manage change requests, and oversee bookings, payouts, and moderation.
            </p>
          </div>

          <ul className="adm-login-pillars">
            <li>
              <strong>Two-Step Sign-In</strong>
              <span>Password plus a one-time verification code sent to the admin email for every session.</span>
            </li>
            <li>
              <strong>Structured Property Reviews</strong>
              <span>Section-by-section checklist covering Basic Info, Location, Amenities, Rooms, Media, Policies &amp; Legal.</span>
            </li>
            <li>
              <strong>Strict Session Limits</strong>
              <span>Sessions end automatically after 15 minutes without activity and after 12 hours at the latest, with zero browser token storage.</span>
            </li>
          </ul>
        </section>

        <section className="adm-login-card-wrap">
          <div className="adm-login-card">
            <ol className="adm-login-steps" aria-label="Sign-in steps">
              <li
                className={step === 'password' ? 'is-current' : 'is-done'}
                aria-current={step === 'password' ? 'step' : undefined}
              >
                <span aria-hidden="true">{step === 'password' ? '1' : <CheckCircle2 size={13} />}</span>
                Password
              </li>
              <li
                className={step === 'code' ? 'is-current' : ''}
                aria-current={step === 'code' ? 'step' : undefined}
              >
                <span aria-hidden="true">2</span>
                Verification code
              </li>
            </ol>

            {step === 'password' ? (
              <>
                <div className="adm-login-card-head">
                  <span className="adm-pill adm-pill-accent">
                    <Lock size={13} aria-hidden="true" /> Restricted Access
                  </span>
                  <h2>Sign in to Super Admin</h2>
                  <p>Use your authorized Super Admin credentials to access Partner Approvals.</p>
                </div>

                {errorLine(error) && (
                  <div className="adm-alert-banner is-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{errorLine(error)}</span>
                  </div>
                )}

                <form className="adm-login-form" onSubmit={handlePasswordSubmit} noValidate>
                  <label className="adm-field">
                    <span>Admin Email <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="email"
                      name="email"
                      autoComplete="username"
                      placeholder="superadmin@triponx.local"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={submitting}
                      required
                      aria-invalid={Boolean(emailErr) || undefined}
                      className={`adm-input ${emailErr ? 'is-invalid' : ''}`}
                    />
                    {emailErr && <small className="adm-field-error">{emailErr}</small>}
                  </label>

                  <label className="adm-field">
                    <span>Password <span className="req-mark" aria-hidden="true">*</span></span>
                    <div className={`adm-password-wrap ${passwordErr ? 'is-invalid' : ''}`}>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={submitting}
                        required
                        aria-invalid={Boolean(passwordErr) || undefined}
                      />
                      <button
                        type="button"
                        className="adm-password-toggle"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {passwordErr && <small className="adm-field-error">{passwordErr}</small>}
                  </label>

                  <button
                    type="submit"
                    className="adm-btn adm-btn-primary adm-btn-lg"
                    disabled={submitting}
                    aria-busy={submitting || undefined}
                  >
                    {submitting ? 'Verifying credentials…' : 'Continue'}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="adm-login-card-head">
                  <span className="adm-pill adm-pill-accent">
                    <MailCheck size={13} aria-hidden="true" /> Two-step verification
                  </span>
                  <h2>Check your email</h2>
                  <p id="sa-otp-help">
                    Enter the {OTP_LENGTH}-digit code we sent to{' '}
                    <strong className="adm-otp-dest">{challenge?.destination}</strong>. It expires in{' '}
                    {Math.max(1, Math.round((challenge?.expiresInSeconds ?? 600) / 60))} minutes.
                  </p>
                </div>

                {errorLine(error) && (
                  <div className="adm-alert-banner is-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{errorLine(error)}</span>
                  </div>
                )}
                {notice && !error && (
                  <div className="adm-alert-banner adm-otp-notice" role="status">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{notice}</span>
                  </div>
                )}

                <form
                  className="adm-login-form"
                  onSubmit={handleCodeSubmit}
                  noValidate
                  aria-describedby="sa-otp-help"
                >
                  <div className="adm-field">
                    <span id="sa-otp-label">Verification code <span className="req-mark" aria-hidden="true">*</span></span>
                    <div className="adm-otp">
                      <OtpInput
                        key={otpKey}
                        value={code}
                        onChange={handleCodeChange}
                        invalid={Boolean(error)}
                        label={`${OTP_LENGTH}-digit verification code`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="adm-btn adm-btn-primary adm-btn-lg"
                    disabled={submitting || !codeFilled}
                    aria-busy={submitting || undefined}
                  >
                    {submitting ? 'Checking code…' : 'Verify & sign in'}
                  </button>

                  <div className="adm-otp-actions">
                    {resendIn > 0 ? (
                      <span className="adm-muted-xs" aria-live="polite">
                        Resend code in {resendIn}s
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="adm-link-btn adm-otp-link"
                        onClick={handleResend}
                        disabled={submitting}
                      >
                        Resend code
                      </button>
                    )}
                    <button
                      type="button"
                      className="adm-link-btn adm-otp-link is-muted"
                      onClick={() => backToPassword(null)}
                      disabled={submitting}
                    >
                      Use a different account
                    </button>
                  </div>
                </form>
              </>
            )}

            <div className="adm-login-foot">
              <Link to="/" className="adm-back-link">
                <ArrowLeft size={14} aria-hidden="true" /> Back to TriponX
              </Link>
              <span className="adm-muted-xs">All sign-in attempts are audited.</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
