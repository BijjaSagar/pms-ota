// Partner Hub home: "Your properties" (/list-property/properties), from the API.
// Active (approved properties, from the API) | In progress (drafts, under review, changes needed) with a "From request to live" guide.
// A submitted property is approved at once (until the super admin module exists), so it moves straight to Active.
// ?tab=active | in-progress. Without it, Active is shown unless only in-progress properties exist.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardCheck, Clock3, Info, MapPin, Pencil, Plus, Rocket, Send, Trash2, X } from 'lucide-react';
import { BookingSummary } from '../components/partner/BookingSummary.jsx';
import { PartnerShell } from '../components/partner/PartnerShell.jsx';
import { PrivateImage } from '../components/partner/PrivateImage.jsx';
import { PropertyIcon } from '../components/partner/PropertyIcons.jsx';
import { ReviewCardNote } from '../components/partner/ReviewFlags.jsx';
import { reviewOf } from '../lib/reviewFlags.js';
import { AuthLoading } from '../components/auth/RequireAuth.jsx';
import { IN_PROGRESS_TAB, PARTNER_PATHS, propertyPath } from '../components/partner/paths.js';
import { cachedProperties, deleteProperty, listProperties } from '../lib/api/properties.js';
import { useAuth } from '../lib/context/useAuth.js';
import { PROPERTY_INFO_SECTIONS } from '../lib/data/partner.js';
import { STATUS_INFO } from '../lib/data/propertyStatus.js';
import { nameOf } from '../lib/utils/propertySummary.js';
import '../styles/partner.css';
import { trackEvent } from '../lib/analytics/monitoringTracker.js';
import '../styles/partner-properties.css';
import { toUserMessage } from '../lib/api/userMessage.js';

const ACTIVE = 'active';

// Statuses of each view, in display order.
const GROUPS = {
  [ACTIVE]: ['LIVE', 'SUSPENDED', 'DEACTIVATED'],
  [IN_PROGRESS_TAB]: ['CHANGES_REQUESTED', 'UNDER_REVIEW', 'DRAFT', 'REJECTED'],
};
const VIEWS = [
  { key: ACTIVE, label: 'Active' },
  { key: IN_PROGRESS_TAB, label: 'In progress' },
];
const EMPTY = {
  [ACTIVE]: { Icon: CheckCircle2, title: 'No active properties yet', text: 'Once you submit a property, it appears here with its bookings and earnings.' },
  [IN_PROGRESS_TAB]: { Icon: ClipboardCheck, title: 'Nothing in progress', text: 'Drafts, properties waiting for TriponX review and properties that need changes appear here.' },
};
const STEPS = [
  { Icon: Plus, title: 'Add your property', text: 'Pick the type and fill in the details.' },
  { Icon: Send, title: 'Submit it', text: 'Complete every step and submit your property.' },
  { Icon: Rocket, title: 'Go live', text: 'TriponX reviews it, usually within 48 hours. Once approved, guests can find and book it.' },
];

const dateOf = (iso) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

function AddButton({ className = '' }) {
  return (
    <Link to={PARTNER_PATHS.newProperty} className={`btn btn-primary ${className}`} data-track-action="ADD_PROPERTY_CLICKED" data-track-module="PARTNER_HUB">
      <Plus size={18} aria-hidden="true" />Add a property
    </Link>
  );
}

function Empty({ Icon, title, text, children }) {
  return (
    <div className="pv-empty">
      <span className="pv-empty-icon"><Icon size={26} aria-hidden="true" /></span>
      <h2 className="pv-empty-title">{title}</h2>
      <p className="muted-sm">{text}</p>
      <div className="pv-empty-actions">{children}</div>
    </div>
  );
}

function PropertyCard({ property: p, deleting, onDelete }) {
  const status = STATUS_INFO[p.status] ?? { label: p.status, tone: 'wait' };
  const inReview = p.status === 'CHANGES_REQUESTED' || p.status === 'REJECTED';
  return (
    <li className={`pv-card ${inReview ? 'has-review' : ''}`}>
      {p.coverUrl && <PrivateImage path={p.coverUrl} alt="" className="pv-card-cover" />}
      <div className="pv-card-top">
        <span className="pv-card-art"><PropertyIcon type={p.type} size={34} /></span>
        <span className={`pv-chip is-${status.tone}`}>
          {status.tone === 'good' ? <CheckCircle2 size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}{status.label}
        </span>
      </div>
      <strong className="pv-card-name">{nameOf(p)}</strong>
      <span className="pv-card-meta">
        {p.typeLabel}
        {p.city && <><span aria-hidden="true">·</span><MapPin size={13} aria-hidden="true" />{p.city}</>}
      </span>
      <span className="pv-card-meta">
        {p.editable
          ? `${p.completedSections.length} of ${PROPERTY_INFO_SECTIONS.length} steps complete`
          : `${p.totalRooms} room${p.totalRooms === 1 ? '' : 's'}`}
      </span>
      {inReview
        ? <ReviewCardNote review={reviewOf(p)} status={p.status} fallbackNote={p.reviewNote} />
        : p.reviewNote && <p className="pv-card-note"><Info size={14} aria-hidden="true" />{p.reviewNote}</p>}
      {p.editable && (
        <div className="pv-card-actions">
          <Link to={propertyPath(p.id)} className="btn btn-primary" data-track-action="OPEN_PROPERTY" data-track-module="PARTNER_HUB" data-track-record-type="PROPERTY" data-track-record-id={p.id}>
            {p.status === 'UNDER_REVIEW' || p.completedSections.length >= PROPERTY_INFO_SECTIONS.length
              ? <><Pencil size={15} aria-hidden="true" />Edit</>
              : <>Continue<ArrowRight size={15} aria-hidden="true" /></>}
          </Link>
          {p.status === 'DRAFT' && (
            <button type="button" className="btn btn-light" data-track-action="DELETE_PROPERTY_DRAFT_CLICKED" data-track-module="PARTNER_HUB" data-track-record-type="PROPERTY" data-track-record-id={p.id} onClick={() => onDelete(p)} disabled={deleting} aria-label={`Delete draft ${p.reference}`}>
              <Trash2 size={15} aria-hidden="true" />{deleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </div>
      )}
      <div className="pv-card-foot">
        <span><CalendarDays size={13} aria-hidden="true" />{dateOf(p.submittedAt ?? p.createdAt)}</span>
        <span className="ref-code">{p.reference}</span>
        {p.hotelCode && (
          <span className="ref-code ref-code-num" title="Hotel ID shown in the TriponX website links">
            Hotel ID {p.hotelCode}
          </span>
        )}
      </div>
    </li>
  );
}

function Properties() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const account = user?.id;
  const [items, setItems] = useState(() => cachedProperties(account)); // cached list shows at once, then refreshes
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const latest = useRef(0); // only the newest request may update the screen

  const load = useCallback(async () => {
    const request = ++latest.current;
    setError('');
    try {
      const found = await listProperties(account);
      if (request === latest.current) setItems(found);
    } catch (problem) {
      if (request === latest.current) setError(toUserMessage(problem, { fallback: 'Could not load your properties.' }));
    }
  }, [account]);
  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);

  const inGroup = (key) => (items ?? []).filter((p) => GROUPS[key].includes(p.status));
  const asked = params.get('tab');
  const fallback = !inGroup(ACTIVE).length && inGroup(IN_PROGRESS_TAB).length ? IN_PROGRESS_TAB : ACTIVE;
  const view = Object.hasOwn(GROUPS, asked ?? '') ? asked : fallback;
  const shown = inGroup(view).sort((a, b) => GROUPS[view].indexOf(a.status) - GROUPS[view].indexOf(b.status));
  const showSummary = view === ACTIVE && shown.length > 0;

  const onDelete = (property) => {
    setPendingDelete(property);
  };

  const confirmDelete = async () => {
    const property = pendingDelete;
    if (!property || deleting) return;
    setDeleting(property.id);
    setError('');
    try {
      await deleteProperty(property.id);
      trackEvent({ actionName: 'PROPERTY_DRAFT_DELETED', moduleName: 'PARTNER_HUB', recordType: 'PROPERTY', recordId: property.id });
      setItems((current) => current.filter((p) => p.id !== property.id));
      setPendingDelete(null);
    } catch (problem) {
      setError(toUserMessage(problem, { fallback: 'Could not delete this draft. Please try again.' }));
      setPendingDelete(null);
    } finally {
      setDeleting('');
    }
  };

  useEffect(() => {
    if (!pendingDelete) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !deleting) setPendingDelete(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingDelete, deleting]);

  return (
    <>
      <header className="pv-head">
        <div>
          <h1 className="pp-title">Your properties</h1>
          <p className="muted-sm pv-sub">Track bookings, finish pending listings and add new places.</p>
        </div>
        <AddButton className="pv-head-cta" />
      </header>

      <div className="pv-switch" role="group" aria-label="Show properties">
        {VIEWS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={view === key} className={view === key ? 'is-on' : ''}
            data-track-action="PROPERTIES_TAB" data-track-module="PARTNER_HUB" data-track-label={label}
            onClick={() => setParams({ tab: key }, { replace: true })}>
            {label}<span className="pv-switch-count">{items ? inGroup(key).length : '–'}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="pi-notice is-error" role="alert">
          <Info size={18} aria-hidden="true" /><span>{error}</span>
          {!items && <button type="button" className="btn btn-light" onClick={load}>Try again</button>}
        </div>
      )}

      {showSummary ? (
        <BookingSummary properties={shown} />
      ) : (
        <div className="pv-layout">
          <section className="pv-panel" aria-label={view === ACTIVE ? 'Active properties' : 'Properties in progress'}>
            {!items && !error && <AuthLoading label="Loading your properties…" />}
            {items && shown.length === 0 && <Empty {...EMPTY[view]}><AddButton className="pv-add-block" /></Empty>}
            {shown.length > 0 && (
              <ul className="pv-grid">
                {shown.map((p) => <PropertyCard key={p.id} property={p} deleting={deleting === p.id} onDelete={onDelete} />)}
              </ul>
            )}
          </section>

          <aside className="pv-guide" aria-labelledby="pv-guide-title">
            <h2 id="pv-guide-title" className="pv-guide-title">From request to live</h2>
            <ol className="pv-steps">
              {STEPS.map(({ Icon, title, text }, i) => (
                <li key={title}>
                  <span className="pv-step-icon"><Icon size={16} aria-hidden="true" /></span>
                  <div>
                    <strong><span className="sr-only">Step {i + 1}: </span>{title}</strong>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}

      {pendingDelete && createPortal(
        <div
          className="pv-del-backdrop"
          role="presentation"
          onMouseDown={() => { if (!deleting) setPendingDelete(null); }}
        >
          <div
            className="pv-del-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pv-del-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="pv-del-top">
              <span className="pv-del-icon" aria-hidden="true">
                <Trash2 size={20} />
              </span>
              <button
                type="button"
                className="pv-del-close"
                aria-label="Close dialog"
                disabled={Boolean(deleting)}
                onClick={() => setPendingDelete(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <h2 id="pv-del-title" className="pv-del-title">
              Delete {pendingDelete.propertyName || `this ${String(pendingDelete.typeLabel ?? 'property').toLowerCase()} draft`}?
            </h2>
            <p className="pv-del-desc">
              Everything saved in this draft — including its rooms, photos, and uploaded documents — will be permanently removed.
            </p>

            <div className="pv-del-actions">
              <button
                type="button"
                className="pv-del-cancel"
                disabled={Boolean(deleting)}
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pv-del-confirm"
                disabled={Boolean(deleting)}
                onClick={confirmDelete}
              >
                <Trash2 size={14} aria-hidden="true" />
                {deleting ? 'Deleting…' : 'Delete draft'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export default function PartnerPropertiesPage() {
  return <PartnerShell title="Your properties"><Properties /></PartnerShell>;
}
