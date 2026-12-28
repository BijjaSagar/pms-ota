// "Add a property" (/list-property/new), two steps:
//   1. PropertyTypePicker — what are you listing? Continue creates a draft on the server.
//   2. PropertyInfoPage — the wizard for that draft (?property=<id>), loaded from the server, so refresh,
//      Back and other devices all continue where the partner stopped.
// Which types exist is decided by the API. ?type=resort (old links) only preselects one in the picker.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthLoading } from '../components/auth/RequireAuth.jsx';
import { PartnerShell } from '../components/partner/PartnerShell.jsx';
import { PropertyInfoPage } from '../components/partner/PropertyInfoPage.jsx';
import { PropertyTypePicker } from '../components/partner/PropertyTypePicker.jsx';
import { PARTNER_PATHS } from '../components/partner/paths.js';
import { createProperty, getProperty, loadMasters } from '../lib/api/properties.js';
import { usePartnerLive } from '../lib/api/partnerLive.js';
import { STATUS_INFO } from '../lib/data/propertyStatus.js';
import '../styles/partner.css';
import { toUserMessage } from '../lib/api/userMessage.js';

function NewProperty({ initialType, onCreated }) {
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const onContinue = async (type) => {
    setError('');
    try {
      const property = await createProperty(type);
      if (mounted.current) onCreated(property.id); // left the page meanwhile: don't pull them back
    } catch (problem) {
      if (mounted.current) setError(toUserMessage(problem, { fallback: 'Could not start a new property. Please try again.' }));
    }
  };
  return <PropertyTypePicker cancelTo={PARTNER_PATHS.properties} initialType={initialType} onContinue={onContinue} error={error} />;
}

function Message({ title, text, children }) {
  return (
    <div className="pv-empty">
      <h1 className="pv-empty-title">{title}</h1>
      <p className="muted-sm">{text}</p>
      <div className="pv-empty-actions">
        {children}
        <Link to={PARTNER_PATHS.properties} className="btn btn-light">Back to Your properties</Link>
      </div>
    </div>
  );
}

function ExistingProperty({ id }) {
  const [property, setProperty] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    Promise.all([getProperty(encodeURIComponent(id)), loadMasters()])
      .then(([found]) => { if (active) setProperty(found); })
      .catch((problem) => { if (active) setError(problem); });
    return () => { active = false; };
  }, [id, attempt]);

  // Answers can arrive out of order (a slow upload, then a save): keep the newest.
  const onPropertyChange = (next) => setProperty((current) => (
    current && Date.parse(next.updatedAt) < Date.parse(current.updatedAt) ? current : next
  ));

  // TriponX changed this property (e.g. asked for changes): load it again at once, no manual refresh.
  usePartnerLive((event) => {
    if (event.kind !== 'property' || event.propertyId !== id) return;
    getProperty(encodeURIComponent(id))
      .then((fresh) => setProperty(fresh))
      .catch(() => { /* offline for a moment: the next event or a reload catches up */ });
  });

  if (error) {
    const missing = error.status === 404 || error.status === 400;
    return (
      <Message title={missing ? 'Property not found' : 'We could not load this property'}
        text={missing ? 'It may have been deleted, or it belongs to another account.' : toUserMessage(error, { fallback: 'Please try again in a moment.' })}>
        {!missing && <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
      </Message>
    );
  }
  if (!property) return <AuthLoading label="Loading your property…" />;
  if (!property.editable) {
    const status = STATUS_INFO[property.status];
    return (
      <Message title={`${property.basic.propertyName ?? property.typeLabel} · ${status?.label ?? property.status}`}
        text={property.reviewNote || `${status?.hint ?? ''} Reference ${property.reference}.`} />
    );
  }
  // A new status or review round starts the wizard afresh from the server's data (new flags, steps, answers).
  return <PropertyInfoPage key={`${property.status}:${property.review?.round ?? ''}`} property={property} onPropertyChange={onPropertyChange} />;
}

export default function PartnerNewPropertyPage() {
  const [params, setParams] = useSearchParams();
  const id = params.get('property') || '';
  return (
    <PartnerShell title="Add a property">
      {id
        ? <ExistingProperty key={id} id={id} />
        : <NewProperty initialType={params.get('type') || params.get('from') || ''} onCreated={(created) => setParams({ property: created })} />}
    </PartnerShell>
  );
}
