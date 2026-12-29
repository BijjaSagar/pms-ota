// Isolated Super Admin Sign-In Page (/admin/login).
// Two steps: email + password, then the 6-digit code emailed to the admin (2FA).
// The session (access token + refresh cookie) is only issued after the code is verified.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, MailCheck, ShieldCheck } from 'lucide-react';
import { useAdminAuth } from '../../lib/context/AdminAuthContext.jsx';
import { fieldMessage } from '../../lib/api/client.js';
import { OtpInput, emptyOtp } from '../../components/auth/OtpInput.jsx';
import { OTP_LENGTH } from '../../lib/utils/otp.js';
import '../../styles/admin-monitoring.css';
import './adminLogin.css';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { dismissIdleNotice, readIdleNotice } from '../../lib/auth/idleSignOut.js';

const DEFAULT_RESEND_SECONDS = 60;

const EXPIRED_MESSAGE = 'Your sign-in code has expired. Please sign in again.';

/** Errors that mean the challenge is gone (expired, used or cancelled): back to the password step. */
function challengeEnded(err) {
  return err?.status === 400 && Boolean(err?.fieldErrors?.challengeId);
}

/** A readable sentence for an ended challenge (the API prefixes field names). */
function endedMessage(err) {
  const msg = String(err?.message ?? '');
  return !msg || msg.startsWith('challengeId') ? EXPIRED_MESSAGE : toUserMessage(err, { fallback: EXPIRED_MESSAGE, context: 'auth' });
}

/** Thrown API / JS errors go through toUserMessage; plain { message } objects are this page's own text. */
function errorLine(error) {
  if (!error) return '';
  if (error instanceof Error) return toUserMessage(error, { fallback: 'Sign-in failed. Please try again.', context: 'auth' });
  return typeof error.message === 'string' ? error.message : '';
}

export default function AdminLoginPage() {
  const { isAuthenticated, authReady, login, verifyLogin, resendLoginCode } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Signed out after inactivity: say so on the sign-in form.
  const [error, setError] = useState(() => { const m = readIdleNotice('admin'); return m ? { message: m } : null; });
  useEffect(() => { dismissIdleNotice('admin'); }, []);

  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState(emptyOtp);
  const [otpKey, setOtpKey] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const [notice, setNotice] = useState('');
  const verifyingRef = useRef(false);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Super Admin Sign In · TriponX Monitoring';
    return () => {
      document.title = prev;
    };
  }, []);

  // Resend countdown.
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const redirectTo =
    location.state?.from?.pathname && location.state.from.pathname.startsWith('/admin/monitoring')
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : '/admin/monitoring/overview';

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
        await verifyLogin({ challengeId: challenge.challengeId, code: digits });
        navigate(redirectTo, { replace: true });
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
    // Auto-submit once all digits are in (typed or pasted).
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
        if (err?.status === 429 && err.retryAfterSeconds) setResendIn(Math.ceil(err.retryAfterSeconds));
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
        <section className="adm-login-aside" aria-label="TriponX Security Console">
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
            <span className="adm-eyebrow-light">Isolated Security Plane</span>
            <h1>Activity Telemetry, Session Governance &amp; Audit Intelligence</h1>
            <p>
              Real-time monitoring across Traveller, Partner Hub, and Back-Office activity streams with
              append-only audit trails, active session revocation, and suspicious behavior alerts.
            </p>
          </div>

          <ul className="adm-login-pillars">
            <li>
              <strong>Two-Step Sign-In</strong>
              <span>Password plus a one-time code sent to the admin email for every new session.</span>
            </li>
            <li>
              <strong>Append-Only Audit Trails</strong>
              <span>Database-protected activity and security logs with sanitized metadata.</span>
            </li>
            <li>
              <strong>Zero-Trust Visibility</strong>
              <span>Active vs. idle duration tracking, IP/device telemetry, and instant session kill.</span>
            </li>
          </ul>
        </section>

        <section className="adm-login-card-wrap">
          <div className="adm-login-card">
            <ol className="adm-login-steps" aria-label="Sign-in steps">
              <li className={step === 'password' ? 'is-current' : 'is-done'} aria-current={step === 'password' ? 'step' : undefined}>
                <span aria-hidden="true">{step === 'password' ? '1' : <CheckCircle2 size={13} />}</span>
                Password
              </li>
              <li className={step === 'code' ? 'is-current' : ''} aria-current={step === 'code' ? 'step' : undefined}>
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
                  <h2>Sign in to Monitoring</h2>
                  <p>Use your authorized Super Admin, Security Analyst, or Auditor credentials.</p>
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
                  <p id="adm-otp-help">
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

                <form className="adm-login-form" onSubmit={handleCodeSubmit} noValidate aria-describedby="adm-otp-help">
                  <div className="adm-field">
                    <span id="adm-otp-label">Verification code <span className="req-mark" aria-hidden="true">*</span></span>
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
                      <button type="button" className="adm-link-btn adm-otp-link" onClick={handleResend} disabled={submitting}>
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
