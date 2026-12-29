// Ported from pms-ota/src/components/profile/CoTravellersSection.tsx (TriponX styling).
import { Mail, MapPin, Pencil, Phone, Plus, RefreshCw, Trash2, UserRound } from 'lucide-react';
import { useCallback, useState } from 'react';
import {
  countryOptions, genderOptions, mealPreferenceOptions, nationalityOptions, relationshipOptions,
} from '../../lib/data/profile.js';
import { formatDate } from '../../lib/utils/date.js';
import {
  EMAIL_MAX, MOBILE_ERROR, MOBILE_INPUT_PROPS, NAME_ERROR, digitsOnly, isPastOrToday, isValidEmail, isValidIndianMobile,
  isValidPersonName, sanitizeMobileInput,
} from '../../lib/utils/validation.js';
import { Badge } from '../ui/Badge.jsx';
import { SelectField, TextField } from '../Layout.jsx';
import { PortalModal as Modal } from './PortalModal.jsx';
import { SectionCard } from './SectionCard.jsx';
import { revealFirstError } from '../../lib/utils/revealError.js';
import { toUserMessage } from '../../lib/api/userMessage.js';

const opts = (list) => list.map((o) => [o, o]);
const isIndia = (draft) => (draft?.countryCode ?? '+91') === '+91';
// India: 10 digits starting 6-9. Other countries: 6-15 digits (no country code).
const cleanMobile = (draft, raw) => (isIndia(draft) ? sanitizeMobileInput(raw) : digitsOnly(raw, 15));

function fullName(t) {
  return [t.firstName, t.middleName, t.lastName].filter(Boolean).join(' ');
}
function initials(t) {
  return `${t.firstName.charAt(0)}${t.lastName.charAt(0)}`.toUpperCase() || 'CT';
}
const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

function createEmptyCoTraveller() {
  return {
    id: newId(), firstName: '', middleName: '', lastName: '', gender: 'Female', dob: '', nationality: 'Indian',
    relationship: 'Spouse', mealPreference: 'No preference', countryName: 'India', countryCode: '+91', mobile: '', email: '',
  };
}

// API field names -> this form's field names / labels (for server validation messages).
const API_FIELD = { mobileCountryCode: 'mobile' };
const LABELS = { firstName: 'First name', middleName: 'Middle name', lastName: 'Last name', dob: 'Date of birth', mobile: 'Mobile number', email: 'Email' };

export function CoTravellersSection({ travellers, error: loadError, onRetry, onSave, onRemove }) {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  const [removeTarget, setRemoveTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');

  const openAdd = () => { setDraft(createEmptyCoTraveller()); setErrors({}); setFormError(''); setFormOpen(true); };
  const openEdit = (t) => { setDraft({ ...t, mobile: cleanMobile(t, t.mobile) }); setErrors({}); setFormError(''); setFormOpen(true); };
  const closeForm = useCallback(() => { setFormOpen(false); setDraft(null); setErrors({}); setFormError(''); }, []);
  const closeRemove = useCallback(() => { setRemoveTarget(null); setRemoveError(''); }, []);

  const setField = (key, value) => {
    setDraft((c) => (c ? { ...c, [key]: value } : c));
    setErrors((c) => ({ ...c, [key]: undefined }));
  };
  const handleCountry = (name) => {
    const country = countryOptions.find((o) => o.name === name);
    if (!country) return;
    setDraft((c) => (c ? { ...c, countryName: country.name, countryCode: country.code, mobile: cleanMobile({ countryCode: country.code }, c.mobile) } : c));
    setErrors((c) => ({ ...c, mobile: undefined }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!draft || saving) return;
    const next = {};
    if (!draft.firstName.trim()) next.firstName = 'First name is required.';
    else if (!isValidPersonName(draft.firstName)) next.firstName = NAME_ERROR;
    if (draft.middleName.trim() && !isValidPersonName(draft.middleName)) next.middleName = NAME_ERROR;
    if (!draft.lastName.trim()) next.lastName = 'Last name is required.';
    else if (!isValidPersonName(draft.lastName)) next.lastName = NAME_ERROR;
    if (draft.dob && !isPastOrToday(draft.dob)) next.dob = 'Date of birth can’t be in the future.';
    if (!draft.email.trim()) next.email = 'Email address is required.';
    else if (!isValidEmail(draft.email)) next.email = 'Enter a valid email address.';
    if (!draft.mobile.trim()) next.mobile = 'Mobile number is required.';
    else if (isIndia(draft) ? !isValidIndianMobile(draft.mobile) : !/^\d{6,15}$/.test(draft.mobile)) {
      next.mobile = isIndia(draft) ? MOBILE_ERROR : 'Enter a valid mobile number (6-15 digits, without the country code).';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) { revealFirstError(); return; }
    setSaving(true);
    setFormError('');
    try {
      await onSave({
        ...draft,
        firstName: draft.firstName.trim(), middleName: draft.middleName.trim(), lastName: draft.lastName.trim(),
        email: draft.email.trim(), mobile: draft.mobile.trim(),
      }, !editing);
      closeForm();
    } catch (err) {
      const fieldErrs = {};
      for (const [apiField, msg] of Object.entries(err.fieldErrors ?? {})) {
        const field = API_FIELD[apiField] ?? apiField;
        fieldErrs[field] = /^[A-Z]/.test(msg) ? msg : `${LABELS[field] ?? 'This field'} ${msg}.`.replace(/\.\.$/, '.');
      }
      setErrors(fieldErrs);
      if (Object.keys(fieldErrs).length) revealFirstError();
      else setFormError(toUserMessage(err, { fallback: 'Could not save. Please try again.' }));
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget || removing) return;
    setRemoving(true);
    setRemoveError('');
    try {
      await onRemove(removeTarget.id);
      setRemoveTarget(null);
    } catch (err) {
      setRemoveError(toUserMessage(err, { fallback: 'Could not remove. Please try again.' }));
    } finally {
      setRemoving(false);
    }
  };

  const editing = draft && travellers.some((item) => item.id === draft.id);

  return (
    <div className="col-gap-14">
      <SectionCard
        title="Co-travellers"
        description="Save the people you travel with so checkout is faster next time."
        action={<button type="button" className="pill-btn dark" onClick={openAdd}><Plus size={14} aria-hidden="true" />Add co-traveller</button>}
      >
        {loadError ? (
          <div className="inline-error" role="alert">
            <span>{loadError}</span>
            <button type="button" className="pill-btn" onClick={onRetry}><RefreshCw size={13} aria-hidden="true" />Try again</button>
          </div>
        ) : null}
        <div className="rail-grid">
          {travellers.map((t) => (
            <article key={t.id} className="card person">
              <div className="person-head">
                <span className="person-initials">{initials(t)}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 className="person-name">{fullName(t)}</h3>
                  <p className="muted-xs">{[t.gender, t.nationality].filter(Boolean).join(' · ') || 'Co-traveller'}</p>
                </div>
                <Badge tone="accent">{t.relationship}</Badge>
              </div>
              <div className="trip-facts">
                {t.dob ? <span className="fact-pill">Born {formatDate(t.dob)}</span> : null}
                <span className="fact-pill">{t.mealPreference}</span>
              </div>
              <div className="app-list">
                {t.mobile ? <p className="app-row"><span className="app-row-icon"><Phone size={15} aria-hidden="true" /></span><span className="app-row-main">{t.countryCode} {t.mobile}</span></p> : null}
                {t.email ? <p className="app-row"><span className="app-row-icon"><Mail size={15} aria-hidden="true" /></span><span className="app-row-main" style={{ overflowWrap: 'anywhere' }}>{t.email}</span></p> : null}
                <p className="app-row"><span className="app-row-icon"><MapPin size={15} aria-hidden="true" /></span><span className="app-row-main">{t.countryName}</span></p>
              </div>
              <div className="person-actions">
                <button type="button" className="pill-btn" onClick={() => openEdit(t)}><Pencil size={14} aria-hidden="true" />Edit</button>
                <button type="button" className="pill-btn danger" onClick={() => setRemoveTarget(t)}><Trash2 size={14} aria-hidden="true" />Remove</button>
              </div>
            </article>
          ))}
          <button type="button" className="add-tile" onClick={openAdd}>
            <span>{travellers.length ? <Plus size={20} aria-hidden="true" /> : <UserRound size={20} aria-hidden="true" />}</span>
            {travellers.length ? 'Add co-traveller' : 'No co-travellers yet — add one'}
            {!travellers.length && <small className="muted-xs" style={{ maxWidth: 260 }}>Add the people you usually travel with and their details will be ready at checkout.</small>}
          </button>
        </div>
      </SectionCard>

      {formOpen && draft ? (
        <Modal title={editing ? 'Edit co-traveller' : 'Add co-traveller'} onClose={closeForm} wide>
          <p className="modal-text">Tell us who is travelling so we can share their booking updates too.</p>
          <form onSubmit={handleSave} noValidate className="col-gap-14">
            <div>
              <h3 className="sub-h">General information</h3>
              <div className="form-grid-2">
                <TextField label="First name" required value={draft.firstName} onChange={(e) => setField('firstName', e.target.value)} error={errors.firstName} autoComplete="given-name" placeholder="Priya" maxLength={60} />
                <TextField label="Middle name" value={draft.middleName} onChange={(e) => setField('middleName', e.target.value)} error={errors.middleName} autoComplete="additional-name" placeholder="Anita" maxLength={60} />
                <TextField label="Last name" required value={draft.lastName} onChange={(e) => setField('lastName', e.target.value)} error={errors.lastName} autoComplete="family-name" placeholder="Morgan" maxLength={60} />
                <SelectField label="Gender" value={draft.gender} onChange={(e) => setField('gender', e.target.value)} options={opts(genderOptions)} />
                <TextField label="Date of birth" type="date" value={draft.dob} onChange={(e) => setField('dob', e.target.value)} error={errors.dob} autoComplete="bday" max={new Date().toISOString().slice(0, 10)} min="1900-01-01" />
                <SelectField label="Nationality" value={draft.nationality} onChange={(e) => setField('nationality', e.target.value)} options={opts(nationalityOptions)} />
                <SelectField label="Relationship with traveller" value={draft.relationship} onChange={(e) => setField('relationship', e.target.value)} options={opts(relationshipOptions)} />
                <SelectField label="Meal preference" value={draft.mealPreference} onChange={(e) => setField('mealPreference', e.target.value)} options={opts(mealPreferenceOptions)} />
              </div>
            </div>
            <div className="form-split">
              <h3 className="sub-h">Contact details to receive bookings</h3>
              <div className="form-grid-2">
                <SelectField label="Country" value={draft.countryName} onChange={(e) => handleCountry(e.target.value)}
                  options={countryOptions.map((o) => [o.name, `${o.name} (${o.code})`])} />
                <TextField label="Mobile number" required {...MOBILE_INPUT_PROPS} {...(isIndia(draft) ? {} : { maxLength: 15, pattern: '[0-9]{6,15}' })}
                  value={draft.mobile} onChange={(e) => setField('mobile', cleanMobile(draft, e.target.value))} error={errors.mobile}
                  hint={`Country code ${draft.countryCode}${isIndia(draft) ? ' · 10 digits starting 6-9' : ''}`} placeholder={isIndia(draft) ? '9811122334' : 'Number without country code'} />
                <TextField full label="Email address" required type="email" value={draft.email} onChange={(e) => setField('email', e.target.value.trim())} error={errors.email} autoComplete="email" placeholder="priya@example.com" maxLength={EMAIL_MAX} />
              </div>
            </div>
            {formError ? <p className="field-error" role="alert">{formError}</p> : null}
            <div className="form-foot">
              <button type="button" className="btn btn-outline" onClick={closeForm}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add co-traveller'}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {removeTarget ? (
        <Modal title="Remove co-traveller?" onClose={closeRemove}>
          <p className="modal-text">Are you sure you want to remove {fullName(removeTarget)} from your saved co-travellers?</p>
          {removeError ? <p className="field-error" role="alert">{removeError}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={closeRemove}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={confirmRemove} disabled={removing} aria-busy={removing}>{removing ? 'Removing…' : 'Remove'}</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
