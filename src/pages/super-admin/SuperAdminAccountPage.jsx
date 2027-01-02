// PL03 — Own Account: profile (read-only), signed-in devices (end one or all others),
// and message notification switches (bell / e-mail / none) for each message kind.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Clock,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  MapPin,
  ShieldCheck,
  Smartphone,
  UserRound,
} from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import {
  getConsoleAccount,
  revokeConsoleSession,
  revokeOtherConsoleSessions,
  updateConsoleNotificationPreferences,
} from '../../lib/api/superAdminConsole.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { SA_ROLE_LABELS, initials, isAbort } from './superAdminCommon.jsx';

function fmtDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

const MESSAGE_CATEGORIES = [
  {
    key: 'propertyApprovals',
    label: 'Partner property approvals',
    desc: 'New partner submissions and resubmissions waiting in the review queue.',
  },
  {
    key: 'changeRequests',
    label: 'Property change requests',
    desc: 'Live property edits and high-risk bank/tax changes submitted by partners.',
  },
  {
    key: 'secondApprovals',
    label: 'Second-person approvals',
    desc: 'Sensitive platform decisions that require a second Super Admin to approve.',
  },
  {
    key: 'bookingRefunds',
    label: 'Booking refunds & disputes',
    desc: 'Refund requests and escalations opened on customer bookings.',
  },
  {
    key: 'securityAlerts',
    label: 'Security & suspicious alerts',
    desc: 'Unusual sign-ins, rate-limit spikes, and flagged security activity.',
  },
];

const CHANNELS = [
  { id: 'bell', label: 'Bell', Icon: Bell },
  { id: 'email', label: 'E-mail', Icon: Mail },
  { id: 'none', label: 'None', Icon: BellOff },
];

function relativeTime(iso) {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function SuperAdminAccountPage() {
  const navigate = useNavigate();
  const { logout } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busySessionId, setBusySessionId] = useState('');
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [savingKey, setSavingKey] = useState('');

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const res = await getConsoleAccount(signal ? { signal } : undefined);
      setData(res);
    } catch (err) {
      if (!isAbort(err)) setError(err?.message || 'Could not load your account details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const handleEndSession = async (device) => {
    if (device.isCurrent) {
      await logout();
      navigate('/super-admin/login', { replace: true });
      return;
    }
    setBusySessionId(device.id);
    try {
      await revokeConsoleSession(device.id);
      setData((prev) => (prev ? { ...prev, devices: prev.devices.filter((d) => d.id !== device.id) } : prev));
      setToast(`Signed out ${device.deviceName}.`);
    } catch (err) {
      setToast(err?.message || 'Could not end that session.', 'error');
    } finally {
      setBusySessionId('');
    }
  };

  const handleEndAllOthers = async () => {
    setRevokingOthers(true);
    try {
      const res = await revokeOtherConsoleSessions();
      setData((prev) => (prev ? { ...prev, devices: prev.devices.filter((d) => d.isCurrent) } : prev));
      setToast(
        res?.revokedCount > 0
          ? `Ended ${res.revokedCount} other signed-in ${res.revokedCount === 1 ? 'device' : 'devices'}.`
          : 'No other devices were signed in.',
      );
    } catch (err) {
      setToast(err?.message || 'Could not end other sessions.', 'error');
    } finally {
      setRevokingOthers(false);
    }
  };

  const handleChannelChange = async (categoryKey, channel) => {
    const prevPrefs = data?.notificationPreferences ?? {};
    if (prevPrefs[categoryKey] === channel) return;
    setSavingKey(categoryKey);
    setData((prev) => (prev ? {
      ...prev,
      notificationPreferences: { ...prev.notificationPreferences, [categoryKey]: channel },
    } : prev));
    try {
      const res = await updateConsoleNotificationPreferences({ [categoryKey]: channel });
      setData((prev) => (prev ? { ...prev, notificationPreferences: res.notificationPreferences } : prev));
      setToast('Notification preference updated.');
    } catch (err) {
      setData((prev) => (prev ? { ...prev, notificationPreferences: prevPrefs } : prev));
      setToast(err?.message || 'Could not save notification preference.', 'error');
    } finally {
      setSavingKey('');
    }
  };

  const profile = data?.profile;
  const devices = data?.devices ?? [];
  const otherDevicesCount = devices.filter((d) => !d.isCurrent).length;
  const prefs = data?.notificationPreferences ?? {};

  return (
    <SuperAdminShell
      active="own-account"
      crumbs={[
        { label: 'Super Admin', onClick: () => navigate('/super-admin/dashboard') },
        { label: 'Own Account' },
      ]}
      onRefresh={() => load()}
      helpText="View your read-only platform identity, manage signed-in devices, and choose how you receive console messages (Bell, E-mail, or None)."
      toast={toast}
      onToast={setToast}
    >
      <div className="sa-page-head">
        <div>
          <h1>Own Account</h1>
          <p>Your platform profile, active signed-in devices, and console message preferences.</p>
        </div>
        <div className="sa-head-actions">
          <button
            type="button"
            className="sa-outline-btn"
            onClick={() => navigate('/super-admin/first-signin')}
          >
            <KeyRound size={15} aria-hidden="true" /> Password &amp; second factor
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="sa-card sa-empty-state">Loading your account…</div>
      ) : error && !data ? (
        <div className="sa-card sa-empty-state">
          <p>{error}</p>
          <button type="button" className="sa-primary-btn" onClick={() => load()}>Try again</button>
        </div>
      ) : (
        <div className="sa-account-grid">
          {/* 1. Profile (Shown only) */}
          <section className="sa-card sa-account-section">
            <div className="sa-section-head">
              <div>
                <h2><UserRound size={16} aria-hidden="true" /> Profile &amp; role</h2>
                <p>Shown only. Name, e-mail, and role can only be changed by a Super Admin.</p>
              </div>
              <span className="sa-pill sa-pill-green">
                {SA_ROLE_LABELS[profile?.role] ?? profile?.role ?? 'Super Admin'}
              </span>
            </div>

            <div className="sa-account-profile-row">
              <span className="sa-reviewer-avatar sa-avatar-lg" aria-hidden="true">
                {initials(profile?.fullName || profile?.email || 'SA')}
              </span>
              <div className="sa-account-fields">
                <div>
                  <span className="sa-field-label">Full name</span>
                  <strong>{profile?.fullName || '—'}</strong>
                </div>
                <div>
                  <span className="sa-field-label">E-mail</span>
                  <strong>{profile?.email || '—'}</strong>
                </div>
                <div>
                  <span className="sa-field-label">Role</span>
                  <strong>{SA_ROLE_LABELS[profile?.role] ?? profile?.role ?? '—'}</strong>
                </div>
                <div>
                  <span className="sa-field-label">Second factor</span>
                  <strong>
                    <ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    {profile?.twoFactorMethod === 'PASSKEY'
                      ? 'Passkey'
                      : profile?.twoFactorMethod === 'AUTHENTICATOR_APP'
                        ? 'Authenticator app'
                        : 'Email OTP (default)'}
                  </strong>
                </div>
                <div>
                  <span className="sa-field-label">Session policy</span>
                  <strong>
                    <Clock size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    Ends after {data?.sessionPolicy?.idleTimeoutMinutes ?? 15}m idle · {data?.sessionPolicy?.maxLifetimeHours ?? 12}h max
                  </strong>
                </div>
                <div>
                  <span className="sa-field-label">Last sign-in</span>
                  <strong>{profile?.lastLoginAt ? fmtDateTime(profile.lastLoginAt) : '—'}</strong>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Devices signed in */}
          <section className="sa-card sa-account-section">
            <div className="sa-section-head">
              <div>
                <h2><Laptop size={16} aria-hidden="true" /> Devices signed in ({devices.length})</h2>
                <p>Review every active console session for your account and end any device immediately.</p>
              </div>
              {otherDevicesCount > 0 && (
                <button
                  type="button"
                  className="sa-danger-btn"
                  disabled={revokingOthers}
                  onClick={handleEndAllOthers}
                >
                  <LogOut size={14} aria-hidden="true" />
                  {revokingOthers ? 'Ending…' : `End all other (${otherDevicesCount})`}
                </button>
              )}
            </div>

            {devices.length === 0 ? (
              <div className="sa-empty-state">No active sessions found.</div>
            ) : (
              <div className="sa-device-list">
                {devices.map((device) => {
                  const isMobile = device.deviceType === 'MOBILE' || device.deviceType === 'TABLET';
                  const DeviceIcon = isMobile ? Smartphone : Laptop;
                  return (
                    <div key={device.id} className={`sa-device-row ${device.isCurrent ? 'is-current' : ''}`}>
                      <div className="sa-device-icon" aria-hidden="true">
                        <DeviceIcon size={18} />
                      </div>
                      <div className="sa-device-info">
                        <div className="sa-device-title">
                          <strong>{device.deviceName}</strong>
                          {device.isCurrent && <span className="sa-pill sa-pill-green">This device</span>}
                        </div>
                        <div className="sa-device-meta">
                          <span><MapPin size={12} aria-hidden="true" /> {device.location}</span>
                          <span><Clock size={12} aria-hidden="true" /> Last active {relativeTime(device.lastUsedAt)} ({fmtDateTime(device.lastUsedAt)})</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={device.isCurrent ? 'sa-outline-btn' : 'sa-danger-btn'}
                        disabled={busySessionId === device.id}
                        onClick={() => handleEndSession(device)}
                      >
                        {busySessionId === device.id
                          ? 'Ending…'
                          : device.isCurrent
                            ? 'Sign out'
                            : 'End session'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Messages (Notification switches) */}
          <section className="sa-card sa-account-section">
            <div className="sa-section-head">
              <div>
                <h2><Bell size={16} aria-hidden="true" /> Messages</h2>
                <p>Choose how you want to receive each kind of console alert: Bell, E-mail, or None.</p>
              </div>
            </div>

            <div className="sa-pref-list">
              {MESSAGE_CATEGORIES.map((cat) => {
                const currentVal = prefs[cat.key] || 'bell';
                return (
                  <div key={cat.key} className="sa-pref-row">
                    <div className="sa-pref-copy">
                      <strong>{cat.label}</strong>
                      <small>{cat.desc}</small>
                    </div>
                    <div className="sa-seg-control" role="radiogroup" aria-label={cat.label}>
                      {CHANNELS.map(({ id, label, Icon }) => {
                        const selected = currentVal === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={savingKey === cat.key}
                            className={`sa-seg-btn ${selected ? 'is-active' : ''}`}
                            onClick={() => handleChannelChange(cat.key, id)}
                          >
                            <Icon size={13} aria-hidden="true" /> {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </SuperAdminShell>
  );
}
