// My profile form — fields from pms-ota (MyProfileSection.tsx); TriponX two-column card layout.
// Saves to PATCH /me/profile. Email and mobile change only after a step-up code to the current contact
// (POST /me/contact/step-up/*) and then a code to the new one (POST /me/contact/otp/*).
import { BadgeCheck, Camera, Check, Mail, Pencil, Phone, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { genderOptions, maritalStatusOptions, nationalityOptions } from '../../lib/data/profile.js';
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '../../lib/api/profile.js';
import { useAuth } from '../../lib/context/useAuth.js';
import { isStepUpRequired } from '../../lib/context/AuthProvider.jsx';
import {
  EMAIL_MAX, MOBILE_INPUT_PROPS, NAME_ERROR, OTP_RE, isPastOrToday, isValidEmail, isValidPersonName, mobileFieldError, sanitizeMobileInput,
} from '../../lib/utils/validation.js';
import { revealFirstError } from '../../lib/utils/revealError.js';
import { OTP_LENGTH } from '../../lib/utils/otp.js';
import { OtpInput, emptyOtp } from '../auth/OtpInput.jsx';
import { SelectField, TextField } from '../Layout.jsx';
import { PortalModal as Modal } from './PortalModal.jsx';
import { SectionCard } from './SectionCard.jsx';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import { toUserMessage } from '../../lib/api/userMessage.js';

const opts = (list) => [['', 'Select'], ...list.map((o) => [o, o])];
const initials = (f, l) => `${(f || '').charAt(0)}${(l || '').charAt(0)}`.toUpperCase() || 'TX';
const LABELS = {
  firstName: 'First name', middleName: 'Middle name', lastName: 'Last name', gender: 'Gender', dob: 'Date of birth',
  nationality: 'Nationality', maritalStatus: 'Marital status', cityOfResidence: 'City of residence', state: 'State',
};
const fieldText = (field, msg) => (/^[A-Z]/.test(msg) ? msg : `${LABELS[field] ?? 'This field'} ${msg}.`.replace(/\.\.$/, '.'));

// ---------- change email / add or change mobile (a code confirms it) ----------
// Step 1 ("confirm it's you"): a code goes to the account's CURRENT verified email / mobile (step-up).
// Step 2: the new address, then a code sent to it. The server allows step 2 for 10 minutes after step 1, in
// this session only; if it answers 403 step_up_required (expired, or another device), we start again at step 1.
let stepUpValidUntil = 0; // ms timestamp, module level: survives closing and reopening the dialog
const stepUpActive = () => Date.now() < stepUpValidUntil;

function ContactDialog({ kind, current, onSaved, onClose }) {
  const { traveller } = useAuth();
  const isEmail = kind === 'email';
  const [value, setValue] = useState('');
  // 'confirm' -> 'confirm-code' -> 'enter' -> 'code'
  const [step, setStep] = useState(() => (stepUpActive() ? 'enter' : 'confirm'));
  const [code, setCode] = useState(emptyOtp);
  const [codeKey, setCodeKey] = useState(0);
  const [sentTo, setSentTo] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const contact = isEmail ? { email: value.trim().toLowerCase() } : { mobile: value };

  // Ticks only while a resend countdown is running.
  useEffect(() => {
    if (resendAt <= now) return undefined;
    const t = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(t);
  }, [resendAt, now]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  const restartStepUp = (message) => {
    stepUpValidUntil = 0;
    setStep('confirm');
    setCode(emptyOtp()); setCodeKey((k) => k + 1);
    setError('');
    setNotice(message);
  };
  const failed = (err, fallback) => {
    if (isStepUpRequired(err)) { restartStepUp('For your security, confirm it’s you again before changing your contact details.'); return; }
    setError(toUserMessage(err, { fallback }));
  };

  // ----- step 1: confirm it's you -----
  const sendStepUp = async (e) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await traveller.requestContactStepUp();
      setSentTo(res?.destination || 'your current email or mobile');
      const wait = Number(res?.resendAfterSeconds) || 30;
      setResendAt(Date.now() + wait * 1000); setNow(Date.now());
      setCode(emptyOtp()); setCodeKey((k) => k + 1);
      setStep('confirm-code');
    } catch (err) {
      setError(toUserMessage(err, { fallback: 'We could not send the code. Please try again.', context: 'auth' }));
    } finally {
      setBusy(false);
    }
  };
  const verifyStepUp = async (e) => {
    e.preventDefault();
    if (busy) return;
    const otp = code.join('');
    if (!OTP_RE.test(otp)) { setError(`Enter the ${OTP_LENGTH}-digit code.`); return; }
    setBusy(true);
    try {
      const res = await traveller.verifyContactStepUp(otp);
      // A little early, so we never send a request the server is about to refuse.
      stepUpValidUntil = Date.now() + Math.max(0, (Number(res?.stepUpExpiresInSeconds) || 600) - 15) * 1000;
      setError(''); setStep('enter');
    } catch (err) {
      setError(err?.fieldErrors?.otp || err?.status === 400 || err?.status === 401
        ? 'That code is wrong or has expired. Check it or ask for a new one.'
        : toUserMessage(err, { fallback: 'We could not check the code. Please try again.', context: 'auth' }));
    } finally {
      setBusy(false);
    }
  };

  // ----- step 2: the new address -----
  const valueError = isEmail
    ? (!contact.email ? 'Enter your new email address.' : isValidEmail(contact.email) ? '' : 'Enter a valid email address.')
    : mobileFieldError(contact.mobile);
  const sameAsCurrent = Boolean(current) && (isEmail ? contact.email === String(current).toLowerCase() : contact.mobile === current);

  const send = async (e) => {
    e?.preventDefault();
    if (busy) return;
    if (valueError) { setError(valueError); return; }
    if (sameAsCurrent) { setError(`That is already your ${isEmail ? 'email address' : 'mobile number'}.`); return; }
    if (!stepUpActive()) { restartStepUp('Your confirmation has expired. Confirm it’s you again to continue.'); return; }
    setBusy(true);
    try {
      const res = await traveller.requestContactOtp(contact);
      setSentTo(res?.destination || (isEmail ? contact.email : `+91 ${contact.mobile}`));
      setCode(emptyOtp()); setCodeKey((k) => k + 1); setError(''); setStep('code');
    } catch (err) {
      const f = err.fieldErrors?.email ?? err.fieldErrors?.mobile;
      if (f) setError(!/^[A-Z]/.test(f) ? `${isEmail ? 'Email' : 'Mobile number'} ${f}.` : f);
      else failed(err, 'We could not send the code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    if (busy) return;
    const otp = code.join('');
    if (!OTP_RE.test(otp)) { setError(`Enter the ${OTP_LENGTH}-digit code.`); return; }
    setBusy(true);
    try {
      const profile = await traveller.verifyContactOtp(contact, otp);
      onSaved(profile);
      onClose();
    } catch (err) {
      if (err.fieldErrors?.otp) setError('That code is wrong or has expired. Check it or ask for a new one.');
      else failed(err, 'We could not check the code. Please try again.');
      setBusy(false);
    }
  };

  const title = isEmail ? 'Change email address' : current ? 'Change mobile number' : 'Add mobile number';
  const otpComplete = OTP_RE.test(code.join(''));
  return (
    <Modal title={title} onClose={onClose}>
      {step === 'confirm' ? (
        <form className="auth-form" onSubmit={sendStepUp} noValidate>
          {notice && <p className="modal-text" role="status">{notice}</p>}
          <p className="modal-text">First, confirm it’s you. We’ll send a {OTP_LENGTH}-digit code to the email address or mobile number already verified on your account.</p>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-dark" disabled={busy} aria-busy={busy}>{busy ? 'Sending…' : 'Send code'}</button>
          </div>
        </form>
      ) : step === 'confirm-code' ? (
        <form className="auth-form" onSubmit={verifyStepUp} noValidate>
          <p className="modal-text">We sent a code to your current <strong>{sentTo}</strong> to confirm it’s you. Enter it below.</p>
          <OtpInput key={codeKey} value={code} onChange={(next) => { setCode(next); setError(''); }} invalid={Boolean(error)} />
          {error && <p className="field-error auth-center" role="alert">{error}</p>}
          <p className="muted-xs auth-center">
            {resendIn > 0 ? `You can ask for a new code in ${resendIn}s.` : (
              <button type="button" className="auth-link" onClick={sendStepUp} disabled={busy}>Send a new code</button>
            )}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-dark" disabled={busy || !otpComplete} aria-busy={busy}>{busy ? 'Checking…' : 'Continue'}</button>
          </div>
        </form>
      ) : step === 'enter' ? (
        <form className="auth-form" onSubmit={send} noValidate>
          <p className="modal-text">We’ll send a one-time code to confirm it.{current ? ` Your current ${isEmail ? 'email' : 'number'} stays until then.` : ''}</p>
          {isEmail ? (
            <TextField label="New email address" required type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" maxLength={EMAIL_MAX}
              value={value} onChange={(e) => { setValue(e.target.value.trim()); setError(''); }} error={error} autoFocus />
          ) : (
            <TextField label="Mobile number (+91)" required {...MOBILE_INPUT_PROPS} placeholder="9876543210"
              value={value} onChange={(e) => { setValue(sanitizeMobileInput(e.target.value)); setError(''); }}
              error={error || (value.length === 10 ? mobileFieldError(value) : '')} autoFocus />
          )}
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-dark" disabled={busy || Boolean(valueError)} aria-busy={busy}>{busy ? 'Sending…' : 'Send code'}</button>
          </div>
        </form>
      ) : (
        <form className="auth-form" onSubmit={verify} noValidate>
          <p className="modal-text">Enter the {OTP_LENGTH}-digit code sent to <strong>{sentTo}</strong>.</p>
          <OtpInput key={codeKey} value={code} onChange={(next) => { setCode(next); setError(''); }} invalid={Boolean(error)} />
          {error && <p className="field-error auth-center" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={() => { setStep('enter'); setError(''); }}>Back</button>
            <button type="submit" className="btn btn-dark" disabled={busy || !otpComplete} aria-busy={busy}>{busy ? 'Checking…' : 'Confirm'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function MyProfileSection({ profile, photoSrc, displayName, onChange, onSave, onPhotoChange, onContactSaved }) {
  const photoInputRef = useRef(null);
  const formRef = useRef(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [contact, setContact] = useState(null); // 'email' | 'mobile'
  const closeContact = useCallback(() => setContact(null), []);

  const change = (key) => (e) => {
    onChange(key, e.target.value);
    setSaved(false);
    if (errors[key]) setErrors((c) => ({ ...c, [key]: undefined }));
  };

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) { setPhotoError('Choose a JPG, PNG or WebP image.'); return; }
    if (file.size > PHOTO_MAX_BYTES) { setPhotoError('That photo is larger than 5 MB. Choose a smaller one.'); return; }
    setPhotoError('');
    setPhotoBusy(true);
    try {
      await onPhotoChange(file);
    } catch (err) {
      setPhotoError(toUserMessage(err, { fallback: 'Could not upload the photo. Please try again.' }));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const next = {};
    if (!profile.firstName.trim()) next.firstName = 'Enter your first name.';
    else if (!isValidPersonName(profile.firstName)) next.firstName = NAME_ERROR;
    if (profile.middleName?.trim() && !isValidPersonName(profile.middleName)) next.middleName = NAME_ERROR;
    if (!profile.lastName.trim()) next.lastName = 'Enter your last name.';
    else if (!isValidPersonName(profile.lastName)) next.lastName = NAME_ERROR;
    if (profile.dob && !isPastOrToday(profile.dob)) next.dob = 'Date of birth can’t be in the future.';
    ['cityOfResidence', 'state'].forEach((key) => {
      const v = String(profile[key] ?? '').trim();
      if (v && !/^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,79}$/u.test(v)) next[key] = 'Use letters, spaces, . \' or - only.';
    });
    setErrors(next);
    setFormError('');
    // Profile telemetry: form name + error COUNT only — never names, DOB, city or any typed value.
    if (Object.keys(next).length) {
      trackFormSubmit({ formName: 'TRAVELLER_PROFILE', moduleName: 'PROFILE', success: false, errorCount: Object.keys(next).length, reason: 'VALIDATION' });
      revealFirstError(formRef.current);
      return;
    }
    setSaving(true);
    try {
      await onSave();
      setSaved(true);
    } catch (err) {
      const fieldErrs = Object.fromEntries(Object.entries(err.fieldErrors ?? {}).map(([k, v]) => [k, fieldText(k, v)]));
      trackFormSubmit({
        formName: 'TRAVELLER_PROFILE', moduleName: 'PROFILE', success: false,
        errorCount: Object.keys(fieldErrs).length || 1, reason: `API_${err?.status ?? 'ERROR'}`,
      });
      setErrors(fieldErrs);
      if (Object.keys(fieldErrs).length) revealFirstError(formRef.current);
      else setFormError(toUserMessage(err, { fallback: 'Could not save your profile. Please try again.' }));
    } finally {
      setSaving(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit} className="prof-form" noValidate>
        <div className="prof-grid">
          <SectionCard title="Profile photo" description="Upload a clear photo so hosts can recognise you on arrival.">
            <div className="photo-stack">
              <div className="avatar-wrap">
                {photoSrc
                  ? <img src={photoSrc} alt="Profile photo" className="avatar xl" />
                  : <span className="avatar xl">{initials(profile.firstName, profile.lastName)}</span>}
                <button type="button" className="cam" aria-label="Browse photo" onClick={() => photoInputRef.current?.click()} disabled={photoBusy}><Camera size={16} /></button>
              </div>
              <div>
                <p className="h3">{displayName}</p>
                <p className="muted-sm">{profile.email}</p>
              </div>
              <button type="button" className="pill-btn" onClick={() => photoInputRef.current?.click()} disabled={photoBusy} aria-busy={photoBusy}>
                {photoBusy ? 'Uploading…' : 'Browse photo'}
              </button>
              {photoError
                ? <span className="field-error" role="alert">{photoError}</span>
                : <span className="muted-xs">JPG, PNG or WebP, up to 5 MB.</span>}
              <input ref={photoInputRef} type="file" accept={PHOTO_TYPES.join(',')} className="sr-only" onChange={handlePhoto} />
            </div>
          </SectionCard>

          <SectionCard title="Contact details" description="We use these to send booking confirmations and updates. Changes are confirmed with a one-time code.">
            <div className="app-list contact-list">
              <div className="app-row">
                <span className="app-row-icon"><Mail size={16} aria-hidden="true" /></span>
                <div className="app-row-main">
                  <p>{profile.email || 'No email added'}</p>
                  {profile.email ? <p className="contact-state">{profile.emailVerified ? <><BadgeCheck size={13} aria-hidden="true" />Verified</> : 'Not verified'}</p> : null}
                </div>
                <button type="button" className="pill-btn" onClick={() => setContact('email')}>
                  {profile.email ? <><Pencil size={13} aria-hidden="true" />Change</> : <><Plus size={13} aria-hidden="true" />Add</>}
                </button>
              </div>
              <div className="app-row">
                <span className="app-row-icon"><Phone size={16} aria-hidden="true" /></span>
                <div className="app-row-main">
                  <p>{profile.mobile ? `${profile.mobileCountryCode} ${profile.mobile}` : 'No mobile number added'}</p>
                  {profile.mobile ? <p className="contact-state">{profile.mobileVerified ? <><BadgeCheck size={13} aria-hidden="true" />Verified</> : 'Not verified'}</p> : null}
                </div>
                <button type="button" className="pill-btn" onClick={() => setContact('mobile')}>
                  {profile.mobile ? <><Pencil size={13} aria-hidden="true" />Change</> : <><Plus size={13} aria-hidden="true" />Add</>}
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard className="span-2" title="General information" description="Keep this exactly as it appears on your ID.">
            <div className="form-grid">
              <TextField label="First name" required value={profile.firstName} onChange={change('firstName')} error={errors.firstName} autoComplete="given-name" placeholder="Alex" maxLength={60} />
              <TextField label="Middle name" value={profile.middleName} onChange={change('middleName')} error={errors.middleName} autoComplete="additional-name" placeholder="Jordan" maxLength={60} />
              <TextField label="Last name" required value={profile.lastName} onChange={change('lastName')} error={errors.lastName} autoComplete="family-name" placeholder="Morgan" maxLength={60} />
              <SelectField label="Gender" value={profile.gender} onChange={change('gender')} options={opts(genderOptions)} error={errors.gender} />
              <TextField label="Date of birth" type="date" value={profile.dob} onChange={change('dob')} error={errors.dob} autoComplete="bday" max={today} min="1900-01-01" />
              <SelectField label="Nationality" value={profile.nationality} onChange={change('nationality')} options={opts(nationalityOptions)} error={errors.nationality} />
              <SelectField label="Marital status" value={profile.maritalStatus} onChange={change('maritalStatus')} options={opts(maritalStatusOptions)} error={errors.maritalStatus} />
              <TextField label="City of residence" value={profile.cityOfResidence} onChange={change('cityOfResidence')} error={errors.cityOfResidence} autoComplete="address-level2" placeholder="Mumbai" maxLength={80} />
              <TextField label="State" value={profile.state} onChange={change('state')} error={errors.state} autoComplete="address-level1" placeholder="Maharashtra" maxLength={80} />
            </div>
          </SectionCard>
        </div>

        <div className="save-bar">
          {formError
            ? <p className="field-error" role="alert">{formError}</p>
            : saved
              ? <p className="ok-text" role="status"><Check size={16} aria-hidden="true" />Profile updated</p>
              : <p className="muted-sm">Changes are saved to your account when you tap save.</p>}
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>

      {/* Outside the profile <form>: React submit events bubble through portals, so a nested form would also save the profile. */}
      {contact ? (
        <ContactDialog kind={contact} current={contact === 'email' ? profile.email : profile.mobile}
          onSaved={onContactSaved} onClose={closeContact} />
      ) : null}
    </>
  );
}
