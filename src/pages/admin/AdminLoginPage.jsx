// Isolated Super Admin Sign-In Page (/admin/login).
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useAdminAuth } from '../../lib/context/AdminAuthContext.jsx';
import { fieldMessage } from '../../lib/api/client.js';
import '../../styles/admin-monitoring.css';

export default function AdminLoginPage() {
  const { isAuthenticated, authReady, login } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Super Admin Sign In · TriponX Monitoring';
    return () => {
      document.title = prev;
    };
  }, []);

  const redirectTo =
    location.state?.from?.pathname && location.state.from.pathname.startsWith('/admin/monitoring')
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : '/admin/monitoring/overview';

  if (authReady && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError({ message: 'Please enter both your admin email and password.' });
      return;
    }
    setSubmitting(true);
    try {
      await login({ email: trimmedEmail, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const emailErr = fieldMessage(error, 'email', 'Email');
  const passwordErr = fieldMessage(error, 'password', 'Password');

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
              <strong>Strict Auth Isolation</strong>
              <span>Dedicated JWT secret, httpOnly cookie, and independent session lifecycle.</span>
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
            <div className="adm-login-card-head">
              <span className="adm-pill adm-pill-accent">
                <Lock size={13} aria-hidden="true" /> Restricted Access
              </span>
              <h2>Sign in to Monitoring</h2>
              <p>Use your authorized Super Admin, Security Analyst, or Auditor credentials.</p>
            </div>

            {error?.message && (
              <div className="adm-alert-banner is-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error.message}</span>
              </div>
            )}

            <form className="adm-login-form" onSubmit={handleSubmit} noValidate>
              <label className="adm-field">
                <span>Admin Email</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="superadmin@triponx.local"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  required
                  className={`adm-input ${emailErr ? 'is-invalid' : ''}`}
                />
                {emailErr && <small className="adm-field-error">{emailErr}</small>}
              </label>

              <label className="adm-field">
                <span>Password</span>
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
              >
                {submitting ? 'Verifying credentials…' : 'Sign in to Console'}
              </button>
            </form>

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
