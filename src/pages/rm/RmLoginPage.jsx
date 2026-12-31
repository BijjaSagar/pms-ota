// Relationship Manager sign-in (/rm/login). Separate from the Super Admin sign-in: its own API (/rm/auth/*),
// session and cookie, so a Super Admin signed in in the same browser does not affect it. After the 6-digit
// code, an RM with a temporary password goes to /rm/first-sign-in; everyone else to the console (/rm).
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
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import { rmHome } from './rmHome.js';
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

export default function RmLoginPage() {
  const { admin, isAuthenticated, authReady, login, verifyLogin, resendLoginCode } = useRmAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(() => {
    const m = readIdleNotice('rm');
    return m ? { message: m } : null;
  });
  useEffect(() => {
    dismissIdleNotice('rm');
  }, []);

  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState(emptyOtp);
  const [otpKey, setOtpKey] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const [notice, setNotice] = useState('');
  const verifyingRef = useRef(false);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Relationship Manager Sign In · TriponX';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const fromPath = location.state?.from?.pathname;
  const redirectTo =
    fromPath && fromPath.startsWith('/rm') && fromPath !== '/rm/login' && !fromPath.startsWith('/rm/first-sign-in')
      ? `${fromPath}${location.state.from.search || ''}`
      : '/rm';
  // A temporary password goes to the first sign-in page first, whatever page the RM came from.
  const destinationFor = (profile) => (profile?.mustChangePassword ? rmHome(profile) : redirectTo);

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
        navigate(destinationFor(profile), { replace: true });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [challenge, verifyLogin, navigate, redirectTo, backToPassword],
  );

  if (authReady && isAuthenticated) {
    return <Navigate to={destinationFor(admin)} replace />;
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError({ message: 'Please enter both your e-mail and password.' });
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
        navigate(destinationFor(result?.admin), { replace: true });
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
        <section className="adm-login-aside" aria-label="TriponX Relationship Manager">
          <div className="adm-login-brand">
            <span className="adm-brand-mark" aria-hidden="true">
              <ShieldCheck size={22} />
            </span>
            <div>
              <strong>TriponX</strong>
              <span>Relationship Manager</span>
            </div>
          </div>

          <div className="adm-login-copy">
            <span className="adm-eyebrow-light">Partner success</span>
            <h1>Your partners, their properties and what needs a call</h1>
            <p>
              Sign in with the e-mail and temporary password your Super Admin gave you. The first time, you
              choose your own password.
            </p>
          </div>

          <ul className="adm-login-pillars">
            <li>
              <strong>Two-Step Sign-In</strong>
              <span>Password plus a one-time code sent to your e-mail, every time you sign in.</span>
            </li>
            <li>
              <strong>Your Own Password</strong>
              <span>The first time, you replace the temporary password with one only you know.</span>
            </li>
            <li>
              <strong>Only Your Partners</strong>
              <span>You see the partners assigned to you, never those of another manager.</span>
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
                  <h2>Sign in as Relationship Manager</h2>
                  <p>Use the e-mail and password from your Super Admin. First time? Use the temporary password.</p>
                </div>

                {errorLine(error) && (
                  <div className="adm-alert-banner is-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{errorLine(error)}</span>
                  </div>
                )}

                <form className="adm-login-form" onSubmit={handlePasswordSubmit} noValidate>
                  <label className="adm-field">
                    <span>E-mail <span className="req-mark" aria-hidden="true">*</span></span>
                    <input
                      type="email"
                      name="email"
                      autoComplete="username"
                      placeholder="rm@triponx.local"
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
