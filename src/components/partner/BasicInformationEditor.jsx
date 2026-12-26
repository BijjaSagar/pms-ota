import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  Building2, CheckCircle2, Clock3, ClipboardList, Copy, Gift, Info, LocateFixed, MapPin, Navigation,
  Plus, Save, ShieldCheck, Star, Trash2, UserRound, X,
} from 'lucide-react';
import {
  BASIC_INFO_TABS, CURRENCY_OPTIONS, EMPTY_ADDRESS, HOTEL_CHAIN_OPTIONS, NEARBY_PLACES_MAX, NEARBY_PLACE_KINDS,
  SAMPLE_DIRECTIONS, STAR_RATING_OPTIONS, TIMEZONE_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from '../../lib/data/basicInformation.js';
import { mobileError, propertyNameError } from '../../lib/data/partner.js';
import {
  getInformation, listChangeRequests, requestContactOtp, saveInformationContacts, saveInformationDetails,
  saveInformationReach, saveLocation, verifyContactOtp, withdrawChangeRequest,
} from '../../lib/api/properties.js';
import { forwardGeocodeAddressInfo, getCurrentCoordinates, isAddressMapReady } from '../../lib/utils/location.js';
import { usePropertyTypes } from '../../lib/api/propertyTypes.js';
import {
  MOBILE_ERROR, MOBILE_INPUT_PROPS, OTP_RE, isHttpsUrl, isIntInRange, isValidEmail, isValidIndianMobile, sanitizeMobileInput,
} from '../../lib/utils/validation.js';
import { LocationMap } from './LocationMap.jsx';
import { PendingChangesBanner } from './PendingChangesBanner.jsx';
import { ResponsiveSelectField } from './ResponsiveSelectField.jsx';
import '../../styles/partner-basic-information.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const splitList = (value) => String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
/** Comma-separated mobiles while typing: digits only, each at most 10, at most 5 numbers. */
const sanitizeMobileList = (value) => String(value ?? '').replace(/[^\d,]/g, '').split(',').slice(0, 5)
  .map((part) => part.slice(0, 10)).join(',');
const joinList = (values) => (Array.isArray(values) ? values.join(', ') : '');
const yesNoOf = (value) => (value === true ? 'yes' : value === false ? 'no' : '');
const countText = (value) => (value === null || value === undefined ? '' : String(value));
const countOf = (value) => (String(value ?? '').trim() === '' ? null : Number(value));
/** Star rating: 1-5 everywhere (wizard, Basic Information, API). */
const STAR_RATINGS = [1, 2, 3, 4, 5];
/** Contact person: 2-100 letters, spaces and . ' - (same rule as the API). */
const PERSON_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
const KM_RE = /^\d{1,3}(\.\d)?$/;
const nearbyFromApi = (places) => (Array.isArray(places) ? places : []).map((place) => ({
  kind: place.kind ?? 'OTHER', name: place.name ?? '', distanceKm: countText(place.distanceKm),
}));

/** The three tabs' forms, from GET .../information. */
const formFromInformation = ({ details, contacts, reach }) => ({
  propertyName: details.propertyName ?? '',
  displayName: details.displayName || details.propertyName || '',
  description: details.description ?? '',
  propertyType: details.type ?? '',
  starRating: countText(details.starRating),
  hotelChainName: details.hotelChain ?? '',
  yearOfConstruction: countText(details.builtYear),
  acceptingBookingsSince: countText(details.bookingSince),
  restaurants: countText(details.restaurantCount),
  rooms: countText(details.roomCount),
  floors: countText(details.floorCount),
  currency: details.currency || 'INR',
  timezone: details.timezone || 'Asia/Kolkata',
  checkInTime: details.checkInTime ?? '',
  checkOutBefore: details.checkOutTime ?? '',
  twentyFourHourCheckIn: Boolean(details.has24HourCheckIn),
  channelManager: yesNoOf(details.channelManager),
  providerName: details.providerName ?? '',
  authorized: false,
  contactPersonName: contacts.contactPersonName ?? '',
  contactPersonDesignation: contacts.contactPersonDesignation ?? '',
  hotelPhone: contacts.landline ?? '',
  hotelMobile: contacts.mobile ?? '',
  hotelEmail: contacts.email ?? '',
  whatsappSameAsMobile: contacts.whatsappSameAsMobile ?? true,
  whatsappMobile: contacts.whatsappMobile ?? '',
  phoneList: joinList(contacts.phones),
  websiteList: joinList(contacts.websites),
  emailList: joinList(contacts.emails),
  customerCareNumber: joinList(contacts.customerCareNumbers),
  vehicleAccess: yesNoOf(reach.vehicleReachesEntrance),
  vehicleTypeMode: reach.allVehicleTypes === true ? 'all' : reach.allVehicleTypes === false ? 'selected' : '',
  vehicleTypes: Array.isArray(reach.vehicleTypes) ? reach.vehicleTypes : [],
  directions: reach.directions ?? '',
  nearbyPlaces: nearbyFromApi(reach.nearbyPlaces),
});

/**
 * Listed properties (LIVE / DEACTIVATED): a new name, type or star rating is sent to TriponX for review instead of
 * going live. GET/PUT .../information keep the live values in `details` and list the waiting change in `pendingChanges`.
 */
const REVIEWED_STATUSES = ['LIVE', 'DEACTIVATED'];
/** Core fields of BASIC_DETAILS (API name) -> the form field. */
const CORE_FORM_FIELDS = { name: 'propertyName', typeCode: 'propertyType', starRating: 'starRating' };
const pendingOf = (pendingChanges, section) => (pendingChanges ?? []).find((change) => change.section === section) ?? null;

/** The form shows the values waiting for review (so saving the tab again keeps the request instead of withdrawing it). */
const withPendingDetails = (form, pendingChanges) => {
  const change = pendingOf(pendingChanges, 'BASIC_DETAILS');
  if (!change) return form;
  const next = { ...form };
  Object.entries(CORE_FORM_FIELDS).forEach(([field, key]) => {
    const value = change.proposed?.[field];
    if (value !== undefined && value !== null) next[key] = String(value);
  });
  return next;
};

/** API field -> the form field it is shown under. */
const API_FIELDS = {
  type: 'propertyType', hotelChain: 'hotelChainName', builtYear: 'yearOfConstruction',
  bookingSince: 'acceptingBookingsSince', restaurantCount: 'restaurants', floorCount: 'floors',
  checkOutTime: 'checkOutBefore', has24HourCheckIn: 'twentyFourHourCheckIn',
  email: 'hotelEmail', mobile: 'hotelMobile', landline: 'hotelPhone',
  customerCareNumbers: 'customerCareNumber', phones: 'phoneList', emails: 'emailList', websites: 'websiteList',
  vehicleReachesEntrance: 'vehicleAccess', allVehicleTypes: 'vehicleTypeMode',
};
/** Address (PUT .../location): API field -> the form field (the same names). */
const ADDRESS_KEYS = Object.keys(EMPTY_ADDRESS);
/** A LOCATION change request uses Property column names (buildingName = the building / apartment). */
const PROPOSED_ADDRESS_FIELDS = { buildingName: 'apartmentName' };

/** The address form: the live address, or the one waiting for review (so saving again keeps that request). */
const addressFrom = (location, pendingChanges) => {
  const next = { ...EMPTY_ADDRESS };
  ADDRESS_KEYS.forEach((key) => {
    const value = location?.[key];
    if (value !== null && value !== undefined && value !== '') next[key] = String(value);
  });
  const change = pendingOf(pendingChanges, 'LOCATION');
  Object.entries(change?.proposed ?? {}).forEach(([field, value]) => {
    const key = PROPOSED_ADDRESS_FIELDS[field] ?? field;
    if (ADDRESS_KEYS.includes(key) && value !== null && value !== undefined) next[key] = String(value);
  });
  return next;
};

/** Same rules as the API (LocationDto). */
function addressErrorsOf(address) {
  const errors = {};
  const length = (key, min, max, message) => {
    const value = String(address[key] ?? '').trim();
    if (value.length < min || value.length > max) errors[key] = message;
  };
  length('apartmentName', 2, 150, 'Enter the building or property name (2–150 characters).');
  if (address.streetAddress.trim()) length('streetAddress', 2, 200, 'Street address must be 2–200 characters.');
  if (address.landmark.trim()) length('landmark', 2, 150, 'Landmark must be 2–150 characters.');
  length('area', 2, 150, 'Enter the area or locality (2–150 characters).');
  if (!/^[1-9]\d{5}$/.test(address.pincode.trim())) errors.pincode = 'Enter a valid 6-digit pincode.';
  length('city', 2, 80, 'Enter the city.');
  length('state', 2, 80, 'Enter the state.');
  length('country', 2, 80, 'Enter the country.');
  if (address.latitude === '' || address.longitude === '') errors.pin = 'Place the pin on the map (drag it to the entrance).';
  if (!address.addressConfirmed) errors.addressConfirmed = 'Confirm that this address is correct.';
  return errors;
}

/** Nearby places rows -> { nearbyPlaces: message } (empty when valid). Same rules as the API. */
function nearbyPlacesError(places) {
  if (places.length > NEARBY_PLACES_MAX) return `Add at most ${NEARBY_PLACES_MAX} nearby places.`;
  const seen = new Set();
  for (const [index, place] of places.entries()) {
    const row = `Place ${index + 1}`;
    const name = place.name.trim();
    if (!NEARBY_PLACE_KINDS.some(([code]) => code === place.kind)) return `${row}: choose what kind of place it is.`;
    if (name.length < 2 || name.length > 100) return `${row}: enter a name of 2–100 characters.`;
    const km = String(place.distanceKm ?? '').trim();
    if (!KM_RE.test(km) || Number(km) < 0.1 || Number(km) > 500) return `${row}: enter the distance from 0.1 to 500 km (one decimal).`;
    const key = `${place.kind}|${name.toLowerCase()}`;
    if (seen.has(key)) return `${row}: this place is listed twice.`;
    seen.add(key);
  }
  return '';
}
const fieldErrorsOf = (problem) => {
  const next = {};
  Object.entries(problem?.fieldErrors ?? {}).forEach(([field, message]) => {
    const key = API_FIELDS[field.split('.')[0]] ?? field.split('.')[0];
    if (!next[key]) next[key] = /^[A-Z]/.test(message) ? message : `This ${message}.`;
  });
  return next;
};

// Same lists as the "Add a property" wizard.
const currentYear = new Date().getFullYear();
const yearsFrom = (placeholder) => [['', placeholder], ...Array.from({ length: currentYear - 1899 }, (_, index) => {
  const year = String(currentYear - index);
  return [year, year];
})];
const BUILT_YEAR_OPTIONS = yearsFrom('Select built year');
const BOOKING_YEAR_OPTIONS = yearsFrom('Select booking year');

const displayAddress = (location) => [location.apartmentName, location.streetAddress, location.landmark, location.area, location.city, location.state, location.pincode, location.country]
  .filter(Boolean)
  .join(', ');

/** The form fields each tab saves. */
const TAB_FIELDS = {
  details: ['propertyName', 'displayName', 'description', 'propertyType', 'starRating', 'hotelChainName', 'yearOfConstruction',
    'acceptingBookingsSince', 'restaurants', 'rooms', 'floors', 'currency', 'timezone', 'checkInTime', 'checkOutBefore', 'twentyFourHourCheckIn',
    'channelManager', 'providerName'],
  contact: ['contactPersonName', 'contactPersonDesignation', 'hotelPhone', 'hotelMobile', 'hotelEmail', 'whatsappSameAsMobile', 'whatsappMobile',
    'phoneList', 'websiteList', 'emailList', 'customerCareNumber'],
  reach: ['vehicleAccess', 'vehicleTypeMode', 'vehicleTypes', 'directions', 'nearbyPlaces'],
};

function Field({ label, required, hint, error, children }) {
  return (
    <label className={`pbi-field ${error ? 'has-error' : ''}`}>
      <span className="pbi-label">{label}{required ? <em aria-hidden="true"> *</em> : null}</span>
      {children}
      {hint ? <small className="pbi-hint">{hint}</small> : null}
      {error ? <span className="pbi-error" role="alert">{error}</span> : null}
    </label>
  );
}

function TextField({ label, value, onChange, error, required, hint, ...props }) {
  return (
    <Field label={label} required={required} hint={hint} error={error}>
      <input value={value ?? ''} aria-invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)} {...props} />
    </Field>
  );
}

function SelectField({ label, value, onChange, options, error, required, hint }) {
  return (
    <Field label={label} required={required} hint={hint} error={error}>
      <select value={value ?? ''} aria-invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
      </select>
    </Field>
  );
}

function TextareaField({ label, value, onChange, error, required, hint, rows = 4, maxLength }) {
  return (
    <Field label={label} required={required} hint={hint} error={error}>
      <textarea rows={rows} value={value ?? ''} maxLength={maxLength} aria-invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

/** Yes / No pills (a radio group). */
function YesNoField({ label, value, onChange, error, required, hint }) {
  return (
    <div className={`pbi-field pbi-yesno-field ${error ? 'has-error' : ''}`}>
      <span className="pbi-label">{label}{required ? <em aria-hidden="true"> *</em> : null}</span>
      <div className="pbi-yesno" role="radiogroup" aria-label={label} aria-invalid={Boolean(error) || undefined}>
        {[['yes', 'Yes'], ['no', 'No']].map(([option, text]) => (
          <button type="button" key={option} role="radio" aria-checked={value === option} className={value === option ? 'is-selected' : ''} onClick={() => onChange(option)}>{text}</button>
        ))}
      </div>
      {hint ? <small className="pbi-hint">{hint}</small> : null}
      {error ? <span className="pbi-error" role="alert">{error}</span> : null}
    </div>
  );
}

function SectionCard({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="pbi-card">
      <header className="pbi-card-head">
        <span className="pbi-card-icon"><Icon size={18} aria-hidden="true" /></span>
        <div>
          <h3>{title}</h3>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
      </header>
      <div className="pbi-card-body">{children}</div>
    </section>
  );
}

function SaveBar({ onCancel, onSave, saving, disabled, note }) {
  return (
    <div className="pbi-save-bar">
      {note ? <span className="pbi-save-note">{note}</span> : <span />}
      <div className="pbi-save-actions">
        <button type="button" className="pbi-btn is-light" onClick={onCancel}>Cancel</button>
        <button type="submit" className="pbi-btn" disabled={saving || disabled} onClick={onSave}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

/** "Verify" for a changed email or mobile: send a code, then type it in. */
function ContactVerify({ propertyId, field, value, onVerified }) {
  const [step, setStep] = useState('idle');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const label = field === 'email' ? 'email' : 'mobile number';
  // A code belongs to the value it was sent to: editing the value starts over (and drops a late answer).
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
    setStep('idle');
    setCode('');
    setMessage('');
  }, [value]);

  const send = async () => {
    const sentFor = value;
    setMessage('');
    setStep('sending');
    try {
      const sent = await requestContactOtp(propertyId, field, value);
      if (valueRef.current !== sentFor) return;
      setStep('code');
      setMessage(sent?.message || `We sent a code to this ${label}.`);
    } catch (problem) {
      if (valueRef.current !== sentFor) return;
      setStep('idle');
      setMessage(problem?.fieldErrors?.[field] ? (/^[A-Z]/.test(problem.fieldErrors[field]) ? problem.fieldErrors[field] : `This ${label} ${problem.fieldErrors[field]}.`) : toUserMessage(problem, { fallback: 'Could not send the code.', context: 'auth' }));
    }
  };

  const verify = async () => {
    const sentFor = value;
    if (!OTP_RE.test(code)) { setMessage('Enter the 6-digit code.'); return; }
    setMessage('');
    setStep('verifying');
    try {
      await verifyContactOtp(propertyId, field, value, code.trim());
      if (valueRef.current !== sentFor) return;
      setStep('idle');
      setCode('');
      onVerified(field, value);
    } catch (problem) {
      if (valueRef.current !== sentFor) return;
      setStep('code');
      setMessage(toUserMessage(problem, { fallback: 'The code is wrong or has expired.', context: 'auth' }));
    }
  };

  return (
    <div className="pbi-verify" aria-live="polite">
      <span className="pbi-verify-text"><Info size={15} aria-hidden="true" />The new {label} must be verified before saving.</span>
      {step === 'code' || step === 'verifying' ? (
        <div className="pbi-verify-row">
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} placeholder="Enter code" aria-label={`Code sent to the ${label}`}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} />
          <button type="button" className="pbi-btn" disabled={!OTP_RE.test(code) || step === 'verifying'} onClick={verify}>{step === 'verifying' ? 'Verifying…' : 'Verify'}</button>
          <button type="button" className="pbi-btn is-light" onClick={send}>Resend</button>
        </div>
      ) : (
        <button type="button" className="pbi-btn is-light" disabled={!value || step === 'sending'} onClick={send}>{step === 'sending' ? 'Sending…' : `Send code to ${label}`}</button>
      )}
      {message ? <small className="pbi-hint">{message}</small> : null}
    </div>
  );
}

export function BasicInformationEditor({ property, information, onInformationChange, onPropertyChange }) {
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab');
  const tab = BASIC_INFO_TABS.some((item) => item.id === requestedTab) ? requestedTab : 'details';
  const [form, setForm] = useState(() => withPendingDetails(formFromInformation(information), information.pendingChanges));
  const [savedForm, setSavedForm] = useState(form);
  const [verified, setVerified] = useState(() => ({
    email: information.contacts.verifiedEmail, mobile: information.contacts.verifiedMobile,
  }));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [copied, setCopied] = useState('');
  // How to Reach > Property address (saved on its own: a listed property sends it for TriponX review).
  const [address, setAddress] = useState(() => ({ ...addressFrom(property.location, information.pendingChanges), addressConfirmed: false }));
  const [savedAddress, setSavedAddress] = useState(address);
  const [addressErrors, setAddressErrors] = useState({});
  const [addressStatus, setAddressStatus] = useState(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [locating, setLocating] = useState('');
  // Change requests (latest first): for the reason of the latest rejection.
  const [changeRequests, setChangeRequests] = useState([]);
  const reviewed = REVIEWED_STATUSES.includes(information.status ?? property.status);
  const { categories } = usePropertyTypes();
  const typeOptions = useMemo(() => {
    const options = categories.flatMap((category) => category.types.map((type) => [type.code, type.label]));
    const current = information.details;
    if (current.type && !options.some(([code]) => code === current.type)) options.push([current.type, current.typeLabel]);
    return [['', 'Select property type'], ...options];
  }, [categories, information.details]);

  const loadChangeRequests = useCallback(async () => {
    try {
      const list = await listChangeRequests(property.id);
      setChangeRequests(Array.isArray(list) ? list : []);
    } catch {
      // Only the rejection note depends on it; the pending banner comes with the information.
    }
  }, [property.id]);
  useEffect(() => { loadChangeRequests(); }, [loadChangeRequests]);

  const formatChangeValue = (field, value) => {
    if (value === null || value === undefined) return value;
    if (field === 'typeCode') return typeOptions.find(([code]) => code === value)?.[1] ?? value;
    if (field === 'starRating') return `${value} star`;
    return value;
  };

  const withdrawChange = async (change) => {
    await withdrawChangeRequest(property.id, change.id);
    const fresh = await getInformation(property.id);
    onInformationChange?.(fresh);
    // Back to the approved values for the fields of that change; other edits stay.
    if (change.section === 'BASIC_DETAILS') {
      const live = formFromInformation(fresh);
      const keys = Object.values(CORE_FORM_FIELDS);
      const reset = Object.fromEntries(keys.map((key) => [key, live[key]]));
      setForm((current) => ({ ...current, ...reset }));
      setSavedForm((current) => ({ ...current, ...reset }));
    }
    if (change.section === 'LOCATION') {
      const live = { ...addressFrom(property.location, fresh.pendingChanges), addressConfirmed: false };
      setAddress(live);
      setSavedAddress(live);
      setAddressErrors({});
    }
    setStatus({ type: 'success', message: 'Change withdrawn. Guests keep seeing the approved details.' });
    loadChangeRequests();
  };

  const location = property.location ?? {};
  const liveAddress = displayAddress(location);
  const addressPending = Boolean(pendingOf(information.pendingChanges, 'LOCATION'));
  const addressDirty = JSON.stringify({ ...address, addressConfirmed: false }) !== JSON.stringify({ ...savedAddress, addressConfirmed: false });
  const pinLatitude = address.latitude === '' ? NaN : Number(address.latitude);
  const pinLongitude = address.longitude === '' ? NaN : Number(address.longitude);
  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  const hasPoint = location.latitude != null && location.longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude);
  const emailNeedsCode = Boolean(form.hotelEmail.trim()) && form.hotelEmail.trim().toLowerCase() !== verified.email;
  const mobileNeedsCode = Boolean(form.hotelMobile.trim()) && form.hotelMobile.trim() !== verified.mobile;
  const wordCount = form.description.trim() ? form.description.trim().split(/\s+/).length : 0;
  const dirty = JSON.stringify({ ...form, authorized: false }) !== JSON.stringify({ ...savedForm, authorized: false });

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setStatus(null);
  };

  const selectTab = (id) => {
    if (id === tab) return;
    const next = new URLSearchParams(params);
    next.set('section', 'basic-information');
    next.set('tab', id);
    setParams(next);
    setErrors({});
    setStatus(null);
  };

  const validate = () => {
    const next = {};
    if (tab === 'details') {
      const nameProblem = propertyNameError(form.propertyName);
      if (nameProblem) next.propertyName = nameProblem;
      if (form.displayName.trim().length < 2) next.displayName = 'Enter the display name.';
      if (wordCount && (wordCount < 100 || wordCount > 500)) next.description = `Description must be 100–500 words (now ${wordCount}).`;
      if (!form.propertyType) next.propertyType = 'Choose the property type.';
      if (!STAR_RATINGS.includes(Number(form.starRating))) next.starRating = 'Choose a star rating from 1 to 5.';
      if (form.channelManager !== 'yes' && form.channelManager !== 'no') next.channelManager = 'Tell us whether you use a channel manager.';
      else if (form.channelManager === 'yes' && form.providerName.trim().length > 100) next.providerName = 'Keep the provider name to 100 characters.';
      const built = Number(form.yearOfConstruction);
      const since = Number(form.acceptingBookingsSince);
      if (!built) next.yearOfConstruction = 'Choose the construction year.';
      if (!since) next.acceptingBookingsSince = 'Choose the year bookings started.';
      else if (built && since < built) next.acceptingBookingsSince = 'This cannot be before the construction year.';
      [['restaurants', 50], ['floors', 200]].forEach(([key, max]) => {
        const value = String(form[key] ?? '').trim();
        if (value && !isIntInRange(value, 0, max)) next[key] = `Enter a whole number from 0 to ${max}.`;
      });
      if (!form.checkInTime) next.checkInTime = 'Choose a check-in time.';
      if (!form.checkOutBefore) next.checkOutBefore = 'Choose a check-out time.';
      if (!form.authorized) next.authorized = 'Confirm that you are authorized to make these changes.';
    }
    if (tab === 'contact') {
      const person = form.contactPersonName.trim();
      if (!person) next.contactPersonName = 'Enter the name of the contact person.';
      else if (person.length < 2 || person.length > 100) next.contactPersonName = 'Contact person name must be 2–100 characters.';
      else if (!PERSON_NAME_RE.test(person)) next.contactPersonName = "Use letters, spaces, . ' or - only.";
      const designation = form.contactPersonDesignation.trim();
      if (designation && (designation.length < 2 || designation.length > 60)) next.contactPersonDesignation = 'Designation must be 2–60 characters.';
      if (form.hotelPhone.trim() && !/^(?=(?:\D*\d){7,15}\D*$)[+\d\s()-]{7,25}$/.test(form.hotelPhone.trim())) next.hotelPhone = 'Enter a valid phone number.';
      const mobileProblem = mobileError(form.hotelMobile);
      if (mobileProblem) next.hotelMobile = mobileProblem;
      else if (mobileNeedsCode) next.hotelMobile = 'Verify the new mobile number first.';
      if (!isValidEmail(form.hotelEmail)) next.hotelEmail = 'Enter a valid email address.';
      else if (emailNeedsCode) next.hotelEmail = 'Verify the new email first.';
      if (!form.whatsappSameAsMobile && mobileError(form.whatsappMobile)) next.whatsappMobile = MOBILE_ERROR;
      const careNumbers = splitList(form.customerCareNumber);
      if (!careNumbers.length || careNumbers.length > 5) next.customerCareNumber = 'Enter 1–5 mobile numbers, separated by commas.';
      else if (careNumbers.some((value) => !isValidIndianMobile(value))) next.customerCareNumber = `${MOBILE_ERROR} (each number).`;
      if (splitList(form.emailList).some((value) => !isValidEmail(value))) next.emailList = 'Every entry must be an email address.';
      if (splitList(form.websiteList).some((value) => !isHttpsUrl(value))) next.websiteList = 'Every website must be a full https:// address.';
      if (splitList(form.phoneList).some((value) => !/^(?=(?:\D*\d){7,15}\D*$)[+\d\s()-]{7,25}$/.test(value))) next.phoneList = 'Every entry must be a phone number.';
    }
    if (tab === 'reach') {
      if (!form.vehicleAccess) next.vehicleAccess = 'Choose whether a vehicle can reach the entrance.';
      if (!form.vehicleTypeMode) next.vehicleTypeMode = 'Choose which vehicle types can reach the property.';
      if (form.vehicleTypeMode === 'selected' && !form.vehicleTypes.length) next.vehicleTypes = 'Select at least one vehicle type.';
      const length = form.directions.trim().length;
      if (length < 100 || length > 1200) next.directions = `Directions must be 100–1200 characters (now ${length}).`;
      const placesProblem = nearbyPlacesError(form.nearbyPlaces);
      if (placesProblem) next.nearbyPlaces = placesProblem;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async () => {
    setStatus(null);
    if (!validate()) {
      setStatus({ type: 'error', message: 'Fix the highlighted fields, then save again.' });
      return;
    }
    setSaving(true);
    try {
      let saved;
      if (tab === 'details') {
        saved = await saveInformationDetails(property.id, {
          propertyName: form.propertyName.trim(),
          displayName: form.displayName.trim(),
          description: form.description.trim() || undefined,
          type: form.propertyType,
          starRating: Number(form.starRating),
          hotelChain: form.hotelChainName || undefined,
          builtYear: Number(form.yearOfConstruction),
          bookingSince: Number(form.acceptingBookingsSince),
          restaurantCount: countOf(form.restaurants),
          floorCount: countOf(form.floors),
          currency: form.currency,
          timezone: form.timezone,
          checkInTime: form.checkInTime,
          checkOutTime: form.checkOutBefore,
          has24HourCheckIn: form.twentyFourHourCheckIn,
          channelManager: form.channelManager === 'yes',
          providerName: form.channelManager === 'yes' ? form.providerName.trim() || undefined : undefined,
          authorized: form.authorized,
        });
      } else if (tab === 'contact') {
        saved = await saveInformationContacts(property.id, {
          contactPersonName: form.contactPersonName.trim(),
          contactPersonDesignation: form.contactPersonDesignation.trim() || undefined,
          email: form.hotelEmail.trim(),
          mobile: form.hotelMobile.trim(),
          landline: form.hotelPhone.trim() || undefined,
          customerCareNumbers: splitList(form.customerCareNumber),
          phones: splitList(form.phoneList),
          emails: splitList(form.emailList),
          websites: splitList(form.websiteList),
          whatsappSameAsMobile: form.whatsappSameAsMobile,
          whatsappMobile: form.whatsappSameAsMobile ? undefined : form.whatsappMobile.trim(),
        });
      } else {
        saved = await saveInformationReach(property.id, {
          vehicleReachesEntrance: form.vehicleAccess === 'yes',
          allVehicleTypes: form.vehicleTypeMode === 'all',
          vehicleTypes: form.vehicleTypeMode === 'all' ? [] : form.vehicleTypes,
          directions: form.directions.trim(),
          nearbyPlaces: form.nearbyPlaces.map((place) => ({ kind: place.kind, name: place.name.trim(), distanceKm: Number(place.distanceKm) })),
        });
      }
      onInformationChange?.(saved);
      // Only this tab's fields come back from the server; keep the others' edits.
      const fresh = withPendingDetails(formFromInformation(saved), saved.pendingChanges);
      const keys = TAB_FIELDS[tab];
      const next = { ...form, ...Object.fromEntries(keys.map((key) => [key, fresh[key]])), authorized: false };
      setForm(next);
      setSavedForm((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, fresh[key]])) }));
      setErrors({});
      // A listed property: a new name / type / star rating went to TriponX, not live.
      const sentForReview = tab === 'details' && reviewed && Boolean(pendingOf(saved.pendingChanges, 'BASIC_DETAILS')) && (
        form.propertyName.trim() !== (saved.details.propertyName ?? '')
        || form.propertyType !== (saved.details.type ?? '')
        || Number(form.starRating) !== saved.details.starRating
      );
      setStatus(sentForReview
        ? { type: 'success', message: 'Sent for review. Your other changes are saved; guests see the new name, type or star rating once TriponX approves it.' }
        : { type: 'success', message: 'Changes saved.' });
      if (tab === 'details' && reviewed) loadChangeRequests();
    } catch (problem) {
      const fieldErrors = fieldErrorsOf(problem);
      setErrors(fieldErrors);
      setStatus({ type: 'error', message: Object.keys(fieldErrors).length ? 'Fix the highlighted fields, then save again.' : toUserMessage(problem, { fallback: 'Could not save changes. Please try again.' }) });
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    const keys = TAB_FIELDS[tab];
    setForm((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, savedForm[key]])), authorized: false }));
    setErrors({});
    setStatus(null);
  };

  const markVerified = (field, value) => {
    setVerified((current) => ({ ...current, [field]: field === 'email' ? value.trim().toLowerCase() : value.trim() }));
    setErrors((current) => ({ ...current, [field === 'email' ? 'hotelEmail' : 'hotelMobile']: undefined }));
    setStatus({ type: 'success', message: `${field === 'email' ? 'Email' : 'Mobile number'} verified. Save to apply it.` });
  };

  const setAddressField = (key, value) => {
    setAddress((current) => ({ ...current, [key]: value, ...(key !== 'addressConfirmed' && { addressConfirmed: false }) }));
    setAddressErrors((current) => ({ ...current, [key]: undefined, ...(key === 'latitude' && { pin: undefined }) }));
    setAddressStatus(null);
  };
  const setPin = ({ latitude: lat, longitude: lng }) => {
    setAddress((current) => ({ ...current, latitude: String(Number(lat).toFixed(6)), longitude: String(Number(lng).toFixed(6)), addressConfirmed: false }));
    setAddressErrors((current) => ({ ...current, pin: undefined }));
    setAddressStatus(null);
  };

  const findTypedAddress = async () => {
    if (!isAddressMapReady(address)) {
      setAddressErrors((current) => ({ ...current, pin: 'Enter the 6-digit pincode and the city first.' }));
      return;
    }
    setLocating('address');
    try {
      setPin(await forwardGeocodeAddressInfo(address));
      setAddressStatus({ type: 'success', message: 'Pin moved to the typed address. Drag it to the exact entrance if needed.' });
    } catch (problem) {
      setAddressStatus({ type: 'error', message: toUserMessage(problem, { fallback: 'We could not find this address on the map.' }) });
    } finally {
      setLocating('');
    }
  };
  const useCurrentLocation = async () => {
    setLocating('gps');
    try {
      setPin(await getCurrentCoordinates());
      setAddressStatus({ type: 'success', message: 'Pin placed at your current location. Check it, then save the address.' });
    } catch (problem) {
      setAddressStatus({ type: 'error', message: toUserMessage(problem, { fallback: 'We could not detect your location.' }) });
    } finally {
      setLocating('');
    }
  };

  const saveAddress = async () => {
    const found = addressErrorsOf(address);
    setAddressErrors(found);
    if (Object.keys(found).length) {
      setAddressStatus({ type: 'error', message: 'Fix the highlighted address fields, then save again.' });
      return;
    }
    setAddressSaving(true);
    setAddressStatus(null);
    try {
      const detail = await saveLocation(property.id, { ...address, addressConfirmed: true });
      onPropertyChange?.(detail);
      const pendingChanges = detail?.pendingChanges ?? information.pendingChanges;
      onInformationChange?.({ ...information, pendingChanges });
      const next = { ...addressFrom(detail?.location ?? property.location, pendingChanges), addressConfirmed: false };
      setAddress(next);
      setSavedAddress(next);
      const waiting = reviewed && Boolean(pendingOf(pendingChanges, 'LOCATION'));
      setAddressStatus(waiting
        ? { type: 'success', message: 'Sent for TriponX review. Guests keep seeing the current address until it is approved.' }
        : { type: 'success', message: 'Address saved.' });
      if (reviewed) loadChangeRequests();
    } catch (problem) {
      const fieldErrors = {};
      Object.entries(problem?.fieldErrors ?? {}).forEach(([field, message]) => {
        const key = ['latitude', 'longitude'].includes(field) ? 'pin' : field;
        fieldErrors[key] = /^[A-Z]/.test(message) ? message : `This ${message}.`;
      });
      setAddressErrors(fieldErrors);
      setAddressStatus({ type: 'error', message: Object.keys(fieldErrors).length ? 'Fix the highlighted address fields, then save again.' : toUserMessage(problem, { fallback: 'Could not save the address. Please try again.' }) });
    } finally {
      setAddressSaving(false);
    }
  };

  const setPlace = (index, key, value) => {
    setField('nearbyPlaces', form.nearbyPlaces.map((place, i) => (i === index ? { ...place, [key]: value } : place)));
  };

  const copyValue = async (label, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1500);
    } catch {
      setStatus({ type: 'error', message: 'Copy is not available in this browser.' });
    }
  };

  const insertDirection = (prefix) => {
    const separator = form.directions && !form.directions.endsWith('\n') ? '\n' : '';
    setField('directions', `${form.directions}${separator}${prefix}`);
  };

  const toggleVehicleType = (id) => {
    const current = form.vehicleTypes;
    setField('vehicleTypes', current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  };

  return (
    <div className="pbi-page">
      <nav className="pbi-tabs" aria-label="Basic information tabs">
        {BASIC_INFO_TABS.map((item, index) => (
          <button type="button" key={item.id}
            className={`pbi-tab ${tab === item.id ? 'is-active' : ''}`}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => selectTab(item.id)}>
            <span className="pbi-tab-index">{index + 1}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <form className="pbi-layout" onSubmit={(event) => event.preventDefault()} noValidate>
        <div className="pbi-main">
          {tab === 'details' || tab === 'reach' ? (
            <PendingChangesBanner
              sections={tab === 'details' ? ['BASIC_DETAILS'] : ['LOCATION']}
              pendingChanges={information.pendingChanges}
              requests={changeRequests}
              formatValue={formatChangeValue}
              onWithdraw={withdrawChange}
            />
          ) : null}

          {tab === 'details' ? (
            <>
              <SectionCard icon={Building2} title="Property Information" subtitle={reviewed
                ? 'Official listing details shown to guests. A new name, type or star rating goes live after TriponX reviews it.'
                : 'Official listing details shown to guests.'}>
                <div className="pbi-grid">
                  <TextField label="Property Name" value={form.propertyName} onChange={(value) => setField('propertyName', value)} error={errors.propertyName} required maxLength={100} />
                  <TextField label="Display Name" value={form.displayName} onChange={(value) => setField('displayName', value)} error={errors.displayName} required maxLength={100} />
                  <TextareaField label="Property Description" value={form.description} onChange={(value) => setField('description', value)} error={errors.description} hint={`${wordCount} words · 100–500 words · ${form.description.length} / 5000 characters`} rows={6} maxLength={5000} />
                  <SelectField label="Property Type" value={form.propertyType} onChange={(value) => setField('propertyType', value)} options={typeOptions} error={errors.propertyType} required />
                  <SelectField label="Star Rating" value={form.starRating} onChange={(value) => setField('starRating', value)} options={STAR_RATING_OPTIONS} error={errors.starRating} required />
                  <SelectField label="Hotel Chain Name" value={form.hotelChainName} onChange={(value) => setField('hotelChainName', value)} options={HOTEL_CHAIN_OPTIONS} />
                </div>
                <div className="pbi-grid">
                  <YesNoField label="Do you use a channel manager?" value={form.channelManager} onChange={(value) => setField('channelManager', value)} error={errors.channelManager} required hint="Software that updates your rates and rooms on many booking sites at once." />
                  {form.channelManager === 'yes' ? (
                    <TextField label="Channel manager provider (optional)" value={form.providerName} onChange={(value) => setField('providerName', value)} error={errors.providerName} maxLength={100} placeholder="e.g. SiteMinder, eZee, STAAH" />
                  ) : null}
                </div>
              </SectionCard>

              <SectionCard icon={ClipboardList} title="Property Configuration" subtitle="Operational configuration for this property.">
                <div className="pbi-grid">
                  <ResponsiveSelectField label="Year of Construction" labelClassName="pbi-label" className="pbi-year" required value={form.yearOfConstruction} onChange={(event) => setField('yearOfConstruction', event.target.value)} options={BUILT_YEAR_OPTIONS} error={errors.yearOfConstruction} />
                  <ResponsiveSelectField label="Accepting Bookings Since" labelClassName="pbi-label" className="pbi-year" required value={form.acceptingBookingsSince} onChange={(event) => setField('acceptingBookingsSince', event.target.value)} options={BOOKING_YEAR_OPTIONS} error={errors.acceptingBookingsSince} />
                  <TextField label="Number of Restaurants" type="number" min="0" max="50" step="1" value={form.restaurants} onChange={(value) => setField('restaurants', value)} error={errors.restaurants} />
                  <TextField label="Number of Rooms" type="number" value={form.rooms} onChange={() => {}} readOnly hint="Total of all room types (Rooms & Rateplans)." />
                  <TextField label="Number of Floors" type="number" min="0" max="200" step="1" value={form.floors} onChange={(value) => setField('floors', value)} error={errors.floors} />
                  <SelectField label="Currency" value={form.currency} onChange={(value) => setField('currency', value)} options={CURRENCY_OPTIONS} />
                  <SelectField label="Timezone" value={form.timezone} onChange={(value) => setField('timezone', value)} options={TIMEZONE_OPTIONS} />
                </div>
              </SectionCard>

              <SectionCard icon={Navigation} title="Check-in and Check-out Settings" subtitle="Set the standard guest arrival and departure window.">
                <div className="pbi-grid">
                  <TextField label="Check-in Time" type="time" value={form.checkInTime} onChange={(value) => setField('checkInTime', value)} error={errors.checkInTime} required />
                  <TextField label="Check-out Before" type="time" value={form.checkOutBefore} onChange={(value) => setField('checkOutBefore', value)} error={errors.checkOutBefore} required />
                </div>
                <label className="pbi-check-row">
                  <input type="checkbox" checked={form.twentyFourHourCheckIn} onChange={(event) => setField('twentyFourHourCheckIn', event.target.checked)} />
                  <span><strong>24 Hours Check-in</strong><small>Allow guests to check in at any time of day.</small></span>
                </label>
              </SectionCard>

              <label className={`pbi-authorization ${errors.authorized ? 'has-error' : ''}`}>
                <input type="checkbox" checked={form.authorized} onChange={(event) => setField('authorized', event.target.checked)} />
                <span>I confirm I am authorized to make changes to this property's information.</span>
              </label>
              {errors.authorized ? <span className="pbi-error" role="alert">{errors.authorized}</span> : null}
            </>
          ) : null}

          {tab === 'contact' ? (
            <>
              <SectionCard icon={UserRound} title="Contact Person" subtitle="The person TriponX and guests can ask for at the property.">
                <div className="pbi-grid">
                  <TextField label="Contact Person Name" value={form.contactPersonName} onChange={(value) => setField('contactPersonName', value)} error={errors.contactPersonName} required maxLength={100} autoComplete="name" placeholder="e.g. Priya Sharma" />
                  <TextField label="Designation (optional)" value={form.contactPersonDesignation} onChange={(value) => setField('contactPersonDesignation', value)} error={errors.contactPersonDesignation} maxLength={60} autoComplete="organization-title" placeholder="e.g. Front Office Manager" />
                </div>
              </SectionCard>

              <SectionCard icon={ShieldCheck} title="Primary Contact Information" subtitle="Used for guest communication and support.">
                <div className="pbi-grid">
                  <TextField label="Hotel Phone" type="tel" value={form.hotelPhone} onChange={(value) => setField('hotelPhone', value.replace(/[^\d+\s()-]/g, ''))} error={errors.hotelPhone} hint="Include area code." maxLength={25} />
                  <TextField label="Hotel Mobile" {...MOBILE_INPUT_PROPS} value={form.hotelMobile} onChange={(value) => setField('hotelMobile', sanitizeMobileInput(value))} error={errors.hotelMobile || (form.hotelMobile.length === 10 ? mobileError(form.hotelMobile) : '')} required hint="Receives SMS and WhatsApp communications." />
                  <TextField label="Hotel Email" type="email" value={form.hotelEmail} onChange={(value) => setField('hotelEmail', value.trim())} error={errors.hotelEmail} required maxLength={254} />
                </div>
                {emailNeedsCode && isValidEmail(form.hotelEmail) ? <ContactVerify propertyId={property.id} field="email" value={form.hotelEmail.trim()} onVerified={markVerified} /> : null}
                {mobileNeedsCode && !mobileError(form.hotelMobile) ? <ContactVerify propertyId={property.id} field="mobile" value={form.hotelMobile.trim()} onVerified={markVerified} /> : null}
                <label className="pbi-check-row">
                  <input type="checkbox" checked={form.whatsappSameAsMobile} onChange={(event) => setField('whatsappSameAsMobile', event.target.checked)} />
                  <span><strong>Use the same mobile number for WhatsApp</strong><small>Guests and TriponX reach you on WhatsApp at this number.</small></span>
                </label>
                {!form.whatsappSameAsMobile ? (
                  <div className="pbi-grid">
                    <TextField label="WhatsApp Number" {...MOBILE_INPUT_PROPS} value={form.whatsappMobile} onChange={(value) => setField('whatsappMobile', sanitizeMobileInput(value))} error={errors.whatsappMobile || (form.whatsappMobile.length === 10 ? mobileError(form.whatsappMobile) : '')} required />
                  </div>
                ) : null}
              </SectionCard>

              <SectionCard icon={ClipboardList} title="Additional Contact Information" subtitle="Separate multiple entries with commas.">
                <div className="pbi-grid">
                  <TextField label="Phone List" value={form.phoneList} onChange={(value) => setField('phoneList', value.replace(/[^\d+\s(),-]/g, ''))} error={errors.phoneList} placeholder="02212345678, 02287654321" maxLength={300} />
                  <TextField label="Website List" value={form.websiteList} onChange={(value) => setField('websiteList', value)} error={errors.websiteList} placeholder="https://hotel.example, https://book.example" maxLength={1000} />
                  <TextField label="Email List" value={form.emailList} onChange={(value) => setField('emailList', value)} error={errors.emailList} placeholder="reservations@hotel.example, sales@hotel.example" maxLength={1300} />
                </div>
              </SectionCard>

              <SectionCard icon={Info} title="Customer Care Information" subtitle="Mandatory for display on TriponX.">
                <div className="pbi-compliance">
                  Hotel partners must provide customer care numbers for display to TriponX guests under the Consumer Protection (E-commerce) Rules, 2020.
                </div>
                <TextField label="Customer Care Number" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={64} value={form.customerCareNumber} onChange={(value) => setField('customerCareNumber', sanitizeMobileList(value))} error={errors.customerCareNumber} required hint="Multiple 10-digit numbers can be separated by commas. Must receive SMS and WhatsApp." />
              </SectionCard>
            </>
          ) : null}

          {tab === 'reach' ? (
            <>
              <SectionCard icon={MapPin} title="Property Address" subtitle={reviewed
                ? 'Changes to the address or map pin go live after TriponX reviews them. Guests see the current address until then.'
                : 'Where guests find the property. Drag the pin to the main entrance.'}>
                {reviewed ? (
                  <div className="pbi-notice"><Clock3 size={15} aria-hidden="true" /><span>
                    {addressPending
                      ? 'A new address is waiting for TriponX review. The form shows it; guests still see the current address (right).'
                      : 'Saving a new address sends it to TriponX for review. Guests keep seeing the current address until it is approved.'}
                  </span></div>
                ) : null}
                <div className="pbi-grid">
                  <TextField label="Building / Property Name" value={address.apartmentName} onChange={(value) => setAddressField('apartmentName', value)} error={addressErrors.apartmentName} required maxLength={150} />
                  <TextField label="Street Address (optional)" value={address.streetAddress} onChange={(value) => setAddressField('streetAddress', value)} error={addressErrors.streetAddress} maxLength={200} placeholder="House / plot no., street" />
                  <TextField label="Landmark (optional)" value={address.landmark} onChange={(value) => setAddressField('landmark', value)} error={addressErrors.landmark} maxLength={150} placeholder="e.g. Opposite City Mall" />
                  <TextField label="Area / Locality" value={address.area} onChange={(value) => setAddressField('area', value)} error={addressErrors.area} required maxLength={150} />
                  <TextField label="Pincode" inputMode="numeric" maxLength={6} value={address.pincode} onChange={(value) => setAddressField('pincode', value.replace(/\D/g, '').slice(0, 6))} error={addressErrors.pincode} required placeholder="6-digit pincode" />
                  <TextField label="City" value={address.city} onChange={(value) => setAddressField('city', value)} error={addressErrors.city} required maxLength={80} />
                  <TextField label="State" value={address.state} onChange={(value) => setAddressField('state', value)} error={addressErrors.state} required maxLength={80} />
                  <TextField label="Country" value={address.country} onChange={(value) => setAddressField('country', value)} error={addressErrors.country} required maxLength={80} />
                </div>
                <div className="pbi-map-edit">
                  <LocationMap latitude={pinLatitude} longitude={pinLongitude} onPick={setPin} />
                </div>
                <div className="pbi-map-tools">
                  <button type="button" className="pbi-btn is-light" onClick={findTypedAddress} disabled={Boolean(locating)}><MapPin size={14} aria-hidden="true" />{locating === 'address' ? 'Finding…' : 'Find typed address on map'}</button>
                  <button type="button" className="pbi-btn is-light" onClick={useCurrentLocation} disabled={Boolean(locating)}><LocateFixed size={14} aria-hidden="true" />{locating === 'gps' ? 'Locating…' : 'Use my current location'}</button>
                  <span className="pbi-hint">{address.latitude && address.longitude ? `Pin: ${address.latitude}, ${address.longitude}` : 'Tap the map or drag the pin to place it.'}</span>
                </div>
                {addressErrors.pin ? <span className="pbi-error" role="alert">{addressErrors.pin}</span> : null}
                <label className={`pbi-check-row ${addressErrors.addressConfirmed ? 'has-error' : ''}`}>
                  <input type="checkbox" checked={Boolean(address.addressConfirmed)} onChange={(event) => setAddressField('addressConfirmed', event.target.checked)} />
                  <span><strong>This address and pin are correct</strong><small>Guests use them to reach the property.</small></span>
                </label>
                {addressErrors.addressConfirmed ? <span className="pbi-error" role="alert">{addressErrors.addressConfirmed}</span> : null}
                <div className="pbi-inline-save">
                  {addressStatus ? <div className={`pbi-status ${addressStatus.type}`} role="status">{addressStatus.type === 'success' ? <CheckCircle2 size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}{addressStatus.message}</div> : <span />}
                  <div className="pbi-save-actions">
                    {addressDirty ? <button type="button" className="pbi-btn is-light" onClick={() => { setAddress(savedAddress); setAddressErrors({}); setAddressStatus(null); }}>Undo</button> : null}
                    <button type="button" className="pbi-btn" onClick={saveAddress} disabled={addressSaving || (!addressDirty && !address.addressConfirmed)}>
                      {addressSaving ? 'Saving…' : reviewed ? 'Send address for review' : 'Save address'}
                    </button>
                  </div>
                </div>
              </SectionCard>

              <SectionCard icon={Navigation} title="Vehicle Access" subtitle="Tell guests how close vehicles can get to the entrance.">
                <div className="pbi-options">
                  {[
                    ['yes', 'Yes', 'Vehicles can reach all the way to the property entrance.'],
                    ['no', 'No', 'Guests must get down at a drop-off point some distance away.'],
                  ].map(([value, label, detail]) => (
                    <label className={`pbi-option ${form.vehicleAccess === value ? 'is-selected' : ''}`} key={value}>
                      <input type="radio" name="pbi-vehicle-access" value={value} checked={form.vehicleAccess === value} onChange={() => setField('vehicleAccess', value)} />
                      <span><strong>{label}</strong><small>{detail}</small></span>
                    </label>
                  ))}
                </div>
                {errors.vehicleAccess ? <span className="pbi-error" role="alert">{errors.vehicleAccess}</span> : null}
              </SectionCard>

              <SectionCard icon={Gift} title="Vehicle Types" subtitle="Choose which vehicles can reach the property or nearest drop-off point.">
                <div className="pbi-options">
                  {[
                    ['all', 'All vehicle types', 'Any vehicle can reach the property or nearest drop-off point.'],
                    ['selected', 'Only selected vehicle types', 'Choose from the vehicle types below.'],
                  ].map(([value, label, detail]) => (
                    <label className={`pbi-option ${form.vehicleTypeMode === value ? 'is-selected' : ''}`} key={value}>
                      <input type="radio" name="pbi-vehicle-mode" value={value} checked={form.vehicleTypeMode === value} onChange={() => setField('vehicleTypeMode', value)} />
                      <span><strong>{label}</strong><small>{detail}</small></span>
                    </label>
                  ))}
                </div>
                {errors.vehicleTypeMode ? <span className="pbi-error" role="alert">{errors.vehicleTypeMode}</span> : null}
                {form.vehicleTypeMode === 'selected' ? (
                  <div className="pbi-vehicle-types">
                    {VEHICLE_TYPE_OPTIONS.map((item) => (
                      <label className="pbi-check-row" key={item.id}>
                        <input type="checkbox" checked={form.vehicleTypes.includes(item.id)} onChange={() => toggleVehicleType(item.id)} />
                        <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                      </label>
                    ))}
                    {errors.vehicleTypes ? <span className="pbi-error" role="alert">{errors.vehicleTypes}</span> : null}
                  </div>
                ) : null}
              </SectionCard>

              <SectionCard icon={ClipboardList} title="Directions and Landmarks" subtitle="Help guests find the property safely and easily.">
                <div className="pbi-editor-tools">
                  <button type="button" onClick={() => insertDirection('• ')}>Bullet list</button>
                  <button type="button" onClick={() => insertDirection('1. ')}>Numbered list</button>
                  <button type="button" onClick={() => insertDirection('Step 1: ')}>Step by step</button>
                  <button type="button" className="pbi-sample-link" onClick={() => setField('directions', SAMPLE_DIRECTIONS)}>See a Sample Direction Description</button>
                </div>
                <TextareaField label="Directions" value={form.directions} onChange={(value) => setField('directions', value)} error={errors.directions} required rows={9} maxLength={1200} hint={`${form.directions.trim().length} / 1200 characters · 100–1200 required`} />
                <div className="pbi-compliance">
                  Guests receive directions one day before check-in through WhatsApp and Message Inbox. Directions are also available in the TriponX app and website after booking.
                </div>
              </SectionCard>

              <SectionCard icon={MapPin} title="Nearby Places" subtitle={`Airports, stations and sights near the property (up to ${NEARBY_PLACES_MAX}). Saved with this tab.`}>
                {form.nearbyPlaces.length ? (
                  <div className="pbi-places">
                    {form.nearbyPlaces.map((place, index) => (
                      <div className="pbi-place-row" key={index}>
                        <label className="pbi-field">
                          <span className="pbi-label">Kind</span>
                          <select value={place.kind} onChange={(event) => setPlace(index, 'kind', event.target.value)} aria-label={`Kind of place ${index + 1}`}>
                            {NEARBY_PLACE_KINDS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                          </select>
                        </label>
                        <label className="pbi-field">
                          <span className="pbi-label">Name</span>
                          <input value={place.name} maxLength={100} onChange={(event) => setPlace(index, 'name', event.target.value)} placeholder="e.g. Chhatrapati Shivaji Airport" aria-label={`Name of place ${index + 1}`} />
                        </label>
                        <label className="pbi-field">
                          <span className="pbi-label">Distance (km)</span>
                          <input inputMode="decimal" value={place.distanceKm} maxLength={5} onChange={(event) => setPlace(index, 'distanceKm', event.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 4.5" aria-label={`Distance of place ${index + 1} in km`} />
                        </label>
                        <button type="button" className="pbi-icon-btn" aria-label={`Remove place ${index + 1}`} onClick={() => setField('nearbyPlaces', form.nearbyPlaces.filter((_, i) => i !== index))}><Trash2 size={15} aria-hidden="true" /></button>
                      </div>
                    ))}
                  </div>
                ) : <p className="pbi-hint">No nearby places added yet.</p>}
                {errors.nearbyPlaces ? <span className="pbi-error" role="alert">{errors.nearbyPlaces}</span> : null}
                <button type="button" className="pbi-btn is-light pbi-add-place" disabled={form.nearbyPlaces.length >= NEARBY_PLACES_MAX}
                  onClick={() => setField('nearbyPlaces', [...form.nearbyPlaces, { kind: 'AIRPORT', name: '', distanceKm: '' }])}>
                  <Plus size={14} aria-hidden="true" />Add a nearby place ({form.nearbyPlaces.length}/{NEARBY_PLACES_MAX})
                </button>
              </SectionCard>
            </>
          ) : null}

          <SaveBar onCancel={cancel} onSave={save} saving={saving} disabled={!dirty || (tab === 'details' && !form.authorized)} note={dirty ? 'You have unsaved changes.' : ''} />
          {status ? <div className={`pbi-status ${status.type}`} role="status">{status.type === 'success' ? <CheckCircle2 size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}{status.message}</div> : null}
        </div>

        <aside className="pbi-rail">
          {tab === 'reach' ? (
            <section className="pbi-rail-card">
              <header className="pbi-rail-head"><MapPin size={18} aria-hidden="true" /><h3>{reviewed ? 'Address guests see now' : 'Saved location'}</h3></header>
              <div className="pbi-map-preview">
                {hasPoint ? <LocationMap latitude={latitude} longitude={longitude} onPick={undefined} disabled /> : <div className="pbi-map-empty"><MapPin size={22} aria-hidden="true" /><span>Location not available</span></div>}
              </div>
              <button type="button" className="pbi-btn is-light is-full" onClick={() => setDialog('map')}>Click to View Map</button>
              <div className="pbi-location-rows">
                <div><span>Address</span><strong>{liveAddress || '—'}</strong></div>
                {[
                  ['Latitude', location.latitude],
                  ['Longitude', location.longitude],
                  ['Contact phone', form.hotelPhone],
                  ['Contact email', form.hotelEmail],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value || '—'}</strong>
                    {value ? <button type="button" aria-label={`Copy ${label}`} onClick={() => copyValue(label, value)}><Copy size={14} aria-hidden="true" />{copied === label ? 'Copied' : ''}</button> : null}
                  </div>
                ))}
              </div>
              {addressPending ? <div className="pbi-rail-note"><Clock3 size={16} aria-hidden="true" /><span>A new address is under TriponX review.</span></div> : null}
            </section>
          ) : (
            <section className="pbi-rail-card">
              <header className="pbi-rail-head"><Star size={18} aria-hidden="true" /><h3>Save checklist</h3></header>
              <ul className="pbi-checklist">
                <li className={form.propertyName && form.starRating ? 'is-done' : ''}>Property identity complete</li>
                <li className={form.hotelEmail && form.hotelMobile ? 'is-done' : ''}>Primary contacts available</li>
                <li className={form.checkInTime && form.checkOutBefore ? 'is-done' : ''}>Check-in window configured</li>
                <li className={form.customerCareNumber ? 'is-done' : ''}>Customer care number added</li>
                <li className={form.contactPersonName.trim() ? 'is-done' : ''}>Contact person named</li>
              </ul>
              <div className="pbi-rail-note"><Save size={16} aria-hidden="true" /><span>Save each tab separately. Changes are saved to this property.</span></div>
            </section>
          )}
        </aside>
      </form>

      {dialog && typeof document !== 'undefined' ? createPortal(
        <div className="pbi-modal-backdrop" role="presentation" onClick={() => setDialog(null)}>
          <div className="pbi-modal" role="dialog" aria-modal="true" aria-label="Property location map" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="pbi-modal-close" aria-label="Close" onClick={() => setDialog(null)}><X size={18} aria-hidden="true" /></button>
            <h2>Property Location</h2>
            <p>{liveAddress || 'No address available.'}</p>
            <div className="pbi-map-modal">
              {hasPoint ? <LocationMap latitude={latitude} longitude={longitude} onPick={undefined} disabled /> : <div className="pbi-map-empty"><MapPin size={22} aria-hidden="true" /><span>Location not available</span></div>}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
