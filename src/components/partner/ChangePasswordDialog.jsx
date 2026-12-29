// Partner Hub: change password while signed in (account menu -> Change password).
// Needs the current password. On success the server signs the partner out on
// every device, this one included, so the dialog ends by sending them to sign in.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2 } from 'lucide-react';
import { Modal } from '../Layout.jsx';
import { PasswordChecklist, PasswordField } from './PartnerAuthCard.jsx';
import { useAuth } from '../../lib/context/useAuth.js';
import { PASSWORD_MAX, PASSWORD_MIN, isStrongPassword } from '../../lib/utils/password.js';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import '../../styles/auth.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const FORM = 'PARTNER_CHANGE_PASSWORD';
const API_FIELDS = { currentPassword: 'current', password: 'next', confirmPassword: 'confirm' };
const LABELS = { current: 'Current password', next: 'New password', confirm: 'Confirm password' };

function validate({ current, next, confirm }) {
  const errors = {};
  if (!current) errors.current = 'Enter your current password.';
  if (!next) errors.next = 'Enter a new password.';
  else if (!isStrongPassword(next)) {
    errors.next = `Use ${PASSWORD_MIN}-${PASSWORD_MAX} characters with a letter, a number and a special character, and no spaces.`;
  } else if (next === current) errors.next = 'Choose a password different from your current one.';
  if (!confirm) errors.confirm = 'Re-enter the new password.';
  else if (next && confirm !== next) errors.confirm = 'The passwords do not match.';
  return errors;
}

function fromApi(error) {
  const out = {};
  for (const [apiField, msg] of Object.entries(error?.fieldErrors ?? {})) {
    const field = API_FIELDS[apiField];
    if (field) out[field] = /^[A-Z]/.test(msg) ? msg : `${LABELS[field]} ${msg}.`;
  }
  if (!Object.keys(out).length) {
    out.form = error?.status === 429
      ? 'Too many attempts. Please wait a minute and try again.'
      : toUserMessage(error, { fallback: 'Something went wrong. Please try again.', context: 'auth' });
  }
  return out;
}

// Rendered into <body>: the account menu lives in the top bar, whose
// backdrop-filter would otherwise trap this fixed-position modal inside the bar.
export function ChangePasswordDialog(props) {
  return createPortal(<ChangePasswordModal {...props} />, document.body);
}

function ChangePasswordModal({ onClose, onSignedOut }) {
  const { partner } = useAuth();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: undefined, form: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    if (Object.keys(found).length) {
      setErrors(found);
      trackFormSubmit({ formName: FORM, moduleName: 'PARTNER_AUTH', success: false, errorCount: Object.keys(found).length, reason: 'VALIDATION' });
      return;
    }
    setBusy(true);
    try {
      await partner.changePassword(form.current, form.next, form.confirm);
      trackFormSubmit({ formName: FORM, moduleName: 'PARTNER_AUTH', success: true });
      setForm({ current: '', next: '', confirm: '' });
      setDone(true);
    } catch (error) {
      const found = fromApi(error);
      setErrors(found);
      trackFormSubmit({ formName: FORM, moduleName: 'PARTNER_AUTH', success: false, errorCount: Object.keys(found).length, reason: `API_${error?.status ?? 'ERROR'}` });
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Modal title="Password changed" onClose={onSignedOut}>
        <div className="cpw-done">
          <CheckCircle2 size={40} aria-hidden="true" className="cpw-done-icon" />
          <p>Your password has been changed and you have been signed out on every device, including this one.</p>
          <button type="button" className="btn btn-primary btn-block" onClick={onSignedOut} data-track-action="CHANGE_PASSWORD_SIGN_IN_AGAIN" data-track-module="PARTNER_AUTH">
            Sign in again
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Change password" onClose={busy ? () => {} : onClose}>
      <form className="cpw-form" onSubmit={submit} noValidate>
        <p className="muted-sm">For your security you will be signed out on all devices after the change.</p>
        <PasswordField label="Current password" required autoComplete="current-password" placeholder="Enter your current password"
          value={form.current} onChange={set('current')} error={errors.current} />
        <PasswordField label="New password" required autoComplete="new-password" placeholder={`At least ${PASSWORD_MIN} characters`}
          value={form.next} onChange={set('next')} error={errors.next}>
          <PasswordChecklist password={form.next} />
        </PasswordField>
        <PasswordField label="Confirm new password" required autoComplete="new-password" placeholder="Re-enter the new password"
          value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
        <div className="cpw-actions">
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy} data-track-action="CHANGE_PASSWORD_SUBMIT" data-track-module="PARTNER_AUTH">
            {busy ? 'Changing…' : 'Change password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
