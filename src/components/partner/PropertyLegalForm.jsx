// Last wizard step: tax and bank details, documents, then "Submit property" (approved at once until admins review listings).
// PAN, GSTIN and account number are never sent back by the API (last 4 only): an empty box keeps the saved one.
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff, FileText, Landmark, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { TextField } from '../Layout.jsx';
import { ResponsiveSelectField } from './ResponsiveSelectField.jsx';
import { Collapsible } from './WizardExtras.jsx';
import { FlagNote } from './ReviewFlags.jsx';
import { stepFlagger } from '../../lib/reviewFlags.js';
import {
  DOCUMENT_ACCEPT, deleteDocument, documentFileProblem, formErrors, loadFile, submitProperty, uploadDocument,
} from '../../lib/api/properties.js';
import {
  complianceFromApi, getFinance, revealFinance, saveWizardCompliance, saveWizardLegal, saveWizardTaxExtras, verifyFinanceBank,
} from '../../lib/api/propertyWizardExtras.js';
import {
  BANK_ACCOUNT_TYPES, EMPTY_COMPLIANCE, LEGAL_DOCUMENTS, MSME_CATEGORY_OPTIONS, validateCompliance, validateLegalExtras,
} from '../../lib/data/partner.js';
import { revealFirstError } from '../../lib/utils/revealError.js';
import { BANK_ACCOUNT_RE, GSTIN_RE, IFSC_RE, digitsOnly, upperAlnum } from '../../lib/utils/validation.js';
import { trackDownload, trackEvent, trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import { toUserMessage } from '../../lib/api/userMessage.js';
import '../../styles/partnerWizard.css';

const LABELS = {
  legalName: 'Legal name', pan: 'PAN', gstin: 'GSTIN', accountHolder: 'Account holder name', bankName: 'Bank name',
  accountNumber: 'Account number', ifsc: 'IFSC code', declaration: 'Declaration', accountType: 'Account type', branch: 'Branch',
  hotelPan: 'Hotel PAN', gstEntityName: 'GST entity name', tanNumber: 'TAN', msmeCategory: 'MSME category', msmeNumber: 'Udyam number',
  companyType: 'Company type', companyRegistrationNumber: 'Registration number', companyRegistrationName: 'Registered name',
  companyRegisteredOn: 'Registration date',
};
const compact = (v) => String(v ?? '').replace(/\s/g, '').toUpperCase();
const YES_NO = [['yes', 'Yes'], ['no', 'No']];

/** Masks every character except the last 4 with `*` (e.g. `AAPFU0939F` -> `******939F`). */
function maskKeepLast4(value) {
  const text = String(value ?? '');
  if (text.length <= 4) return text;
  return `${'*'.repeat(text.length - 4)}${text.slice(-4)}`;
}

/** Builds a masked display for an already-saved value when only `last4` is loaded. */
function maskSavedLast4(last4, totalLength = 10) {
  const tail = String(last4 ?? '').trim();
  if (!tail) return '';
  return `${'*'.repeat(Math.max(4, totalLength - tail.length))}${tail}`;
}

/** Applies an edit made inside a masked input (`*` + last 4) back to the underlying value without losing leading chars. */
function applyMaskedEdit(realValue, nextDisplay, clean) {
  const real = String(realValue ?? '');
  const prevDisplay = maskKeepLast4(real);
  const next = String(nextDisplay ?? '');

  let prefix = 0;
  const minLen = Math.min(prevDisplay.length, next.length);
  while (prefix < minLen && prevDisplay[prefix] === next[prefix]) prefix += 1;

  let suffix = 0;
  while (
    suffix < prevDisplay.length - prefix &&
    suffix < next.length - prefix &&
    prevDisplay[prevDisplay.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const inserted = next.slice(prefix, next.length - suffix);
  const spliced = real.slice(0, prefix) + inserted + real.slice(real.length - suffix);
  return clean ? clean(spliced) : spliced;
}

/**
 * Crucial financial/legal input: shows `*` for all leading characters and only the last 4 visible by default,
 * with a View / Hide eye button so the partner can inspect the full value anytime.
 */
function MaskedField({
  label,
  value,
  onValueChange,
  clean,
  savedLast4 = '',
  savedLength = 10,
  revealedSavedValue = '',
  onRequestRevealSaved,
  revealingSaved = false,
  saveVersion = 0,
  error,
  hint,
  flag,
  full = false,
  required = false,
  placeholder,
  maxLength,
  ...inputProps
}) {
  const [revealed, setRevealed] = useState(false);
  const [editingSaved, setEditingSaved] = useState(false);

  // After a successful save, return to displaying the newly saved masked value.
  useEffect(() => {
    setEditingSaved(false);
    setRevealed(false);
  }, [saveVersion, savedLast4]);

  const hasTyped = Boolean(value);
  const showingSaved = !hasTyped && !editingSaved && Boolean(savedLast4);

  let displayValue = '';
  if (hasTyped) {
    displayValue = revealed ? value : maskKeepLast4(value);
  } else if (showingSaved) {
    if (revealed) {
      displayValue = revealingSaved ? 'Loading…' : (revealedSavedValue || maskSavedLast4(savedLast4, savedLength));
    } else {
      displayValue = maskSavedLast4(savedLast4, savedLength);
    }
  }

  const handleChange = (event) => {
    const nextRaw = event.target.value;
    if (showingSaved) {
      setEditingSaved(true);
      // If the user already revealed the real saved value, let them edit it directly in place.
      if (revealed && revealedSavedValue) {
        onValueChange(clean ? clean(nextRaw) : nextRaw);
        return;
      }
      const prevMasked = maskSavedLast4(savedLast4, savedLength);
      // Typing at the end of `******939F` starts a fresh replacement with only the newly typed chars.
      if (nextRaw.startsWith(prevMasked)) {
        const added = nextRaw.slice(prevMasked.length);
        onValueChange(clean ? clean(added) : added);
        return;
      }
      // Selecting all and pasting/typing a fresh value without `*` accepts it directly.
      if (nextRaw && !nextRaw.includes('*') && nextRaw !== savedLast4) {
        onValueChange(clean ? clean(nextRaw) : nextRaw);
        return;
      }
      // Backspace / Delete / partial edit on a masked placeholder clears it so the user can enter a new value.
      onValueChange('');
      return;
    }
    if (revealed) {
      onValueChange(clean ? clean(nextRaw) : nextRaw);
    } else {
      onValueChange(applyMaskedEdit(value, nextRaw, clean));
    }
  };

  const handleBlur = (event) => {
    if (editingSaved && !value) {
      setEditingSaved(false);
    }
    inputProps.onBlur?.(event);
  };

  const toggleReveal = () => {
    const next = !revealed;
    setRevealed(next);
    if (next && showingSaved && !revealedSavedValue && onRequestRevealSaved) {
      onRequestRevealSaved();
    }
  };

  return (
    <label className={`form-field ${full ? 'span-all' : ''} ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''}`}>
      <span>{label}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</span>
      <div className="pwx-masked-wrap">
        <input
          {...inputProps}
          type="text"
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          maxLength={showingSaved && !revealed ? undefined : maxLength}
          placeholder={showingSaved ? undefined : placeholder}
          required={required || undefined}
          aria-invalid={Boolean(error)}
        />
        <button
          type="button"
          className="pwx-masked-toggle"
          onClick={toggleReveal}
          disabled={revealingSaved && showingSaved}
          aria-label={revealed ? `Hide ${label}` : `View ${label}`}
          title={revealed ? `Hide ${label}` : `View ${label}`}
        >
          {revealed ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
      {hint && !error && <span className="muted-xs">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </label>
  );
}

function validate(form, saved) {
  const errors = {};
  const pan = compact(form.pan);
  const gstin = compact(form.gstin);
  if (form.legalName.trim().length < 2) errors.legalName = 'Enter the legal or business name.';
  if (pan ? !/^[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]$/.test(pan) : !saved) errors.pan = 'Enter a valid PAN, e.g. AAPFU0939F.';
  if (form.hasGst !== 'yes' && form.hasGst !== 'no') errors.hasGst = 'Tell us whether you are registered for GST.';
  if (form.hasGst === 'yes') {
    if (gstin ? !GSTIN_RE.test(gstin) : !saved?.hasGst) errors.gstin = 'Enter a valid 15-character GSTIN.';
    else if (pan && gstin && gstin.slice(2, 12) !== pan) errors.gstin = 'This GSTIN belongs to a different PAN.';
  }
  const holder = form.accountHolder.trim();
  if (holder.length < 2 || holder.length > 150 || !/^[\p{L}\p{M}][\p{L}\p{M}\d .'&()/,-]*$/u.test(holder)) errors.accountHolder = 'Enter the account holder name (letters, spaces, . \' & - only).';
  const bank = form.bankName.trim();
  if (bank.length < 2 || bank.length > 100 || !/^[\p{L}\p{M}][\p{L}\p{M}\d .'&()-]*$/u.test(bank)) errors.bankName = 'Enter the bank name.';
  const account = compact(form.accountNumber);
  if (account ? !BANK_ACCOUNT_RE.test(account) : !saved) errors.accountNumber = 'Enter a valid account number (9 to 18 digits).';
  if (account && compact(form.confirmAccount) !== account) errors.confirmAccount = 'Account numbers do not match.';
  if (!IFSC_RE.test(compact(form.ifsc))) errors.ifsc = 'Enter a valid IFSC code, e.g. HDFC0001234.';
  if (!form.declaration) errors.declaration = 'Accept the declaration to continue.';
  return { ...errors, ...validateLegalExtras(form) };
}

const formFrom = (legal, finance) => ({
  legalName: legal?.legalName ?? '', pan: '', hasGst: legal ? (legal.hasGst ? 'yes' : 'no') : '', gstin: '',
  accountHolder: legal?.accountHolder ?? '', bankName: legal?.bankName ?? '', accountNumber: '', confirmAccount: '',
  ifsc: legal?.ifsc ?? '', declaration: Boolean(legal),
  accountType: legal?.accountType ?? '', branch: legal?.branch ?? '',
  hotelPan: '', gstEntityName: finance?.tax?.gstEntityName ?? '',
});

const VERIFICATION_TEXT = {
  VERIFIED: ['Verified', 'is-ok'], FAILED: ['Failed', 'is-bad'], PENDING: ['Checking', ''], NOT_STARTED: ['Not verified', ''],
};

function DocumentRow({ label, hint, required, document, disabled, flag, onPick, onRemove, onOpen }) {
  const inputRef = useRef(null);
  return (
    <div className={`pi-video-row pwx-doc-row ${flag ? 'has-flag' : ''}`}>
      <span className="pi-video-icon"><FileText size={18} aria-hidden="true" /></span>
      <div className="pi-video-meta">
        <strong>{label} <span className={`pwx-doc-tag ${required ? 'is-required' : ''}`}>{required ? 'Required' : 'Optional'}</span></strong>
        <small>{document ? document.name : hint}</small>
        <FlagNote flag={flag} />
      </div>
      <input ref={inputRef} type="file" accept={DOCUMENT_ACCEPT} className="sr-only" aria-label={`Choose ${label}`} tabIndex={-1}
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onPick(file); }} />
      <div className="pwx-doc-actions">
        {document && <button type="button" className="btn btn-light" onClick={onOpen}>Open</button>}
        <button type="button" className="btn btn-light" disabled={disabled} onClick={() => inputRef.current?.click()}>{document ? 'Replace' : 'Upload'}</button>
        {document && (
          <button type="button" className="pi-photo-remove pi-doc-remove" disabled={disabled} onClick={onRemove} aria-label={`Remove ${label}`}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function YesNoField({ name, legend, value, onChange, error, flag, required = false }) {
  return (
    <fieldset className={`pi-field ${error ? 'has-error' : ''} ${flag ? 'has-flag' : ''}`}>
      <legend className="pi-label">{legend}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</legend>
      <div className="pi-segments">
        {YES_NO.map(([option, label]) => (
          <label key={option} className={`pi-segment ${value === option ? 'is-on' : ''}`}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      {error && <span className="field-error" role="alert">{error}</span>}
      <FlagNote flag={flag} />
    </fieldset>
  );
}

// Non-sensitive legal draft storage (never stores raw PAN, GSTIN, or bank account numbers).
const legalDraftKey = (propertyId) => `triponx:wizard-draft:${propertyId}:legal`;
const SAFE_LEGAL_DRAFT_KEYS = ['legalName', 'hasGst', 'accountHolder', 'bankName', 'ifsc', 'accountType', 'branch', 'gstEntityName', 'declaration'];
function readLegalDraft(propertyId) {
  try {
    const raw = window.localStorage?.getItem(legalDraftKey(propertyId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeLegalDraft(propertyId, form) {
  try {
    const safe = Object.fromEntries(SAFE_LEGAL_DRAFT_KEYS.map((key) => [key, form[key]]));
    window.localStorage?.setItem(legalDraftKey(propertyId), JSON.stringify(safe));
  } catch { /* ignore */ }
}
function clearLegalDraft(propertyId) {
  try {
    window.localStorage?.removeItem(legalDraftKey(propertyId));
  } catch { /* ignore */ }
}

// Compliance (optional block) form keys: a flag on one of them opens that block.
const COMPLIANCE_KEYS = ['hasTan', 'tanNumber', 'msmeRegistered', 'msmeCategory', 'msmeNumber', 'companyRegistered', 'companyType',
  'companyRegistrationNumber', 'companyRegistrationName', 'companyRegisteredOn'];

export function PropertyLegalForm({ property, review = null, SectionCard, allOtherComplete, onSaved, onSubmitted, onBack, notify, noticeMarkup }) {
  const saved = property.legal;
  // TriponX review flags of this step: `legal.<formKey>`, `legal.documents.<TYPE>`.
  const flag = stepFlagger(review, 'legal');
  const complianceFlagged = COMPLIANCE_KEYS.some((key) => flag(key));
  const formRef = useRef(null);
  const complianceRef = useRef(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState('');
  const initialDraft = readLegalDraft(property.id);
  const [form, setForm] = useState(() => {
    const base = formFrom(saved, null);
    return initialDraft ? { ...base, ...initialDraft } : base;
  });
  const [dirty, setDirty] = useState(!saved || Boolean(initialDraft));
  const [errors, setErrors] = useState({});
  // Finance view (GET .../information/finance): bank check, hotel PAN, GST entity name, TAN / MSME / company.
  const [finance, setFinance] = useState(null);
  const [revealedSecrets, setRevealedSecrets] = useState(null);
  const [revealingSecrets, setRevealingSecrets] = useState(false);
  const [saveVersion, setSaveVersion] = useState(0);
  const [compliance, setCompliance] = useState(EMPTY_COMPLIANCE);
  const [complianceErrors, setComplianceErrors] = useState({});
  const touchedRef = useRef(Boolean(initialDraft));
  const complianceTouchedRef = useRef(false);
  const formStateRef = useRef(form);
  formStateRef.current = form;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const saveDraftIfDirty = () => {
    if (!dirtyRef.current || !touchedRef.current) return false;
    writeLegalDraft(property.id, formStateRef.current);
    return true;
  };

  useEffect(() => () => {
    saveDraftIfDirty();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property.id]);

  const loadRevealedSecrets = async () => {
    if (revealingSecrets || revealedSecrets) return;
    setRevealingSecrets(true);
    try {
      const secrets = await revealFinance(property.id);
      setRevealedSecrets(secrets ?? {});
    } catch {
      notify({ kind: 'error', text: 'Could not load the saved number right now. Please try again.' });
    } finally {
      setRevealingSecrets(false);
    }
  };

  useEffect(() => {
    let alive = true;
    getFinance(property.id)
      .then((view) => {
        if (!alive) return;
        setFinance(view);
        if (!touchedRef.current) setForm((current) => ({ ...current, gstEntityName: view?.tax?.gstEntityName ?? current.gstEntityName }));
        if (!complianceTouchedRef.current && view?.compliance) setCompliance(complianceFromApi(view.compliance));
      })
      .catch(() => { /* not available yet: the optional blocks start empty */ });
    return () => { alive = false; };
  }, [property.id]);

  const documentOf = (type) => property.documents.find((item) => item.type === type);
  const documents = LEGAL_DOCUMENTS.filter(([type]) => type !== 'GST_CERTIFICATE' || form.hasGst === 'yes');
  const missingDocuments = documents.filter(([type, , , required]) => required && !documentOf(type)).map(([, label]) => label);
  const accountTypeSaved = Boolean(saved?.accountType);
  const complete = property.completedSections.includes('legal') && !dirty && missingDocuments.length === 0;
  const verification = finance?.payout?.verification;
  const [statusText, statusClass] = VERIFICATION_TEXT[verification?.status] ?? VERIFICATION_TEXT.NOT_STARTED;

  const setValue = (key, value) => {
    touchedRef.current = true;
    setForm((current) => ({ ...current, [key]: value }));
    setErrors(({ [key]: _removed, ...rest }) => rest);
    setDirty(true);
    notify(null);
  };
  // `clean` tidies what is typed (upper-case, digits only, max length) so the box can never hold an invalid shape.
  const field = (key, clean = (v) => v) => ({
    value: form[key], onChange: (event) => setValue(key, clean(event.target.value)), error: errors[key], flag: flag(key), 'aria-invalid': Boolean(errors[key]),
  });
  const setComplianceValue = (key, value) => {
    complianceTouchedRef.current = true;
    setCompliance((current) => ({ ...current, [key]: value }));
    setComplianceErrors(({ [key]: _removed, ...rest }) => rest);
  };
  const complianceField = (key, clean = (v) => v) => ({
    value: compliance[key], onChange: (event) => setComplianceValue(key, clean(event.target.value)), error: complianceErrors[key], flag: flag(key),
  });

  // One request at a time: a second click while one runs is ignored.
  const run = async (name, work, { setFieldErrors = setErrors, scope = formRef } = {}) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(name);
    notify(null);
    try {
      await work();
    } catch (error) {
      const found = Object.fromEntries(Object.entries(formErrors(error, LABELS)).map(([key, message]) => [key.split('.')[0], message]));
      setFieldErrors((current) => ({ ...current, ...found }));
      notify({ kind: 'error', text: Object.keys(found).length ? 'Fix the highlighted fields, then save again.' : toUserMessage(error, { fallback: 'Could not save. Please try again.' }) });
      if (Object.keys(found).length) revealFirstError(scope.current);
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    const found = validate(form, saved);
    setErrors(found);
    // Counts only: PAN, GSTIN, IFSC and account numbers are never sent to telemetry.
    if (Object.keys(found).length) {
      trackFormSubmit({ formName: 'PROPERTY_LEGAL_DETAILS', moduleName: 'PARTNER_HUB', success: false, errorCount: Object.keys(found).length, reason: 'VALIDATION', recordType: 'PROPERTY', recordId: property.id });
      revealFirstError(formRef.current);
      return;
    }
    run('save', async () => {
      // Sent compacted (no spaces, upper-case): the API stores exactly what it receives.
      const clean = {
        ...form,
        legalName: form.legalName.trim(),
        accountHolder: form.accountHolder.trim(),
        bankName: form.bankName.trim(),
        branch: form.branch.trim(),
        pan: compact(form.pan),
        gstin: compact(form.gstin),
        ifsc: compact(form.ifsc),
        accountNumber: compact(form.accountNumber),
      };
      const next = await saveWizardLegal(property.id, clean);
      onSaved(next);
      // Hotel PAN / GST entity name go to the finance tax endpoint (only when one is filled).
      const view = await saveWizardTaxExtras(property.id, clean);
      if (view) setFinance(view);
      trackFormSubmit({ formName: 'PROPERTY_LEGAL_DETAILS', moduleName: 'PARTNER_HUB', success: true, recordType: 'PROPERTY', recordId: property.id });
      clearLegalDraft(property.id);
      touchedRef.current = false;
      setForm(formFrom(next.legal, view ?? finance));
      setRevealedSecrets(null);
      setSaveVersion((v) => v + 1);
      setDirty(false);
      notify({
        kind: 'success',
        text: next.completedSections.includes('legal') ? 'Financial & legal details saved.' : 'Details saved. Now upload the documents below.',
      });
    });
  };

  const verifyBank = () => run('verify', async () => {
    const view = await verifyFinanceBank(property.id);
    setFinance(view);
    const status = view?.payout?.verification?.status;
    notify(status === 'VERIFIED'
      ? { kind: 'success', text: 'Bank account verified with a ₹1 test deposit.' }
      : status === 'FAILED'
        ? { kind: 'error', text: `Bank account check failed${view.payout.verification.failureReason ? `: ${view.payout.verification.failureReason}` : ''}. Check the account number and IFSC.` }
        : { kind: 'info', text: 'The ₹1 check has started. The status updates here.' });
  });

  const saveCompliance = () => {
    const found = validateCompliance(compliance);
    setComplianceErrors(found);
    if (Object.keys(found).length) { revealFirstError(complianceRef.current); return; }
    run('compliance', async () => {
      const view = await saveWizardCompliance(property.id, compliance);
      setFinance(view);
      if (view?.compliance) setCompliance(complianceFromApi(view.compliance));
      notify({ kind: 'success', text: 'Tax details saved.' });
    }, { setFieldErrors: setComplianceErrors, scope: complianceRef });
  };

  const pick = (type) => (file) => {
    const problem = documentFileProblem(file);
    if (problem) { notify({ kind: 'error', text: problem }); return; }
    run(type, async () => { onSaved(await uploadDocument(property.id, type, file)); });
  };
  const remove = (type) => () => run(type, async () => { onSaved(await deleteDocument(property.id, type)); });
  const openDocument = (document) => () => run(document.type, async () => {
    const url = URL.createObjectURL(await loadFile(document.url));
    const link = window.document.createElement('a');
    link.href = url;
    link.download = document.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    trackDownload({ fileType: String(document.name || '').split('.').pop(), fileKind: `legal document ${document.type}`, moduleName: 'PARTNER_HUB', recordType: 'PROPERTY', recordId: property.id });
  });
  const submit = () => run('submit', async () => {
    const result = await submitProperty(property.id);
    trackEvent({ actionName: 'PROPERTY_SUBMITTED_FOR_REVIEW', moduleName: 'PARTNER_HUB', recordType: 'PROPERTY', recordId: property.id });
    onSubmitted(result);
  });

  // What still blocks Submit, in words: the server's list (property.missingItems: [{ field: 'photos.images', message }])
  // when it sends one, else what this page can tell.
  // Documents are listed from this page (it updates as soon as a file is uploaded), so the
  // server's document lines are left out: otherwise each missing document shows twice.
  const serverMissing = Array.isArray(property.missingItems)
    ? property.missingItems.filter((item) => !String(item.field ?? '').startsWith('legal.documents')).map((item) => item.message)
    : null;
  const missing = serverMissing ? [...new Set([
    ...(dirty ? ['Save the tax & bank details'] : []),
    ...serverMissing,
    ...missingDocuments.map((label) => `Upload: ${label}`),
  ])] : [
    ...(!allOtherComplete ? ['Finish the earlier steps'] : []),
    ...(!saved || dirty ? ['Save the tax & bank details'] : []),
    ...(saved && !dirty && !accountTypeSaved && !property.completedSections.includes('legal') ? ['Choose and save the account type'] : []),
    ...missingDocuments.map((label) => `Upload: ${label}`),
  ];
  const companyTypes = [['', 'Select company type'], ...(finance?.companyTypes ?? []).map(({ code, label }) => [code, label])];

  return (
    <>
      {noticeMarkup}
      <form ref={formRef} noValidate onSubmit={onSubmit}>
        <SectionCard icon={Landmark} title="Tax & bank details" subtitle="Used for payouts and invoices. Never shown to guests.">
          <div className="pi-grid">
            <TextField full label="Legal / business name" required {...field('legalName')} maxLength={150} autoComplete="organization" />
            <MaskedField
              label="PAN"
              required
              value={form.pan}
              onValueChange={(val) => setValue('pan', val)}
              clean={(v) => upperAlnum(v, 10)}
              savedLast4={saved?.panLast4}
              savedLength={10}
              saveVersion={saveVersion}
              revealedSavedValue={revealedSecrets?.pan ?? ''}
              onRequestRevealSaved={loadRevealedSecrets}
              revealingSaved={revealingSecrets}
              error={errors.pan}
              flag={flag('pan')}
              maxLength={10}
              autoComplete="off"
              placeholder="e.g. AAPFU0939F"
            />
            <MaskedField
              label="Hotel PAN (optional)"
              value={form.hotelPan}
              onValueChange={(val) => setValue('hotelPan', val)}
              clean={(v) => upperAlnum(v, 10)}
              savedLast4={finance?.tax?.hotelPanLast4}
              savedLength={10}
              saveVersion={saveVersion}
              revealedSavedValue={revealedSecrets?.hotelPan ?? ''}
              onRequestRevealSaved={loadRevealedSecrets}
              revealingSaved={revealingSecrets}
              error={errors.hotelPan}
              flag={flag('hotelPan')}
              maxLength={10}
              autoComplete="off"
              placeholder="If the hotel has its own PAN"
            />
            <YesNoField name="pi-has-gst" legend="Are you registered for GST?" required value={form.hasGst} onChange={(value) => setValue('hasGst', value)} error={errors.hasGst} flag={flag('hasGst')} />
            {form.hasGst === 'yes' && (
              <>
                <MaskedField
                  label="GSTIN"
                  required
                  value={form.gstin}
                  onValueChange={(val) => setValue('gstin', val)}
                  clean={(v) => upperAlnum(v, 15)}
                  savedLast4={saved?.hasGst ? saved.gstinLast4 : ''}
                  savedLength={15}
                  saveVersion={saveVersion}
                  revealedSavedValue={revealedSecrets?.gstin ?? ''}
                  onRequestRevealSaved={loadRevealedSecrets}
                  revealingSaved={revealingSecrets}
                  error={errors.gstin}
                  flag={flag('gstin')}
                  maxLength={15}
                  autoComplete="off"
                  placeholder="15 characters"
                />
                <TextField label="Name on the GST registration (optional)" {...field('gstEntityName')} maxLength={150} autoComplete="off" hint="Leave empty if it is the legal name." />
              </>
            )}
            <TextField label="Account holder name" required {...field('accountHolder')} maxLength={150} autoComplete="off" />
            <TextField label="Bank name" required {...field('bankName')} maxLength={100} autoComplete="off" />
            <fieldset className={`pi-field ${errors.accountType ? 'has-error' : ''} ${flag('accountType') ? 'has-flag' : ''}`}>
              <legend className="pi-label">Account type <span className="req-mark" aria-hidden="true">*</span></legend>
              <div className="pi-segments">
                {BANK_ACCOUNT_TYPES.map(([value, label]) => (
                  <label key={value} className={`pi-segment ${form.accountType === value ? 'is-on' : ''}`}>
                    <input type="radio" name="pi-account-type" value={value} checked={form.accountType === value} onChange={() => setValue('accountType', value)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              {errors.accountType && <span className="field-error" role="alert">{errors.accountType}</span>}
              <FlagNote flag={flag('accountType')} />
            </fieldset>
            <TextField label="Branch (optional)" {...field('branch')} maxLength={100} autoComplete="off" placeholder="e.g. Koregaon Park" />
            <MaskedField
              label="Account number"
              required
              value={form.accountNumber}
              onValueChange={(val) => setValue('accountNumber', val)}
              clean={(v) => digitsOnly(v, 18)}
              savedLast4={saved?.accountLast4}
              savedLength={12}
              saveVersion={saveVersion}
              revealedSavedValue={revealedSecrets?.accountNumber ?? ''}
              onRequestRevealSaved={loadRevealedSecrets}
              revealingSaved={revealingSecrets}
              error={errors.accountNumber}
              flag={flag('accountNumber')}
              inputMode="numeric"
              maxLength={18}
              autoComplete="off"
              placeholder="9 to 18 digits"
            />
            <MaskedField
              label="Confirm account number"
              required={!saved || Boolean(form.accountNumber)}
              value={form.confirmAccount}
              onValueChange={(val) => setValue('confirmAccount', val)}
              clean={(v) => digitsOnly(v, 18)}
              error={errors.confirmAccount}
              flag={flag('confirmAccount')}
              inputMode="numeric"
              maxLength={18}
              autoComplete="off"
              onPaste={(event) => event.preventDefault()}
              placeholder={saved ? 'Only when you change it' : 'Re-enter account number'}
            />
            <MaskedField
              label="IFSC code"
              required
              value={form.ifsc}
              onValueChange={(val) => setValue('ifsc', val)}
              clean={(v) => upperAlnum(v, 11)}
              error={errors.ifsc}
              flag={flag('ifsc')}
              maxLength={11}
              autoComplete="off"
              placeholder="e.g. HDFC0001234"
            />
          </div>
          <label className={`pi-consent ${errors.declaration ? 'has-error' : ''} ${flag('declaration') ? 'has-flag' : ''}`}>
            <input type="checkbox" checked={form.declaration} onChange={(event) => setValue('declaration', event.target.checked)} />
            <span>I confirm these details are correct and that I am authorised to list this property.</span>
          </label>
          {errors.declaration && <p className="field-error" role="alert">{errors.declaration}</p>}
          <FlagNote flag={flag('declaration')} className="rf-note-block" />
          <div className="pi-legal-save">
            <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
              {busy === 'save' ? 'Saving…' : 'Save details'}<CheckCircle2 size={16} aria-hidden="true" />
            </button>
          </div>
          {saved && (
            <div className={`pwx-verify ${flag('bankVerification') ? 'has-flag' : ''}`}>
              <span className={`pwx-status ${statusClass}`}><ShieldCheck size={14} aria-hidden="true" />Bank account: {statusText}</span>
              <button type="button" className="btn btn-light" onClick={verifyBank}
                disabled={Boolean(busy) || dirty || verification?.status === 'VERIFIED' || verification?.status === 'PENDING'}>
                {busy === 'verify' ? 'Checking…' : 'Verify bank account (₹1)'}
              </button>
              {verification?.status === 'FAILED' && verification.failureReason && <small className="field-error">{verification.failureReason}</small>}
              {dirty && <small className="muted-xs">Save the details first.</small>}
              <FlagNote flag={flag('bankVerification')} />
            </div>
          )}
        </SectionCard>
      </form>

      <SectionCard icon={Landmark} title="More tax details (optional)" subtitle="TAN, MSME (Udyam) and company registration, for invoices and TDS.">
        <Collapsible title="TAN, MSME and company registration" subtitle="Fill this only if it applies to you."
          badge={finance?.compliance && [finance.compliance.hasTan, finance.compliance.msmeRegistered, finance.compliance.companyRegistered].some((v) => v !== null && v !== undefined) ? 'Saved' : null}
          forceOpen={Object.keys(complianceErrors).length > 0 || complianceFlagged}>
          <div ref={complianceRef} className="pi-grid">
            <YesNoField name="pi-has-tan" legend="Do you have a TAN?" value={compliance.hasTan} onChange={(value) => setComplianceValue('hasTan', value)} error={complianceErrors.hasTan} flag={flag('hasTan')} />
            {compliance.hasTan === 'yes' && (
              <MaskedField
                label="TAN"
                required
                value={compliance.tanNumber}
                onValueChange={(val) => setComplianceValue('tanNumber', val)}
                clean={(v) => upperAlnum(v, 10)}
                error={complianceErrors.tanNumber}
                flag={flag('tanNumber')}
                maxLength={10}
                autoComplete="off"
                placeholder="e.g. PNEL12345C"
              />
            )}
            <YesNoField name="pi-msme" legend="Registered as MSME (Udyam)?" value={compliance.msmeRegistered} onChange={(value) => setComplianceValue('msmeRegistered', value)} error={complianceErrors.msmeRegistered} flag={flag('msmeRegistered')} />
            {compliance.msmeRegistered === 'yes' && (
              <>
                <ResponsiveSelectField label="MSME category" required value={compliance.msmeCategory} onChange={(event) => setComplianceValue('msmeCategory', event.target.value)} options={MSME_CATEGORY_OPTIONS} error={complianceErrors.msmeCategory} flag={flag('msmeCategory')} />
                <MaskedField
                  label="Udyam number"
                  required
                  value={compliance.msmeNumber}
                  onValueChange={(val) => setComplianceValue('msmeNumber', val)}
                  clean={(v) => v.toUpperCase().slice(0, 19)}
                  error={complianceErrors.msmeNumber}
                  flag={flag('msmeNumber')}
                  maxLength={19}
                  autoComplete="off"
                  placeholder="UDYAM-MH-26-0012345"
                />
              </>
            )}
            <YesNoField name="pi-company" legend="Is the business a registered company?" value={compliance.companyRegistered} onChange={(value) => setComplianceValue('companyRegistered', value)} error={complianceErrors.companyRegistered} flag={flag('companyRegistered')} />
            {compliance.companyRegistered === 'yes' && (
              <>
                <ResponsiveSelectField label="Company type" required value={compliance.companyType} onChange={(event) => setComplianceValue('companyType', event.target.value)} options={companyTypes} error={complianceErrors.companyType} flag={flag('companyType')} />
                <MaskedField
                  label="Registration number (CIN / LLPIN)"
                  required
                  value={compliance.companyRegistrationNumber}
                  onValueChange={(val) => setComplianceValue('companyRegistrationNumber', val)}
                  clean={(v) => v.toUpperCase().slice(0, 30)}
                  error={complianceErrors.companyRegistrationNumber}
                  flag={flag('companyRegistrationNumber')}
                  maxLength={30}
                  autoComplete="off"
                />
                <TextField label="Registered name" required {...complianceField('companyRegistrationName')} maxLength={150} />
                <TextField label="Registered on" required type="date" max={new Date().toISOString().slice(0, 10)} {...complianceField('companyRegisteredOn')} />
              </>
            )}
          </div>
          <div className="pwx-subform-actions">
            <button type="button" className="btn btn-primary" onClick={saveCompliance} disabled={Boolean(busy)}>{busy === 'compliance' ? 'Saving…' : 'Save tax details'}</button>
          </div>
        </Collapsible>
      </SectionCard>

      <SectionCard icon={FileText} title="Documents" subtitle="Private. Only you and the TriponX team can see them.">
        <div className="pi-video-list">
          {documents.map(([type, label, hint, required]) => {
            const document = documentOf(type);
            return (
              <DocumentRow key={type} label={label} required={required} hint={busy === type ? 'Uploading…' : hint} document={document} disabled={Boolean(busy)} flag={flag(`documents.${type}`)}
                onPick={pick(type)} onRemove={remove(type)} onOpen={document && openDocument(document)} />
            );
          })}
        </div>
      </SectionCard>

      {missing.length > 0 && (
        <div className="pwx-missing" role="status">
          <strong>Before you can submit:</strong>
          <ul>{missing.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      )}

      <div className="pi-actions pi-amenity-actions">
        <button
          type="button"
          className="btn btn-light"
          onClick={() => {
            const savedDraft = saveDraftIfDirty();
            onBack();
            if (savedDraft) notify({ kind: 'info', text: 'Unsaved changes saved to draft.' });
          }}
        >
          Back to Policies
        </button>
        {complete && allOtherComplete && (
          <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={submit}>
            {busy === 'submit' ? 'Submitting…' : 'Submit property'}
            <Send size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );
}
