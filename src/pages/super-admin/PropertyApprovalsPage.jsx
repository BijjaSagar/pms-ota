// Super Admin — Partner Approvals queue & property review (live API: /api/v1/super-admin/property-approvals).
// Queue: route 1. Review: route 2 (sections/fields rendered generically by `kind`), marks route 3, assign route 4,
// decision route 5, private files route 6 (Bearer fetch -> blob URLs), reveal route 7.
// Only SUPER_ADMIN may mark / assign / decide / reveal; other roles get a read-only view.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Info,
  MapPin,
  Play,
  X,
} from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { useApprovalsApi } from '../../lib/context/ApprovalsApiContext.jsx';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { assignPropertyRm as assignHotelRm, listRms } from '../../lib/api/superAdminManagement.js';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  SA_ROLE_LABELS,
  SaErrorBlock,
  SaHistory,
  SaLoadingBlock,
  SaPager,
  canDecide,
  errorText,
  fieldErrorList,
  formatDate,
  formatDateTime,
  formatWaiting,
  initials,
  isAbort,
  isConflict,
  useAdminFileUrl,
  useDebounced,
} from './superAdminCommon.jsx';

const PAGE_SIZE = 20;
const MAX_KEYS_PER_CALL = 500;
const CONFLICT_TEXT =
  'Someone else already decided this property, or the partner started a new round. Reloading the latest version…';

const QUEUE_TABS = [
  { id: 'all-pending', label: 'All pending', count: 'allPending' },
  { id: 'pending', label: 'New submissions', count: 'pending' },
  { id: 'resubmitted', label: 'Resubmissions', count: 'resubmitted' },
  { id: 'changes-requested', label: 'Changes requested', count: 'changesRequested' },
  { id: 'approved', label: 'Approved', count: 'approved' },
  { id: 'rejected', label: 'Rejected', count: 'rejected' },
];

const SORT_OPTIONS = [
  { id: 'oldest', label: 'Oldest first' },
  { id: 'newest', label: 'Newest first' },
  { id: 'sla', label: 'SLA risk first' },
];

const SECTION_SUBTITLES = {
  basic: 'Property details, star rating, channel manager and guest contacts',
  location: 'Map pin, address fields, directions and nearby places',
  amenities: 'Property-level amenities answered Yes/No, one mark per category',
  rooms: 'Room types, beds, occupancy, extra beds, prices, room amenities and rate plans',
  photos: 'Cover, photos and videos with their tags and captions',
  policies: 'Check-in / check-out, house rules, children, pets, meals and cancellation',
  legal: 'Ownership, tax, bank account and documents',
};

const DECISION_OPTIONS = [
  { id: 'approve', title: 'Approve & go live', description: 'Property becomes bookable on TriponX right away.' },
  { id: 'request-changes', title: 'Request changes', description: 'Partner gets the flagged fields with your notes and can resubmit.' },
  { id: 'reject', title: 'Reject listing', description: 'Partner is told why the listing was rejected.' },
];

const DECISION_LABELS = {
  APPROVE: 'Approved',
  REQUEST_CHANGES: 'Changes requested',
  REJECT: 'Rejected',
};

const STATUS_LABELS = {
  DRAFT: 'Draft',
  UNDER_REVIEW: 'Under review',
  CHANGES_REQUESTED: 'Changes requested',
  LIVE: 'Live',
  REJECTED: 'Rejected',
};

const REVEAL_FIELDS = { pan: 'pan', hotelPan: 'hotelPan', gstin: 'gstin', accountNumber: 'account', account: 'account' };

function statusPillClass(status) {
  if (status === 'LIVE') return 'sa-pill-green';
  if (status === 'CHANGES_REQUESTED' || status === 'REJECTED') return 'sa-pill-red';
  return 'sa-pill-amber';
}

function roundLabel(round) {
  const r = Number(round) || 0;
  if (r <= 1) return 'First submission';
  return `Resubmission · round ${r}`;
}

function starsLabel(stars) {
  const n = Number(stars);
  return Number.isFinite(n) && n > 0 ? `${n}★` : null;
}

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

const isEmptyValue = (v) => v === null || v === undefined || (typeof v === 'string' && !v.trim());

function displayText(value) {
  if (isEmptyValue(value)) return 'Not provided';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.length ? value.map(displayText).join(', ') : 'Not provided';
  if (typeof value === 'object') {
    if ('label' in value) return `${value.label}: ${displayText(value.value)}`;
    return Object.values(value).map(displayText).join(' · ');
  }
  return String(value);
}

function yesNo(value) {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  const t = String(value ?? '').trim().toLowerCase();
  if (t === 'yes' || t === 'true') return 'yes';
  if (t === 'no' || t === 'false') return 'no';
  return null;
}

function isFullWidth(field) {
  if (['list', 'image', 'video', 'document'].includes(field.kind)) return true;
  if (Array.isArray(field.value)) return true;
  return typeof field.value === 'string' && field.value.length > 48;
}

/** The longest field key that a server field-error path points at (e.g. "fields.rooms.<id>.name.note"). */
function matchFieldKey(path, keys) {
  let best = null;
  keys.forEach((key) => {
    const candidates = [key, `fields.${key}`];
    candidates.forEach((c) => {
      if (path === c || path.startsWith(`${c}.`)) {
        if (!best || key.length > best.length) best = key;
      }
    });
  });
  return best;
}

// ======================================================================================
// Shared pieces
// ======================================================================================

function CoverThumb({ url, className }) {
  const file = useAdminFileUrl(url);
  return (
    <div className={`${className} ${file.src ? 'has-img' : ''}`} aria-hidden="true">
      {file.src && <img src={file.src} alt="" loading="lazy" />}
    </div>
  );
}

function AdminImage({ url, alt }) {
  const file = useAdminFileUrl(url);
  if (file.loading) return <div className="sa-media-box is-loading" aria-label="Loading image" />;
  if (file.error) {
    return (
      <div className="sa-media-box is-error">
        <span>Could not load the image.</span>
        <button type="button" className="sa-outline-btn" onClick={file.retry}>Retry</button>
      </div>
    );
  }
  if (!file.src) return <div className="sa-media-box">No image</div>;
  return (
    <a className="sa-media-box" href={file.src} target="_blank" rel="noreferrer noopener">
      <img src={file.src} alt={alt} loading="lazy" />
    </a>
  );
}

function AdminVideo({ url }) {
  const [enabled, setEnabled] = useState(false);
  const file = useAdminFileUrl(url, { enabled });
  if (!enabled) {
    return (
      <button type="button" className="sa-media-box is-action" onClick={() => setEnabled(true)}>
        <Play size={18} aria-hidden="true" />
        <span>Load video</span>
      </button>
    );
  }
  if (file.loading) return <div className="sa-media-box is-loading" aria-label="Loading video" />;
  if (file.error) {
    return (
      <div className="sa-media-box is-error">
        <span>Could not load the video.</span>
        <button type="button" className="sa-outline-btn" onClick={file.retry}>Retry</button>
      </div>
    );
  }
  return (
    <div className="sa-media-box">
      <video src={file.src ?? undefined} controls preload="metadata" />
    </div>
  );
}

function AdminDocument({ url, label }) {
  const [enabled, setEnabled] = useState(false);
  const file = useAdminFileUrl(url, { enabled });
  if (!url) return null;
  if (!enabled) {
    return (
      <button type="button" className="sa-outline-btn sa-doc-btn" onClick={() => setEnabled(true)}>
        <FileText size={14} aria-hidden="true" /> View document
      </button>
    );
  }
  if (file.loading) return <div className="sa-media-box is-loading" aria-label="Loading document" />;
  if (file.error) {
    return (
      <div className="sa-media-box is-error">
        <span>{errorText(file.error, 'Could not open the document.')}</span>
        <button type="button" className="sa-outline-btn" onClick={file.retry}>Retry</button>
      </div>
    );
  }
  if (!file.src) return null;
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf';
  return (
    <div className="sa-doc-preview">
      {isImage && <img src={file.src} alt={label} />}
      {isPdf && <iframe src={file.src} title={label} />}
      <a className="sa-outline-btn sa-doc-btn" href={file.src} target="_blank" rel="noreferrer noopener">
        <FileText size={14} aria-hidden="true" /> Open in new tab
      </a>
    </div>
  );
}

function MaskedValue({ field, propertyId, canReveal, onToast }) {
  const api = useApprovalsApi();
  const [revealed, setRevealed] = useState(null);
  const [busy, setBusy] = useState(false);
  const formKey = String(field.key).split('.').pop();
  const revealField = REVEAL_FIELDS[formKey];

  const reveal = async () => {
    setBusy(true);
    try {
      const res = await api.reveal(propertyId, revealField);
      setRevealed(typeof res?.value === 'string' ? res.value : '');
    } catch (error) {
      onToast(errorText(error, 'Could not reveal this value.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="sa-masked">
      <span className="sa-masked-val">{revealed ?? displayText(field.value)}</span>
      {canReveal && revealField && !isEmptyValue(field.value) && field.value !== 'Not provided' && (
        revealed == null ? (
          <button type="button" className="sa-link-btn" onClick={reveal} disabled={busy}>
            <Eye size={13} aria-hidden="true" /> {busy ? 'Revealing…' : 'Reveal'}
          </button>
        ) : (
          <button type="button" className="sa-link-btn" onClick={() => setRevealed(null)}>
            <EyeOff size={13} aria-hidden="true" /> Hide
          </button>
        )
      )}
    </span>
  );
}

function SubItems({ items }) {
  return (
    <div className="sa-amenity-grid sa-sub-grid">
      {items.map((item, i) => {
        const label = item.label ?? item.name ?? `Item ${i + 1}`;
        const yn = yesNo(item.value ?? item.answer);
        return (
          <div key={`${label}-${i}`} className="sa-field-card sa-amenity-item-card">
            <span className="sa-amenity-item-name">{label}</span>
            {yn ? (
              <span className={`sa-yn-pill is-${yn}`}>{yn === 'yes' ? 'Yes' : 'No'}</span>
            ) : (
              <span className="sa-sub-val">{displayText(item.value ?? item.answer)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FieldValue({ field, propertyId, canReveal, onToast }) {
  const api = useApprovalsApi();
  const { kind, value } = field;
  if (kind === 'image') {
    const url = field.url || (field.mediaId ? api.mediaPath(propertyId, field.mediaId) : null);
    return (
      <>
        <AdminImage url={url} alt={field.label} />
        {!isEmptyValue(value) && <p className="sa-field-value">{displayText(value)}</p>}
      </>
    );
  }
  if (kind === 'video') {
    const url = field.url || (field.mediaId ? api.mediaPath(propertyId, field.mediaId) : null);
    return (
      <>
        {url ? <AdminVideo url={url} /> : null}
        {!isEmptyValue(value) && <p className="sa-field-value">{displayText(value)}</p>}
      </>
    );
  }
  if (kind === 'document') {
    const url = field.url || (field.docType ? api.documentPath(propertyId, field.docType) : null);
    return (
      <>
        <p className="sa-field-value">{displayText(value)}</p>
        <AdminDocument url={url} label={field.label} />
      </>
    );
  }
  if (kind === 'masked') {
    return (
      <p className="sa-field-value">
        <MaskedValue field={field} propertyId={propertyId} canReveal={canReveal} onToast={onToast} />
      </p>
    );
  }
  if (kind === 'yesno') {
    const yn = yesNo(value);
    return yn ? (
      <p className="sa-field-value"><span className={`sa-yn-pill is-${yn}`}>{yn === 'yes' ? 'Yes' : 'No'}</span></p>
    ) : (
      <p className="sa-field-value">{displayText(value)}</p>
    );
  }
  if (kind === 'money' && typeof value === 'number') {
    return (
      <p className="sa-field-value">
        {value.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })}
      </p>
    );
  }
  if (Array.isArray(value) && value.length > 0) {
    if (value.every((v) => v && typeof v === 'object' && !Array.isArray(v))) return <SubItems items={value} />;
    // Amenity answers ("WiFi: Yes", "Parking: No"): the same Yes / No buttons the partner answered with, read-only.
    const answers = value.map((v) => /^(.*):\s*(Yes|No)$/i.exec(String(v ?? '')));
    if (answers.every(Boolean)) {
      return (
        <ul className="sa-yn-grid">
          {answers.map(([, name, answer], i) => {
            const yes = answer.toLowerCase() === 'yes';
            return (
              <li key={`${i}-${name}`} className="sa-yn-item">
                <span className="sa-yn-name">{name}</span>
                <span className="sa-yn-segments" aria-label={`${name}: ${yes ? 'Yes' : 'No'}`}>
                  <span className={`sa-yn-segment ${yes ? 'is-on' : ''}`} aria-hidden="true">Yes</span>
                  <span className={`sa-yn-segment ${yes ? '' : 'is-on'}`} aria-hidden="true">No</span>
                </span>
              </li>
            );
          })}
        </ul>
      );
    }
    return (
      <ul className="sa-chip-list">
        {value.map((v, i) => <li key={`${i}-${displayText(v)}`}>{displayText(v)}</li>)}
      </ul>
    );
  }
  return <p className={`sa-field-value ${displayText(value) === 'Not provided' ? 'is-empty' : ''}`}>{displayText(value)}</p>;
}

// ======================================================================================
// Queue (route 1)
// ======================================================================================

function QueueView({ list, filters, setFilters, onOpen, onRetry, onReset }) {
  const api = useApprovalsApi();
  const isRm = api.console === 'rm';
  const { data, loading, error } = list;
  const counts = data?.counts ?? {};
  const stats = data?.stats ?? {};
  const types = Array.isArray(data?.types) ? data.types : [];
  const items = Array.isArray(data?.items) ? data.items : [];

  return (
    <>
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Partner Approvals</h1>
          <p className="sa-queue-sub">
            {isRm
              ? 'Hotels of your cities that partners submitted or resubmitted. Check every field before they go live.'
              : 'Submitted and resubmitted partner properties. The Relationship Manager of each city reviews, flags and approves them; here you can view them and move a property to another RM. Properties of a city without an RM wait until you add one.'}
          </p>
        </div>
      </section>

      <section className="sa-kpi-grid" aria-label="Approval queue metrics">
        <div className="sa-card sa-kpi-card">
          <span>Pending review</span>
          <strong>{stats.pending ?? '–'}</strong>
          <small>Active in queue</small>
        </div>
        <div className="sa-card sa-kpi-card">
          <span>Resubmissions</span>
          <strong>{stats.resubmissions ?? '–'}</strong>
          <small>Updated after flags</small>
        </div>
        <div className="sa-card sa-kpi-card">
          <span>SLA at risk</span>
          <strong className="is-warn">{stats.slaAtRisk ?? '–'}</strong>
          <small>Waiting &gt; 36 h of 48 h SLA</small>
        </div>
        <div className="sa-card sa-kpi-card">
          <span>Avg completeness</span>
          <strong>{stats.avgCompleteness != null ? `${Math.round(stats.avgCompleteness)}%` : '–'}</strong>
          <small>Across pending submissions</small>
        </div>
      </section>

      <section className="sa-card sa-filter-bar" aria-label="Filter submissions">
        <div className="sa-filter-pills" role="tablist" aria-label="Filter by status">
          {QUEUE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filters.tab === t.id}
              className={`sa-filter-pill ${filters.tab === t.id ? 'is-active' : ''}`}
              onClick={() => setFilters({ tab: t.id })}
            >
              {t.label}
              {counts[t.count] != null && <span className="sa-pill-count">{counts[t.count]}</span>}
            </button>
          ))}
        </div>

        <div className="sa-filter-selects">
          <select
            className="sa-filter-select"
            aria-label="Filter by property type"
            value={filters.type}
            onChange={(e) => setFilters({ type: e.target.value })}
          >
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t.code} value={t.code}>{t.label}</option>
            ))}
          </select>
          {!isRm && (
            <select
              className="sa-filter-select"
              aria-label="Filter by Relationship Manager"
              value={filters.rm ?? ''}
              onChange={(e) => setFilters({ rm: e.target.value })}
            >
              <option value="">All hotels</option>
              <option value="with">With an RM</option>
              <option value="none">No RM for the city</option>
              <option value="suspicious">Reported suspicious</option>
            </select>
          )}
          <select
            className="sa-filter-select"
            aria-label="Sort"
            value={filters.sort}
            onChange={(e) => setFilters({ sort: e.target.value })}
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
      </section>

      <section className="sa-queue-list" aria-label="Submitted properties" aria-busy={loading}>
        {error && !data ? (
          <SaErrorBlock message={errorText(error, 'Could not load the approval queue.')} onRetry={onRetry} />
        ) : loading && !data ? (
          <SaLoadingBlock label="Loading the approval queue…" />
        ) : (
          <>
            {error && (
              <SaErrorBlock message={errorText(error, 'Could not refresh the approval queue.')} onRetry={onRetry} />
            )}
            {items.length === 0 ? (
              <div className="sa-card sa-queue-empty">
                <h3>{filters.q || filters.type ? 'No matching properties' : 'Nothing here right now'}</h3>
                <p>
                  {filters.q || filters.type
                    ? 'Try clearing your search or switching filters.'
                    : 'No properties are in this list. New submissions show up here automatically.'}
                </p>
                {(filters.q || filters.type || filters.tab !== 'all-pending') && (
                  <button type="button" className="sa-outline-btn" onClick={onReset}>
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <div className={`sa-approvals-sheet ${loading ? 'sa-is-refreshing' : ''}`}>
                <div className="sa-table-wrap">
                  <table className="sa-table sa-approvals-table">
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th>Type &amp; Location</th>
                        <th>Partner</th>
                        <th>Status</th>
                        <th>Completeness</th>
                        <th>{isRm ? 'Reviewer' : 'RM / Reviewer'}</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((prop) => (
                        <QueueRow isRm={isRm} key={prop.propertyId} prop={prop} onOpen={onOpen} onDeleted={onRetry} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <SaPager
              page={data?.page ?? filters.page}
              pageSize={data?.pageSize ?? PAGE_SIZE}
              total={data?.total ?? 0}
              onPage={(page) => setFilters({ page }, { keepPage: true })}
            />
          </>
        )}
      </section>
    </>
  );
}

function QueueRow({ prop, onOpen, isRm, onDeleted }) {
  const api = useApprovalsApi();
  const open = () => onOpen(prop.propertyId);
  const place = [prop.city, prop.state].filter(Boolean).join(', ');
  const stars = starsLabel(prop.starRating);
  const completeness = Math.max(0, Math.min(100, Math.round(Number(prop.completeness) || 0)));
  const flags = Number(prop.flagCount) || 0;
  return (
    <tr
      className="sa-approvals-row"
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          open();
        }
      }}
      tabIndex={0}
      aria-label={`${isRm ? 'Review' : 'View'} ${prop.name}`}
    >
      <td>
        <div className="sa-approvals-prop-cell">
          <CoverThumb url={prop.coverUrl} className="sa-hero-thumb sa-approvals-thumb" />
          <div className="sa-approvals-prop-text">
            <strong className="sa-approvals-name">{prop.name || 'Untitled property'}</strong>
            <span className="sa-prop-id sa-mono">
              {prop.reference || prop.hotelCode || '—'}
              {prop.suspicious && <span className="sa-pill sa-pill-red sa-suspicious-tag">Suspicious</span>}
            </span>
          </div>
        </div>
      </td>
      <td>
        <div className="sa-approvals-col">
          <span>
            {prop.typeLabel || 'Property'}
            {stars && <> · <strong>{stars}</strong></>}
          </span>
          {place && (
            <span className="sa-cell-sub sa-inline-meta">
              <MapPin size={12} aria-hidden="true" />
              {place}
            </span>
          )}
        </div>
      </td>
      <td>
        <span className="sa-approvals-partner">{prop.partner?.name || '—'}</span>
      </td>
      <td>
        <div className="sa-approvals-status">
          <span className={`sa-pill ${statusPillClass(prop.status)}`}>{STATUS_LABELS[prop.status] ?? prop.status}</span>
          <span className="sa-cell-sub">{roundLabel(prop.round)}</span>
        </div>
      </td>
      <td>
        <div className="sa-approvals-progress">
          <div className="sa-queue-metric-top">
            <strong className="sa-mono">{completeness}%</strong>
            <small className="sa-mono">
              {prop.reviewedFields ?? 0}/{prop.totalFields ?? 0} ·{' '}
              <span className={flags > 0 ? 'sa-flag-txt' : ''}>{plural(flags, 'flag')}</span>
            </small>
          </div>
          <div className="sa-progress-track" aria-hidden="true">
            <div className="sa-progress-fill" style={{ width: `${completeness}%` }} />
          </div>
        </div>
      </td>
      <td>
        <div className="sa-approvals-reviewer">
          {isRm ? (
            <>
              <span className="sa-reviewer-avatar" title="Your hotel">You</span>
              <span className="sa-cell-sub">Your city</span>
            </>
          ) : (
            <>
              <span
                className={`sa-reviewer-avatar ${prop.rm || prop.assignee ? '' : 'is-empty'}`}
                title={prop.rm ? `Relationship Manager ${prop.rm.name}` : prop.assignee ? `Assigned to ${prop.assignee.name}` : 'Unassigned'}
              >
                {prop.rm ? initials(prop.rm.name) : prop.assignee ? initials(prop.assignee.name) : '–'}
              </span>
              <span className="sa-cell-sub">
                {prop.rm ? `RM · ${prop.rm.name}` : 'No RM for the city'}
                {prop.assignee ? ` · ${prop.assignee.name}` : ''}
              </span>
            </>
          )}
        </div>
      </td>
      <td>
        <div className="sa-row-actions">
          <button
            type="button"
            className="sa-review-open-btn"
            onClick={(e) => {
              e.stopPropagation();
              open();
            }}
          >
            {isRm ? 'Review' : 'View'}
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <TestDeleteButton api={api.testDelete} path={`properties/${prop.propertyId}`} property={prop.propertyId} what="this hotel" onDeleted={onDeleted} />
        </div>
      </td>
    </tr>
  );
}

// ======================================================================================
// Review detail (routes 2–7)
// ======================================================================================

// `prevFlags`: fields flagged last round count as flagged until marked correct again.
function sectionStats(section, marks, prevFlags = {}) {
  const fields = Array.isArray(section.fields) ? section.fields : [];
  let ok = 0;
  let flagged = 0;
  fields.forEach((f) => {
    const st = marks[f.key]?.state;
    if (st === 'OK') ok += 1;
    else if (st === 'FLAGGED' || prevFlags[f.key]) flagged += 1;
  });
  const total = fields.length;
  const status = flagged > 0 ? 'flagged' : ok === total ? 'approved' : 'pending';
  const meta = flagged > 0 ? plural(flagged, 'flag') : `${ok}/${total}`;
  return { ok, flagged, total, status, meta };
}

function ReviewDetail({ propertyId, canEdit, canManage = false, onBack, onToast, onChanged, onName, queueTotal, refreshKey }) {
  const api = useApprovalsApi();
  const isRm = api.console === 'rm';
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reload, setReload] = useState(0);
  const [marks, setMarks] = useState({});
  const [activeSectionId, setActiveSectionId] = useState('basic');
  const [saving, setSaving] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [flagDrafts, setFlagDrafts] = useState({});
  const [decision, setDecision] = useState(null);
  const [message, setMessage] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [decisionErrors, setDecisionErrors] = useState([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api.get(propertyId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ data, loading: false, error: null });
        onName?.(data?.property?.name ?? '');
        setMarks(data?.review?.fields ?? {});
        setSaving({});
        setFieldErrors({});
        setFlagDrafts({});
        setDecisionErrors([]);
        setConfirmOpen(false);
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [api, propertyId, reload, refreshKey, onName]);

  const doReload = useCallback(() => setReload((n) => n + 1), []);
  const onConflict = useCallback(() => {
    onToast(CONFLICT_TEXT, 'error');
    onChanged();
    doReload();
  }, [onToast, onChanged, doReload]);

  const data = state.data;
  const property = data?.property ?? null;
  const partner = data?.partner ?? null;
  const review = data?.review ?? null;
  const previousRound = data?.previousRound ?? null;
  const sections = useMemo(() => (Array.isArray(data?.sections) ? data.sections : []), [data]);
  const checks = Array.isArray(data?.checks) ? data.checks : [];
  const history = Array.isArray(data?.history) ? data.history : [];
  const superAdmins = useMemo(
    () => (Array.isArray(data?.admins) ? data.admins.filter((a) => !a.role || a.role === 'SUPER_ADMIN') : []),
    [data],
  );

  const editable = Boolean(canEdit && review && review.status === 'OPEN' && property?.status === 'UNDER_REVIEW');
  const activeSection = sections.find((s) => s.id === activeSectionId) ?? sections[0] ?? null;

  // Resubmission: answers marked correct last round and not changed come back marked; show only the rest.
  const recheck = editable ? data?.recheck ?? null : null;
  const toCheck = useMemo(() => new Set(recheck?.toCheck ?? []), [recheck]);
  const [onlyToCheck, setOnlyToCheck] = useState(true);
  const filtering = Boolean(recheck && toCheck.size > 0 && onlyToCheck);
  const shownFields = (activeSection?.fields ?? []).filter((field) => !filtering || toCheck.has(field.key));
  // Open on the first section that has something to check.
  const jumpedRef = useRef(false);
  useEffect(() => {
    if (jumpedRef.current || !recheck || !toCheck.size) return;
    jumpedRef.current = true;
    const first = sections.find((s) => (s.fields ?? []).some((f) => toCheck.has(f.key)));
    if (first) setActiveSectionId(first.id);
  }, [recheck, toCheck, sections]);

  const allKeys = useMemo(() => sections.flatMap((s) => (s.fields ?? []).map((f) => f.key)), [sections]);
  const fieldLabels = useMemo(() => {
    const out = {};
    sections.forEach((s) => (s.fields ?? []).forEach((f) => { out[f.key] = { label: f.label, section: s.label, sectionId: s.id }; }));
    return out;
  }, [sections]);

  const flaggedItems = useMemo(
    () =>
      allKeys
        .filter((k) => marks[k]?.state === 'FLAGGED')
        .map((k) => ({ key: k, ...fieldLabels[k], note: marks[k]?.note ?? '' })),
    [allKeys, marks, fieldLabels],
  );
  const okCount = allKeys.filter((k) => marks[k]?.state === 'OK').length;
  const unmarkedCount = allKeys.length - okCount - flaggedItems.length;
  const reviewedSections = sections.filter((s) => sectionStats(s, marks).status === 'approved').length;

  const prevFlags = useMemo(() => {
    const out = {};
    (previousRound?.flags ?? []).forEach((f) => { out[f.fieldKey] = f; });
    return out;
  }, [previousRound]);

  // What this reviewer may decide (an RM follows the switches the Super Admin set).
  const rights = data?.rights ?? { canApproveProperties: true, canRejectProperties: true };
  const allowed = (id) =>
    (id !== 'approve' || rights.canApproveProperties) && (id !== 'reject' || rights.canRejectProperties);
  const effectiveDecision = decision ?? (flaggedItems.length > 0 || !rights.canApproveProperties ? 'request-changes' : 'approve');
  const trimmedMessage = message.trim();

  // ---------- marks (route 3) ----------
  const saveMarks = async (patch) => {
    if (!review) return false;
    const keys = Object.keys(patch);
    if (!keys.length) return true;
    setSaving((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, true])) }));
    try {
      let latest = null;
      for (let i = 0; i < keys.length; i += MAX_KEYS_PER_CALL) {
        const chunk = Object.fromEntries(keys.slice(i, i + MAX_KEYS_PER_CALL).map((k) => [k, patch[k]]));
        latest = await api.saveMarks(propertyId, { round: review.round, fields: chunk });
      }
      if (latest && latest.fields && typeof latest.fields === 'object') {
        setMarks(latest.fields);
        setState((s) => (s.data ? { ...s, data: { ...s.data, review: { ...s.data.review, ...latest } } } : s));
      } else {
        setMarks((m) => {
          const next = { ...m };
          keys.forEach((k) => {
            if (patch[k] === null) delete next[k];
            else next[k] = { ...next[k], ...patch[k] };
          });
          return next;
        });
      }
      setFieldErrors((e) => {
        const next = { ...e };
        keys.forEach((k) => delete next[k]);
        return next;
      });
      return true;
    } catch (error) {
      if (isConflict(error)) {
        onConflict();
        return false;
      }
      const list = fieldErrorList(error);
      const mapped = {};
      const unmatched = [];
      list.forEach(({ field, message: msg }) => {
        const key = matchFieldKey(field, keys);
        if (key) mapped[key] = mapped[key] ? `${mapped[key]} ${msg}` : msg;
        else unmatched.push(msg);
      });
      if (Object.keys(mapped).length) setFieldErrors((e) => ({ ...e, ...mapped }));
      if (!Object.keys(mapped).length || unmatched.length) {
        onToast(unmatched.length ? unmatched.join(' ') : errorText(error, 'Could not save the review mark.'), 'error');
      }
      return false;
    } finally {
      setSaving((s) => {
        const next = { ...s };
        keys.forEach((k) => delete next[k]);
        return next;
      });
    }
  };

  const toggleOk = (key) => {
    const current = marks[key]?.state;
    setFlagDrafts((d) => {
      const next = { ...d };
      delete next[key];
      return next;
    });
    saveMarks({ [key]: current === 'OK' ? null : { state: 'OK' } });
  };

  const openFlag = (key) => {
    setFlagDrafts((d) => {
      if (key in d) {
        const next = { ...d };
        delete next[key];
        return next;
      }
      return { ...d, [key]: marks[key]?.state === 'FLAGGED' ? marks[key]?.note ?? '' : '' };
    });
  };

  const saveFlag = async (key) => {
    const note = String(flagDrafts[key] ?? '').trim();
    if (note.length < 3 || note.length > 500) {
      setFieldErrors((e) => ({ ...e, [key]: 'Write a note for the partner (3–500 characters).' }));
      return;
    }
    const ok = await saveMarks({ [key]: { state: 'FLAGGED', note } });
    if (ok) {
      setFlagDrafts((d) => {
        const next = { ...d };
        delete next[key];
        return next;
      });
    }
  };

  const removeFlag = async (key) => {
    const ok = await saveMarks({ [key]: null });
    if (ok) {
      setFlagDrafts((d) => {
        const next = { ...d };
        delete next[key];
        return next;
      });
    }
  };

  const markSectionCorrect = async (section) => {
    const keys = (section.fields ?? []).map((f) => f.key).filter((k) => !marks[k]?.state);
    if (!keys.length) {
      onToast(`Every field in "${section.label}" already has a mark.`);
      return;
    }
    const ok = await saveMarks(Object.fromEntries(keys.map((k) => [k, { state: 'OK' }])));
    if (ok) onToast(`Marked ${plural(keys.length, 'field')} in "${section.label}" as correct.`);
  };

  // ---------- assign (route 4) ----------
  const assign = async (adminId) => {
    setAssigning(true);
    try {
      const updated = await api.assign(propertyId, adminId || null);
      setState((s) => (s.data ? { ...s, data: { ...s.data, review: { ...s.data.review, ...(updated ?? {}) } } } : s));
      const name = superAdmins.find((a) => a.id === adminId)?.name;
      onToast(adminId ? `Review assigned to ${name ?? 'the selected admin'}.` : 'Review unassigned.');
      onChanged();
    } catch (error) {
      if (isConflict(error)) onConflict();
      else onToast(errorText(error, 'Could not assign this review.'), 'error');
    } finally {
      setAssigning(false);
    }
  };

  // ---------- decision (route 5) ----------
  const decisionBlocker = (() => {
    if (!allowed(effectiveDecision)) return 'Your Super Admin has not allowed this decision for you.';
    if (effectiveDecision === 'approve') {
      if (flaggedItems.length > 0) return `Remove ${plural(flaggedItems.length, 'flag')} to approve.`;
      if (unmarkedCount > 0) return `${plural(unmarkedCount, 'field')} still need a mark before you can approve.`;
      if (trimmedMessage.length > 2000) return 'The message can be at most 2000 characters.';
      return '';
    }
    if (effectiveDecision === 'request-changes' && flaggedItems.length === 0) {
      return 'Flag at least one field to request changes.';
    }
    if (trimmedMessage.length < 10) return 'Write a message to the partner (at least 10 characters).';
    if (trimmedMessage.length > 2000) return 'The message can be at most 2000 characters.';
    return '';
  })();
  const internalTooLong = internalNote.trim().length > 2000;

  const submitDecision = async () => {
    if (!review) return;
    setDeciding(true);
    setDecisionErrors([]);
    try {
      await api.decide(propertyId, {
        round: review.round,
        action: effectiveDecision,
        messageToPartner: message,
        internalNote,
      });
      setConfirmOpen(false);
      const name = property?.name ?? 'The property';
      onToast(
        effectiveDecision === 'approve'
          ? `${name} is approved and live.`
          : effectiveDecision === 'reject'
            ? `${name} was rejected. The partner has been told why.`
            : `Sent ${plural(flaggedItems.length, 'flagged field')} back to the partner.`,
      );
      setMessage('');
      setInternalNote('');
      setDecision(null);
      onChanged();
      doReload();
    } catch (error) {
      setConfirmOpen(false);
      if (isConflict(error)) {
        onConflict();
        return;
      }
      const list = fieldErrorList(error).map(({ field, message: msg }) => {
        const label = fieldLabels[field]?.label ?? fieldLabels[matchFieldKey(field, allKeys)]?.label;
        return label ? `${label}: ${msg}` : msg;
      });
      setDecisionErrors(list.length ? list : [errorText(error, 'Could not save the decision.')]);
    } finally {
      setDeciding(false);
    }
  };

  // ---------- render ----------
  const backButton = (
    <div className="sa-row-actions is-split">
      <button type="button" className="sa-back-btn" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        Back to all property approvals{queueTotal != null ? ` (${queueTotal})` : ''}
      </button>
      <TestDeleteButton
        api={api.testDelete}
        path={`properties/${propertyId}`}
        property={propertyId}
        what="this hotel"
        label="Delete hotel"
        small={false}
        onDeleted={() => { onToast('The hotel was deleted.'); onChanged(); onBack(); }}
      />
    </div>
  );

  if (!data) {
    return (
      <>
        {backButton}
        {state.error ? (
          <SaErrorBlock message={errorText(state.error, 'Could not load this property.')} onRetry={doReload} />
        ) : (
          <SaLoadingBlock label="Loading the property review…" />
        )}
      </>
    );
  }

  const place = [property?.city, property?.state].filter(Boolean).join(', ');
  const completeness = Math.max(0, Math.min(100, Math.round(Number(property?.completeness) || 0)));
  const stars = starsLabel(property?.starRating);
  const prevChanged = (previousRound?.flags ?? []).filter((f) => f.changed).length;
  const ctaLabel =
    effectiveDecision === 'approve'
      ? 'Approve & go live'
      : effectiveDecision === 'reject'
        ? 'Reject listing'
        : `Send to partner · ${plural(flaggedItems.length, 'flag')}`;

  return (
    <>
      {backButton}

      {state.error && (
        <SaErrorBlock message={errorText(state.error, 'Could not refresh this property.')} onRetry={doReload} />
      )}

      {!canEdit && (
        <div className="sa-readonly-banner" role="note">
          <Info size={14} aria-hidden="true" />
          {canManage
            ? `View only. ${property?.rm?.name ? `${property.rm.name}, the Relationship Manager of this property,` : "The Relationship Manager of the property's city"} reviews, flags and approves it. You can move it to another RM.`
            : 'Read-only view. Only a Super Admin can mark fields, assign, reveal or decide.'}
        </div>
      )}

      {property?.suspicious && (
        <div className="sa-suspicious-banner" role="note">
          <AlertCircle size={15} aria-hidden="true" />
          <span>
            <strong>Reported as suspicious</strong>
            {property.suspicious.by ? ` by ${property.suspicious.by}` : ''} on {formatDateTime(property.suspicious.at)}
            {property.suspicious.note ? `: ${property.suspicious.note}` : ''}
          </span>
        </div>
      )}

      <section className={`sa-card sa-hero ${state.loading ? 'sa-is-refreshing' : ''}`} aria-label="Property submission overview">
        <div className="sa-hero-left">
          <CoverThumb url={property?.coverUrl} className="sa-hero-thumb" />
          <div className="sa-hero-info">
            <div className="sa-hero-pills">
              <span className={`sa-pill ${statusPillClass(property?.status)}`}>
                {STATUS_LABELS[property?.status] ?? property?.status}
              </span>
              <span className="sa-pill sa-pill-blue">{roundLabel(property?.round)}</span>
              <span className="sa-prop-id">
                {[property?.reference, property?.hotelCode].filter(Boolean).join(' · ')}
              </span>
            </div>
            <h1 className="sa-hero-title">{property?.name || 'Untitled property'}</h1>
            <div className="sa-hero-meta">
              <span>
                {property?.typeLabel || 'Property'}
                {stars && <> · <strong>{stars}</strong></>}
              </span>
              {place && <span>{place}</span>}
              {partner?.name && (
                <span>
                  Partner <strong>{partner.name}</strong>
                  {partner.email ? ` · ${partner.email}` : ''}
                  {partner.phone ? ` · ${partner.phone}` : ''}
                </span>
              )}
              {partner?.memberSince && <span>Member since <strong>{formatDate(partner.memberSince)}</strong></span>}
              {partner?.propertyCount != null && <span>{plural(Number(partner.propertyCount) || 0, 'property', 'properties')}</span>}
              {property?.submittedAt && <span>Submitted <strong>{formatDateTime(property.submittedAt)}</strong></span>}
              {property?.status === 'UNDER_REVIEW' && (
                <span className={property?.slaAtRisk ? 'is-sla-warn' : ''}>
                  Waiting <strong>{formatWaiting(property?.waitingMinutes)}</strong>
                  {property?.slaAtRisk ? ' (SLA at risk)' : ' (48 h SLA)'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="sa-hero-right">
          <span className="sa-completeness-label">Profile completeness</span>
          <strong className="sa-completeness-val">{completeness}%</strong>
          <div className="sa-progress-track" aria-hidden="true">
            <div className="sa-progress-fill" style={{ width: `${completeness}%` }} />
          </div>
        </div>
      </section>

      {previousRound && (
        <section className="sa-card sa-prev-round" aria-label="Previous round">
          <div className="sa-prev-round-head">
            <strong>
              Round {previousRound.round}: {DECISION_LABELS[previousRound.decision] ?? previousRound.decision ?? 'Decided'}
            </strong>
            {(previousRound.flags ?? []).length > 0 && (
              <span>
                {prevChanged} of {plural(previousRound.flags.length, 'flagged field')} changed by the partner
              </span>
            )}
          </div>
          {previousRound.messageToPartner && <p>{previousRound.messageToPartner}</p>}
          {recheck && (
            <div className="sa-recheck">
              <span>
                <strong>{recheck.kept}</strong> {recheck.kept === 1 ? 'answer' : 'answers'} kept from round {recheck.fromRound} (marked correct, not changed).{' '}
                <strong>{toCheck.size}</strong> {toCheck.size === 1 ? 'field' : 'fields'} left to check: the flagged ones and anything the partner changed.
              </span>
              {toCheck.size > 0 && (
                <button type="button" className="sa-outline-btn" aria-pressed={!onlyToCheck} onClick={() => setOnlyToCheck((v) => !v)}>
                  {onlyToCheck ? 'Show all fields' : 'Show only fields to check'}
                </button>
              )}
            </div>
          )}
          {(previousRound.flags ?? []).length > 0 && (
            <ul className="sa-prev-flags">
              {previousRound.flags.map((f) => (
                <li key={f.fieldKey}>
                  <span className={`sa-changed-tag ${f.changed ? 'is-changed' : 'is-same'}`}>
                    {f.changed ? 'Changed' : 'Not changed'}
                  </span>
                  <button
                    type="button"
                    className="sa-link-btn"
                    onClick={() => {
                      const sid = fieldLabels[f.fieldKey]?.sectionId;
                      if (sid) setActiveSectionId(sid);
                    }}
                  >
                    {f.label || fieldLabels[f.fieldKey]?.label || f.fieldKey}
                  </button>
                  {f.note && <small>{f.note}</small>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {sections.length === 0 ? (
        <div className="sa-card sa-queue-empty">
          <h3>No details to review</h3>
          <p>The partner has not entered any details for this property yet.</p>
        </div>
      ) : (
        <div className="sa-workspace-grid">
          {/* Column 1: checklist */}
          <aside className="sa-card sa-checklist-card" aria-label="Review checklist">
            <div className="sa-checklist-head">REVIEW CHECKLIST</div>
            <div className="sa-checklist-list">
              {sections.map((sec, idx) => {
                const st = sectionStats(sec, marks, prevFlags);
                const isActive = sec.id === activeSection?.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    className={`sa-check-row ${isActive ? 'is-active' : ''}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => setActiveSectionId(sec.id)}
                  >
                    <span className={`sa-check-badge is-${st.status}`} aria-hidden="true">
                      {st.status === 'approved' ? <Check size={12} strokeWidth={2.8} /> : st.status === 'flagged' ? '!' : idx + 1}
                    </span>
                    <span className="sa-check-title">{sec.label}</span>
                    <span className={`sa-check-meta ${st.status === 'flagged' ? 'is-flagged' : ''}`}>{st.meta}</span>
                  </button>
                );
              })}
            </div>

            <div className="sa-checklist-foot">
              <span>
                {reviewedSections} of {sections.length} sections reviewed · {okCount}/{allKeys.length} fields
              </span>
              <div className="sa-progress-track" aria-hidden="true">
                <div
                  className="sa-progress-fill"
                  style={{ width: `${allKeys.length ? Math.round((okCount / allKeys.length) * 100) : 0}%` }}
                />
              </div>
            </div>
          </aside>

          {/* Column 2: active section */}
          <main className="sa-center-col">
            {activeSection && (
              <section className="sa-card sa-section-card" aria-labelledby="sa-section-h">
                <div className="sa-section-head">
                  <div>
                    <h2 id="sa-section-h">{activeSection.label}</h2>
                    <p>{SECTION_SUBTITLES[activeSection.id] ?? plural((activeSection.fields ?? []).length, 'field')}</p>
                  </div>
                  {editable && (activeSection.fields ?? []).length > 0 && (
                    <div className="sa-head-actions">
                      <button type="button" className="sa-outline-btn" onClick={() => markSectionCorrect(activeSection)}>
                        Mark all correct
                      </button>
                    </div>
                  )}
                </div>

                {(activeSection.fields ?? []).length === 0 ? (
                  <p className="sa-muted-txt">Nothing entered in this section.</p>
                ) : shownFields.length === 0 ? (
                  <p className="sa-muted-txt">
                    Nothing to check here: every answer was kept from round {recheck?.fromRound}.{' '}
                    <button type="button" className="sa-link-btn" onClick={() => setOnlyToCheck(false)}>Show all fields</button>
                  </p>
                ) : (
                  <div className="sa-fields-grid">
                    {shownFields.map((field) => (
                      <FieldCard
                        key={field.key}
                        field={field}
                        propertyId={propertyId}
                        mark={marks[field.key]}
                        prevFlag={prevFlags[field.key]}
                        editable={editable}
                        canReveal={canEdit || canManage}
                        saving={Boolean(saving[field.key])}
                        error={fieldErrors[field.key]}
                        draft={flagDrafts[field.key]}
                        onDraft={(text) => setFlagDrafts((d) => ({ ...d, [field.key]: text }))}
                        onOk={() => toggleOk(field.key)}
                        onFlag={() => openFlag(field.key)}
                        onSaveFlag={() => saveFlag(field.key)}
                        onRemoveFlag={() => removeFlag(field.key)}
                        onToast={onToast}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </main>

          {/* Column 3: decision, checks, reviewer, history */}
          <aside className="sa-right-col" aria-label="Approval decision and checks">
            <section className="sa-card sa-side-card">
              <h2 className="sa-side-title">Decision</h2>
              {editable ? (
                <>
                  <div className="sa-decision-list" role="radiogroup" aria-label="Approval decision">
                    {DECISION_OPTIONS.map((opt) => {
                      const isSelected = effectiveDecision === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          className={`sa-decision-opt ${isSelected ? 'is-selected' : ''}`}
                          disabled={!allowed(opt.id)}
                          onClick={() => setDecision(opt.id)}
                        >
                          <span className="sa-radio" aria-hidden="true" />
                          <span>
                            <strong>{opt.title}</strong>
                            <small>{allowed(opt.id) ? opt.description : 'Not allowed for you by your Super Admin.'}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <label htmlFor="sa-partner-msg" className="sa-msg-label">
                    Message to partner{effectiveDecision === 'approve' ? ' (optional)' : <span className="req-mark" aria-hidden="true">*</span>}
                  </label>
                  <textarea
                    id="sa-partner-msg"
                    className="sa-msg-input"
                    maxLength={2000}
                    value={message}
                    placeholder={
                      effectiveDecision === 'reject'
                        ? 'Explain why the listing is rejected…'
                        : effectiveDecision === 'request-changes'
                          ? 'Tell the partner what to fix before resubmitting…'
                          : 'Optional note for the partner…'
                    }
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  <small className="sa-char-count">{trimmedMessage.length}/2000</small>

                  <label htmlFor="sa-internal-note" className="sa-msg-label">
                    Internal note (never shown to the partner)
                  </label>
                  <textarea
                    id="sa-internal-note"
                    className="sa-msg-input is-short"
                    maxLength={2000}
                    value={internalNote}
                    placeholder="Optional, for admins only…"
                    onChange={(e) => setInternalNote(e.target.value)}
                  />

                  {decisionErrors.length > 0 && (
                    <div className="sa-inline-error" role="alert">
                      <AlertCircle size={13} aria-hidden="true" />
                      <ul>
                        {decisionErrors.map((msg, i) => <li key={`${i}-${msg}`}>{msg}</li>)}
                      </ul>
                    </div>
                  )}

                  <button
                    type="button"
                    className="sa-primary-cta"
                    disabled={Boolean(decisionBlocker) || internalTooLong || deciding}
                    onClick={() => setConfirmOpen(true)}
                  >
                    {ctaLabel}
                  </button>
                  <p className="sa-cta-hint">
                    {decisionBlocker || (internalTooLong ? 'The internal note can be at most 2000 characters.' : 'You will confirm before it is sent.')}
                  </p>
                </>
              ) : (
                <DecisionSummary review={review} property={property} canEdit={canEdit} rmDecides={canManage} />
              )}
            </section>

            <section className="sa-card sa-side-card">
              <h2 className="sa-side-title">Automatic checks</h2>
              {checks.length === 0 ? (
                <p className="sa-muted-txt">No automatic checks for this property.</p>
              ) : (
                <div className="sa-auto-list">
                  {checks.map((chk) => {
                    const tone = { ok: 'success', warn: 'warning', info: 'info', bad: 'bad' }[chk.level] ?? 'info';
                    return (
                      <div key={chk.id} className={`sa-auto-item is-${tone}`}>
                        <strong>
                          {tone === 'success' ? (
                            <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                          ) : tone === 'info' ? (
                            <Info size={13} strokeWidth={2.4} aria-hidden="true" />
                          ) : (
                            <AlertCircle size={13} strokeWidth={2.4} aria-hidden="true" />
                          )}
                          {chk.title}
                        </strong>
                        {chk.detail && <span>{chk.detail}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <RmCard
              property={property}
              isRm={isRm}
              canEdit={canEdit}
              canManage={canManage}
              propertyId={propertyId}
              onToast={onToast}
              onDone={() => { onChanged(); doReload(); }}
            />

            {/* Super Admin reviewer: only while Super Admins decide (now the RM does) */}
            {!isRm && canEdit && (
            <section className="sa-card sa-side-card">
              <h2 className="sa-side-title">Reviewer</h2>
              <div className="sa-reviewer-row">
                <div className="sa-reviewer-left">
                  <span className={`sa-reviewer-avatar ${review?.assignee ? '' : 'is-empty'}`} aria-hidden="true">
                    {review?.assignee ? initials(review.assignee.name) : '–'}
                  </span>
                  <div>
                    <strong>{review?.assignee?.name ?? 'Unassigned'}</strong>
                    <small>{review ? `Round ${review.round}` : 'No open review'}</small>
                  </div>
                </div>
              </div>
              {editable && !isRm && (
                <label className="sa-assign-row">
                  <span className="sa-msg-label">Assign to</span>
                  <select
                    className="sa-filter-select"
                    value={review?.assignee?.id ?? ''}
                    disabled={assigning}
                    onChange={(e) => assign(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {superAdmins.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}{a.role ? ` · ${SA_ROLE_LABELS[a.role] ?? a.role}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </section>
            )}

            <section className="sa-card sa-side-card">
              <h2 className="sa-side-title">History</h2>
              <SaHistory items={history} />
            </section>
          </aside>
        </div>
      )}

      {confirmOpen && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !deciding && setConfirmOpen(false)}>
          <div
            className="sa-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-confirm-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sa-modal-head">
              <div>
                <h2 id="sa-confirm-title">
                  {DECISION_OPTIONS.find((o) => o.id === effectiveDecision)?.title}
                </h2>
                <p>
                  {property?.name} · {partner?.name}
                </p>
              </div>
              <button
                type="button"
                className="sa-modal-close"
                aria-label="Close"
                disabled={deciding}
                onClick={() => setConfirmOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="sa-modal-body">
              {effectiveDecision === 'request-changes' && (
                <>
                  <p className="sa-modal-intro">
                    {plural(flaggedItems.length, 'field')} will be sent back to the partner with your notes.
                  </p>
                  <div className="sa-modal-flags">
                    {flaggedItems.map((item) => (
                      <div key={item.key} className="sa-modal-flag-item">
                        <div className="sa-modal-flag-top">
                          <div className="sa-modal-flag-title">
                            <Flag size={13} aria-hidden="true" />
                            <div>
                              <strong>{item.label}</strong>
                              <span>{item.section}</span>
                            </div>
                          </div>
                        </div>
                        <p className="sa-modal-flag-note">{item.note}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {effectiveDecision === 'approve' && (
                <p className="sa-modal-intro">
                  All {plural(allKeys.length, 'field')} are marked correct. The property goes live right away.
                </p>
              )}
              {effectiveDecision === 'reject' && (
                <p className="sa-modal-intro">The listing will be rejected and the partner will see your message.</p>
              )}
              {trimmedMessage && (
                <>
                  <span className="sa-msg-label">Message to partner</span>
                  <p className="sa-modal-quote">{trimmedMessage}</p>
                </>
              )}
              {internalNote.trim() && (
                <>
                  <span className="sa-msg-label">Internal note</span>
                  <p className="sa-modal-quote is-internal">{internalNote.trim()}</p>
                </>
              )}
            </div>

            <div className="sa-modal-foot">
              <button
                type="button"
                className="sa-outline-btn sa-modal-back-btn"
                disabled={deciding}
                onClick={() => setConfirmOpen(false)}
              >
                Back to review
              </button>
              <button type="button" className="sa-warm-cta" disabled={deciding} onClick={submitDecision}>
                {deciding ? 'Saving…' : ctaLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Relationship Manager of the hotel (Super Admin can move it) and "Report as suspicious". */
function RmCard({ property, isRm, canEdit, canManage = false, propertyId, onToast, onDone }) {
  // canManage: the Super Admin (view only for decisions) may still move the hotel / clear the watch list.
  const canMove = !isRm && (canEdit || canManage);
  const api = useApprovalsApi();
  const [rms, setRms] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canMove) return undefined;
    const controller = new AbortController();
    listRms({ status: 'ACTIVE' }, { signal: controller.signal })
      .then((res) => setRms(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setRms([]));
    return () => controller.abort();
  }, [canMove]);

  const move = async (rmId) => {
    setBusy(true);
    try {
      await assignHotelRm(propertyId, rmId || null);
      onToast(rmId ? 'The hotel now belongs to the chosen Relationship Manager.' : 'The hotel is back with the Super Admin.');
      onDone();
    } catch (err) {
      onToast(errorText(err, 'Could not change the Relationship Manager.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const report = async () => {
    setBusy(true);
    setError('');
    try {
      await api.reportSuspicious(propertyId, note);
      setReporting(false);
      setNote('');
      onToast('Reported. The hotel is on the Super Admin watch list.');
      onDone();
    } catch (err) {
      setError(errorText(err, 'Could not report this hotel.'));
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      await api.clearSuspicious(propertyId);
      onToast('Taken off the watch list.');
      onDone();
    } catch (err) {
      onToast(errorText(err, 'Could not clear the flag.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const rm = property?.rm ?? null;
  return (
    <section className="sa-card sa-side-card">
      <h2 className="sa-side-title">Relationship Manager</h2>
      <div className="sa-reviewer-row">
        <div className="sa-reviewer-left">
          <span className={`sa-reviewer-avatar ${rm ? '' : 'is-empty'}`} aria-hidden="true">{rm ? initials(rm.name) : '–'}</span>
          <div>
            <strong>{isRm ? 'You' : rm?.name ?? 'No RM for this city'}</strong>
            <small>{property?.city ? `City: ${property.city}` : 'No city yet'}</small>
          </div>
        </div>
      </div>
      {canMove && (
        <label className="sa-assign-row">
          <span className="sa-msg-label">Move to</span>
          <select className="sa-filter-select" value={rm?.id ?? ''} disabled={busy || rms === null} onChange={(e) => move(e.target.value)}>
            <option value="">Super Admin (no RM)</option>
            {(rms ?? []).map((r) => (
              <option key={r.id} value={r.id}>{r.fullName}{r.cities?.length ? ` · ${r.cities.map((c) => c.label).join(', ')}` : ''}</option>
            ))}
            {rm && !(rms ?? []).some((r) => r.id === rm.id) && <option value={rm.id}>{rm.name}</option>}
          </select>
        </label>
      )}
      {(isRm || canEdit || (canManage && property?.suspicious)) && (
        property?.suspicious ? (
          !isRm && (
            <button type="button" className="sa-outline-btn sa-full-btn" onClick={clear} disabled={busy}>
              Take off the watch list
            </button>
          )
        ) : reporting ? (
          <div className="sa-suspicious-form">
            <label htmlFor="sa-suspicious-note" className="sa-msg-label">What looks wrong? (10 to 1000 characters)</label>
            <textarea
              id="sa-suspicious-note"
              className="sa-msg-input is-short"
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. The GST certificate name does not match the owner."
            />
            {error && <p className="sa-inline-error" role="alert"><AlertCircle size={13} aria-hidden="true" /> {error}</p>}
            <div className="sa-suspicious-actions">
              <button type="button" className="sa-outline-btn" onClick={() => { setReporting(false); setError(''); }} disabled={busy}>Cancel</button>
              <button type="button" className="sa-primary-cta" onClick={report} disabled={busy || note.trim().length < 10}>
                {busy ? 'Sending…' : 'Report'}
              </button>
            </div>
            <small className="sa-muted-txt">To ask the partner for fixes, flag the fields and choose Request changes.</small>
          </div>
        ) : (
          <button type="button" className="sa-outline-btn sa-full-btn" onClick={() => setReporting(true)}>
            <Flag size={13} aria-hidden="true" /> Report as suspicious
          </button>
        )
      )}
    </section>
  );
}

function DecisionSummary({ review, property, canEdit, rmDecides = false }) {
  if (review && review.status === 'DECIDED') {
    return (
      <div className="sa-decided">
        <span className={`sa-pill ${review.decision === 'APPROVE' ? 'sa-pill-green' : 'sa-pill-red'}`}>
          {DECISION_LABELS[review.decision] ?? review.decision}
        </span>
        {review.messageToPartner && (
          <>
            <span className="sa-msg-label">Message to partner</span>
            <p className="sa-modal-quote">{review.messageToPartner}</p>
          </>
        )}
        {review.internalNote && (
          <>
            <span className="sa-msg-label">Internal note</span>
            <p className="sa-modal-quote is-internal">{review.internalNote}</p>
          </>
        )}
      </div>
    );
  }
  if (review && review.status === 'OPEN' && property?.status === 'UNDER_REVIEW' && !canEdit) {
    return (
      <p className="sa-muted-txt">
        {rmDecides
          ? property?.rm?.name
            ? `Waiting for ${property.rm.name} (Relationship Manager) to decide.`
            : "Waiting for a Relationship Manager: this city has none yet. Add one in Relationship Managers."
          : 'Waiting for a Super Admin decision.'}
      </p>
    );
  }
  return (
    <p className="sa-muted-txt">
      {property?.status === 'UNDER_REVIEW'
        ? 'This review is not open.'
        : `No decision is needed: the property is ${String(STATUS_LABELS[property?.status] ?? property?.status ?? '').toLowerCase()}.`}
    </p>
  );
}

function FieldCard({
  field,
  propertyId,
  mark,
  prevFlag,
  editable,
  canReveal,
  saving,
  error,
  draft,
  onDraft,
  onOk,
  onFlag,
  onSaveFlag,
  onRemoveFlag,
  onToast,
}) {
  const isFlagged = mark?.state === 'FLAGGED';
  const isOk = mark?.state === 'OK';
  // Flagged in the last round: stays red until the admin marks it correct again.
  const raised = Boolean(prevFlag) && !isOk;
  const editing = draft !== undefined;
  const draftRef = useRef(null);

  useEffect(() => {
    if (editing) draftRef.current?.focus();
  }, [editing]);

  return (
    <div
      className={`sa-field-card ${isFullWidth(field) ? 'is-full' : ''} ${isFlagged || raised ? 'is-flagged' : ''} ${saving ? 'is-saving' : ''}`}
    >
      <div className="sa-field-top">
        <div className="sa-field-copy">
          <span className="sa-field-label">
            {field.label}
            {prevFlag && (
              <span className={`sa-changed-tag ${raised ? 'is-raised' : 'is-was-raised'}`}>
                <Flag size={9} strokeWidth={2.6} aria-hidden="true" />
                {raised ? 'Flagged last round' : 'Was flagged'}
              </span>
            )}
            {prevFlag && (
              <span className={`sa-changed-tag ${prevFlag.changed ? 'is-changed' : 'is-same'}`}>
                {prevFlag.changed ? 'Changed' : 'Not changed'}
              </span>
            )}
          </span>
          <FieldValue field={field} propertyId={propertyId} canReveal={canReveal} onToast={onToast} />
        </div>
        {editable ? (
          <div className="sa-field-actions">
            <button
              type="button"
              className={`sa-mark-btn ${isOk ? 'is-approved' : ''}`}
              aria-label={isOk ? `Clear correct mark on ${field.label}` : `Mark ${field.label} correct`}
              aria-pressed={isOk}
              disabled={saving}
              onClick={onOk}
            >
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`sa-mark-btn ${isFlagged || editing ? 'is-flagged' : ''}`}
              aria-label={isFlagged ? `Edit flag on ${field.label}` : `Flag ${field.label}`}
              aria-pressed={isFlagged}
              aria-expanded={editing}
              disabled={saving}
              onClick={onFlag}
            >
              <Flag size={13} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        ) : (
          mark?.state && (
            <span className={`sa-mark-chip ${isOk ? 'is-ok' : 'is-flagged'}`}>
              {isOk ? <Check size={12} aria-hidden="true" /> : <Flag size={11} aria-hidden="true" />}
              {isOk ? 'Correct' : 'Flagged'}
            </span>
          )
        )}
      </div>

      {prevFlag?.note && (
        <div className="sa-prev-note">
          <span>Your flag:</span> {prevFlag.note}
        </div>
      )}

      {editing ? (
        <div className="sa-flag-editor">
          <label className="sa-msg-label" htmlFor={`flag-${field.key}`}>Note for the partner <span className="req-mark" aria-hidden="true">*</span></label>
          <textarea
            ref={draftRef}
            id={`flag-${field.key}`}
            className="sa-modal-note-input"
            rows={2}
            maxLength={500}
            value={draft}
            placeholder="What should the partner fix? (3–500 characters)"
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                onSaveFlag();
              }
            }}
          />
          <div className="sa-flag-editor-actions">
            <small>{String(draft).trim().length}/500</small>
            {isFlagged && (
              <button type="button" className="sa-link-btn is-danger" disabled={saving} onClick={onRemoveFlag}>
                Remove flag
              </button>
            )}
            <button type="button" className="sa-outline-btn" disabled={saving} onClick={onFlag}>
              Cancel
            </button>
            <button type="button" className="sa-warm-cta sa-small-cta" disabled={saving} onClick={onSaveFlag}>
              {saving ? 'Saving…' : 'Save flag'}
            </button>
          </div>
        </div>
      ) : (
        isFlagged && (
          <div className="sa-flag-note">
            <Flag size={12} aria-hidden="true" />
            <span>{mark?.note}</span>
          </div>
        )
      )}

      {error && (
        <div className="sa-inline-error" role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

// ======================================================================================
// Page
// ======================================================================================

const DEFAULT_FILTERS = { tab: 'all-pending', type: '', rm: '', sort: 'oldest', page: 1 };

export default function PropertyApprovalsPage() {
  const { admin, isAuthenticated } = useSuperAdminAuth();
  return (
    <ApprovalsWorkspace
      ready={isAuthenticated}
      // Relationship Managers review, flag and approve (RM console); the Super Admin only views,
      // but can still move a property to another RM.
      canEdit={false}
      canManage={canDecide(admin)}
      renderShell={(shell, children) => (
        <SuperAdminShell active="partner-approvals" {...shell}>
          {children}
        </SuperAdminShell>
      )}
    />
  );
}

/**
 * Queue + review of Partner Approvals, rendered inside a console shell by `renderShell(shellProps, children)`.
 * The Super Admin Portal uses SuperAdminShell; the RM console (RmApprovalsPage) its own shell, with the RM
 * approvals API from ApprovalsApiContext, so both run the very same screens.
 */
export function ApprovalsWorkspace({ ready, canEdit, canManage = false, renderShell }) {
  const api = useApprovalsApi();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('property');
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 350);
  const [filters, setFiltersState] = useState(DEFAULT_FILTERS);
  const [list, setList] = useState({ data: null, loading: true, error: null });
  const [listReload, setListReload] = useState(0);
  const [countsVersion, setCountsVersion] = useState(0);
  const [detailRefresh, setDetailRefresh] = useState(0);
  const [detailName, setDetailName] = useState('');

  const setFilters = useCallback((patch, { keepPage = false } = {}) => {
    setFiltersState((f) => ({ ...f, ...patch, page: keepPage ? patch.page ?? f.page : 1 }));
  }, []);

  // A new search goes back to page 1.
  useEffect(() => {
    setFiltersState((f) => (f.page === 1 ? f : { ...f, page: 1 }));
  }, [q]);

  // Also reloaded while a property is open, so the queue count stays right after a decision.
  useEffect(() => {
    if (!ready) return undefined;
    const controller = new AbortController();
    setList((s) => ({ ...s, loading: true, error: null }));
    api
      .list(
        { tab: filters.tab, type: filters.type, rm: filters.rm, q, sort: filters.sort, page: filters.page, pageSize: PAGE_SIZE },
        { signal: controller.signal },
      )
      .then((data) => {
        if (!controller.signal.aborted) setList({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setList((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [api, ready, filters, q, listReload]);

  const openProperty = (id) => {
    setToast('');
    setDetailName('');
    setSearchParams({ property: id });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const backToQueue = useCallback(() => {
    setSearchParams({});
  }, [setSearchParams]);

  const onChanged = useCallback(() => {
    setCountsVersion((n) => n + 1);
    setListReload((n) => n + 1);
  }, []);

  const shell = {
    crumbs: selectedId
      ? [{ label: 'Partner Approvals', onClick: backToQueue }, { label: detailName || 'Property review' }]
      : [{ label: 'Partner Approvals' }],
    search,
    onSearch: (value) => {
      setSearch(value);
      if (selectedId) backToQueue();
    },
    searchPlaceholder: 'Search property, reference, hotel code, partner or city…',
    onRefresh: () => {
      setCountsVersion((n) => n + 1);
      setListReload((n) => n + 1);
      if (selectedId) setDetailRefresh((n) => n + 1);
    },
    helpText: selectedId
      ? 'Mark every field correct or flag it with a note, then choose a decision and send it to the partner.'
      : 'Open any submitted property from the queue to review it field by field.',
    toast,
    onToast: setToast,
    approvalsPending: !selectedId && list.data?.counts?.allPending != null ? list.data.counts.allPending : undefined,
    countsVersion,
    selectedId,
  };

  return renderShell(
    shell,
    selectedId ? (
      <ReviewDetail
        key={selectedId}
        propertyId={selectedId}
        canEdit={canEdit}
        canManage={canManage}
        onBack={backToQueue}
        onToast={setToast}
        onChanged={onChanged}
        onName={setDetailName}
        refreshKey={detailRefresh}
        queueTotal={list.data?.total}
      />
    ) : (
      <QueueView
        list={list}
        filters={{ ...filters, q }}
        setFilters={setFilters}
        onOpen={openProperty}
        onRetry={() => setListReload((n) => n + 1)}
        onReset={() => {
          setSearch('');
          setFiltersState(DEFAULT_FILTERS);
        }}
      />
    ),
  );
}
