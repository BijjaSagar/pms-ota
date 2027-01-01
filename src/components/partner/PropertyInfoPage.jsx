import { ResponsiveSelectField } from './ResponsiveSelectField.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, BedDouble, Building2, CheckCircle2, ClipboardList, Image as ImageIcon, Info, LocateFixed, Lock, MapPin, Navigation, Pencil, Plus, Sparkles, Star, Trash2, Video } from 'lucide-react';
import { TextField } from '../Layout.jsx';
import { PortalModal } from '../profile/PortalModal.jsx';
import { OtpInput, emptyOtp } from '../auth/OtpInput.jsx';
import { IN_PROGRESS_TAB, PARTNER_PATHS, propertiesTab } from './paths.js';
import { PrivateImage } from './PrivateImage.jsx';
import { PropertyLegalForm } from './PropertyLegalForm.jsx';
import { FlagNote, ReviewBanner } from './ReviewFlags.jsx';
import { REVIEW_STEPS, flagsByStep, flagsUnder, reviewOf, stepFlagger } from '../../lib/reviewFlags.js';
import { trackEvent } from '../../lib/analytics/monitoringTracker.js';
import { useAuth } from '../../lib/context/useAuth.js';
import {
  AMENITY_CATEGORIES, CANCELLATION_OPTIONS, EMPTY_ROOMS_INFO, TEXT_MAX, EXTRA_BED_TYPE_OPTIONS,
  IDENTITY_PROOF_OPTIONS, MEAL_OPTIONS, PHOTO_TAG_OPTIONS, POLICY_CATEGORIES, POLICY_CONDITIONAL_FIELDS,
  POLICY_TIME_OPTIONS, POLICY_YES_NO_OPTIONS, PROPERTY_INFO_SECTIONS, PROPERTY_RATINGS, ROOM_AMENITY_ITEMS,
  ROOM_CATEGORIES, ROOM_POOL_AMENITY_IDS, ROOM_SIZE_UNITS, ROOM_TYPE_OPTIONS, ROOM_VIEW_OPTIONS,
  propertyHasPool, visibleRoomAmenityItems, visibleRoomViewOptions,
  validateAmenitiesInfo, validateBasicInfo,
  validateLocationInfo, validatePhotosInfo, validatePoliciesInfo, validateRoomsInfo, PROPERTY_NAME_MAX,
  mobileError, sanitizeMobile, customerCareNumbersError, sanitizeCustomerCareNumbers,
  DIRECTIONS_MAX, EMPTY_REACH_INFO, EXTRA_BED_INCLUSION_OPTIONS, HOTEL_CHAIN_OTHER, MASTER_LISTS,
  MAX_CUSTOMER_CARE_NUMBERS, MIN_CHECK_IN_AGE_OPTIONS, MIN_PROPERTY_PHOTOS, PAYMENT_METHOD_OPTIONS, PET_AREAS,
  PET_CHARGE_FREQUENCIES, PHOTO_CAPTION_MAX, POLICY_OPTIONAL_FIELDS, ROOM_DESCRIPTION_MAX, countPropertyPhotos,
  splitList, validateReachInfo, wordCount,
} from '../../lib/data/partner.js';
import { CURRENCY_OPTIONS, HOTEL_CHAIN_OPTIONS, SAMPLE_DIRECTIONS, TIMEZONE_OPTIONS, VEHICLE_TYPE_OPTIONS } from '../../lib/data/basicInformation.js';
import {
  IMAGE_ACCEPT, IMAGE_MAX_BYTES, IMAGE_TYPES, VIDEO_ACCEPT, videoFileProblem, amenitiesFromApi, deleteMedia,
  deleteRoom, formErrors, locationFromApi, photosFromApi, requestContactOtp, sameEmail,
  sameMobile, getAmenities, saveAmenities, saveAmenityAnswers, setCover, setImageTag as saveImageTag, submitProperty,
  uploadImage, uploadVideo, usePrivateUrl, verifyContactOtp,
} from '../../lib/api/properties.js';
import {
  getInclusions, getInformation, getRules, reachFromApi, saveGalleryOrder,
  saveMediaDetails, saveWizardBasic, saveWizardLocation, saveWizardPolicies, saveWizardPoliciesDraft, saveWizardReach,
  saveWizardRoom, wizardBasicFromApi, wizardPoliciesFromApi, wizardRoomFromApi,
} from '../../lib/api/propertyWizardExtras.js';
import {
  BedRows, ChipChecks, Collapsible, NearbyPlacesEditor, NoticesPanel, RestaurantsPanel, RoomRatePlansPanel,
} from './WizardExtras.jsx';
import { isValidEmail } from '../../lib/utils/validation.js';
import { OTP_LENGTH, todayOtp } from '../../lib/utils/otp.js';
import { LocationMap } from './LocationMap.jsx';
import { ERROR_FIELD, revealFirstError as revealError } from '../../lib/utils/revealError.js';
import { addressToLocationFields, buildAddressQuery, forwardGeocodeAddressInfo, getCurrentCoordinates, GPS_GOOD_ACCURACY_METERS, isAddressMapReady, reverseGeocode } from '../../lib/utils/location.js';
import '../../styles/auth.css';
import '../../styles/partner.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const RESEND_SECONDS = 60;
// Names used in messages from the API ("Email must be verified first.").
const FIELD_LABELS = {
  propertyName: 'Property name', rating: 'Rating', builtYear: 'Built year', bookingSince: 'Booking year',
  channelManager: 'Channel manager', providerName: 'Provider name', email: 'Email', mobile: 'Mobile number', landline: 'Landline',
  apartmentName: 'Building name', area: 'Area', pincode: 'Pincode', country: 'Country', state: 'State', city: 'City',
  addressConfirmed: 'Address', roomType: 'Room type', roomView: 'Room view', roomSize: 'Room size', roomSizeUnit: 'Size unit',
  roomName: 'Room name', roomCount: 'Number of rooms', bedType: 'Bed type', maxGuests: 'Max guests',
  bathroomCount: 'Number of bathrooms', mealOption: 'Meal option', pricePerGuest: 'Room-only price per room', checkInTime: 'Check-in time',
  checkOutTime: 'Check-out time', cancellationPolicy: 'Cancellation policy', identityProofs: 'Identity proof',
  infantFoodItems: 'Food items', adultExtraBedType: 'Extra bed type', breakfastPrice: 'Breakfast price',
  lunchPrice: 'Lunch price', dinnerPrice: 'Dinner price', coverImage: 'Cover image',
  // Added 26 Dec 2026.
  displayName: 'Display name', description: 'Description', hotelChain: 'Hotel chain', floorCount: 'Number of floors',
  restaurantCount: 'Number of restaurants', currency: 'Currency', timezone: 'Time zone', contactPersonName: 'Contact person',
  contactPersonDesignation: 'Designation', whatsappMobile: 'WhatsApp number', customerCareNumbers: 'Customer care number',
  phones: 'Phone', emails: 'Email', websites: 'Website', streetAddress: 'Street address', landmark: 'Landmark',
  vehicleAccess: 'Vehicle access', vehicleTypeMode: 'Vehicle types', vehicleTypes: 'Vehicle types', directions: 'Directions',
  nearbyPlaces: 'Nearby places', beds: 'Beds', alternateBeds: 'Alternate beds', baseAdults: 'Base adults', maxAdults: 'Maximum adults',
  baseChildren: 'Base children', maxChildren: 'Maximum children', maxOccupancy: 'Maximum occupancy', maxExtraBeds: 'Extra beds',
  extraAdultRate: 'Extra adult charge', childRate: 'Paid child charge', minNights: 'Minimum nights', smokingAllowed: 'Smoking',
  kidExtraBedType: 'Extra bed type for kids', adultMattressCharge: 'Adult extra bed charge', childMattressCharge: 'Child extra bed charge',
  sameCityIdsAllowed: 'Local IDs', petTypes: 'Pet types', petChargeAmount: 'Pet charge', petChargeFrequency: 'Pet charge frequency',
  maxPets: 'Maximum pets', infantFoodOptions: 'Infant food', extraBedInclusion: 'Extra bed inclusion', freeMaxAge: 'Free-stay age',
  paidMaxAge: 'Paid child age', graceHours: 'Grace period hours', graceMinLeadDays: 'Days before check-in',
  earlyCheckInFee: 'Early check-in fee', lateCheckOutFee: 'Late check-out fee', minCheckInAge: 'Minimum check-in age',
  securityDepositAmount: 'Security deposit', paymentMethodsAtHotel: 'Payment methods', photoCount: 'Photos',
};
const SECTION_ERROR_TEXT = 'Fix the highlighted fields, then save again.';

// The "place" a pin belongs to. Building name and locality are left out on purpose (see pinFixedForRef).
const placeKey = (info) => ['pincode', 'city', 'state', 'country']
  .map((key) => String(info?.[key] ?? '').trim().toLowerCase()).join('|');

// Metres between two points (haversine) — decides whether a typed building name still applies after a drag.
function distanceMeters(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const SAME_BUILDING_METERS = 120;
// Last Rooms tab ("Amenities for room"): the only step that shows "Save rooms"; every tab before it shows Next.
// (Was length - 2, which put Save on "Meal plan, rate & inventory" and made it validate the unopened amenities tab.)
const ROOM_LAST_INPUT_INDEX = ROOM_CATEGORIES.length - 1;

const AMENITY_CATEGORIES_PER_PAGE = 3;
const POLICY_CATEGORIES_PER_PAGE = 3;
const POLICY_PAGES = (() => {
  const pages = [];
  for (let i = 0; i < POLICY_CATEGORIES.length; i += POLICY_CATEGORIES_PER_PAGE) {
    pages.push(POLICY_CATEGORIES.slice(i, i + POLICY_CATEGORIES_PER_PAGE));
  }
  return pages;
})();
const wizardDraftKey = (propertyId, section) => `triponx:wizard-draft:${propertyId}:${section}`;
function readWizardDraft(propertyId, section) {
  try {
    const raw = window.localStorage?.getItem(wizardDraftKey(propertyId, section));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeWizardDraft(propertyId, section, data) {
  try {
    window.localStorage?.setItem(wizardDraftKey(propertyId, section), JSON.stringify(data));
  } catch { /* ignore storage quota / private mode */ }
}
function clearWizardDraft(propertyId, section) {
  try {
    window.localStorage?.removeItem(wizardDraftKey(propertyId, section));
  } catch { /* ignore */ }
}

const policyDraftKey = (propertyId) => `triponx:policies-draft:${propertyId}`;
function readPolicyDraft(propertyId) {
  try {
    const raw = window.localStorage?.getItem(policyDraftKey(propertyId))
      ?? window.sessionStorage?.getItem(policyDraftKey(propertyId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writePolicyDraft(propertyId, info) {
  try {
    window.localStorage?.setItem(policyDraftKey(propertyId), JSON.stringify(info));
  } catch { /* ignore storage quota / private mode */ }
}
function clearPolicyDraft(propertyId) {
  try {
    window.localStorage?.removeItem(policyDraftKey(propertyId));
    window.sessionStorage?.removeItem(policyDraftKey(propertyId));
  } catch { /* ignore */ }
}

const roomDraftKey = (propertyId, roomKey = 'new') => `triponx:room-draft:${propertyId}:${roomKey}`;
function readRoomDraft(propertyId, roomKey = 'new') {
  try {
    const raw = window.localStorage?.getItem(roomDraftKey(propertyId, roomKey))
      ?? window.sessionStorage?.getItem(roomDraftKey(propertyId, roomKey));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeRoomDraft(propertyId, roomKey, info) {
  try {
    window.localStorage?.setItem(roomDraftKey(propertyId, roomKey || 'new'), JSON.stringify(info));
  } catch { /* ignore storage quota / private mode */ }
}
function clearRoomDraft(propertyId, roomKey = 'new') {
  try {
    window.localStorage?.removeItem(roomDraftKey(propertyId, roomKey || 'new'));
    window.sessionStorage?.removeItem(roomDraftKey(propertyId, roomKey || 'new'));
  } catch { /* ignore */ }
}

function getAmenityPages() {
  const pages = [];
  for (let i = 0; i < AMENITY_CATEGORIES.length; i += AMENITY_CATEGORIES_PER_PAGE) {
    pages.push(AMENITY_CATEGORIES.slice(i, i + AMENITY_CATEGORIES_PER_PAGE));
  }
  return pages;
}

function isAmenityCategoryComplete(category, info) {
  return category.items.every((item) => {
    const value = info?.[category.id]?.[item.id];
    return value === 'yes' || value === 'no';
  });
}

function getInitialAmenityPageState(info) {
  const pages = getAmenityPages();
  const firstIncompletePage = pages.findIndex((page) => page.some((category) => !isAmenityCategoryComplete(category, info)));
  const index = firstIncompletePage === -1 ? Math.max(0, pages.length - 1) : firstIncompletePage;
  return {
    activePage: index,
    unlockedPage: index,
  };
}

function getInitialRoomCategoryState(info, hasPool = true) {
  const errors = validateRoomsInfo(info, { hasPool });
  const firstIncompleteIndex = ROOM_CATEGORIES.findIndex((category) => category.fields.some((field) => Boolean(errors[field])));
  const rawIndex = firstIncompleteIndex === -1 ? ROOM_LAST_INPUT_INDEX : firstIncompleteIndex;
  const index = Math.min(rawIndex, ROOM_LAST_INPUT_INDEX);
  return {
    activeCategoryId: ROOM_CATEGORIES[index]?.id ?? ROOM_CATEGORIES[0].id,
    unlockedIndex: index,
  };
}

function OtpModal({ field, value, resendAfter, initialError, onClose, onResend, onVerify }) {
  const [code, setCode] = useState(emptyOtp);
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(resendAfter);
  const [otpKey, setOtpKey] = useState(0);
  const label = field === 'email' ? 'email address' : 'mobile number';

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const entered = code.join('');
    if (entered.length !== OTP_LENGTH) { setError(`Enter the ${OTP_LENGTH}-digit code.`); return; }
    setBusy(true);
    try {
      await onVerify(entered); // closes this popup
    } catch (problem) {
      setError(toUserMessage(problem, { fallback: 'That code didn’t work. Please try again.', context: 'auth' }));
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const sent = await onResend();
      setCode(emptyOtp());
      setResendIn(sent.resendAfterSeconds ?? RESEND_SECONDS);
      setOtpKey((key) => key + 1);
    } catch (problem) {
      setError(toUserMessage(problem, { fallback: 'Could not send a new code. Please try again.', context: 'auth' }));
      if (problem.retryAfterSeconds) setResendIn(problem.retryAfterSeconds);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalModal title={`Verify ${label}`} onClose={onClose}>
      <span className="auth pi-otp-auth-marker" aria-hidden="true" />
      <div className="pi-otp">
        <p className="pi-otp-text">Enter the {OTP_LENGTH}-digit code sent to <strong>{value}</strong>.</p>
        {import.meta.env.DEV && <p className="pi-otp-demo">Development code: <strong>{todayOtp()}</strong></p>}
        <form onSubmit={submit} noValidate>
          <OtpInput key={otpKey} value={code} onChange={(next) => { setCode(next); setError(''); }} invalid={Boolean(error)} />
          {error && <p className="field-error pi-otp-error" role="alert">{error}</p>}
          <div className="pi-otp-actions">
            <button type="button" className="btn btn-light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : 'Verify'}</button>
          </div>
          <div className="pi-otp-resend">
            {resendIn > 0
              ? <span className="muted-xs">Resend code in {resendIn}s</span>
              : <button type="button" className="pi-otp-link" onClick={resend} disabled={busy}>Resend code</button>}
          </div>
        </form>
      </div>
    </PortalModal>
  );
}

function VerifiedField({ field, label, value, onChange, error, flag, verified, onVerify, required = false, ...props }) {
  const id = `pi-verify-${field}`;
  const errorId = `${id}-error`;
  return (
    <div className={`form-field pi-verify-field ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''}`}>
      <label className="pi-verify-label" htmlFor={id}>{label}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</label>
      <div className="pi-verify-input">
        <input
          id={id}
          value={value}
          onChange={onChange}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          {...props}
        />
        <button type="button" className={`btn btn-mini pi-verify-btn ${verified ? 'is-done' : ''}`} onClick={onVerify} disabled={verified}>
          {verified && <CheckCircle2 size={14} aria-hidden="true" />}
          {verified ? 'Verified' : 'Verify'}
        </button>
      </div>
      {error && <span id={errorId} className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </div>
  );
}

function PolicyYesNo({ name, legend, value, onChange, error, flag, compact = false, required = false }) {
  const errorId = `${name}-error`;
  return (
    <fieldset className={`pi-field pi-policy-yesno ${compact ? 'is-compact' : ''} ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''}`} aria-describedby={error ? errorId : undefined}>
      <legend className="pi-label">{legend}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</legend>
      <div className="pi-segments pi-policy-segments">
        {POLICY_YES_NO_OPTIONS.map(([option, label]) => (
          <label key={option} className={`pi-segment ${value === option ? 'is-on' : ''}`}>
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
      {error && <span id={errorId} className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </fieldset>
  );
}

function PolicyRadioList({ name, options, value, onChange, error, flag }) {
  const errorId = `${name}-error`;
  return (
    <fieldset className={`pi-field pi-policy-radio-field ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''}`} aria-describedby={error ? errorId : undefined}>
      <legend className="sr-only">Cancellation policy</legend>
      <div className={`pi-policy-radio-list ${error ? 'has-error' : ''}`}>
        {options.map(([option, label]) => (
          <label key={option} className={`pi-policy-radio ${value === option ? 'is-on' : ''}`}>
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            <span className="pi-policy-radio-dot" aria-hidden="true" />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error && <span id={errorId} className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </fieldset>
  );
}

// flagCounts: { basic: 2, … } = review flags per step ("Fix 2" in the step list).
function ProgressRail({ basicComplete, locationComplete, amenitiesComplete, roomsComplete, photosComplete, policiesComplete, legalComplete, activeSection, onSelect, flagCounts = {} }) {
  const completed = Number(basicComplete)
    + Number(basicComplete && locationComplete)
    + Number(basicComplete && locationComplete && amenitiesComplete)
    + Number(basicComplete && locationComplete && amenitiesComplete && roomsComplete)
    + Number(basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete)
    + Number(basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete)
    + Number(basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete && legalComplete);
  const total = PROPERTY_INFO_SECTIONS.length;
  const stepsRef = useRef(null);

  // Phones: the step list scrolls sideways -> keep the current step in view. Only the list scrolls
  // (scrollIntoView would also move the page). No-op when the list isn't scrollable (tablet/desktop column).
  useEffect(() => {
    const list = stepsRef.current;
    const current = list?.querySelector('.pi-step.is-current');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    const l = list.getBoundingClientRect();
    const c = current.getBoundingClientRect();
    list.scrollTo({ left: list.scrollLeft + (c.left - l.left) - (l.width - c.width) / 2, behavior: 'smooth' });
  }, [activeSection]);

  return (
    <aside className="pi-rail" aria-label="Property information progress">
      <div className="pi-rail-head">
        <span className="pi-rail-eyebrow">Listing setup</span>
        <h2 className="pi-rail-title">Property information</h2>
        <div className="pi-progress" role="progressbar" aria-label="Sections completed" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={total}>
          <span style={{ width: `${(completed / total) * 100}%` }} />
        </div>
        <p className="pi-progress-label">{completed} of {total} sections complete</p>
      </div>
      <ol className="pi-steps" ref={stepsRef}>
        {PROPERTY_INFO_SECTIONS.map((section, index) => {
          const isBasic = section.id === 'basic';
          const isLocation = section.id === 'location';
          const isAmenities = section.id === 'amenities';
          const isRooms = section.id === 'rooms';
          const isPhotos = section.id === 'photos';
          const isPolicies = section.id === 'policies';
          const isLegal = section.id === 'legal';
          const done = (isBasic && basicComplete)
            || (isLocation && basicComplete && locationComplete)
            || (isAmenities && basicComplete && locationComplete && amenitiesComplete)
            || (isRooms && basicComplete && locationComplete && amenitiesComplete && roomsComplete)
            || (isPhotos && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete)
            || (isPolicies && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete)
            || (isLegal && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete && legalComplete);
          const locked = !isBasic
            && !(isLocation && basicComplete)
            && !(isAmenities && basicComplete && locationComplete)
            && !(isRooms && basicComplete && locationComplete && amenitiesComplete)
            && !(isPhotos && basicComplete && locationComplete && amenitiesComplete && roomsComplete)
            && !(isPolicies && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete)
            && !(isLegal && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete);
          const active = section.id === activeSection;
          const stateClass = done ? 'is-done' : locked ? 'is-locked' : 'is-unlocked';
          const toFix = flagCounts[section.id] ?? 0;

          return (
            <li key={section.id} className={`pi-step ${stateClass} ${active ? 'is-current' : ''} ${toFix ? 'has-flags' : ''}`} aria-current={active ? 'step' : undefined}>
              <button type="button" className="pi-step-btn" aria-disabled={locked || undefined} onClick={() => onSelect(section.id)}>
                <span className="pi-step-dot" aria-hidden="true">
                  {done ? <CheckCircle2 size={16} /> : locked ? <Lock size={14} /> : index + 1}
                </span>
                <span className="pi-step-body">
                  <span className="pi-step-name">{section.label}</span>
                  {toFix > 0 && <span className="rf-step-badge">Fix {toFix}</span>}
                  <span className="pi-step-note">
                    {done ? 'Complete' : active && !locked ? 'In progress' : !locked && (isLocation || isAmenities || isRooms || isPhotos || isPolicies || isLegal) ? 'Ready to complete' : null}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

function SectionCard({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="pi-card">
      <div className="pi-card-head">
        <span className="pi-card-icon"><Icon size={20} aria-hidden="true" /></span>
        <div>
          <h3 className="pi-card-title">{title}</h3>
          <p className="pi-card-sub">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function VideoPreview({ path, type }) {
  const [wanted, setWanted] = useState(false);
  const { url, failed } = usePrivateUrl(wanted ? path : '');
  if (url) return <video className="pi-video-preview" src={url} controls preload="metadata" />;
  return (
    <button type="button" className="btn btn-light" onClick={() => setWanted(true)} disabled={wanted && !failed} data-type={type}>
      {failed ? 'Could not load' : wanted ? 'Loading…' : 'Preview'}
    </button>
  );
}

export function PropertyInfoPage({ property, onPropertyChange }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const propertyId = property.id;
  const saved = (section) => property.completedSections.includes(section);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const autoGeocodeRequestRef = useRef(0);
  const currentLocationRequestRef = useRef(0);
  const lastAutoGeocodedQueryRef = useRef('');
  const coverInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const initialBasicDraft = useMemo(() => readWizardDraft(propertyId, 'basic'), [propertyId]);
  const initialLocationDraft = useMemo(() => readWizardDraft(propertyId, 'location'), [propertyId]);
  const initialAmenitiesDraft = useMemo(() => readWizardDraft(propertyId, 'amenities'), [propertyId]);
  const initialPoliciesDraft = useMemo(() => readPolicyDraft(propertyId), [propertyId]);
  const basicDirtyRef = useRef(Boolean(initialBasicDraft));
  const locationDirtyRef = useRef(Boolean(initialLocationDraft));
  const amenitiesDirtyRef = useRef(Boolean(initialAmenitiesDraft));
  const roomDirtyRef = useRef(false);
  const policiesDirtyRef = useRef(Boolean(initialPoliciesDraft));

  const [info, setInfo] = useState(() => {
    const base = wizardBasicFromApi(property.basic, user);
    if (!initialBasicDraft) return base;
    const merged = { ...base, ...initialBasicDraft };
    return {
      ...merged,
      emailVerified: sameEmail(merged.email, property.basic.verifiedEmail),
      mobileVerified: sameMobile(merged.mobile, property.basic.verifiedMobile),
    };
  });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [basicComplete, setBasicComplete] = useState(saved('basic'));
  // Continue at the first unfinished step.
  const [activeSection, setActiveSection] = useState(() => PROPERTY_INFO_SECTIONS.find(({ id }) => !saved(id))?.id ?? 'legal');
  const [otp, setOtp] = useState(null); // { field, value, resendAfter, error }
  const otpBusyRef = useRef(false);
  // Pin placed by hand (drag / tap / GPS / saved draft): remember which place (pincode, city, state, country) it
  // belongs to. While those stay the same, edits to the other fields (building name, locality) never move the pin
  // back to the address's rough geocode point. Changing the place itself re-places the pin.
  const pinFixedForRef = useRef(null);
  const [locationInfo, setLocationInfo] = useState(() => {
    const base = locationFromApi(property.location);
    const initial = initialLocationDraft?.location ? { ...base, ...initialLocationDraft.location } : base;
    if (initial.latitude && initial.longitude) pinFixedForRef.current = placeKey(initial); // saved pin is trusted
    return initial;
  });
  const [pinAddress, setPinAddress] = useState(''); // full address of the pin, shown under the map
  const [locationErrors, setLocationErrors] = useState({});
  // How to reach + nearby places (Location step), saved with PUT .../information/reach.
  const [reachInfo, setReachInfo] = useState(() => (
    initialLocationDraft?.reach ? { ...EMPTY_REACH_INFO, ...initialLocationDraft.reach } : { ...EMPTY_REACH_INFO }
  ));
  const [reachErrors, setReachErrors] = useState({});
  const reachTouchedRef = useRef(Boolean(initialLocationDraft?.reach));
  // Amenities: Free / Paid + details of the "Yes" ones, and the restaurants.
  const [restaurants, setRestaurants] = useState([]);
  // Rules view (GET .../information/rules): child age, grace period, pets, house policies, notices. null until loaded.
  const [rulesView, setRulesView] = useState(null);
  const [inclusionsView, setInclusionsView] = useState(null);
  const policiesTouchedRef = useRef(Boolean(initialPoliciesDraft));

  // Values the property detail does not carry: loaded once. A failure only leaves those fields empty.
  useEffect(() => {
    let alive = true;
    const ok = () => alive && mountedRef.current;
    getInformation(propertyId)
      .then((data) => { if (ok() && !reachTouchedRef.current && data?.reach) setReachInfo(reachFromApi(data.reach)); })
      .catch(() => {});
    getAmenities(propertyId)
      .then((data) => {
        if (!ok()) return;
        setRestaurants(data?.restaurants ?? []);
      })
      .catch(() => {});
    getRules(propertyId)
      .then((data) => {
        if (!ok()) return;
        setRulesView(data);
        if (!policiesTouchedRef.current) setPoliciesInfo(wizardPoliciesFromApi(property.policies, data));
      })
      .catch(() => {});
    getInclusions(propertyId).then((data) => { if (ok()) setInclusionsView(data); }).catch(() => {});
    return () => { alive = false; };
    // Once per property: later changes live in this page's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);
  const [locationComplete, setLocationComplete] = useState(saved('location'));
  const [mapError, setMapError] = useState('');
  const [locating, setLocating] = useState(false);
  const [geocodingAddress, setGeocodingAddress] = useState(false);
  const [pinLookup, setPinLookup] = useState(false); // pin moved -> looking up its address
  const pinLookupRequestRef = useRef(0);
  const [amenitiesInfo, setAmenitiesInfo] = useState(() => {
    const base = amenitiesFromApi(property.amenities);
    if (!initialAmenitiesDraft) return base;
    return Object.fromEntries(AMENITY_CATEGORIES.map(({ id }) => [
      id,
      { ...(base[id] ?? {}), ...(initialAmenitiesDraft[id] ?? {}) },
    ]));
  });
  const amenityPages = getAmenityPages();
  const initialAmenityPage = getInitialAmenityPageState(amenitiesInfo);
  const [activeAmenityPage, setActiveAmenityPage] = useState(initialAmenityPage.activePage);
  const [amenityUnlockedPage, setAmenityUnlockedPage] = useState(initialAmenityPage.unlockedPage);
  const [amenitiesErrors, setAmenitiesErrors] = useState({});
  const [amenitiesComplete, setAmenitiesComplete] = useState(saved('amenities'));
  // Groups saved with "Save & next" before the step was finished: load those answers, so setup carries on from
  // the first unanswered page instead of starting again. (A finished step already comes with the property.)
  const amenityTouchedRef = useRef(Boolean(initialAmenitiesDraft));
  useEffect(() => {
    if (property.completedSections.includes('amenities')) return undefined;
    let alive = true;
    getAmenities(propertyId)
      .then((data) => {
        // The partner already started answering on this visit: keep what is on screen.
        if (!alive || !mountedRef.current || amenityTouchedRef.current) return;
        const answers = new Map((data?.answers ?? []).map((answer) => [answer.code, answer.available ? 'yes' : 'no']));
        if (!answers.size) return;
        const restored = Object.fromEntries(AMENITY_CATEGORIES.map(({ id, items }) => [
          id,
          Object.fromEntries(items.filter((item) => answers.has(item.id)).map((item) => [item.id, answers.get(item.id)])),
        ]));
        setAmenitiesInfo(restored);
        const start = getInitialAmenityPageState(restored);
        setActiveAmenityPage(start.activePage);
        setAmenityUnlockedPage(start.unlockedPage);
      })
      .catch(() => { /* nothing saved yet, or offline: the partner just answers again */ });
    return () => { alive = false; };
    // Once per property: later answers live in this page's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);

  const activePageCategories = amenityPages[activeAmenityPage] ?? [];
  const isLastAmenityPage = activeAmenityPage >= amenityPages.length - 1;
  const countAmenityAnswers = (category) => category.items.filter(
    (item) => amenitiesInfo[category.id]?.[item.id] === 'yes' || amenitiesInfo[category.id]?.[item.id] === 'no',
  ).length;
  const countPageAmenityAnswers = (categories) => categories.reduce((sum, category) => sum + countAmenityAnswers(category), 0);
  const countPageAmenityItems = (categories) => categories.reduce((sum, category) => sum + category.items.length, 0);
  // Rooms: a list of saved room types; `editingRoom` is null (the list), 'new', or the id being changed.
  const rooms = property.rooms;
  const [editingRoom, setEditingRoom] = useState(() => (rooms.length ? null : 'new'));
  // TriponX review ("Changes needed"): flags per step and a lookup per form (lib/reviewFlags.js).
  const review = reviewOf(property);
  const stepFlags = useMemo(() => flagsByStep(review), [review]);
  const flagCounts = useMemo(() => Object.fromEntries(Object.entries(stepFlags).map(([step, list]) => [step, list.length])), [stepFlags]);
  const fBasic = useMemo(() => stepFlagger(review, 'basic'), [review]);
  const fLoc = useMemo(() => stepFlagger(review, 'location'), [review]);
  const fAm = useMemo(() => stepFlagger(review, 'amenities'), [review]);
  const fPhoto = useMemo(() => stepFlagger(review, 'photos'), [review]);
  const fPol = useMemo(() => stepFlagger(review, 'policies'), [review]);
  const fRoom = useMemo(() => stepFlagger(review, `rooms.${editingRoom}`), [review, editingRoom]);
  // "Changes needed" round: saving a flagged step marks it fixed. Once every flagged step is saved, the property goes
  // back to TriponX from that step; the partner does not have to go on to Financial & legal and press Submit.
  const fixRound = property.status === 'CHANGES_REQUESTED' && Boolean(review) && review.decision !== 'REJECT';
  const flaggedSteps = REVIEW_STEPS.filter((step) => stepFlags[step].length);
  const reviewFlagCount = Object.values(stepFlags).reduce((sum, list) => sum + list.length, 0);
  const fixedStepsRef = useRef(new Set());
  const fixedAmenityGroupsRef = useRef(new Set());
  const fixedRoomsRef = useRef(new Set());
  const flaggedRoomIds = [...new Set(stepFlags.rooms.map((flag) => flag.fieldKey.split('.')[1]).filter(Boolean))];
  const stepLabel = (step) => PROPERTY_INFO_SECTIONS.find(({ id }) => id === step)?.label ?? step;
  // Call after a step saved. Not a fix round (or a step with no flag): just open `nextSection`, as before.
  const finishStep = async (step, nextSection) => {
    if (!fixRound || !flaggedSteps.includes(step)) {
      goToSection(nextSection);
      return;
    }
    fixedStepsRef.current.add(step);
    const remaining = flaggedSteps.filter((flagged) => !fixedStepsRef.current.has(flagged));
    if (remaining.length) {
      goToSection(remaining[0]);
      setNotice({ kind: 'success', text: `Saved. Still to fix: ${remaining.map(stepLabel).join(', ')}.` });
      return;
    }
    try {
      await submitProperty(propertyId);
      trackEvent({ actionName: 'PROPERTY_SUBMITTED_FOR_REVIEW', moduleName: 'PARTNER_HUB', recordType: 'PROPERTY', recordId: propertyId });
      if (mountedRef.current) navigate(propertiesTab(IN_PROGRESS_TAB), { replace: true });
    } catch (error) {
      if (!mountedRef.current) return;
      // Something else still blocks Submit (e.g. a document): Financial & legal lists it.
      goToSection('legal');
      setNotice({ kind: 'error', text: `Your changes are saved, but the property could not be sent for review: ${toUserMessage(error, { fallback: 'please try again.' })}` });
    }
  };
  const hasPropertyPool = useMemo(() => propertyHasPool(amenitiesInfo), [amenitiesInfo]);
  const roomViewOptions = visibleRoomViewOptions(hasPropertyPool);
  const roomAmenityItems = visibleRoomAmenityItems(hasPropertyPool);
  const initialNewRoomInfo = useMemo(() => {
    const base = { ...EMPTY_ROOMS_INFO, beds: [{ bedType: '', count: '1' }], alternateBeds: [], amenities: {} };
    if (rooms.length) return base;
    const draft = readRoomDraft(propertyId, 'new');
    return draft ? { ...base, ...draft } : base;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);
  const [roomsInfo, setRoomsInfo] = useState(() => initialNewRoomInfo);
  const [activeRoomCategoryId, setActiveRoomCategoryId] = useState(() => getInitialRoomCategoryState(initialNewRoomInfo, hasPropertyPool).activeCategoryId);
  const [roomUnlockedIndex, setRoomUnlockedIndex] = useState(() => getInitialRoomCategoryState(initialNewRoomInfo, hasPropertyPool).unlockedIndex);
  const [roomErrors, setRoomErrors] = useState({});
  // Rooms saved before the smoking question existed still need that answer.
  const roomsMissingSmoking = rooms.filter((room) => typeof room.smokingAllowed !== 'boolean');
  const roomsComplete = rooms.length > 0 && roomsMissingSmoking.length === 0;

  const openRoom = (room) => {
    const draftKey = room ? room.id : 'new';
    const base = room ? wizardRoomFromApi(room) : { ...EMPTY_ROOMS_INFO, beds: [{ bedType: '', count: '1' }], alternateBeds: [], amenities: {} };
    const draft = readRoomDraft(propertyId, draftKey);
    const next = draft ? { ...base, ...draft } : base;
    const start = room ? { activeCategoryId: ROOM_CATEGORIES[0].id, unlockedIndex: ROOM_LAST_INPUT_INDEX } : getInitialRoomCategoryState(next, hasPropertyPool);
    setRoomsInfo(next);
    roomDirtyRef.current = Boolean(draft);
    setActiveRoomCategoryId(start.activeCategoryId);
    setRoomUnlockedIndex(start.unlockedIndex);
    setRoomErrors({});
    setEditingRoom(draftKey);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeRoomCategoryIndex = ROOM_CATEGORIES.findIndex((category) => category.id === activeRoomCategoryId);
  const activeRoomCategory = ROOM_CATEGORIES[activeRoomCategoryIndex] ?? ROOM_CATEGORIES[0];
  const isRoomSaveStep = activeRoomCategoryIndex >= ROOM_LAST_INPUT_INDEX;
  // A detail counts as done when it passes its check (optional ones left empty count too).
  const roomCheck = useMemo(() => validateRoomsInfo(roomsInfo, { hasPool: hasPropertyPool }), [roomsInfo, hasPropertyPool]);
  const countRoomFieldsDone = (category) => category.fields.filter((field) => !roomCheck[field]).length;
  const photosInfo = useMemo(() => photosFromApi(property.photos), [property.photos]);
  const [photoErrors, setPhotoErrors] = useState({});
  // Photos are saved as they are added; the step also needs MIN_PROPERTY_PHOTOS in total.
  const photosComplete = saved('photos') && countPropertyPhotos(photosInfo) >= MIN_PROPERTY_PHOTOS;
  const legalComplete = saved('legal');
  const [coverBusy, setCoverBusy] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [policiesInfo, setPoliciesInfo] = useState(() => {
    const base = wizardPoliciesFromApi(property.policies, null);
    return initialPoliciesDraft ? { ...base, ...initialPoliciesDraft } : base;
  });
  const [activePolicyPage, setActivePolicyPage] = useState(0);
  const [policyErrors, setPolicyErrors] = useState({});
  const [policiesComplete, setPoliciesComplete] = useState(saved('policies'));

  const activePolicyPageCategories = POLICY_PAGES[activePolicyPage] ?? [];
  const isLastPolicyPage = activePolicyPage >= POLICY_PAGES.length - 1;
  // Only the questions that apply now: a follow-up shows up (and counts) once its
  // parent answer reveals it, and optional fields never count. So a tab starts at 0/n.
  const policyFieldsInPlay = (category) => category.fields.filter((field) => (
    !POLICY_OPTIONAL_FIELDS.has(field)
    && !(POLICY_CONDITIONAL_FIELDS[field] && !POLICY_CONDITIONAL_FIELDS[field](policiesInfo))
  ));
  const countPolicyFieldsDone = (category) => policyFieldsInPlay(category).filter((field) => {
    if (Array.isArray(policiesInfo[field])) return policiesInfo[field].length > 0;
    return String(policiesInfo[field] ?? '').trim().length > 0;
  }).length;
  const countPolicyPageDone = (categories) => categories.reduce((sum, category) => sum + countPolicyFieldsDone(category), 0);
  const countPolicyPageTotal = (categories) => categories.reduce((sum, category) => sum + policyFieldsInPlay(category).length, 0);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return [
      ['', 'Select built year'],
      ...Array.from({ length: current - 1899 }, (_, index) => {
        const year = String(current - index);
        return [year, year];
      }),
    ];
  }, []);
  const bookingYears = useMemo(() => {
    const current = new Date().getFullYear();
    return [
      ['', 'Select booking year'],
      ...Array.from({ length: current - 1899 }, (_, index) => {
        const year = String(current - index);
        return [year, year];
      }),
    ];
  }, []);
  const selectedRating = Number(info.rating);
  const locationCoordinates = useMemo(() => {
    if (!locationInfo.latitude || !locationInfo.longitude) return null;
    const latitude = Number(locationInfo.latitude);
    const longitude = Number(locationInfo.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { latitude, longitude };
  }, [locationInfo.latitude, locationInfo.longitude]);
  const addressQuery = useMemo(
    () => buildAddressQuery(locationInfo),
    [locationInfo.apartmentName, locationInfo.area, locationInfo.pincode, locationInfo.city, locationInfo.state, locationInfo.country],
  );
  const addressReady = useMemo(
    () => isAddressMapReady(locationInfo),
    [locationInfo.apartmentName, locationInfo.area, locationInfo.pincode, locationInfo.city, locationInfo.state, locationInfo.country],
  );
  const mapBusy = locating || geocodingAddress || pinLookup;

  useEffect(() => {
    const requestId = ++autoGeocodeRequestRef.current;
    if (activeSection !== 'location' || !addressReady || !addressQuery) {
      setGeocodingAddress(false);
      return undefined;
    }
    const queryKey = addressQuery.toLowerCase();
    if (lastAutoGeocodedQueryRef.current === queryKey) return undefined;
    // Hand-placed pin and the place (pincode/city/state/country) unchanged: building / locality edits keep the pin.
    if (pinFixedForRef.current !== null && pinFixedForRef.current === placeKey(locationInfo)) return undefined;
    const timer = setTimeout(async () => {
      setGeocodingAddress(true);
      setMapError('');
      try {
        const coordinates = await forwardGeocodeAddressInfo(locationInfo);
        if (requestId !== autoGeocodeRequestRef.current) return;
        lastAutoGeocodedQueryRef.current = queryKey;
        pinFixedForRef.current = null; // pin now follows the typed address
        setPinAddress('');
        setLocationInfo((current) => ({
          ...current,
          latitude: String(coordinates.latitude),
          longitude: String(coordinates.longitude),
        }));
      } catch (error) {
        if (requestId !== autoGeocodeRequestRef.current) return;
        setMapError(toUserMessage(error, { fallback: 'We could not place this address on the map. Please try again.' }));
      } finally {
        if (requestId === autoGeocodeRequestRef.current) setGeocodingAddress(false);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [activeSection, addressQuery, addressReady]);

  useEffect(() => () => {
    currentLocationRequestRef.current += 1;
  }, []);

  const setValue = (key, value) => {
    basicDirtyRef.current = true;
    setInfo((current) => ({
      ...current,
      [key]: value,
      // The display name follows the property name until the partner changes it.
      ...(key === 'propertyName' && (!current.displayName.trim() || current.displayName === current.propertyName) ? { displayName: value } : {}),
      // Verified while it is the address / number last proven with a code.
      ...(key === 'email' ? { emailVerified: sameEmail(value, property.basic.verifiedEmail) } : {}),
      ...(key === 'mobile' ? { mobileVerified: sameMobile(value, property.basic.verifiedMobile) } : {}),
    }));
    setErrors((current) => {
      if (!current[key]) return current;
      const { [key]: _removed, ...rest } = current;
      return rest;
    });
    setBasicComplete(false);
    setNotice(null);
  };
  const set = (key) => (event) => setValue(key, event.target.value);

  // Mobile never holds more than 10 characters. A pasted "+91 98765 43210" keeps its 10 digits
  // (a plain maxLength would cut it to "+91 98765 ").
  // Digits only (shared rule): a pasted +91 / 0 prefix is dropped, never more than 10 digits.
  const onMobileChange = (event) => setValue('mobile', sanitizeMobile(event.target.value));
  const onCustomerCareChange = (event) => {
    const formatted = sanitizeCustomerCareNumbers(event.target.value);
    setValue('customerCareNumbers', formatted);
    const parts = formatted.split(',').map((part) => part.trim());
    // Validate completed segments immediately (every segment before a comma, or any 10-digit segment).
    const completed = parts.filter((part, index) => (index < parts.length - 1 ? Boolean(part) : part.length === 10));
    const problem = completed.length ? customerCareNumbersError(completed, { required: false }) : '';
    if (problem) {
      setErrors((current) => ({ ...current, customerCareNumbers: problem }));
    }
  };
  const onCustomerCareBlur = () => {
    if (!String(info.customerCareNumbers ?? '').trim()) return;
    const problem = customerCareNumbersError(info.customerCareNumbers, { required: false });
    setErrors((current) => (problem ? { ...current, customerCareNumbers: problem } : current));
  };

  const setLocationValue = (key, value) => {
    locationDirtyRef.current = true;
    // Typing wins over a pin lookup still in flight (its result would overwrite what was just typed).
    if (key !== 'addressConfirmed') { ++pinLookupRequestRef.current; setPinLookup(false); }
    setLocationInfo((current) => ({ ...current, [key]: value }));
    setLocationErrors((current) => {
      if (!current[key]) return current;
      const { [key]: _removed, ...rest } = current;
      return rest;
    });
    setLocationComplete(false);
    setNotice(null);
    setMapError('');
  };
  const setLocation = (key) => (event) => setLocationValue(key, event.target.value);
  const setReachValue = (key, value) => {
    locationDirtyRef.current = true;
    reachTouchedRef.current = true;
    setReachInfo((current) => ({ ...current, [key]: value }));
    setReachErrors((current) => {
      if (key === 'nearbyPlaces') return Object.fromEntries(Object.entries(current).filter(([field]) => !field.startsWith('nearby')));
      const { [key]: _removed, ...rest } = current;
      return rest;
    });
    setLocationComplete(false);
    setNotice(null);
  };
  const toggleVehicleType = (id) => setReachValue('vehicleTypes', reachInfo.vehicleTypes.includes(id)
    ? reachInfo.vehicleTypes.filter((value) => value !== id) : [...reachInfo.vehicleTypes, id]);

  const toggleLocationConsent = (event) => setLocationValue('addressConfirmed', event.target.checked);

  const setAmenityValue = (categoryId, itemId, value) => {
    amenitiesDirtyRef.current = true;
    amenityTouchedRef.current = true;
    // Some amenities (e.g. WiFi) are listed in several categories: one answer counts for all of them.
    const shared = AMENITY_CATEGORIES.filter(({ items }) => items.some((item) => item.id === itemId)).map(({ id }) => id);
    setAmenitiesInfo((current) => ({
      ...current,
      ...Object.fromEntries(shared.map((id) => [id, { ...(current[id] ?? {}), [itemId]: value }])),
    }));
    setAmenitiesErrors((current) => Object.fromEntries(
      Object.entries(current)
        .map(([id, missing]) => [id, shared.includes(id) ? missing.filter((missingId) => missingId !== itemId) : missing])
        .filter(([, missing]) => missing.length),
    ));
    setAmenitiesComplete(false);
    setNotice(null);
  };

  const changeAmenityPage = (pageIndex) => {
    if (pageIndex === activeAmenityPage) return;
    const savedDraft = saveCurrentSectionDraft('amenities');
    setActiveAmenityPage(pageIndex);
    setNotice(savedDraft ? { kind: 'info', text: 'Unsaved changes saved to draft.' } : null);
  };

  // After Next opens another tab (Amenities / Rooms / Policies): bring the card's top (title + tab row) back into
  // view just under the sticky header, and centre the new tab in the sideways tab row. Without this the page
  // stays scrolled down and the new tab opens at its bottom.
  // Tab row: scroll sideways only (scrollIntoView would also scroll the page and fight our own page scroll).
  const centerTab = (tab) => {
    const row = tab?.closest('.pi-amenity-tabs');
    if (!row) return;
    const r = row.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    row.scrollTo({ left: row.scrollLeft + (t.left - r.left) - (r.width - t.width) / 2, behavior: 'smooth' });
  };
  const headerBottom = () => document.querySelector('.ps-header')?.getBoundingClientRect().bottom ?? 0;
  const scrollPageTo = (top) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  };

  const showNewTab = (tabSelector) => {
    requestAnimationFrame(() => {
      const form = formRef.current;
      const card = form?.querySelector('.pi-card');
      centerTab(form?.querySelector(tabSelector));
      if (!card) return;
      const top = card.getBoundingClientRect().top;
      // Only scroll up (never push the page down when the card top is already visible).
      if (top < headerBottom() + 8) scrollPageTo(window.scrollY + top - headerBottom() - 16);
    });
  };

  // After a failed Save / Next: scroll to the first problem and focus it (shared helper, lib/utils/revealError.js).
  // In tabbed sections the tab row stays in view too when the field still fits on screen with it.
  const DEFAULT_ERROR_TARGET = ERROR_FIELD;
  const revealFirstError = (focusSelector = DEFAULT_ERROR_TARGET, tabSelector = null) => {
    if (tabSelector) requestAnimationFrame(() => centerTab(formRef.current?.querySelector(tabSelector)));
    revealError(formRef.current, { focus: focusSelector, keepInView: '.pi-amenity-tabs' });
  };

  // "Save & next": all 3 categories on this page are saved to the draft at once (Yes and No), so closing the browser loses nothing.
  const goToNextAmenityPage = async () => {
    if (isLastAmenityPage || savingRef.current) return;
    const allMissing = validateAmenitiesInfo(amenitiesInfo);
    const pageErrors = {};
    for (const category of activePageCategories) {
      if (allMissing[category.id]?.length) pageErrors[category.id] = allMissing[category.id];
    }
    if (Object.keys(pageErrors).length) {
      setAmenitiesErrors((current) => ({ ...current, ...pageErrors }));
      revealFirstError('.pi-amenity-row.has-error input', `[data-amenity-page="${activeAmenityPage}"]`);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const answerMap = new Map();
      for (const category of activePageCategories) {
        for (const item of category.items) {
          answerMap.set(item.id, amenitiesInfo[category.id]?.[item.id] === 'yes');
        }
      }
      await saveAmenityAnswers(propertyId, Array.from(answerMap, ([code, available]) => ({ code, available })));
      // Fix round: "Save & next" on flagged groups fixes them; the last flagged group sends the property back for review.
      if (fixRound) {
        let fixedAny = false;
        for (const category of activePageCategories) {
          if (fAm(category.id)) {
            fixedAmenityGroupsRef.current.add(category.id);
            fixedAny = true;
          }
        }
        if (fixedAny) {
          const flaggedGroups = AMENITY_CATEGORIES.filter((category) => fAm(category.id));
          if (flaggedGroups.every((category) => fixedAmenityGroupsRef.current.has(category.id))) {
            if (mountedRef.current) await finishStep('amenities', 'rooms');
            return;
          }
        }
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ kind: 'error', text: toUserMessage(error, { fallback: 'Could not save these answers. Please try again.' }) });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
    if (!mountedRef.current) return;
    const nextPage = activeAmenityPage + 1;
    const clearedIds = new Set([
      ...activePageCategories.map((c) => c.id),
      ...(amenityPages[nextPage] ?? []).map((c) => c.id),
    ]);
    setAmenitiesErrors((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !clearedIds.has(id))));
    setAmenityUnlockedPage((current) => Math.max(current, nextPage));
    setActiveAmenityPage(nextPage);
    setNotice({ kind: 'success', text: 'Saved to draft.' });
    showNewTab(`[data-amenity-page="${nextPage}"]`);
  };

  const onAmenityTabKeyDown = (event, index) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = index >= amenityUnlockedPage ? 0 : index + 1;
    else if (event.key === 'ArrowLeft') nextIndex = index <= 0 ? amenityUnlockedPage : index - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = amenityUnlockedPage;
    if (nextIndex === null || nextIndex < 0 || nextIndex > amenityUnlockedPage) return;
    event.preventDefault();
    changeAmenityPage(nextIndex);
    formRef.current?.querySelector(`[data-amenity-page="${nextIndex}"]`)?.focus();
  };

  const setRoomValue = (key, value) => {
    roomDirtyRef.current = true;
    setRoomsInfo((current) => ({ ...current, [key]: value }));
    setRoomErrors((current) => {
      if (!current[key]) return current;
      const { [key]: _removed, ...rest } = current;
      return rest;
    });
    setNotice(null);
  };
  const setRoom = (key) => (event) => setRoomValue(key, event.target.value);

  // A "No" hides its follow-up questions: their answers and errors are cleared (lists keep [], ages keep defaults).
  const setPolicyValue = (key, value) => {
    policiesDirtyRef.current = true;
    policiesTouchedRef.current = true;
    const next = { ...policiesInfo, [key]: value };
    const hidden = Object.entries(POLICY_CONDITIONAL_FIELDS).filter(([field, shown]) => field !== key && !shown(next)).map(([field]) => field);
    hidden.forEach((field) => {
      if (Array.isArray(next[field])) next[field] = [];
      else if (!['graceHours', 'graceMinLeadDays', 'freeMaxAge', 'paidMaxAge'].includes(field)) next[field] = '';
    });
    setPoliciesInfo(next);
    setPolicyErrors((current) => [key, ...hidden].reduce((next, errorKey) => {
      const { [errorKey]: _removed, ...rest } = next;
      return rest;
    }, current));
    setPoliciesComplete(false);
    setNotice(null);
  };
  const setPolicy = (key) => (event) => setPolicyValue(key, event.target.value);
  const setPolicyChoice = (key) => (value) => setPolicyValue(key, value);
  const toggleIdentityProof = (value) => {
    const selected = Array.isArray(policiesInfo.identityProofs) ? policiesInfo.identityProofs : [];
    setPolicyValue('identityProofs', selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  };

  const setRoomAmenityValue = (itemId, value) => {
    roomDirtyRef.current = true;
    setRoomsInfo((current) => ({
      ...current,
      amenities: { ...(current.amenities ?? {}), [itemId]: value },
    }));
    setRoomErrors((current) => {
      const missing = current.amenities;
      if (!missing?.includes(itemId)) return current;
      const remaining = missing.filter((id) => id !== itemId);
      const { amenities: _removed, ...rest } = current;
      return remaining.length ? { ...rest, amenities: remaining } : rest;
    });
    setNotice(null);
  };

  const changeRoomCategory = (categoryId) => {
    if (categoryId === activeRoomCategoryId) return;
    const savedDraft = saveCurrentSectionDraft('rooms');
    setActiveRoomCategoryId(categoryId);
    setRoomErrors({});
    setNotice(savedDraft ? { kind: 'info', text: 'Unsaved changes saved to draft.' } : null);
  };

  const goToNextRoomCategory = () => {
    if (isRoomSaveStep) return;
    // Like Amenities & Policies: Save & next checks this tab's fields, saves the room draft, and moves to the next tab.
    const allErrors = validateRoomsInfo(roomsInfo, { hasPool: hasPropertyPool });
    const tabErrors = Object.fromEntries(Object.entries(allErrors).filter(([field]) => activeRoomCategory.fields.includes(field)));
    if (Object.keys(tabErrors).length) {
      setRoomErrors(tabErrors);
      revealFirstError('.pi-amenity-panel .has-error input, .pi-amenity-panel .has-error select, .pi-amenity-panel .has-error button');
      return;
    }
    writeRoomDraft(propertyId, editingRoom || 'new', roomsInfo);
    const nextIndex = activeRoomCategoryIndex + 1;
    const nextCategory = ROOM_CATEGORIES[nextIndex];
    setRoomUnlockedIndex((current) => Math.max(current, nextIndex));
    setActiveRoomCategoryId(nextCategory.id);
    setRoomErrors({});
    setNotice({ kind: 'success', text: 'Saved to draft.' });
    showNewTab(`[data-room-tab="${nextCategory.id}"]`);
  };

  const onRoomFormKeyDown = (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || isRoomSaveStep) return;
    const tagName = event.target?.tagName;
    if (tagName === 'BUTTON' || tagName === 'TEXTAREA') return;
    event.preventDefault();
    goToNextRoomCategory();
  };

  const onRoomTabKeyDown = (event, index) => {
    let nextIndex = null;
    const lastIndex = roomUnlockedIndex;
    if (event.key === 'ArrowRight') nextIndex = index >= lastIndex ? 0 : index + 1;
    else if (event.key === 'ArrowLeft') nextIndex = index <= 0 ? lastIndex : index - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = lastIndex;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextCategory = ROOM_CATEGORIES[nextIndex];
    changeRoomCategory(nextCategory.id);
    formRef.current?.querySelector(`[data-room-tab="${nextCategory.id}"]`)?.focus();
  };

  const goToNextPolicyPage = async () => {
    if (isLastPolicyPage || savingRef.current) return;
    const allErrors = validatePoliciesInfo(policiesInfo);
    const pageFieldSet = new Set(activePolicyPageCategories.flatMap((category) => category.fields));
    const pageErrors = Object.fromEntries(Object.entries(allErrors).filter(([field]) => pageFieldSet.has(field)));
    if (Object.keys(pageErrors).length) {
      setPolicyErrors((current) => ({ ...current, ...pageErrors }));
      revealFirstError(`.pi-policy-yesno.has-error input, .pi-policy-radio-list.has-error input, .pi-policy-check-field.has-error input, ${DEFAULT_ERROR_TARGET}`, `[data-policy-page="${activePolicyPage}"]`);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    try {
      writePolicyDraft(propertyId, policiesInfo);
      await saveWizardPoliciesDraft(propertyId, policiesInfo, activePolicyPageCategories.map((c) => c.id));
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ kind: 'error', text: toUserMessage(error, { fallback: 'Could not save this page to draft. Please try again.' }) });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
    if (!mountedRef.current) return;
    const nextPage = activePolicyPage + 1;
    setPolicyErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !pageFieldSet.has(field))));
    setActivePolicyPage(nextPage);
    setNotice({ kind: 'success', text: 'Saved to draft.' });
    showNewTab(`[data-policy-page="${nextPage}"]`);
  };

  // Enter in a text box on an earlier page would submit the whole section and flag pages not opened yet.
  // Before the last page, Enter saves and moves to the next page instead.
  const onPolicyFormKeyDown = (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || isLastPolicyPage) return;
    const tagName = event.target?.tagName;
    if (tagName === 'BUTTON' || tagName === 'TEXTAREA') return;
    event.preventDefault();
    goToNextPolicyPage();
  };

  const onPolicyTabKeyDown = (event, index) => {
    let nextIndex = null;
    const lastIndex = POLICY_PAGES.length - 1;
    if (event.key === 'ArrowRight') nextIndex = index === lastIndex ? 0 : index + 1;
    else if (event.key === 'ArrowLeft') nextIndex = index === 0 ? lastIndex : index - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = lastIndex;
    if (nextIndex === null) return;
    event.preventDefault();
    setActivePolicyPage(nextIndex);
    formRef.current?.querySelector(`[data-policy-page="${nextIndex}"]`)?.focus();
  };

  const useCurrentLocation = async () => {
    const requestId = ++currentLocationRequestRef.current;
    ++autoGeocodeRequestRef.current;
    ++pinLookupRequestRef.current;
    setPinLookup(false);
    setMapError('');
    setGeocodingAddress(false);
    setLocating(true);
    try {
      const coordinates = await getCurrentCoordinates();
      if (requestId !== currentLocationRequestRef.current) return;
      const result = await reverseGeocode(coordinates);
      if (requestId !== currentLocationRequestRef.current) return;
      const fields = addressToLocationFields(result);
      const approximate = Number.isFinite(coordinates.accuracy) && coordinates.accuracy > GPS_GOOD_ACCURACY_METERS;
      const accuracyMeters = Number.isFinite(coordinates.accuracy) ? Math.max(1, Math.round(coordinates.accuracy)) : null;
      const accuracyLabel = accuracyMeters ? `about ${accuracyMeters} m` : 'unknown accuracy';
      const next = {
        ...locationInfo,
        ...fields,
        latitude: String(coordinates.latitude),
        longitude: String(coordinates.longitude),
        addressConfirmed: false,
      };
      lastAutoGeocodedQueryRef.current = buildAddressQuery(next).toLowerCase();
      pinFixedForRef.current = placeKey(next); // GPS pin is precise: field edits must not move it
      setPinAddress(typeof result.display_name === 'string' ? result.display_name : '');
      setLocationInfo(next);
      locationDirtyRef.current = true;
      setLocationErrors({});
      setLocationComplete(false);
      setNotice({
        kind: approximate ? 'info' : 'success',
        text: approximate
          ? `Approximate location (${accuracyLabel}). Check the autofilled details and save.`
          : accuracyMeters
            ? `Location detected within ${accuracyLabel}. Check the autofilled details and save.`
            : 'Location detected. Check the autofilled details and save.',
      });
    } catch (error) {
      if (requestId !== currentLocationRequestRef.current) return;
      setMapError(toUserMessage(error, { fallback: 'We could not detect your location. Please try again or enter the address manually.' }));
    } finally {
      if (requestId === currentLocationRequestRef.current) setLocating(false);
    }
  };

  // Pin dragged / map tapped: keep the exact spot, then fill the address fields from it (map -> fields).
  // Fields typed by hand still move the pin (fields -> map, the debounced effect above).
  const onMapPick = async ({ latitude, longitude }) => {
    const requestId = ++pinLookupRequestRef.current;
    ++autoGeocodeRequestRef.current; // a pending "address -> pin" lookup must not pull the pin back
    ++currentLocationRequestRef.current;
    setLocating(false);
    setGeocodingAddress(false);
    setMapError('');
    setNotice(null);
    setLocationInfo((current) => ({
      ...current, latitude: String(latitude), longitude: String(longitude), addressConfirmed: false,
    }));
    setLocationComplete(false);
    setPinLookup(true);
    // Where the pin was before this move (decides whether old field values can still apply).
    const before = locationCoordinates;
    // Pin is hand-placed from now on: a slow "address -> pin" lookup or field edits must not pull it back.
    pinFixedForRef.current = placeKey(locationInfo);
    setPinAddress('');
    try {
      const result = await reverseGeocode({ latitude, longitude });
      if (requestId !== pinLookupRequestRef.current) return;
      const fields = addressToLocationFields(result);
      const smallMove = before ? distanceMeters(before, { latitude, longitude }) < SAME_BUILDING_METERS : false;
      setLocationInfo((current) => {
        // Every field follows the pin. When the lookup has no value for a field: a small nudge (same building)
        // keeps what was there; a real move clears it, so an old pincode/city is never left next to a new place.
        const next = { ...current, latitude: String(latitude), longitude: String(longitude), addressConfirmed: false };
        Object.entries(fields).forEach(([key, value]) => {
          if (value) next[key] = value;
          else if (!smallMove) next[key] = '';
        });
        // The fields now describe this pin: don't geocode them again (that would snap the pin to a rougher point).
        lastAutoGeocodedQueryRef.current = buildAddressQuery(next).toLowerCase();
        pinFixedForRef.current = placeKey(next);
        return next;
      });
      setLocationErrors((current) => {
        const rest = { ...current };
        Object.keys(fields).forEach((key) => { if (fields[key]) delete rest[key]; });
        delete rest.addressConfirmed;
        return rest;
      });
      setPinAddress(typeof result.display_name === 'string' ? result.display_name : '');
      setNotice({ kind: 'success', text: 'Address updated from the pin. Check the details below and save.' });
    } catch (error) {
      if (requestId !== pinLookupRequestRef.current) return;
      setMapError(`${toUserMessage(error, { fallback: 'We could not find the address for this pin.' })} The pin is saved; you can type the address yourself.`);
    } finally {
      if (requestId === pinLookupRequestRef.current) setPinLookup(false);
    }
  };

  // "Move pin to the typed address": explicit fields -> map, even when the pin was placed by hand.
  const placePinAtTypedAddress = async () => {
    if (!addressReady) {
      setMapError('Enter a 6-digit pincode and the city first, then we can find it on the map.');
      return;
    }
    const requestId = ++autoGeocodeRequestRef.current;
    ++pinLookupRequestRef.current;
    setPinLookup(false);
    setMapError('');
    setGeocodingAddress(true);
    try {
      const coordinates = await forwardGeocodeAddressInfo(locationInfo);
      if (requestId !== autoGeocodeRequestRef.current) return;
      lastAutoGeocodedQueryRef.current = addressQuery.toLowerCase();
      pinFixedForRef.current = null;
      setPinAddress('');
      setLocationInfo((current) => ({ ...current, latitude: String(coordinates.latitude), longitude: String(coordinates.longitude) }));
      setNotice({ kind: 'info', text: 'Pin moved to the address you typed. Drag it to the exact entrance if needed.' });
    } catch (error) {
      if (requestId !== autoGeocodeRequestRef.current) return;
      setMapError(toUserMessage(error, { fallback: 'We could not place this address on the map. Please try again.' }));
    } finally {
      if (requestId === autoGeocodeRequestRef.current) setGeocodingAddress(false);
    }
  };

  const goToSection = (sectionId) => {
    setActiveSection(sectionId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // One save at a time. Field problems found by the server are shown under their inputs.
  const save = async (request, showErrors, onSaved) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const next = await request();
      if (!mountedRef.current) return;
      onPropertyChange(next);
      // Awaited: after the last fix of a "Changes needed" round, onSaved also sends the property back for review.
      await onSaved(next);
    } catch (error) {
      if (!mountedRef.current) return;
      const found = Object.fromEntries(Object.entries(formErrors(error, FIELD_LABELS)).map(([field, message]) => [field.split('.')[0], message]));
      setNotice({ kind: 'error', text: showErrors && Object.keys(found).length ? SECTION_ERROR_TEXT : toUserMessage(error, { fallback: 'Could not save changes. Please try again.' }) });
      if (showErrors && Object.keys(found).length) {
        showErrors(found);
        revealFirstError();
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  // API field keys of the Basic step -> the form's keys ("customerCareNumbers.1" -> customerCareNumbers).
  const basicApiErrors = (found) => Object.fromEntries(Object.entries(found).map(([field, message]) => {
    const key = field.split('.')[0];
    if (key === 'hotelChain') return [info.hotelChainChoice === HOTEL_CHAIN_OTHER ? 'hotelChainOther' : 'hotelChainChoice', message];
    if (key === 'rating' || key === 'starRating') return ['rating', message];
    return [key, message];
  }));

  const onSubmit = (event) => {
    event.preventDefault();
    const nextErrors = validateBasicInfo(info);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      revealFirstError();
      return;
    }
    save(() => saveWizardBasic(propertyId, info), (found) => setErrors(basicApiErrors(found)), (next) => {
      clearWizardDraft(propertyId, 'basic');
      basicDirtyRef.current = false;
      setInfo(wizardBasicFromApi(next.basic, user));
      setBasicComplete(true);
      // A listed property: a new name or star rating waits for TriponX review.
      if (next.pendingChanges?.some((change) => change.section === 'BASIC_DETAILS')) {
        goToSection('location');
        setNotice({ kind: 'success', text: 'Sent for review. Guests see the new name or star rating once TriponX approves it.' });
        return undefined;
      }
      return finishStep('basic', 'location');
    });
  };

  const onLocationSubmit = (event) => {
    event.preventDefault();
    const nextErrors = validateLocationInfo(locationInfo);
    const nextReachErrors = validateReachInfo(reachInfo);
    setLocationErrors(nextErrors);
    setReachErrors(nextReachErrors);
    if (Object.keys(nextErrors).length || Object.keys(nextReachErrors).length) {
      revealFirstError();
      return;
    }
    // How to reach first: the location save answers with the property, whose step state counts the directions.
    save(async () => {
      await saveWizardReach(propertyId, reachInfo);
      return saveWizardLocation(propertyId, locationInfo);
    }, (found) => {
      const reachKeys = ['vehicleAccess', 'vehicleTypeMode', 'vehicleTypes', 'directions', 'nearbyPlaces'];
      setLocationErrors(Object.fromEntries(Object.entries(found).filter(([field]) => !reachKeys.includes(field))));
      setReachErrors(Object.fromEntries(Object.entries(found).filter(([field]) => reachKeys.includes(field))));
    }, (next) => {
      clearWizardDraft(propertyId, 'location');
      locationDirtyRef.current = false;
      setLocationComplete(true);
      // A listed property: a new address or map pin waits for TriponX review.
      if (next.pendingChanges?.some((change) => change.section === 'LOCATION')) {
        goToSection('amenities');
        setNotice({ kind: 'success', text: 'Sent for review. Guests see the new address once TriponX approves it.' });
        return undefined;
      }
      return finishStep('location', 'amenities');
    });
  };

  const onAmenitiesSubmit = (event) => {
    event.preventDefault();
    const nextErrors = validateAmenitiesInfo(amenitiesInfo);
    setAmenitiesErrors(nextErrors);
    const firstCategory = AMENITY_CATEGORIES.find((category) => nextErrors[category.id]?.length);
    if (firstCategory) {
      const pageIdx = amenityPages.findIndex((page) => page.some((c) => c.id === firstCategory.id));
      const targetPage = pageIdx === -1 ? 0 : pageIdx;
      setActiveAmenityPage(targetPage);
      revealFirstError('.pi-amenity-row.has-error input', `[data-amenity-page="${targetPage}"]`);
      return;
    }
    save(() => saveAmenities(propertyId, amenitiesInfo), null, () => {
      clearWizardDraft(propertyId, 'amenities');
      amenitiesDirtyRef.current = false;
      setAmenitiesComplete(true);
      return finishStep('amenities', 'rooms');
    });
  };

  const onRoomsSubmit = (event) => {
    event.preventDefault();
    const nextErrors = validateRoomsInfo(roomsInfo, { hasPool: hasPropertyPool });
    setRoomErrors(nextErrors);
    const firstField = Object.keys(nextErrors)[0];
    if (firstField) {
      const categoryIndex = ROOM_CATEGORIES.findIndex(({ fields }) => fields.includes(firstField));
      const category = ROOM_CATEGORIES[categoryIndex];
      if (category) {
        setRoomUnlockedIndex((current) => Math.max(current, categoryIndex));
        setActiveRoomCategoryId(category.id);
      }
      setNotice({ kind: 'error', text: 'Complete the highlighted room details before saving.' });
      revealFirstError(`.pi-room-amenity-row.has-error input, ${DEFAULT_ERROR_TARGET}`, category ? `[data-room-tab="${category.id}"]` : null);
      return;
    }
    const roomId = editingRoom === 'new' ? null : editingRoom;
    const payloadInfo = hasPropertyPool
      ? roomsInfo
      : {
          ...roomsInfo,
          amenities: Object.fromEntries(
            Object.entries(roomsInfo.amenities ?? {}).filter(([id]) => !ROOM_POOL_AMENITY_IDS.has(id)),
          ),
        };
    save(() => saveWizardRoom(propertyId, roomId, payloadInfo), (found) => {
      setRoomErrors(found);
      const category = ROOM_CATEGORIES.find(({ fields }) => fields.some((field) => found[field]));
      if (category) setActiveRoomCategoryId(category.id);
    }, () => {
      clearRoomDraft(propertyId, editingRoom || 'new');
      roomDirtyRef.current = false;
      setEditingRoom(null);
      // Fix round: once every flagged room is saved, the Rooms step counts as fixed.
      if (fixRound && roomId && flaggedRoomIds.includes(roomId)) {
        fixedRoomsRef.current.add(roomId);
        if (flaggedRoomIds.every((id) => fixedRoomsRef.current.has(id))) return finishStep('rooms', 'photos');
      }
      setNotice({ kind: 'success', text: `${roomsInfo.roomName.trim()} saved. Add another room type or continue.` });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return undefined;
    });
  };

  const onRemoveRoom = (room) => {
    if (!window.confirm(`Remove ${room.roomName}?`)) return;
    save(() => deleteRoom(propertyId, room.id), null, (next) => {
      if (!next.rooms.length) openRoom(null);
    });
  };

  const clearPhotoError = (key) => setPhotoErrors((current) => {
    if (!current[key]) return current;
    const { [key]: _removed, ...rest } = current;
    return rest;
  });

  // Photo changes are saved one after another, so a slow upload can't overwrite a newer result.
  const photoQueueRef = useRef(Promise.resolve());
  const queuePhoto = (work) => {
    const result = photoQueueRef.current.then(async () => {
      const next = await work();
      if (mountedRef.current) onPropertyChange(next);
      return next;
    });
    photoQueueRef.current = result.catch(() => {});
    return result;
  };
  const photoProblem = (error) => {
    if (!mountedRef.current) return;
    const found = formErrors(error, FIELD_LABELS);
    if (found.coverImage) setPhotoErrors((current) => ({ ...current, coverImage: found.coverImage }));
    setNotice({ kind: 'error', text: found.coverImage ?? toUserMessage(error, { fallback: 'Could not upload the photo. Please try again.' }) });
  };

  const onCoverSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_MAX_BYTES) {
      setNotice({ kind: 'error', text: 'Choose a JPG, PNG or WebP image up to 10 MB for the cover.' });
      return;
    }
    setCoverBusy(true);
    setNotice(null);
    try {
      await queuePhoto(() => uploadImage(propertyId, file, 'cover'));
      clearPhotoError('coverImage');
    } catch (error) {
      photoProblem(error);
    } finally {
      setCoverBusy(false);
    }
  };

  // Uploads several files; keeps going when one is refused and says which.
  const uploadAll = async (files, { accepts, upload, setBusy, rule }) => {
    const valid = files.filter(accepts);
    const problems = valid.length === files.length ? [] : [rule];
    setBusy(true);
    setNotice(null);
    try {
      for (const file of valid) {
        try {
          await queuePhoto(() => upload(file));
        } catch (error) {
          problems.push(`${file.name}: ${toUserMessage(error, { fallback: 'could not be uploaded.' })}`);
          if (error.status === 0 || error.status === 401 || error.status === 409 || error.status === 429) break;
        }
        if (!mountedRef.current) return;
      }
      setPhotoErrors({});
      if (problems.length) setNotice({ kind: 'error', text: problems.join(' ') });
    } finally {
      setBusy(false);
    }
  };

  const onGallerySelected = (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    uploadAll(files, {
      accepts: (file) => IMAGE_TYPES.includes(file.type) && file.size <= IMAGE_MAX_BYTES,
      upload: (file) => uploadImage(propertyId, file, 'gallery'),
      setBusy: setGalleryBusy,
      rule: 'Only JPG, PNG or WebP images up to 10 MB were added.',
    });
  };

  const onVideosSelected = (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    uploadAll(files, {
      accepts: (file) => !videoFileProblem(file), // mp4 / mov / webm up to 100 MB, as in Photos & Videos
      upload: (file) => uploadVideo(propertyId, file),
      setBusy: setVideoBusy,
      rule: 'Only MP4, MOV or WebM videos up to 100 MB were added.',
    });
  };

  const changePhoto = (work, after) => {
    setNotice(null);
    queuePhoto(work).then(() => { if (mountedRef.current) after?.(); }).catch(photoProblem);
  };
  const setImageTag = (id, tag) => {
    if (!tag) return; // the placeholder
    changePhoto(() => saveImageTag(propertyId, id, tag), () => setPhotoErrors({}));
  };
  const setAsCover = (id) => {
    const image = photosInfo.images.find((item) => item.id === id);
    if (!image || photosInfo.coverImage?.id === id) return;
    changePhoto(() => setCover(propertyId, id), () => {
      clearPhotoError('coverImage');
      setNotice({ kind: 'success', text: `${image.name} set as cover.` });
    });
  };
  const removeCover = () => changePhoto(() => setCover(propertyId, null), () => clearPhotoError('coverImage'));
  const removeImage = (id) => changePhoto(() => deleteMedia(propertyId, id), () => setPhotoErrors({}));
  const removeVideo = removeImage;

  // Caption (saved when the box is left) and "shows room / restaurant" link of a gallery photo.
  const [captionDrafts, setCaptionDrafts] = useState({});
  const captionOf = (image) => captionDrafts[image.id] ?? image.caption ?? '';
  const saveCaption = (image, index) => {
    const draft = captionDrafts[image.id];
    if (draft === undefined || draft.trim() === (image.caption ?? '')) return;
    if (draft.length > PHOTO_CAPTION_MAX) {
      setPhotoErrors((current) => ({ ...current, [`caption-${index}`]: `Keep the caption under ${PHOTO_CAPTION_MAX} characters.` }));
      return;
    }
    changePhoto(() => saveMediaDetails(propertyId, image.id, { caption: draft.trim() || null }), () => {
      clearPhotoError(`caption-${index}`);
      setCaptionDrafts(({ [image.id]: _saved, ...rest }) => rest);
    });
  };
  const linkOptions = useMemo(() => [
    ['', 'Whole property'],
    ...rooms.map((room) => [`room:${room.id}`, `Room · ${room.roomName}`]),
    ...restaurants.map((row) => [`restaurant:${row.id}`, `Restaurant · ${row.name}`]),
  ], [rooms, restaurants]);
  const linkOf = (image) => (image.roomTypeId ? `room:${image.roomTypeId}` : image.restaurantId ? `restaurant:${image.restaurantId}` : '');
  const setPhotoLink = (image, value) => {
    const [kind, id] = value.split(':');
    changePhoto(() => saveMediaDetails(propertyId, image.id, {
      roomTypeId: kind === 'room' ? id : null,
      restaurantId: kind === 'restaurant' ? id : null,
    }));
  };
  // Up / down in the gallery: the API wants every gallery photo and video, in the new order.
  const movePhoto = (index, step) => {
    const images = photosInfo.images.map((image) => image.id);
    const target = index + step;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];
    changePhoto(() => saveGalleryOrder(propertyId, [...images, ...photosInfo.videos.map((video) => video.id)]));
  };
  const photoTotal = countPropertyPhotos(photosInfo);

  const onPhotosSubmit = (event) => {
    event.preventDefault();
    const nextErrors = validatePhotosInfo(photosInfo);
    setPhotoErrors(nextErrors);
    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      revealFirstError('.pwx-photo-add.is-needed, .pi-photo-block.has-error .pi-upload-zone, .pi-photo-block.has-error select, .pi-photo-card.has-error .pi-responsive-select-trigger, .pi-photo-card.has-error input, .pi-video-row.has-error input');
      return;
    }
    // Already on the server; nothing more to send.
    setNotice(null);
    if (fixRound && flaggedSteps.includes('photos')) {
      // Sending it back for review takes a moment: one click only.
      if (savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      finishStep('photos', 'policies').finally(() => {
        savingRef.current = false;
        if (mountedRef.current) setSaving(false);
      });
      return;
    }
    goToSection('policies');
  };

  const onPoliciesSubmit = (event) => {
    event.preventDefault();
    const nextErrors = validatePoliciesInfo(policiesInfo);
    setPolicyErrors(nextErrors);
    const firstField = Object.keys(nextErrors)[0];
    if (firstField) {
      const pageIdx = POLICY_PAGES.findIndex((page) => page.some(({ fields }) => fields.includes(firstField)));
      const targetPage = pageIdx === -1 ? 0 : pageIdx;
      setActivePolicyPage(targetPage);
      revealFirstError(`.pi-policy-yesno.has-error input, .pi-policy-radio-list.has-error input, .pi-policy-check-field.has-error input, ${DEFAULT_ERROR_TARGET}`, `[data-policy-page="${targetPage}"]`);
      return;
    }
    save(() => saveWizardPolicies(propertyId, policiesInfo), (found) => {
      setPolicyErrors(found);
      const pageIdx = POLICY_PAGES.findIndex((page) => page.some(({ fields }) => fields.some((field) => found[field])));
      if (pageIdx !== -1) setActivePolicyPage(pageIdx);
    }, (next) => {
      clearPolicyDraft(propertyId);
      policiesDirtyRef.current = false;
      // Keep the answers on screen (they include what the Rules endpoints saved); refresh the rules view quietly.
      getRules(propertyId).then((data) => { if (mountedRef.current) setRulesView(data); }).catch(() => {});
      setPoliciesComplete(true);
      return finishStep('policies', 'legal');
    });
  };

  // Persist unsaved edits on the current step to draft whenever the partner moves back or leaves without clicking Save.
  const saveCurrentSectionDraft = (section = activeSection) => {
    let savedAny = false;
    if (section === 'basic' && basicDirtyRef.current) {
      writeWizardDraft(propertyId, 'basic', info);
      savedAny = true;
      if (Object.keys(validateBasicInfo(info)).length === 0) {
        saveWizardBasic(propertyId, info)
          .then((next) => {
            clearWizardDraft(propertyId, 'basic');
            basicDirtyRef.current = false;
            if (mountedRef.current) onPropertyChange(next);
          })
          .catch(() => { /* local draft already saved */ });
      }
    } else if (section === 'location' && locationDirtyRef.current) {
      writeWizardDraft(propertyId, 'location', { location: locationInfo, reach: reachInfo });
      savedAny = true;
      if (Object.keys(validateLocationInfo(locationInfo)).length === 0) {
        saveWizardLocation(propertyId, locationInfo)
          .then((next) => {
            if (mountedRef.current) onPropertyChange(next);
          })
          .catch(() => { /* local draft already saved */ });
      }
    } else if (section === 'amenities' && amenitiesDirtyRef.current) {
      writeWizardDraft(propertyId, 'amenities', amenitiesInfo);
      savedAny = true;
      const answerMap = new Map();
      for (const category of AMENITY_CATEGORIES) {
        for (const item of category.items) {
          const val = amenitiesInfo[category.id]?.[item.id];
          if (val === 'yes' || val === 'no') answerMap.set(item.id, val === 'yes');
        }
      }
      if (answerMap.size > 0) {
        saveAmenityAnswers(propertyId, Array.from(answerMap, ([code, available]) => ({ code, available })))
          .catch(() => { /* local draft already saved */ });
      }
    } else if (section === 'rooms' && editingRoom && roomDirtyRef.current) {
      writeRoomDraft(propertyId, editingRoom, roomsInfo);
      savedAny = true;
    } else if (section === 'policies' && policiesDirtyRef.current) {
      writePolicyDraft(propertyId, policiesInfo);
      savedAny = true;
    }
    return savedAny;
  };

  const saveDraftRef = useRef(saveCurrentSectionDraft);
  saveDraftRef.current = saveCurrentSectionDraft;
  useEffect(() => {
    const onBeforeUnload = () => { saveDraftRef.current(); };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      saveDraftRef.current();
    };
  }, []);

  const selectSection = (sectionId) => {
    if (sectionId === activeSection) return;
    const canOpen = sectionId === 'basic'
      || (sectionId === 'location' && basicComplete)
      || (sectionId === 'amenities' && basicComplete && locationComplete)
      || (sectionId === 'rooms' && basicComplete && locationComplete && amenitiesComplete)
      || (sectionId === 'photos' && basicComplete && locationComplete && amenitiesComplete && roomsComplete)
      || (sectionId === 'policies' && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete)
      || (sectionId === 'legal' && basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete);
    if (!canOpen) {
      setNotice(null);
      return;
    }
    const savedDraft = saveCurrentSectionDraft(activeSection);
    setActiveSection(sectionId);
    setNotice(savedDraft ? { kind: 'info', text: 'Unsaved changes saved to draft.' } : null);
  };

  // Banner "step" link: open it (if unlocked) and bring its form into view.
  const openFlaggedStep = (sectionId) => {
    selectSection(sectionId);
    requestAnimationFrame(() => {
      const card = document.querySelector('.pi-content .pi-card');
      if (card) scrollPageTo(window.scrollY + card.getBoundingClientRect().top - headerBottom() - 16);
    });
  };

  const openVerify = (field) => {
    const valid = field === 'email' ? isValidEmail(info.email) : !mobileError(info.mobile);
    if (!valid) {
      const message = field === 'email' ? 'Enter a valid email address.' : mobileError(info.mobile);
      setErrors((current) => ({ ...current, [field]: message }));
      revealFirstError(`#pi-verify-${field}`);
      return;
    }
    setNotice(null);
    sendOtp(field, info[field]);
  };

  const sendOtp = async (field, value) => {
    if (otpBusyRef.current) return;
    otpBusyRef.current = true;
    try {
      const sent = await requestContactOtp(propertyId, field, value);
      if (mountedRef.current) setOtp({ field, value, resendAfter: sent.resendAfterSeconds ?? RESEND_SECONDS, error: '' });
    } catch (error) {
      if (!mountedRef.current) return;
      const found = formErrors(error, FIELD_LABELS);
      if (error.status === 429) {
        // A code was sent a moment ago and still works: let them enter it.
        setOtp({ field, value, resendAfter: error.retryAfterSeconds ?? RESEND_SECONDS, error: toUserMessage(error, { context: 'auth' }) });
      } else {
        setErrors((current) => ({ ...current, [field]: found[field] ?? toUserMessage(error, { fallback: 'Could not send the code. Please try again.', context: 'auth' }) }));
        revealFirstError(`#pi-verify-${field}`);
      }
    } finally {
      otpBusyRef.current = false;
    }
  };

  const verifyOtpCode = async (code) => {
    const { field, value } = otp;
    const next = await verifyContactOtp(propertyId, field, value, code);
    if (!mountedRef.current) return;
    onPropertyChange(next);
    setInfo((current) => ({ ...current, [`${field}Verified`]: current[field] === value }));
    setErrors((current) => {
      const { [field]: _removed, ...rest } = current;
      return rest;
    });
    setBasicComplete(false);
    setNotice({ kind: 'success', text: `${field === 'email' ? 'Email' : 'Mobile number'} verified.` });
    setOtp(null);
  };

  const photoBusy = activeSection === 'photos' && (coverBusy || galleryBusy || videoBusy);
  const noticeMarkup = notice && (
    <div className={`pi-notice is-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
      {notice.kind === 'success' ? <CheckCircle2 size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
      <span>{notice.text}</span>
    </div>
  );

  return (
    <div className="pi-layout">
      <div className="pi-sidebar">
        <ProgressRail
          basicComplete={basicComplete}
          locationComplete={locationComplete}
          amenitiesComplete={amenitiesComplete}
          roomsComplete={roomsComplete}
          photosComplete={photosComplete}
          policiesComplete={policiesComplete}
          legalComplete={legalComplete}
          activeSection={activeSection}
          onSelect={selectSection}
          flagCounts={flagCounts}
        />
      </div>
      <div className="pi-content">
        {/* With flags: the box shows only on a step that has something to fix, listing that step's fixes
            (flags the page can't place go on Basic info). Rejected, or a message with no flags: on every step. */}
        {(property.status === 'CHANGES_REQUESTED' || property.status === 'REJECTED') && (
          !fixRound || !reviewFlagCount ? (
            <ReviewBanner review={review} status={property.status} fallbackNote={property.reviewNote} onOpenStep={openFlaggedStep} />
          ) : (stepFlags[activeSection]?.length > 0 || (activeSection === 'basic' && stepFlags.other.length > 0)) && (
            <ReviewBanner review={review} status={property.status} fallbackNote={property.reviewNote}
              onlySteps={activeSection === 'basic' ? ['basic', 'other'] : [activeSection]} />
          )
        )}
        {activeSection === 'location' ? (
          <>
            {noticeMarkup}
            <form ref={formRef} noValidate onSubmit={onLocationSubmit}>
              <SectionCard icon={MapPin} title="Property location" subtitle="Where guests will find your property.">
                {/* Two-way: drag the pin / tap the map -> fields fill in; type the address -> pin moves */}
                <LocationMap
                  latitude={locationCoordinates?.latitude}
                  longitude={locationCoordinates?.longitude}
                  onPick={onMapPick}
                  disabled={locating}
                >
                  <div className="pi-map-tools">
                    <button type="button" className="btn btn-light pi-map-action" onClick={useCurrentLocation} disabled={mapBusy}
                      aria-label={locating ? 'Locating' : 'Use my current location'}>
                      <LocateFixed size={16} aria-hidden="true" />
                      <span className="pi-map-action-long">{locating ? 'Locating…' : locationCoordinates ? 'Update to my current location' : 'Use my current location'}</span>
                      <span className="pi-map-action-short" aria-hidden="true">{locating ? 'Locating…' : 'My location'}</span>
                    </button>
                  </div>
                </LocationMap>
                <FlagNote flag={fLoc('pin')} className="rf-note-block" />
                {geocodingAddress && <p className="pi-map-status" role="status">Finding this address on the map…</p>}
                {pinLookup && <p className="pi-map-status" role="status">Finding the address for this pin…</p>}
                {!mapBusy && (pinAddress || (locationCoordinates && addressReady)) && (
                  <div className="pi-map-meta">
                    {pinAddress && (
                      <p className="pi-map-pinned"><MapPin size={14} aria-hidden="true" /><span><strong>Pin is at:</strong> {pinAddress}</span></p>
                    )}
                    {locationCoordinates && addressReady && (
                      <button type="button" className="pi-otp-link pi-map-resync" onClick={placePinAtTypedAddress}>
                        Move pin to the address typed below
                      </button>
                    )}
                  </div>
                )}
                {mapError && <p className="field-error pi-map-error" role="alert">{mapError}</p>}
                <div className="pi-grid pi-location-grid">
                  <TextField
                    full
                    label="Apartment / building name"
                    required
                    value={locationInfo.apartmentName} maxLength={TEXT_MAX.place}
                    onChange={setLocation('apartmentName')}
                    error={locationErrors.apartmentName} flag={fLoc('apartmentName')}
                    autoComplete="address-line1"
                    placeholder="e.g. Casa Azul Tower"
                    disabled={locating}
                  />
                  <TextField full label="Street address (optional)" value={locationInfo.streetAddress} maxLength={200} onChange={setLocation('streetAddress')}
                    error={locationErrors.streetAddress} flag={fLoc('streetAddress')} autoComplete="street-address" placeholder="House / plot no., street" disabled={locating} />
                  <TextField full label="Landmark (optional)" value={locationInfo.landmark} maxLength={150} onChange={setLocation('landmark')}
                    error={locationErrors.landmark} flag={fLoc('landmark')} placeholder="e.g. Opposite City Mall" disabled={locating} />
                  <TextField
                    full
                    label="Area / locality"
                    required
                    value={locationInfo.area} maxLength={TEXT_MAX.place}
                    onChange={setLocation('area')}
                    error={locationErrors.area} flag={fLoc('area')}
                    autoComplete="address-line2"
                    placeholder="e.g. Bandra West"
                    disabled={locating}
                  />
                  <TextField
                    label="Pincode"
                    required
                    value={locationInfo.pincode}
                    onChange={(event) => setLocationValue('pincode', event.target.value.replace(/\D/g, '').slice(0, 6))}
                    error={locationErrors.pincode} flag={fLoc('pincode')}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit pincode"
                    disabled={locating}
                  />
                  <TextField label="Country" required value={locationInfo.country} maxLength={TEXT_MAX.region} onChange={setLocation('country')} error={locationErrors.country} flag={fLoc('country')} autoComplete="country-name" placeholder="India" disabled={locating} />
                  <TextField label="State" required value={locationInfo.state} maxLength={TEXT_MAX.region} onChange={setLocation('state')} error={locationErrors.state} flag={fLoc('state')} autoComplete="address-level1" placeholder="Maharashtra" disabled={locating} />
                  <TextField label="City" required value={locationInfo.city} maxLength={TEXT_MAX.region} onChange={setLocation('city')} error={locationErrors.city} flag={fLoc('city')} autoComplete="address-level2" placeholder="Mumbai" disabled={locating} />
                </div>
                <label className={`pi-consent ${locationErrors.addressConfirmed ? 'has-error' : ''} ${fLoc('addressConfirmed') ? 'has-flag' : ''}`}>
                  <input type="checkbox" checked={locationInfo.addressConfirmed} onChange={toggleLocationConsent} aria-invalid={Boolean(locationErrors.addressConfirmed)} disabled={locating} />
                  <span>I agree to the terms and conditions and confirm that the address provided here is as per the registration or lease document.</span>
                </label>
                {locationErrors.addressConfirmed && <p className="field-error" role="alert">{locationErrors.addressConfirmed}</p>}
                <FlagNote flag={fLoc('addressConfirmed')} className="rf-note-block" />
              </SectionCard>

              <SectionCard icon={Navigation} title="How to reach" subtitle="Guests get these directions before check-in.">
                <div className="pi-grid">
                  {/* Same pills as "Which vehicles can reach it?" below, so the two questions look alike. */}
                  <fieldset className={`pi-field ${reachErrors.vehicleAccess ? 'has-error' : ''} ${fLoc('vehicleAccess') ? 'has-flag' : ''}`}>
                    <legend className="pi-label">Can a vehicle reach the property entrance? <span className="req-mark" aria-hidden="true">*</span></legend>
                    <div className="pi-segments">
                      {[['yes', 'Yes'], ['no', 'No']].map(([value, label]) => (
                        <label key={value} className={`pi-segment ${reachInfo.vehicleAccess === value ? 'is-on' : ''}`}>
                          <input type="radio" name="pi-reach-vehicle" value={value} checked={reachInfo.vehicleAccess === value}
                            onChange={() => setReachValue('vehicleAccess', value)} className="sr-only" aria-invalid={Boolean(reachErrors.vehicleAccess)} />
                          {label}
                        </label>
                      ))}
                    </div>
                    {reachErrors.vehicleAccess && <span className="field-error" role="alert">{reachErrors.vehicleAccess}</span>}
                    <FlagNote flag={fLoc('vehicleAccess')} />
                  </fieldset>
                  <fieldset className={`pi-field ${reachErrors.vehicleTypeMode ? 'has-error' : ''} ${fLoc('vehicleTypeMode') ? 'has-flag' : ''}`}>
                    <legend className="pi-label">Which vehicles can reach it? <span className="req-mark" aria-hidden="true">*</span></legend>
                    <div className="pi-segments">
                      {[['all', 'All vehicles'], ['selected', 'Only some']].map(([value, label]) => (
                        <label key={value} className={`pi-segment ${reachInfo.vehicleTypeMode === value ? 'is-on' : ''}`}>
                          <input type="radio" name="pi-reach-mode" value={value} checked={reachInfo.vehicleTypeMode === value}
                            onChange={() => setReachValue('vehicleTypeMode', value)} className="sr-only" />
                          {label}
                        </label>
                      ))}
                    </div>
                    {reachErrors.vehicleTypeMode && <span className="field-error" role="alert">{reachErrors.vehicleTypeMode}</span>}
                    <FlagNote flag={fLoc('vehicleTypeMode')} />
                  </fieldset>
                  {reachInfo.vehicleTypeMode === 'selected' && (
                    <fieldset className={`pi-field pi-policy-check-field span-all ${reachErrors.vehicleTypes ? 'has-error' : ''} ${fLoc('vehicleTypes') ? 'has-flag' : ''}`}>
                      <legend className="pi-label">Vehicle types <span className="req-mark" aria-hidden="true">*</span></legend>
                      <div className="pi-policy-check-grid">
                        {VEHICLE_TYPE_OPTIONS.map((item) => (
                          <label key={item.id} className={`pi-policy-check ${reachInfo.vehicleTypes.includes(item.id) ? 'is-on' : ''}`} title={item.detail}>
                            <input type="checkbox" checked={reachInfo.vehicleTypes.includes(item.id)} onChange={() => toggleVehicleType(item.id)} />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                      {reachErrors.vehicleTypes && <span className="field-error" role="alert">{reachErrors.vehicleTypes}</span>}
                      <FlagNote flag={fLoc('vehicleTypes')} />
                    </fieldset>
                  )}
                  <TextField full as="textarea" rows={6} label="Directions" required value={reachInfo.directions} maxLength={DIRECTIONS_MAX}
                    onChange={(event) => setReachValue('directions', event.target.value)} error={reachErrors.directions} flag={fLoc('directions')}
                    hint={`${wordCount(reachInfo.directions)} words · at least 10 words · ${reachInfo.directions.trim().length} / ${DIRECTIONS_MAX} characters`}
                    placeholder="From the nearest highway or station: turns, landmarks, where to park." />
                </div>
                <button type="button" className="pi-otp-link" onClick={() => setReachValue('directions', SAMPLE_DIRECTIONS)}>Use a sample to start with</button>
                <Collapsible
                  title="Nearby places (optional)"
                  subtitle="Airport, railway station, attractions… with the distance in km (up to 15)."
                  badge={reachInfo.nearbyPlaces.length ? `${reachInfo.nearbyPlaces.length} added` : null}
                  forceOpen={Object.keys(reachErrors).some((key) => key.startsWith('nearby')) || Boolean(fLoc('nearbyPlaces'))}
                >
                  <FlagNote flag={fLoc('nearbyPlaces')} className="rf-note-block" />
                  <NearbyPlacesEditor places={reachInfo.nearbyPlaces} errors={reachErrors} onChange={(places) => setReachValue('nearbyPlaces', places)} />
                </Collapsible>
              </SectionCard>
              <div className="pi-actions">
                <button type="button" className="btn btn-light" onClick={() => selectSection('basic')}>Back to Basic info</button>
                <button type="submit" className="btn btn-primary" disabled={saving || photoBusy}>{saving ? 'Saving…' : <>Save &amp; continue<ArrowRight size={16} aria-hidden="true" /></>}</button>
              </div>
            </form>
          </>
        ) : activeSection === 'amenities' ? (
          <>
            {noticeMarkup}
            <form ref={formRef} noValidate onSubmit={onAmenitiesSubmit}>
              <SectionCard icon={Sparkles} title="Amenities & services" subtitle="Tell guests what your property offers. Answer Yes or No for every item.">
                <div className="pi-amenity-tabs" role="tablist" aria-label="Amenity pages">
                  {amenityPages.map((pageCategories, pageIndex) => {
                    const selected = pageIndex === activeAmenityPage;
                    const hasError = pageCategories.some((category) => Boolean(amenitiesErrors[category.id]?.length));
                    const flagged = pageCategories.some((category) => Boolean(fAm(category.id)));
                    const locked = pageIndex > amenityUnlockedPage;
                    const pageTitle = pageCategories.map((category) => category.label).join(' · ');
                    return (
                      <button
                        key={pageIndex}
                        type="button"
                        role="tab"
                        id={`pi-amenity-page-${pageIndex}`}
                        data-amenity-page={pageIndex}
                        title={pageTitle}
                        aria-selected={selected}
                        aria-controls="pi-amenity-panel"
                        aria-disabled={locked || undefined}
                        disabled={locked}
                        tabIndex={locked ? -1 : selected ? 0 : -1}
                        className={`pi-amenity-tab ${selected ? 'is-on' : ''} ${hasError ? 'has-error' : ''} ${flagged ? 'has-flag' : ''} ${locked ? 'is-locked' : ''}`}
                        onClick={() => changeAmenityPage(pageIndex)}
                        onKeyDown={(event) => onAmenityTabKeyDown(event, pageIndex)}
                      >
                        {locked && <Lock size={12} aria-hidden="true" />}
                        <span>Page {pageIndex + 1}</span>
                        {flagged && <span className="rf-tab-dot" aria-label="Changes needed" />}
                        <span className="pi-amenity-tab-count">
                          {countPageAmenityAnswers(pageCategories)}/{countPageAmenityItems(pageCategories)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div
                  className="pi-amenity-page-stack"
                  id="pi-amenity-panel"
                  role="tabpanel"
                  aria-labelledby={`pi-amenity-page-${activeAmenityPage}`}
                >
                  {activePageCategories.map((category) => (
                    <div
                      key={category.id}
                      className={`pi-amenity-panel ${fAm(category.id) ? 'has-flag' : ''}`}
                    >
                      <div className="pi-amenity-panel-head">
                        <h4>{category.label}</h4>
                        <span>{countAmenityAnswers(category)} of {category.items.length} answered</span>
                      </div>
                      <FlagNote flag={fAm(category.id)} className="rf-note-block" />
                      <div className="pi-amenity-list">
                        {category.items.map((item) => {
                          const value = amenitiesInfo[category.id]?.[item.id] ?? '';
                          const invalid = amenitiesErrors[category.id]?.includes(item.id);
                          return (
                            <fieldset
                              key={item.id}
                              className={`pi-amenity-row ${invalid ? 'has-error' : ''}`}
                              aria-labelledby={`pi-amenity-label-${category.id}-${item.id}`}
                              aria-describedby={invalid ? `pi-amenity-error-${category.id}-${item.id}` : undefined}
                            >
                              <div className="pi-amenity-name" id={`pi-amenity-label-${category.id}-${item.id}`}>{item.label}</div>
                              <div className="pi-segments pi-amenity-segments">
                                {[['yes', 'Yes'], ['no', 'No']].map(([option, label]) => (
                                  <label key={option} className={`pi-segment ${value === option ? 'is-on' : ''}`}>
                                    <input
                                      type="radio"
                                      name={`pi-amenity-${category.id}-${item.id}`}
                                      value={option}
                                      checked={value === option}
                                      onChange={() => setAmenityValue(category.id, item.id, option)}
                                      className="sr-only"
                                      aria-invalid={Boolean(invalid)}
                                    />
                                    {label}
                                  </label>
                                ))}
                              </div>
                              {invalid && (
                                <span id={`pi-amenity-error-${category.id}-${item.id}`} className="field-error" role="alert">Choose Yes or No.</span>
                              )}
                            </fieldset>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <FlagNote flag={fAm('restaurants')} className="rf-note-block" />
                <Collapsible title="Restaurants (optional)" subtitle="Name, dining modes, cuisines and opening hours of each restaurant." badge={restaurants.length ? `${restaurants.length} added` : null} forceOpen={Boolean(fAm('restaurants'))}>
                  <RestaurantsPanel propertyId={propertyId} restaurants={restaurants} onChange={(view) => setRestaurants(view?.restaurants ?? [])} />
                </Collapsible>
              </SectionCard>
              <div className="pi-actions pi-amenity-actions">
                {activeAmenityPage > 0 ? (
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => {
                      const prevPage = activeAmenityPage - 1;
                      changeAmenityPage(prevPage);
                      showNewTab(`[data-amenity-page="${prevPage}"]`);
                    }}
                    disabled={saving}
                  >
                    Previous
                  </button>
                ) : (
                  <button type="button" className="btn btn-light" onClick={() => selectSection('location')}>Back to Location</button>
                )}
                {/* Different keys = different <button> elements. Without them React reuses the Next button and only
                    flips type to "submit" during the click, so the browser then submits the form and the last tab
                    opens already full of "Choose Yes or No" errors. Same for Rooms and Policies below. */}
                {isLastAmenityPage ? (
                  <button key="save" type="submit" className="btn btn-primary" disabled={saving || photoBusy}>{saving ? 'Saving…' : <>Save amenities<CheckCircle2 size={16} aria-hidden="true" /></>}</button>
                ) : (
                  <button key="next" type="button" className="btn btn-primary" onClick={goToNextAmenityPage} disabled={saving}>{saving ? 'Saving…' : <>Save &amp; next<ArrowRight size={16} aria-hidden="true" /></>}</button>
                )}
              </div>
            </form>
          </>
        ) : activeSection === 'rooms' && editingRoom === null ? (
          <>
            {noticeMarkup}
            <SectionCard icon={Building2} title="Rooms & inventory" subtitle="Every room type guests can book. Add as many as you have.">
              <ul className="pi-room-list">
                {rooms.map((room) => {
                  const roomFlags = flagsUnder(review, `rooms.${room.id}`);
                  const planFlag = roomFlags.find((flag) => flag.fieldKey === `rooms.${room.id}.ratePlans`);
                  return (
                  <li key={room.id} className={`pwx-plan ${roomFlags.length ? 'has-flag' : ''}`}>
                  <div className="pi-video-row">
                    <span className="pi-video-icon"><BedDouble size={18} aria-hidden="true" /></span>
                    <div className="pi-video-meta">
                      <strong>{room.roomName}</strong>
                      {typeof room.smokingAllowed !== 'boolean' && (
                        <span className="field-error" role="alert">Edit this room and answer &quot;Is this a smoking room?&quot;</span>
                      )}
                      {roomFlags.length > 0 && <span className="rf-step-badge">Fix {roomFlags.length}</span>}
                      <small>
                        {ROOM_TYPE_OPTIONS.find(([v]) => v === room.roomType)?.[1] ?? room.roomType}
                        {` · ${room.roomCount} room${room.roomCount === 1 ? '' : 's'} · up to ${room.maxOccupancy ?? room.maxGuests} guest${(room.maxOccupancy ?? room.maxGuests) === 1 ? '' : 's'} · ₹${room.pricePerGuest.toLocaleString('en-IN')} room-only per room / night`}
                      </small>
                    </div>
                    <button type="button" className="btn btn-light" onClick={() => openRoom(room)} disabled={saving}><Pencil size={14} aria-hidden="true" />Edit</button>
                    <button type="button" className="pi-photo-remove" onClick={() => onRemoveRoom(room)} disabled={saving} aria-label={`Remove ${room.roomName}`}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                  {roomFlags.length > 0 && (
                    <ul className="rf-list">
                      {roomFlags.map((flag) => <li key={flag.fieldKey}><strong>{flag.label}</strong>{flag.note ? <> · {flag.note}</> : null}</li>)}
                    </ul>
                  )}
                  <Collapsible
                    title={`Rate plans of ${room.roomName} (optional)`}
                    subtitle="Packages, promotional rates or day use, and what each plan includes."
                    badge={(room.ratePlans ?? []).filter((plan) => !plan.standard).length ? `${(room.ratePlans ?? []).filter((plan) => !plan.standard).length} extra` : null}
                    forceOpen={Boolean(planFlag)}
                  >
                    <FlagNote flag={planFlag} className="rf-note-block" />
                    <RoomRatePlansPanel propertyId={propertyId} room={room} inclusions={inclusionsView}
                      onPropertyChange={(next) => {
                        onPropertyChange(next);
                        getInclusions(propertyId).then((data) => { if (mountedRef.current) setInclusionsView(data); }).catch(() => {});
                      }}
                      onInclusions={setInclusionsView} />
                  </Collapsible>
                  </li>
                  );
                })}
              </ul>
              <button type="button" className="btn btn-light" onClick={() => openRoom(null)} disabled={saving}><Plus size={16} aria-hidden="true" />Add another room type</button>
            </SectionCard>
            <div className="pi-actions pi-amenity-actions">
              <button type="button" className="btn btn-light" onClick={() => selectSection('amenities')}>Back to Amenities</button>
              <button type="button" className="btn btn-primary" onClick={() => {
                if (fixRound && flaggedSteps.includes('rooms')) {
                  if (savingRef.current) return;
                  savingRef.current = true;
                  setSaving(true);
                  setNotice(null);
                  finishStep('rooms', 'photos').finally(() => {
                    savingRef.current = false;
                    if (mountedRef.current) setSaving(false);
                  });
                  return;
                }
                setNotice(null);
                goToSection('photos');
              }} disabled={saving || !roomsComplete}>Continue<ArrowRight size={16} aria-hidden="true" /></button>
            </div>
          </>
        ) : activeSection === 'rooms' ? (
          <>
            {noticeMarkup}
            <form ref={formRef} noValidate onSubmit={onRoomsSubmit} onKeyDown={onRoomFormKeyDown}>
              <SectionCard icon={Building2} title="Rooms & inventory" subtitle="Add the room type, occupancy and in-room details guests need before booking.">
                <div className="pi-amenity-tabs" role="tablist" aria-label="Room categories">
                  {ROOM_CATEGORIES.map((category, index) => {
                    const selected = category.id === activeRoomCategory.id;
                    const hasError = category.fields.some((field) => roomErrors[field]);
                    const flagged = category.fields.some((field) => fRoom(field));
                    const locked = index > roomUnlockedIndex;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        role="tab"
                        id={`pi-room-tab-${category.id}`}
                        data-room-tab={category.id}
                        aria-selected={selected}
                        aria-controls="pi-room-panel"
                        aria-disabled={locked || undefined}
                        disabled={locked}
                        tabIndex={locked ? -1 : selected ? 0 : -1}
                        className={`pi-amenity-tab ${selected ? 'is-on' : ''} ${hasError ? 'has-error' : ''} ${flagged ? 'has-flag' : ''} ${locked ? 'is-locked' : ''}`}
                        onClick={() => changeRoomCategory(category.id)}
                        onKeyDown={(event) => onRoomTabKeyDown(event, index)}
                      >
                        {locked && <Lock size={12} aria-hidden="true" />}
                        <span>{category.label}</span>
                        {flagged && <span className="rf-tab-dot" aria-label="Changes needed" />}
                        <span className="pi-amenity-tab-count">{countRoomFieldsDone(category)}/{category.fields.length}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="pi-amenity-panel" id="pi-room-panel" role="tabpanel" aria-labelledby={`pi-room-tab-${activeRoomCategory.id}`}>
                  <div className="pi-amenity-panel-head">
                    <h4>{activeRoomCategory.label}</h4>
                    <span>{countRoomFieldsDone(activeRoomCategory)} of {activeRoomCategory.fields.length} details added</span>
                  </div>

                  {activeRoomCategory.id === 'roomType' && (
                    <div className="pi-grid pi-room-grid">
                      <ResponsiveSelectField label="Room type" required value={roomsInfo.roomType} onChange={setRoom('roomType')} options={ROOM_TYPE_OPTIONS} error={roomErrors.roomType} flag={fRoom('roomType')} />
                      <ResponsiveSelectField label="Room view" required value={roomsInfo.roomView} onChange={setRoom('roomView')} options={roomViewOptions} error={roomErrors.roomView} flag={fRoom('roomView')} />
                      <TextField label="Room size" required type="number" min="1" value={roomsInfo.roomSize} onChange={setRoom('roomSize')} placeholder="e.g. 350" error={roomErrors.roomSize} flag={fRoom('roomSize')} />
                      <ResponsiveSelectField label="Size unit" required value={roomsInfo.roomSizeUnit} onChange={setRoom('roomSizeUnit')} options={ROOM_SIZE_UNITS} error={roomErrors.roomSizeUnit} flag={fRoom('roomSizeUnit')} />
                      <TextField full label="Display room name" required value={roomsInfo.roomName} maxLength={TEXT_MAX.roomName} onChange={setRoom('roomName')} placeholder="e.g. Sea View Deluxe" error={roomErrors.roomName} flag={fRoom('roomName')} />
                      <TextField label="No. of rooms" required type="number" min="1" value={roomsInfo.roomCount} onChange={setRoom('roomCount')} placeholder="e.g. 12" error={roomErrors.roomCount} flag={fRoom('roomCount')} />
                      <TextField full as="textarea" rows={4} label="Room description (optional)" value={roomsInfo.description} maxLength={ROOM_DESCRIPTION_MAX}
                        onChange={setRoom('description')} error={roomErrors.description} flag={fRoom('description')} hint={`${roomsInfo.description.length} / ${ROOM_DESCRIPTION_MAX} characters`}
                        placeholder="e.g. Spacious room with a queen bed and a city view." />
                    </div>
                  )}

                  {activeRoomCategory.id === 'arrangementOccupancy' && (
                    <div className="pi-grid pi-room-grid pwx-occupancy-grid">
                      <BedRows label={<>Beds in the room <span className="req-mark" aria-hidden="true">*</span></>} rows={roomsInfo.beds} onChange={(rows) => setRoomValue('beds', rows)} error={roomErrors.beds} flag={fRoom('beds')} />
                      <BedRows label="Alternate bed arrangement (optional)" hint="Another way the room can be made up, e.g. 2 single beds instead of 1 double."
                        rows={roomsInfo.alternateBeds} onChange={(rows) => setRoomValue('alternateBeds', rows)} error={roomErrors.alternateBeds} flag={fRoom('alternateBeds')} allowEmpty />
                      <TextField label="Base adults" required type="number" min="1" max="50" inputMode="numeric" value={roomsInfo.baseAdults} onChange={setRoom('baseAdults')} error={roomErrors.baseAdults} flag={fRoom('baseAdults')} hint="Covered by the room rate." />
                      <TextField label="Max adults" required type="number" min="1" max="50" inputMode="numeric" value={roomsInfo.maxAdults} onChange={setRoom('maxAdults')} error={roomErrors.maxAdults} flag={fRoom('maxAdults')} />
                      <TextField label="Base children" required type="number" min="0" max="50" inputMode="numeric" value={roomsInfo.baseChildren} onChange={setRoom('baseChildren')} error={roomErrors.baseChildren} flag={fRoom('baseChildren')} hint="Covered by the room rate." />
                      <TextField label="Max children" required type="number" min="0" max="50" inputMode="numeric" value={roomsInfo.maxChildren} onChange={setRoom('maxChildren')} error={roomErrors.maxChildren} flag={fRoom('maxChildren')} />
                      <TextField label="Maximum occupancy" required type="number" min="1" max="100" inputMode="numeric" value={roomsInfo.maxOccupancy} onChange={setRoom('maxOccupancy')} error={roomErrors.maxOccupancy} flag={fRoom('maxOccupancy')} hint="Most guests (adults + children) in one room." />
                      <PolicyYesNo name="pi-room-extra-beds" legend="Are extra beds allowed?" required value={roomsInfo.extraBedsAllowed} onChange={(value) => setRoomValue('extraBedsAllowed', value)} error={roomErrors.extraBedsAllowed} flag={fRoom('extraBedsAllowed')} />
                      {roomsInfo.extraBedsAllowed === 'yes' && (
                        <TextField label="Most extra beds" required type="number" min="1" max="20" inputMode="numeric" value={roomsInfo.maxExtraBeds} onChange={setRoom('maxExtraBeds')} error={roomErrors.maxExtraBeds} flag={fRoom('maxExtraBeds')} />
                      )}
                    </div>
                  )}

                  {activeRoomCategory.id === 'bathroomDetails' && (
                    <div className="pi-grid pi-room-grid">
                      <TextField label="No. of bathrooms" required type="number" min="1" value={roomsInfo.bathroomCount} onChange={setRoom('bathroomCount')} placeholder="e.g. 1" error={roomErrors.bathroomCount} flag={fRoom('bathroomCount')} />
                      <PolicyYesNo name="pi-room-smoking" legend="Is this a smoking room?" required value={roomsInfo.smokingAllowed} onChange={(value) => setRoomValue('smokingAllowed', value)} error={roomErrors.smokingAllowed} flag={fRoom('smokingAllowed')} />
                    </div>
                  )}

                  {activeRoomCategory.id === 'mealRateInventory' && (
                    <div className="pi-grid pi-room-grid">
                      <ResponsiveSelectField label="Meal option" required value={roomsInfo.mealOption} onChange={setRoom('mealOption')} options={MEAL_OPTIONS} error={roomErrors.mealOption} flag={fRoom('mealOption')} />
                      <TextField label="Room-only price per room (₹ / night)" required type="number" min="1" step="1" value={roomsInfo.pricePerGuest} onChange={setRoom('pricePerGuest')} placeholder="e.g. 3500" error={roomErrors.pricePerGuest} flag={fRoom('pricePerGuest')} />
                      <TextField label="Extra adult charge (₹ / night)" required type="number" min="0" inputMode="decimal" value={roomsInfo.extraAdultRate} onChange={setRoom('extraAdultRate')} error={roomErrors.extraAdultRate} flag={fRoom('extraAdultRate')} hint="Per adult above the base adults. 0 for none." />
                      <TextField label="Paid child charge (₹ / night)" required type="number" min="0" inputMode="decimal" value={roomsInfo.childRate} onChange={setRoom('childRate')} error={roomErrors.childRate} flag={fRoom('childRate')} hint="Per child above the base children. 0 for none." />
                      <TextField label="Minimum nights" required type="number" min="1" max="30" inputMode="numeric" value={roomsInfo.minNights} onChange={setRoom('minNights')} error={roomErrors.minNights} flag={fRoom('minNights')} hint="1 to 30." />
                    </div>
                  )}

                  {activeRoomCategory.id === 'roomAmenities' && (
                    <>
                      <FlagNote flag={fRoom('amenities')} className="rf-note-block" />
                      <div className={`pi-amenity-list pi-room-amenity-list ${fRoom('amenities') ? 'has-flag' : ''}`}>
                        {roomAmenityItems.map((item) => {
                          const value = roomsInfo.amenities?.[item.id] ?? '';
                          const invalid = roomErrors.amenities?.includes(item.id);
                          return (
                            <fieldset
                              key={item.id}
                              className={`pi-amenity-row pi-room-amenity-row ${invalid ? 'has-error' : ''}`}
                              aria-labelledby={`pi-room-amenity-label-${item.id}`}
                            >
                              <div className="pi-amenity-name" id={`pi-room-amenity-label-${item.id}`}>{item.label}</div>
                              <div className="pi-segments pi-amenity-segments">
                                {[['yes', 'Yes'], ['no', 'No']].map(([option, label]) => (
                                  <label key={option} className={`pi-segment ${value === option ? 'is-on' : ''}`}>
                                    <input
                                      type="radio"
                                      name={`pi-room-amenity-${item.id}`}
                                      value={option}
                                      checked={value === option}
                                      onChange={() => setRoomAmenityValue(item.id, option)}
                                      className="sr-only"
                                    />
                                    {label}
                                  </label>
                                ))}
                              </div>
                            </fieldset>
                          );
                        })}
                      </div>
                      {roomErrors.amenities && <span className="field-error" role="alert">Answer Yes or No for every room amenity.</span>}
                    </>
                  )}
                </div>
              </SectionCard>
              <div className="pi-actions pi-amenity-actions">
                {rooms.length > 0
                  ? (
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => {
                        const savedDraft = saveCurrentSectionDraft('rooms');
                        setEditingRoom(null);
                        setNotice(savedDraft ? { kind: 'info', text: 'Unsaved room changes saved to draft.' } : null);
                      }}
                    >
                      Back to rooms
                    </button>
                  )
                  : <button type="button" className="btn btn-light" onClick={() => selectSection('amenities')}>Back to Amenities</button>}
                {isRoomSaveStep ? (
                  <button key="save" type="submit" className="btn btn-primary" disabled={saving || photoBusy}>{saving ? 'Saving…' : <>Save room<CheckCircle2 size={16} aria-hidden="true" /></>}</button>
                ) : (
                  <button key="next" type="button" className="btn btn-primary" onClick={goToNextRoomCategory} disabled={saving}>{saving ? 'Saving…' : <>Save &amp; next<ArrowRight size={16} aria-hidden="true" /></>}</button>
                )}
              </div>
            </form>
          </>
        ) : activeSection === 'photos' ? (
          <>
            {noticeMarkup}
            <form ref={formRef} noValidate onSubmit={onPhotosSubmit}>
              <SectionCard icon={ImageIcon} title="Photos & videos" subtitle="Add a landscape cover, tag gallery images and include optional videos.">
                <p className={`pwx-counter ${photoTotal < MIN_PROPERTY_PHOTOS ? 'is-short' : ''} ${photoErrors.photoCount ? 'has-error' : ''}`} role="status">
                  {photoTotal >= MIN_PROPERTY_PHOTOS ? <CheckCircle2 size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}
                  {photoTotal} of at least {MIN_PROPERTY_PHOTOS} photos added (cover included)
                  {photoTotal < MIN_PROPERTY_PHOTOS ? ` · add ${MIN_PROPERTY_PHOTOS - photoTotal} more` : ''}
                </p>
                {photoErrors.photoCount && <p className="field-error" role="alert">{photoErrors.photoCount}</p>}
                <input ref={coverInputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" aria-label="Choose cover image" onChange={onCoverSelected} />
                <div className={`pi-photo-block ${photoErrors.coverImage ? 'has-error' : ''} ${fPhoto('cover') ? 'has-flag' : ''}`}>
                  <div className="pi-photo-block-head">
                    <div>
                      <h4>Cover image</h4>
                      <p>The wide image guests see first on your property page.</p>
                    </div>
                    <span className="pi-photo-badge">Landscape only</span>
                  </div>
                  {photosInfo.coverImage ? (
                    <div className="pi-cover-preview">
                      <PrivateImage path={photosInfo.coverImage.url} alt="Cover preview" />
                      <div className="pi-cover-actions">
                        <button type="button" className="btn btn-light" onClick={() => coverInputRef.current?.click()} disabled={coverBusy}>Replace</button>
                        <button type="button" className="btn btn-light" onClick={removeCover} disabled={coverBusy}><Trash2 size={15} aria-hidden="true" />Remove</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="pi-upload-zone" onClick={() => coverInputRef.current?.click()} disabled={coverBusy}>
                      <ImageIcon size={26} aria-hidden="true" />
                      <span>{coverBusy ? 'Uploading…' : 'Upload landscape cover image'}</span>
                      <small>JPG, PNG or WebP · wider than it is tall</small>
                    </button>
                  )}
                  {photoErrors.coverImage && <span className="field-error" role="alert">{photoErrors.coverImage}</span>}
                  <FlagNote flag={fPhoto('cover')} className="rf-note-block" />
                </div>

                <div className="pi-photo-block">
                  <input ref={galleryInputRef} type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" aria-label="Add gallery images" onChange={onGallerySelected} />
                  <div className="pi-photo-block-head">
                    <div>
                      <h4>Gallery images</h4>
                      <p>Add images, choose a tag for each one and, if you like, a caption and what it shows. Use the arrows to set the order.</p>
                    </div>
                    <div className="pi-photo-head-actions">
                      <button type="button" className={`btn btn-light pwx-photo-add ${photoTotal < MIN_PROPERTY_PHOTOS ? 'is-needed' : ''}`} onClick={() => galleryInputRef.current?.click()} disabled={galleryBusy}>
                        <ImageIcon size={15} aria-hidden="true" />{galleryBusy ? 'Uploading…' : 'Add images'}
                      </button>
                    </div>
                  </div>
                  {photosInfo.images.length ? (
                    <div className="pi-photo-grid">
                      {photosInfo.images.map((image, index) => {
                        const error = photoErrors[`image-${index}`];
                        const captionError = photoErrors[`caption-${index}`];
                        const isCover = photosInfo.coverImage?.sourceId === image.id;
                        return (
                          <div key={image.id} className={`pi-photo-card ${error || captionError ? 'has-error' : ''} ${fPhoto(image.id) ? 'has-flag' : ''}`}>
                            <div className="pi-photo-thumb">
                              <PrivateImage path={image.url} alt={image.name} />
                              {isCover && <span className="pi-photo-cover-badge"><CheckCircle2 size={12} aria-hidden="true" />Cover</span>}
                              <button type="button" className="pi-photo-remove" onClick={() => removeImage(image.id)} aria-label={`Remove ${image.name}`}>
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </div>
                            <div className="pi-photo-card-body">
                              <span className="pi-photo-name" title={image.name}>{image.name}</span>
                              <FlagNote flag={fPhoto(image.id)} />
                              <ResponsiveSelectField
                                label="Tag"
                                value={image.tag}
                                onChange={(event) => setImageTag(image.id, event.target.value)}
                                options={PHOTO_TAG_OPTIONS}
                                error={error}
                              />
                              <button
                                type="button"
                                className={`pi-photo-cover-btn ${isCover ? 'is-on' : ''}`}
                                onClick={() => setAsCover(image.id)}
                                disabled={isCover}
                              >
                                <ImageIcon size={14} aria-hidden="true" />{isCover ? 'Cover photo' : 'Set as cover'}
                              </button>
                              <TextField label="Caption (optional)" value={captionOf(image)} maxLength={PHOTO_CAPTION_MAX}
                                onChange={(event) => setCaptionDrafts((current) => ({ ...current, [image.id]: event.target.value }))}
                                onBlur={() => saveCaption(image, index)} error={captionError} placeholder="e.g. Pool at sunset" />
                              <ResponsiveSelectField label="Shows" value={linkOf(image)} onChange={(event) => setPhotoLink(image, event.target.value)} options={linkOptions} />
                              <div className="pwx-photo-order">
                                <button type="button" className="btn btn-light" onClick={() => movePhoto(index, -1)} disabled={index === 0} aria-label={`Move ${image.name} earlier`}><ArrowUp size={14} aria-hidden="true" /></button>
                                <button type="button" className="btn btn-light" onClick={() => movePhoto(index, 1)} disabled={index === photosInfo.images.length - 1} aria-label={`Move ${image.name} later`}><ArrowDown size={14} aria-hidden="true" /></button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="pi-photo-empty">No gallery images added yet. Add at least {Math.max(0, MIN_PROPERTY_PHOTOS - (photosInfo.coverImage ? 1 : 0))} so the property has {MIN_PROPERTY_PHOTOS} photos.</p>
                  )}
                </div>

                <div className="pi-photo-block">
                  <input ref={videoInputRef} type="file" accept={VIDEO_ACCEPT} multiple className="sr-only" aria-label="Add videos" onChange={onVideosSelected} />
                  <div className="pi-photo-block-head">
                    <div>
                      <h4>Videos</h4>
                      <p>Optional. Show guests a quick tour of your property.</p>
                    </div>
                    <button type="button" className="btn btn-light" onClick={() => videoInputRef.current?.click()} disabled={videoBusy}><Video size={15} aria-hidden="true" />{videoBusy ? 'Uploading…' : 'Add videos'}</button>
                  </div>
                  {photosInfo.videos.length ? (
                    <div className="pi-video-list">
                      {photosInfo.videos.map((video, index) => (
                        <div key={video.id} className={`pi-video-row ${photoErrors[`video-${index}`] ? 'has-error' : ''} ${fPhoto(video.id) ? 'has-flag' : ''}`}>
                          <span className="pi-video-icon"><Video size={18} aria-hidden="true" /></span>
                          <div className="pi-video-meta">
                            <strong title={video.name}>{video.name}</strong>
                            <small>{(video.sizeBytes / 1048576).toFixed(1)} MB</small>
                            <FlagNote flag={fPhoto(video.id)} />
                          </div>
                          <VideoPreview path={video.url} type={video.type} />
                          <button type="button" className="pi-photo-remove" onClick={() => removeVideo(video.id)} aria-label={`Remove ${video.name}`}>
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="pi-photo-empty">No videos added yet. This is optional.</p>
                  )}
                </div>
              </SectionCard>
              <div className="pi-actions pi-amenity-actions">
                <button type="button" className="btn btn-light" onClick={() => selectSection('rooms')}>Back to Rooms</button>
                <button type="submit" className="btn btn-primary" disabled={saving || photoBusy}>{saving ? 'Saving…' : <>Save &amp; continue<ArrowRight size={16} aria-hidden="true" /></>}</button>
              </div>
            </form>
          </>
        ) : activeSection === 'policies' ? (
          <>
            {noticeMarkup}
            <form ref={formRef} noValidate onSubmit={onPoliciesSubmit} onKeyDown={onPolicyFormKeyDown}>
              <SectionCard icon={ClipboardList} title="Policies" subtitle="Set the rules guests see before they book. Answer every question in each page.">
                <div className="pi-amenity-tabs" role="tablist" aria-label="Policy pages">
                  {POLICY_PAGES.map((pageCategories, pageIndex) => {
                    const selected = pageIndex === activePolicyPage;
                    const hasError = pageCategories.some((category) => category.fields.some((field) => policyErrors[field]));
                    const flagged = pageCategories.some((category) => category.fields.some((field) => fPol(field)));
                    const pageTitle = pageCategories.map((category) => category.label).join(' · ');
                    return (
                      <button
                        key={pageIndex}
                        type="button"
                        role="tab"
                        id={`pi-policy-page-${pageIndex}`}
                        data-policy-page={pageIndex}
                        title={pageTitle}
                        aria-selected={selected}
                        aria-controls="pi-policy-panel"
                        tabIndex={selected ? 0 : -1}
                        className={`pi-amenity-tab ${selected ? 'is-on' : ''} ${hasError ? 'has-error' : ''} ${flagged ? 'has-flag' : ''}`}
                        onClick={() => { setActivePolicyPage(pageIndex); setNotice(null); }}
                        onKeyDown={(event) => onPolicyTabKeyDown(event, pageIndex)}
                      >
                        <span>Page {pageIndex + 1}</span>
                        {flagged && <span className="rf-tab-dot" aria-label="Changes needed" />}
                        <span className="pi-amenity-tab-count">
                          {countPolicyPageDone(pageCategories)}/{countPolicyPageTotal(pageCategories)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="pi-amenity-page-stack" id="pi-policy-panel" role="tabpanel" aria-labelledby={`pi-policy-page-${activePolicyPage}`}>
                  {activePolicyPageCategories.map((policyCategory) => (
                    <div key={policyCategory.id} className="pi-amenity-panel">
                      <div className="pi-amenity-panel-head">
                        <h4>{policyCategory.label}</h4>
                        <span>{countPolicyFieldsDone(policyCategory)} of {policyFieldsInPlay(policyCategory).length} details added</span>
                      </div>

                      {policyCategory.id === 'checkInOutTime' && (
                        <div className="pi-grid pi-policy-grid pi-policy-time-grid">
                          <ResponsiveSelectField label="Check-in time" required value={policiesInfo.checkInTime} onChange={setPolicy('checkInTime')} options={POLICY_TIME_OPTIONS} error={policyErrors.checkInTime} flag={fPol('checkInTime')} />
                          <ResponsiveSelectField label="Check-out time" required value={policiesInfo.checkOutTime} onChange={setPolicy('checkOutTime')} options={POLICY_TIME_OPTIONS} error={policyErrors.checkOutTime} flag={fPol('checkOutTime')} />
                        </div>
                      )}

                      {policyCategory.id === 'cancellation' && (
                        <div className="pi-policy-stack">
                          <p className="pi-policy-note">Choose the free-cancellation window you offer guests. <span className="req-mark" aria-hidden="true">*</span></p>
                          <PolicyRadioList
                            name="pi-policy-cancellation"
                            options={CANCELLATION_OPTIONS}
                            value={policiesInfo.cancellationPolicy}
                            onChange={setPolicyChoice('cancellationPolicy')}
                            error={policyErrors.cancellationPolicy} flag={fPol('cancellationPolicy')}
                          />
                        </div>
                      )}

                      {policyCategory.id === 'propertyRules' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-unmarried" legend="Do you allow unmarried couples?" required value={policiesInfo.unmarriedCouples} onChange={setPolicyChoice('unmarriedCouples')} error={policyErrors.unmarriedCouples} flag={fPol('unmarriedCouples')} />
                          <PolicyYesNo name="pi-policy-below18" legend="Do you allow guests below 18?" required value={policiesInfo.below18} onChange={setPolicyChoice('below18')} error={policyErrors.below18} flag={fPol('below18')} />
                          <PolicyYesNo name="pi-policy-male-group" legend="Do you allow male group only?" required value={policiesInfo.maleGroupOnly} onChange={setPolicyChoice('maleGroupOnly')} error={policyErrors.maleGroupOnly} flag={fPol('maleGroupOnly')} />
                          <fieldset className={`pi-field pi-policy-check-field span-all ${policyErrors.identityProofs ? 'has-error' : ''} ${fPol('identityProofs') ? 'has-flag' : ''}`}>
                            <legend className="pi-label">Acceptable identity proofs <span className="req-mark" aria-hidden="true">*</span></legend>
                            <div className="pi-policy-check-grid">
                              {IDENTITY_PROOF_OPTIONS.map(([value, label]) => (
                                <label key={value} className={`pi-policy-check ${policiesInfo.identityProofs.includes(value) ? 'is-on' : ''}`}>
                                  <input
                                    type="checkbox"
                                    checked={policiesInfo.identityProofs.includes(value)}
                                    onChange={() => toggleIdentityProof(value)}
                                  />
                                  <span>{label}</span>
                                </label>
                              ))}
                            </div>
                            {policyErrors.identityProofs && <span className="field-error" role="alert">{policyErrors.identityProofs}</span>}
                            <FlagNote flag={fPol('identityProofs')} />
                          </fieldset>
                          <PolicyYesNo name="pi-policy-same-city" legend="Do you accept guests with a local (same-city) ID?" required value={policiesInfo.sameCityIdsAllowed} onChange={setPolicyChoice('sameCityIdsAllowed')} error={policyErrors.sameCityIdsAllowed} flag={fPol('sameCityIdsAllowed')} />
                        </div>
                      )}

                      {policyCategory.id === 'bookingChanges' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-grace" legend="Do you give a grace period to cancel non-refundable bookings free?" required value={policiesInfo.graceEnabled} onChange={setPolicyChoice('graceEnabled')} error={policyErrors.graceEnabled} flag={fPol('graceEnabled')} />
                          {POLICY_CONDITIONAL_FIELDS.graceHours(policiesInfo) && (
                            <>
                              <TextField label="Grace period (hours after booking)" required type="number" min="1" max="72" inputMode="numeric" value={policiesInfo.graceHours} onChange={setPolicy('graceHours')} error={policyErrors.graceHours} flag={fPol('graceHours')} hint="1 to 72 hours." />
                              <TextField label="Only when check-in is at least (days away)" required type="number" min="1" max="60" inputMode="numeric" value={policiesInfo.graceMinLeadDays} onChange={setPolicy('graceMinLeadDays')} error={policyErrors.graceMinLeadDays} flag={fPol('graceMinLeadDays')} hint="1 to 60 days." />
                            </>
                          )}
                          <PolicyYesNo name="pi-policy-name-change" legend="Can guests change the guest name after booking?" required value={policiesInfo.allowGuestNameChange} onChange={setPolicyChoice('allowGuestNameChange')} error={policyErrors.allowGuestNameChange} flag={fPol('allowGuestNameChange')} />
                        </div>
                      )}

                      {policyCategory.id === 'housePolicies' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-early" legend="Do you offer early check-in?" required value={policiesInfo.earlyCheckInAllowed} onChange={setPolicyChoice('earlyCheckInAllowed')} error={policyErrors.earlyCheckInAllowed} flag={fPol('earlyCheckInAllowed')} />
                          {POLICY_CONDITIONAL_FIELDS.earlyCheckInFee(policiesInfo) && (
                            <TextField label="Early check-in fee (₹)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.earlyCheckInFee} onChange={setPolicy('earlyCheckInFee')} error={policyErrors.earlyCheckInFee} flag={fPol('earlyCheckInFee')} hint="0 = free, subject to availability." />
                          )}
                          <PolicyYesNo name="pi-policy-late" legend="Do you offer late check-out?" required value={policiesInfo.lateCheckOutAllowed} onChange={setPolicyChoice('lateCheckOutAllowed')} error={policyErrors.lateCheckOutAllowed} flag={fPol('lateCheckOutAllowed')} />
                          {POLICY_CONDITIONAL_FIELDS.lateCheckOutFee(policiesInfo) && (
                            <TextField label="Late check-out fee (₹)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.lateCheckOutFee} onChange={setPolicy('lateCheckOutFee')} error={policyErrors.lateCheckOutFee} flag={fPol('lateCheckOutFee')} hint="0 = free, subject to availability." />
                          )}
                          <ResponsiveSelectField label="Minimum check-in age" required value={policiesInfo.minCheckInAge} onChange={setPolicy('minCheckInAge')} options={MIN_CHECK_IN_AGE_OPTIONS} error={policyErrors.minCheckInAge} flag={fPol('minCheckInAge')} />
                          <PolicyYesNo name="pi-policy-deposit" legend="Do guests pay a security deposit at check-in?" required value={policiesInfo.securityDepositRequired} onChange={setPolicyChoice('securityDepositRequired')} error={policyErrors.securityDepositRequired} flag={fPol('securityDepositRequired')} />
                          {POLICY_CONDITIONAL_FIELDS.securityDepositAmount(policiesInfo) && (
                            <TextField label="Security deposit (₹)" required type="number" min="1" step="0.01" inputMode="decimal" value={policiesInfo.securityDepositAmount} onChange={setPolicy('securityDepositAmount')} error={policyErrors.securityDepositAmount} flag={fPol('securityDepositAmount')} />
                          )}
                          <ChipChecks legend="Payment methods accepted at the hotel" required options={PAYMENT_METHOD_OPTIONS} value={policiesInfo.paymentMethodsAtHotel}
                            onChange={(value) => setPolicyValue('paymentMethodsAtHotel', value)} error={policyErrors.paymentMethodsAtHotel} flag={fPol('paymentMethodsAtHotel')} />
                        </div>
                      )}

                      {policyCategory.id === 'childAge' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-children" legend="Are children allowed?" required value={policiesInfo.childrenAllowed} onChange={setPolicyChoice('childrenAllowed')} error={policyErrors.childrenAllowed} flag={fPol('childrenAllowed')} />
                          {POLICY_CONDITIONAL_FIELDS.freeMaxAge(policiesInfo) && (
                            <>
                              <ResponsiveSelectField label="Children stay free up to age" required value={policiesInfo.freeMaxAge} onChange={setPolicy('freeMaxAge')}
                                options={[['', 'Select age'], ...Array.from({ length: 13 }, (_, age) => [String(age), `${age} years`])]} error={policyErrors.freeMaxAge} flag={fPol('freeMaxAge')} />
                              <ResponsiveSelectField label="Child rate applies up to age" required value={policiesInfo.paidMaxAge} onChange={setPolicy('paidMaxAge')}
                                options={[['', 'Select age'], ...Array.from({ length: 17 }, (_, index) => [String(index + 1), `${index + 1} years`])]} error={policyErrors.paidMaxAge} flag={fPol('paidMaxAge')} />
                            </>
                          )}
                          <p className="pi-policy-note span-all">Older children are charged as adults.</p>
                        </div>
                      )}

                      {policyCategory.id === 'restrictions' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-smoking" legend="Is smoking allowed?" required value={policiesInfo.smokingAllowed} onChange={setPolicyChoice('smokingAllowed')} error={policyErrors.smokingAllowed} flag={fPol('smokingAllowed')} />
                          <PolicyYesNo name="pi-policy-parties" legend="Are private parties allowed?" required value={policiesInfo.privateParties} onChange={setPolicyChoice('privateParties')} error={policyErrors.privateParties} flag={fPol('privateParties')} />
                          <PolicyYesNo name="pi-policy-wheelchair" legend="Can guests who use a wheelchair be accommodated?" required value={policiesInfo.wheelchairAccess} onChange={setPolicyChoice('wheelchairAccess')} error={policyErrors.wheelchairAccess} flag={fPol('wheelchairAccess')} />
                          <PolicyYesNo name="pi-policy-visitors" legend="Can guests invite outside visitors?" required value={policiesInfo.outsideVisitors} onChange={setPolicyChoice('outsideVisitors')} error={policyErrors.outsideVisitors} flag={fPol('outsideVisitors')} />
                        </div>
                      )}

                      {policyCategory.id === 'petPolicy' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-pet-living" legend="Is there a pet living in the property?" required value={policiesInfo.petLivingOnProperty} onChange={setPolicyChoice('petLivingOnProperty')} error={policyErrors.petLivingOnProperty} flag={fPol('petLivingOnProperty')} />
                          <PolicyYesNo name="pi-policy-pets-allowed" legend="Are pets allowed?" required value={policiesInfo.petsAllowed} onChange={setPolicyChoice('petsAllowed')} error={policyErrors.petsAllowed} flag={fPol('petsAllowed')} />
                          {POLICY_CONDITIONAL_FIELDS.petTypes(policiesInfo) && (
                            <>
                              <ChipChecks legend="Which pets?" required options={(MASTER_LISTS.petType ?? []).filter(([code]) => code)} value={policiesInfo.petTypes}
                                onChange={(value) => setPolicyValue('petTypes', value)} error={policyErrors.petTypes} flag={fPol('petTypes')} />
                              <PolicyYesNo name="pi-policy-pet-food" legend="Is pet food available?" required value={policiesInfo.petFoodAvailable} onChange={setPolicyChoice('petFoodAvailable')} error={policyErrors.petFoodAvailable} flag={fPol('petFoodAvailable')} />
                              <PolicyYesNo name="pi-policy-pet-leash" legend="Must pets be on a leash?" required value={policiesInfo.petLeashRequired} onChange={setPolicyChoice('petLeashRequired')} error={policyErrors.petLeashRequired} flag={fPol('petLeashRequired')} />
                              <TextField label="Most pets per booking" required type="number" min="1" max="10" inputMode="numeric" value={policiesInfo.maxPets} onChange={setPolicy('maxPets')} error={policyErrors.maxPets} flag={fPol('maxPets')} hint="1 to 10." />
                              <PolicyYesNo name="pi-policy-pet-charge" legend="Do you charge for pets?" required value={policiesInfo.petChargesEnabled} onChange={setPolicyChoice('petChargesEnabled')} error={policyErrors.petChargesEnabled} flag={fPol('petChargesEnabled')} />
                              {POLICY_CONDITIONAL_FIELDS.petChargeAmount(policiesInfo) && (
                                <>
                                  <TextField label="Pet charge (₹)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.petChargeAmount} onChange={setPolicy('petChargeAmount')} error={policyErrors.petChargeAmount} flag={fPol('petChargeAmount')} />
                                  <ResponsiveSelectField label="Charged" required value={policiesInfo.petChargeFrequency} onChange={setPolicy('petChargeFrequency')} options={PET_CHARGE_FREQUENCIES} error={policyErrors.petChargeFrequency} flag={fPol('petChargeFrequency')} />
                                </>
                              )}
                              <ChipChecks legend="Areas pets may not enter (optional)" options={PET_AREAS} value={policiesInfo.petRestrictedAreas}
                                onChange={(value) => setPolicyValue('petRestrictedAreas', value)} error={policyErrors.petRestrictedAreas} flag={fPol('petRestrictedAreas')} />
                            </>
                          )}
                        </div>
                      )}

                      {policyCategory.id === 'checkInOutPolicy' && (
                        <div className="pi-policy-stack">
                          <PolicyYesNo compact name="pi-policy-24-hour" legend="Do you have the 24-hour check-in/check-out policy?" required value={policiesInfo.has24HourPolicy} onChange={setPolicyChoice('has24HourPolicy')} error={policyErrors.has24HourPolicy} flag={fPol('has24HourPolicy')} />
                        </div>
                      )}

                      {policyCategory.id === 'infantPolicy' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-include-infant" legend="Do you want to include 1 infant per room?" required value={policiesInfo.includeInfant} onChange={setPolicyChoice('includeInfant')} error={policyErrors.includeInfant} flag={fPol('includeInfant')} />
                          {POLICY_CONDITIONAL_FIELDS.infantFoodProvided(policiesInfo) && (
                            <>
                              <PolicyYesNo name="pi-policy-infant-occupancy" legend="Is the infant counted in the room occupancy?" required value={policiesInfo.infantCountedInOccupancy} onChange={setPolicyChoice('infantCountedInOccupancy')} error={policyErrors.infantCountedInOccupancy} flag={fPol('infantCountedInOccupancy')} />
                              <PolicyYesNo name="pi-policy-infant-food" legend="Do you provide complimentary food like warm milk for infants on request?" required value={policiesInfo.infantFoodProvided} onChange={setPolicyChoice('infantFoodProvided')} error={policyErrors.infantFoodProvided} flag={fPol('infantFoodProvided')} />
                              {POLICY_CONDITIONAL_FIELDS.infantFoodOptions(policiesInfo) && (
                                <ChipChecks legend="Which infant food?" required options={(MASTER_LISTS.infantFood ?? []).filter(([code]) => code)} value={policiesInfo.infantFoodOptions}
                                  onChange={(value) => setPolicyValue('infantFoodOptions', value)} error={policyErrors.infantFoodOptions} flag={fPol('infantFoodOptions')} />
                              )}
                              {POLICY_CONDITIONAL_FIELDS.infantFoodItems(policiesInfo) && (
                                <TextField
                                  full
                                  label="Other food item(s) (optional)"
                                  value={policiesInfo.infantFoodItems} maxLength={TEXT_MAX.infantFood}
                                  onChange={setPolicy('infantFoodItems')}
                                  placeholder="e.g. Warm milk, fruit puree"
                                  error={policyErrors.infantFoodItems} flag={fPol('infantFoodItems')}
                                />
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {policyCategory.id === 'extraBedInclusion' && (
                        <div className="pi-policy-stack">
                          <p className="pi-policy-note">This confirms whether an extra bed/mattress is included in the adult / paid child rates defined for each rate plan.</p>
                          <PolicyYesNo compact name="pi-policy-bed-included" legend="Is extra bed/mattress included in extra adult / paid child rates?" required value={policiesInfo.extraBedIncluded} onChange={setPolicyChoice('extraBedIncluded')} error={policyErrors.extraBedIncluded} flag={fPol('extraBedIncluded')} />
                          {POLICY_CONDITIONAL_FIELDS.extraBedInclusion(policiesInfo) && (
                            <ResponsiveSelectField label="Included for" required value={policiesInfo.extraBedInclusion} onChange={setPolicy('extraBedInclusion')} options={EXTRA_BED_INCLUSION_OPTIONS} error={policyErrors.extraBedInclusion} flag={fPol('extraBedInclusion')} />
                          )}
                        </div>
                      )}

                      {policyCategory.id === 'extraBedPolicy' && (
                        <div className="pi-grid pi-policy-grid pi-policy-rules-grid">
                          <PolicyYesNo name="pi-policy-adult-bed" legend="Do you provide a bed to extra adults?" required value={policiesInfo.extraBedForAdults} onChange={setPolicyChoice('extraBedForAdults')} error={policyErrors.extraBedForAdults} flag={fPol('extraBedForAdults')} />
                          {POLICY_CONDITIONAL_FIELDS.adultExtraBedType(policiesInfo) && (
                            <>
                              <ResponsiveSelectField label="Type of extra bed provided to adults" required value={policiesInfo.adultExtraBedType} onChange={setPolicy('adultExtraBedType')} options={EXTRA_BED_TYPE_OPTIONS} error={policyErrors.adultExtraBedType} flag={fPol('adultExtraBedType')} />
                              <TextField label="Extra bed charge per adult (₹ / night)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.adultMattressCharge} onChange={setPolicy('adultMattressCharge')} error={policyErrors.adultMattressCharge} flag={fPol('adultMattressCharge')} hint="0 = no charge." />
                            </>
                          )}
                          <PolicyYesNo name="pi-policy-kids-bed" legend="Do you provide an extra bed to kids?" required value={policiesInfo.extraBedForKids} onChange={setPolicyChoice('extraBedForKids')} error={policyErrors.extraBedForKids} flag={fPol('extraBedForKids')} />
                          {POLICY_CONDITIONAL_FIELDS.kidExtraBedType(policiesInfo) && (
                            <>
                              <ResponsiveSelectField label="Type of extra bed provided to kids" required value={policiesInfo.kidExtraBedType} onChange={setPolicy('kidExtraBedType')} options={EXTRA_BED_TYPE_OPTIONS} error={policyErrors.kidExtraBedType} flag={fPol('kidExtraBedType')} />
                              <TextField label="Extra bed charge per child (₹ / night)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.childMattressCharge} onChange={setPolicy('childMattressCharge')} error={policyErrors.childMattressCharge} flag={fPol('childMattressCharge')} hint="0 = no charge." />
                            </>
                          )}
                        </div>
                      )}

                      {policyCategory.id === 'mealRackPrices' && (
                        <div className="pi-policy-stack">
                          <div className="pi-grid pi-policy-grid pi-policy-price-grid">
                            <TextField label="Breakfast (₹ per room / night)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.breakfastPrice} onChange={setPolicy('breakfastPrice')} error={policyErrors.breakfastPrice} flag={fPol('breakfastPrice')} />
                            <TextField label="Lunch (₹ per room / night)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.lunchPrice} onChange={setPolicy('lunchPrice')} error={policyErrors.lunchPrice} flag={fPol('lunchPrice')} />
                            <TextField label="Dinner (₹ per room / night)" required type="number" min="0" step="0.01" inputMode="decimal" value={policiesInfo.dinnerPrice} onChange={setPolicy('dinnerPrice')} error={policyErrors.dinnerPrice} flag={fPol('dinnerPrice')} />
                          </div>
                          <p className="pi-hint"><Info size={16} aria-hidden="true" />Enter one price per room per night, before taxes, for everyone staying in the room. Guests see this single price; it is never multiplied by the number of guests. Enter 0 when the meal is not served.</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <Collapsible title="Notices for guests (optional)" subtitle="Short notes for set dates, e.g. pool under maintenance." badge={rulesView?.notices?.length ? `${rulesView.notices.length} added` : null} forceOpen={Boolean(fPol('notices'))}>
                  <FlagNote flag={fPol('notices')} className="rf-note-block" />
                  {rulesView ? (
                    <NoticesPanel propertyId={propertyId} notices={rulesView.notices ?? []} rooms={rooms} restaurants={rulesView.restaurants ?? restaurants}
                      today={rulesView.today} onChange={setRulesView} />
                  ) : <p className="pi-photo-empty">Notices could not be loaded. Refresh the page to try again.</p>}
                </Collapsible>
              </SectionCard>
              <div className="pi-actions pi-amenity-actions">
                {activePolicyPage > 0 ? (
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => {
                      const savedDraft = saveCurrentSectionDraft('policies');
                      const prevPage = activePolicyPage - 1;
                      setActivePolicyPage(prevPage);
                      setNotice(savedDraft ? { kind: 'info', text: 'Unsaved changes saved to draft.' } : null);
                      showNewTab(`[data-policy-page="${prevPage}"]`);
                    }}
                    disabled={saving}
                  >
                    Previous
                  </button>
                ) : (
                  <button type="button" className="btn btn-light" onClick={() => selectSection('photos')}>Back to Photos &amp; videos</button>
                )}
                {isLastPolicyPage ? (
                  <button key="save" type="submit" className="btn btn-primary" disabled={saving || photoBusy}>{saving ? 'Saving…' : <>Save &amp; continue<ArrowRight size={16} aria-hidden="true" /></>}</button>
                ) : (
                  <button
                    key="next"
                    type="button"
                    className="btn btn-primary"
                    onClick={goToNextPolicyPage}
                    disabled={saving}
                  >
                    {saving ? 'Saving…' : <>Save &amp; next<ArrowRight size={16} aria-hidden="true" /></>}
                  </button>
                )}
              </div>
            </form>
          </>
        ) : activeSection === 'legal' ? (
          <PropertyLegalForm
            property={property}
            review={review}
            SectionCard={SectionCard}
            allOtherComplete={basicComplete && locationComplete && amenitiesComplete && roomsComplete && photosComplete && policiesComplete}
            onSaved={(next) => { onPropertyChange(next); fixedStepsRef.current.add('legal'); }}
            onSubmitted={() => navigate(propertiesTab(IN_PROGRESS_TAB), { replace: true })}
            onBack={() => selectSection('policies')}
            notify={setNotice}
            noticeMarkup={noticeMarkup}
          />
        ) : (
          <>
            {noticeMarkup}

            <form ref={formRef} noValidate onSubmit={onSubmit}>
              <SectionCard icon={Building2} title="Property details" subtitle="The essentials guests see first.">
                <div className="pi-grid">
                  <TextField
                    full
                    label="Property name"
                    required
                    value={info.propertyName}
                    onChange={set('propertyName')}
                    error={errors.propertyName} flag={fBasic('propertyName')}
                    autoComplete="organization"
                    maxLength={PROPERTY_NAME_MAX}
                    placeholder="e.g. Casa Azul Resort"
                  />
                  <TextField
                    full
                    label="Display name"
                    required
                    value={info.displayName}
                    onChange={set('displayName')}
                    error={errors.displayName} flag={fBasic('displayName')}
                    maxLength={100}
                    hint="The name guests see. Same as the property name unless you change it."
                  />
                  <ResponsiveSelectField label="Accepting bookings since" required value={info.bookingSince} onChange={set('bookingSince')} options={bookingYears} error={errors.bookingSince} flag={fBasic('bookingSince')} />
                  <ResponsiveSelectField label="Property built year" required value={info.builtYear} onChange={set('builtYear')} options={years} error={errors.builtYear} flag={fBasic('builtYear')} />
                  <fieldset className={`pi-field ${errors.rating ? 'has-error' : ''} ${fBasic('rating') ? 'has-flag' : ''}`}>
                    <legend className="pi-label">Property rating <span className="req-mark" aria-hidden="true">*</span></legend>
                    <div className="pi-stars">
                      {PROPERTY_RATINGS.map((rating) => (
                        <label key={rating} className={`pi-star ${selectedRating >= rating ? 'is-filled' : ''} ${selectedRating === rating ? 'is-on' : ''}`}>
                          <input type="radio" name="pi-rating" value={rating} checked={selectedRating === rating}
                            onChange={() => setValue('rating', rating)} className="sr-only" />
                          <Star size={23} aria-hidden="true" fill={selectedRating >= rating ? 'currentColor' : 'none'} />
                          <span className="sr-only">{rating} star{rating > 1 ? 's' : ''}</span>
                        </label>
                      ))}
                    </div>
                    <span className="pi-choice">{info.rating ? `${info.rating} star${Number(info.rating) > 1 ? 's' : ''}` : 'Select a star rating'}</span>
                    {errors.rating && <span className="field-error" role="alert">{errors.rating}</span>}
                    <FlagNote flag={fBasic('rating')} />
                  </fieldset>
                  <fieldset className={`pi-field ${errors.channelManager ? 'has-error' : ''} ${fBasic('channelManager') ? 'has-flag' : ''}`}>
                    <legend className="pi-label">Do you use a channel manager? <span className="req-mark" aria-hidden="true">*</span></legend>
                    <div className="pi-segments">
                      {[['yes', 'Yes'], ['no', 'No']].map(([value, label]) => (
                        <label key={value} className={`pi-segment ${info.channelManager === value ? 'is-on' : ''}`}>
                          <input type="radio" name="pi-channel-manager" value={value} checked={info.channelManager === value}
                            onChange={() => setValue('channelManager', value)} className="sr-only" />
                          {label}
                        </label>
                      ))}
                    </div>
                    {errors.channelManager && <span className="field-error" role="alert">{errors.channelManager}</span>}
                    <FlagNote flag={fBasic('channelManager')} />
                  </fieldset>
                  {info.channelManager === 'yes' && (
                    <TextField full label="Channel manager provider (optional)" value={info.providerName} maxLength={TEXT_MAX.provider} onChange={set('providerName')} placeholder="e.g. SiteMinder" error={errors.providerName} flag={fBasic('providerName')} />
                  )}
                  <ResponsiveSelectField label="Hotel chain (optional)" value={info.hotelChainChoice} onChange={set('hotelChainChoice')} options={HOTEL_CHAIN_OPTIONS} error={errors.hotelChainChoice} flag={fBasic('hotelChainChoice')} />
                  {info.hotelChainChoice === HOTEL_CHAIN_OTHER && (
                    <TextField label="Name of the hotel chain" required value={info.hotelChainOther} maxLength={100} onChange={set('hotelChainOther')} error={errors.hotelChainOther} placeholder="e.g. Sarovar Hotels" />
                  )}
                  <TextField label="Number of floors (optional)" type="number" min="0" max="200" inputMode="numeric" value={info.floorCount}
                    onChange={(event) => setValue('floorCount', event.target.value.replace(/\D/g, '').slice(0, 3))} error={errors.floorCount} flag={fBasic('floorCount')} placeholder="e.g. 4" />
                  <TextField label="Number of restaurants (optional)" type="number" min="0" max="50" inputMode="numeric" value={info.restaurantCount}
                    onChange={(event) => setValue('restaurantCount', event.target.value.replace(/\D/g, '').slice(0, 2))} error={errors.restaurantCount} flag={fBasic('restaurantCount')} placeholder="e.g. 1" />
                  <ResponsiveSelectField label="Currency" required value={info.currency} onChange={set('currency')} options={CURRENCY_OPTIONS} error={errors.currency} flag={fBasic('currency')} />
                  <ResponsiveSelectField label="Time zone" required value={info.timezone} onChange={set('timezone')} options={TIMEZONE_OPTIONS} error={errors.timezone} flag={fBasic('timezone')} />
                </div>
                <Collapsible title="Property description (optional)" subtitle="100–500 words about the property, its rooms and the area." badge={info.description.trim() ? `${wordCount(info.description)} words` : null} forceOpen={Boolean(errors.description || fBasic('description'))}>
                  <div className="pi-grid">
                    <TextField full as="textarea" rows={7} label="Description" value={info.description} maxLength={5000} onChange={set('description')} error={errors.description} flag={fBasic('description')}
                      hint={`${wordCount(info.description)} words · 100–500 words · ${info.description.length} / 5000 characters`} />
                  </div>
                </Collapsible>
              </SectionCard>

              <SectionCard icon={Info} title="Contact details shared with guests" subtitle="Use these details for guest questions about their stay.">
                <div className="pi-grid pi-contact-grid">
                  <VerifiedField
                    field="email"
                    label="Email ID"
                    required
                    type="email"
                    value={info.email}
                    onChange={set('email')}
                    error={errors.email} flag={fBasic('email')}
                    verified={info.emailVerified}
                    onVerify={() => openVerify('email')}
                    autoComplete="email"
                    maxLength={254}
                    placeholder="reservations@yourhotel.com"
                  />
                  <VerifiedField
                    field="mobile"
                    label="Mobile no."
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    value={info.mobile}
                    onChange={onMobileChange}
                    error={errors.mobile} flag={fBasic('mobile')}
                    verified={info.mobileVerified}
                    onVerify={() => openVerify('mobile')}
                    autoComplete="tel-national"
                    placeholder="10-digit mobile number"
                  />
                  <TextField label="Landline no. (optional)" type="tel" value={info.landline} maxLength={25} onChange={(event) => setValue('landline', event.target.value.replace(/[^\d+\s()-]/g, ''))} error={errors.landline} flag={fBasic('landline')} autoComplete="tel" placeholder="Include area code" />
                  <TextField label="Contact person name" required value={info.contactPersonName} maxLength={100} onChange={set('contactPersonName')} error={errors.contactPersonName} flag={fBasic('contactPersonName')} autoComplete="name" placeholder="e.g. Rahul Sharma" />
                  <TextField label="Designation (optional)" value={info.contactPersonDesignation} maxLength={60} onChange={set('contactPersonDesignation')} error={errors.contactPersonDesignation} flag={fBasic('contactPersonDesignation')} placeholder="e.g. Front office manager" />
                  <TextField
                    full
                    label={`Customer care number(s) · up to ${MAX_CUSTOMER_CARE_NUMBERS}`}
                    required
                    type="tel"
                    inputMode="numeric"
                    value={info.customerCareNumbers}
                    onChange={onCustomerCareChange}
                    onBlur={onCustomerCareBlur}
                    error={errors.customerCareNumbers} flag={fBasic('customerCareNumbers')}
                    placeholder="9876543210, 9123456780"
                    hint="10-digit mobile numbers (starting with 6–9). Add a comma (,) after 10 digits to enter a 2nd number."
                  />
                  <div className={`pi-field span-all ${info.whatsappSameAsMobile && fBasic('whatsappMobile') ? 'has-flag' : ''}`}>
                    <label className="pwx-inline-check">
                      <input type="checkbox" checked={info.whatsappSameAsMobile} onChange={(event) => setValue('whatsappSameAsMobile', event.target.checked)} />
                      <span>WhatsApp number is the same as the mobile number</span>
                    </label>
                    {info.whatsappSameAsMobile && <FlagNote flag={fBasic('whatsappMobile')} />}
                  </div>
                  {!info.whatsappSameAsMobile && (
                    <TextField label="WhatsApp number" required type="tel" inputMode="numeric" maxLength={10} value={info.whatsappMobile}
                      onChange={(event) => setValue('whatsappMobile', sanitizeMobile(event.target.value))} error={errors.whatsappMobile} flag={fBasic('whatsappMobile')} placeholder="10-digit mobile number" />
                  )}
                </div>
                <Collapsible
                  title="More phones, emails and websites (optional)"
                  subtitle="Other ways guests can reach you. Separate several with commas."
                  badge={[info.phones, info.emails, info.websites].some((value) => splitList(value).length) ? 'Added' : null}
                  forceOpen={Boolean(errors.phones || errors.emails || errors.websites || fBasic('phones') || fBasic('emails') || fBasic('websites'))}
                >
                  <div className="pi-grid">
                    <TextField full label="Other phone numbers" type="tel" value={info.phones} maxLength={300} onChange={set('phones')} error={errors.phones} flag={fBasic('phones')} placeholder="022 2640 1234, +91 98765 43210" />
                    <TextField full label="Other email addresses" type="email" value={info.emails} maxLength={1000} onChange={set('emails')} error={errors.emails} flag={fBasic('emails')} placeholder="sales@yourhotel.com, events@yourhotel.com" />
                    <TextField full label="Websites" type="url" value={info.websites} maxLength={1000} onChange={set('websites')} error={errors.websites} flag={fBasic('websites')} placeholder="https://www.yourhotel.com" />
                  </div>
                </Collapsible>
                <p className="pi-hint"><Info size={16} aria-hidden="true" />These details are shared with guests on your property page after approval.</p>
              </SectionCard>

              <div className="pi-actions">
                <Link to={PARTNER_PATHS.properties} className="btn btn-light" onClick={() => saveCurrentSectionDraft()}>Back to Your properties</Link>
                <button type="submit" className="btn btn-primary" disabled={saving || photoBusy}>{saving ? 'Saving…' : <>Save &amp; continue<ArrowRight size={16} aria-hidden="true" /></>}</button>
              </div>
            </form>
          </>
        )}
      </div>
      {otp && (
        <OtpModal
          field={otp.field}
          value={otp.value}
          resendAfter={otp.resendAfter}
          initialError={otp.error}
          onClose={() => setOtp(null)}
          onResend={() => requestContactOtp(propertyId, otp.field, otp.value)}
          onVerify={verifyOtpCode}
        />
      )}
    </div>
  );
}
