// Super Admin — Change Requests (edits partners made to LIVE properties).
// List: route 8, detail: route 9 (old -> new rows), decision: route 10. Read-only for non-SUPER_ADMIN roles.
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Clock, Info, MapPin, X } from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { useApprovalsApi } from '../../lib/context/ApprovalsApiContext.jsx';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import RequestedChangeDetail, { stageText } from './RequestedChangeDetail.jsx';
import {
  SaErrorBlock,
  SaHistory,
  SaLoadingBlock,
  SaPager,
  canDecide,
  errorText,
  fieldErrorList,
  formatDateTime,
  formatWaiting,
  isAbort,
  isConflict,
  useAdminFileUrl,
  useDebounced,
} from './superAdminCommon.jsx';

const PAGE_SIZE = 20;

const STATUS_TABS = [
  // Properties a Super Admin sent back ("Request changes"); see RequestedChangeDetail.jsx.
  { id: 'REQUESTED', label: 'Changes requested', count: 'requested' },
  { id: 'PENDING', label: 'Live edits', count: 'pending' },
  { id: 'APPROVED', label: 'Approved', count: 'approved' },
  { id: 'REJECTED', label: 'Rejected', count: 'rejected' },
  { id: 'WITHDRAWN', label: 'Withdrawn', count: 'withdrawn' },
];

const SECTION_OPTIONS = [
  { id: '', label: 'All sections' },
  { id: 'BASIC_DETAILS', label: 'Basic details' },
  { id: 'LOCATION', label: 'Location' },
];

const STATUS_LABELS = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
  SUPERSEDED: 'Superseded',
};

function statusPill(status) {
  if (status === 'APPROVED') return 'sa-pill-green';
  if (status === 'REJECTED') return 'sa-pill-red';
  if (status === 'PENDING') return 'sa-pill-amber';
  return 'sa-pill-blue';
}

const CONFLICT_TEXT = 'Someone else already decided this change request. Reloading the latest version…';

function Thumb({ url }) {
  const file = useAdminFileUrl(url);
  return (
    <div className={`sa-hero-thumb sa-queue-thumb ${file.src ? 'has-img' : ''}`} aria-hidden="true">
      {file.src && <img src={file.src} alt="" loading="lazy" />}
    </div>
  );
}

const showValue = (v) => (v === null || v === undefined || (typeof v === 'string' && !v.trim()) ? 'Not provided' : String(v));

// ---------------------------------------------------------------------------------------

function RequestList({ list, filters, setFilters, onOpen, onRetry, onReset }) {
  const { data, loading, error } = list;
  const counts = data?.counts ?? {};
  const items = Array.isArray(data?.items) ? data.items : [];

  return (
    <>
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Change Requests</h1>
          <p className="sa-queue-sub">
            {filters.status === 'REQUESTED'
              ? 'Properties sent back to the partner. Compare what was flagged with what the partner changed, then approve or send it back.'
              : 'Edits partners made to live properties. Approve to publish them, or reject with a note.'}
          </p>
        </div>
      </section>

      <section className="sa-card sa-filter-bar" aria-label="Filter change requests">
        <div className="sa-filter-pills" role="tablist" aria-label="Filter by status">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filters.status === t.id}
              className={`sa-filter-pill ${filters.status === t.id ? 'is-active' : ''}`}
              onClick={() => setFilters({ status: t.id })}
            >
              {t.label}
              {counts[t.count] != null && <span className="sa-pill-count">{counts[t.count]}</span>}
            </button>
          ))}
        </div>
        <div className="sa-filter-selects" style={filters.status === 'REQUESTED' ? { display: 'none' } : undefined}>
          <select
            className="sa-filter-select"
            aria-label="Filter by section"
            value={filters.section}
            onChange={(e) => setFilters({ section: e.target.value })}
          >
            {SECTION_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
      </section>

      <section className="sa-queue-list" aria-label="Change requests" aria-busy={loading}>
        {error && !data ? (
          <SaErrorBlock message={errorText(error, 'Could not load change requests.')} onRetry={onRetry} />
        ) : loading && !data ? (
          <SaLoadingBlock label="Loading change requests…" />
        ) : (
          <>
            {error && <SaErrorBlock message={errorText(error, 'Could not refresh change requests.')} onRetry={onRetry} />}
            {items.length === 0 ? (
              <div className="sa-card sa-queue-empty">
                <h3>{filters.q || filters.section ? 'No matching change requests' : 'Nothing here right now'}</h3>
                <p>
                  {filters.q || filters.section
                    ? 'Try clearing your search or switching filters.'
                    : filters.status === 'REQUESTED'
                      ? 'When you request changes on a property in Partner Approvals, it shows up here.'
                      : 'When a partner edits a live property, the request shows up here.'}
                </p>
                {(filters.q || filters.section || filters.status !== 'REQUESTED') && (
                  <button type="button" className="sa-outline-btn" onClick={onReset}>Reset filters</button>
                )}
              </div>
            ) : (
              <div className={`sa-queue-rows ${loading ? 'sa-is-refreshing' : ''}`}>
                {items.map((item) => (
                  <RequestRow key={`${item.kind}-${item.id}-${item.round ?? ''}`} item={item} onOpen={onOpen} onDeleted={onRetry} />
                ))}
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

function RequestRow({ item, onOpen, onDeleted }) {
  const api = useApprovalsApi();
  const requested = item.kind === 'REQUESTED';
  const decided = requested && (item.status === 'APPROVED' || item.status === 'REJECTED');
  const open = () => onOpen(item.id, item.kind, decided ? item.round : null);
  const fields = Array.isArray(item.changedFields) ? item.changedFields : [];
  const stage = requested && !decided ? stageText(item) : null;
  return (
    <article
      className="sa-card sa-queue-row"
      tabIndex={0}
      aria-label={`Open change request for ${item.property?.name ?? 'property'}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          open();
        }
      }}
    >
      <div className="sa-queue-row-main">
        <Thumb url={item.property?.coverUrl} />
        <div className="sa-hero-info">
          <div className="sa-hero-pills">
            {decided ? (
              <>
                <span className={`sa-pill ${statusPill(item.status)}`}>{item.status === 'APPROVED' ? 'Fixes approved' : 'Sent back'}</span>
                <span className="sa-pill sa-pill-blue">Changes requested · round {item.round}</span>
                <span className="sa-pill sa-pill-blue">{item.fixedCount} of {item.flagCount} fixed</span>
              </>
            ) : requested ? (
              <>
                <span className="sa-pill sa-pill-red">Changes requested</span>
                <span className={`sa-pill ${stage.tone}`}>{stage.label}</span>
              </>
            ) : (
              <>
                <span className={`sa-pill ${statusPill(item.status)}`}>{STATUS_LABELS[item.status] ?? item.status}</span>
                <span className="sa-pill sa-pill-blue">{item.sectionLabel ?? item.section}</span>
              </>
            )}
            {item.property?.reference && <span className="sa-prop-id">{item.property.reference}</span>}
          </div>
          <h2 className="sa-queue-title">{item.property?.name ?? 'Property'}</h2>
          <div className="sa-hero-meta">
            {item.property?.city && (
              <span className="sa-inline-meta">
                <MapPin size={12} aria-hidden="true" />
                {item.property.city}
              </span>
            )}
            {item.partner?.name && <span>Partner <strong>{item.partner.name}</strong></span>}
            <span className="sa-inline-meta">
              <Clock size={12} aria-hidden="true" />
              {decided ? (
                <>Decided {formatDateTime(item.decidedAt)}</>
              ) : item.status === 'PENDING' || requested ? (
                <>Waiting <strong>{formatWaiting(item.waitingMinutes)}</strong></>
              ) : (
                <>Sent {formatDateTime(item.createdAt)}</>
              )}
            </span>
          </div>
          {fields.length > 0 && (
            <ul className="sa-chip-list is-compact" aria-label="Changed fields">
              {fields.slice(0, 6).map((f) => <li key={f}>{f}</li>)}
              {fields.length > 6 && <li>+{fields.length - 6} more</li>}
            </ul>
          )}
        </div>
      </div>
      <div className="sa-queue-row-side is-compact">
        {requested ? (
          <TestDeleteButton api={api.testDelete} path={`properties/${item.id}`} property={item.id} what="this hotel" onDeleted={onDeleted} />
        ) : (
          <TestDeleteButton api={api.testDelete} path={`change-requests/${item.id}`} what="this change request" onDeleted={onDeleted} />
        )}
        <button
          type="button"
          className="sa-review-open-btn"
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
        >
          {item.status === 'PENDING' || (requested && !decided) ? 'Review' : 'View'}
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------------------

function RequestDetail({ requestId, canEdit, onBack, onToast, onChanged, onName, refreshKey }) {
  const api = useApprovalsApi();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reload, setReload] = useState(0);
  const [mode, setMode] = useState(null); // 'approve' | 'reject' (confirm open)
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api.getChangeRequest(requestId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ data, loading: false, error: null });
        onName?.(data?.property?.name ?? '');
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbort(error)) return;
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => controller.abort();
  }, [requestId, reload, refreshKey, onName]);

  const doReload = useCallback(() => setReload((n) => n + 1), []);
  const data = state.data;
  const rows = Array.isArray(data?.rows) ? data.rows : [];
  const editable = canEdit && data?.status === 'PENDING';
  const noteLen = note.trim().length;
  const noteInvalid = mode === 'reject' ? noteLen < 10 || noteLen > 1000 : noteLen > 1000;

  const submit = async () => {
    setBusy(true);
    setErrors([]);
    try {
      await api.decideChangeRequest(requestId, { action: mode, note });
      onToast(mode === 'approve' ? 'Change approved and published.' : 'Change rejected. The partner can see your note.');
      setMode(null);
      setNote('');
      onChanged();
      doReload();
    } catch (error) {
      if (isConflict(error)) {
        setMode(null);
        onToast(CONFLICT_TEXT, 'error');
        onChanged();
        doReload();
        return;
      }
      const list = fieldErrorList(error).map((e) => e.message);
      setErrors(list.length ? list : [errorText(error, 'Could not save the decision.')]);
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <div>
      <button type="button" className="sa-back-btn" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        Back to all change requests
      </button>
    </div>
  );

  if (!data) {
    return (
      <>
        {back}
        {state.error ? (
          <SaErrorBlock message={errorText(state.error, 'Could not load this change request.')} onRetry={doReload} />
        ) : (
          <SaLoadingBlock label="Loading the change request…" />
        )}
      </>
    );
  }

  return (
    <>
      {back}
      {state.error && <SaErrorBlock message={errorText(state.error, 'Could not refresh this change request.')} onRetry={doReload} />}

      {!canEdit && (
        <div className="sa-readonly-banner" role="note">
          <Info size={14} aria-hidden="true" />
          Read-only view. Only a Super Admin can approve or reject change requests.
        </div>
      )}

      <section className={`sa-card sa-hero ${state.loading ? 'sa-is-refreshing' : ''}`} aria-label="Change request overview">
        <div className="sa-hero-left">
          <Thumb url={data.property?.coverUrl} />
          <div className="sa-hero-info">
            <div className="sa-hero-pills">
              <span className={`sa-pill ${statusPill(data.status)}`}>{STATUS_LABELS[data.status] ?? data.status}</span>
              <span className="sa-pill sa-pill-blue">{data.sectionLabel ?? data.section}</span>
              {data.property?.reference && <span className="sa-prop-id">{data.property.reference}</span>}
            </div>
            <h1 className="sa-hero-title">{data.property?.name ?? 'Property'}</h1>
            <div className="sa-hero-meta">
              {data.property?.city && <span>{data.property.city}</span>}
              {data.partner?.name && (
                <span>
                  Partner <strong>{data.partner.name}</strong>
                  {data.partner.email ? ` · ${data.partner.email}` : ''}
                </span>
              )}
              <span>Sent <strong>{formatDateTime(data.createdAt)}</strong></span>
              {data.decidedAt && (
                <span>
                  Decided <strong>{formatDateTime(data.decidedAt)}</strong>
                  {data.decidedBy ? ` by ${typeof data.decidedBy === 'object' ? data.decidedBy.name : data.decidedBy}` : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="sa-cr-grid">
        <section className="sa-card sa-section-card" aria-labelledby="sa-cr-rows-h">
          <div className="sa-section-head">
            <div>
              <h2 id="sa-cr-rows-h">Proposed changes</h2>
              <p>{rows.length} {rows.length === 1 ? 'field' : 'fields'} changed · live value → proposed value</p>
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="sa-muted-txt">No field changes in this request.</p>
          ) : (
            <div className="sa-diff-table" role="table" aria-label="Changed fields">
              <div className="sa-diff-row is-head" role="row">
                <span role="columnheader">Field</span>
                <span role="columnheader">Live now</span>
                <span role="columnheader">Proposed</span>
              </div>
              {rows.map((row) => (
                <div key={row.field} className="sa-diff-row" role="row">
                  <span role="cell" className="sa-diff-label">{row.label ?? row.field}</span>
                  <span role="cell" className={data.status === 'APPROVED' ? 'sa-diff-old' : 'sa-diff-live'} data-label="Live now">{showValue(row.live)}</span>
                  <span role="cell" className="sa-diff-new" data-label="Proposed">{showValue(row.proposed)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="sa-right-col sa-cr-side" aria-label="Decision and history">
          <section className="sa-card sa-side-card">
            <h2 className="sa-side-title">Decision</h2>
            {editable ? (
              <>
                <p className="sa-muted-txt">Approving publishes the proposed values on the live property right away.</p>
                <div className="sa-cr-actions">
                  <button type="button" className="sa-primary-cta" onClick={() => { setMode('approve'); setErrors([]); }}>
                    <Check size={14} aria-hidden="true" /> Approve
                  </button>
                  <button type="button" className="sa-outline-btn sa-danger-btn" onClick={() => { setMode('reject'); setErrors([]); }}>
                    <X size={14} aria-hidden="true" /> Reject
                  </button>
                </div>
              </>
            ) : data.status === 'PENDING' ? (
              <p className="sa-muted-txt">Waiting for a Super Admin decision.</p>
            ) : (
              <div className="sa-decided">
                <span className={`sa-pill ${statusPill(data.status)}`}>{STATUS_LABELS[data.status] ?? data.status}</span>
                {data.decisionNote && (
                  <>
                    <span className="sa-msg-label">Note</span>
                    <p className="sa-modal-quote">{data.decisionNote}</p>
                  </>
                )}
              </div>
            )}
          </section>
          <section className="sa-card sa-side-card">
            <h2 className="sa-side-title">History</h2>
            <SaHistory items={data.history} />
          </section>
        </aside>
      </div>

      {mode && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => !busy && setMode(null)}>
          <div
            className="sa-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-cr-confirm"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sa-modal-head">
              <div>
                <h2 id="sa-cr-confirm">{mode === 'approve' ? 'Approve change' : 'Reject change'}</h2>
                <p>{data.property?.name} · {data.sectionLabel ?? data.section}</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" disabled={busy} onClick={() => setMode(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="sa-modal-body">
              <p className="sa-modal-intro">
                {mode === 'approve'
                  ? `${rows.length} ${rows.length === 1 ? 'field' : 'fields'} will be updated on the live property.`
                  : 'The live property stays as it is. Tell the partner why the change was rejected.'}
              </p>
              <label className="sa-msg-label" htmlFor="sa-cr-note">
                {mode === 'reject' ? <>Reason for the partner (10–1000 characters) <span className="req-mark" aria-hidden="true">*</span></> : 'Note (optional)'}
              </label>
              <textarea
                id="sa-cr-note"
                className="sa-msg-input"
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <small className="sa-char-count">{noteLen}/1000</small>
              {errors.length > 0 && (
                <div className="sa-inline-error" role="alert">
                  <AlertCircle size={13} aria-hidden="true" />
                  <ul>{errors.map((m, i) => <li key={`${i}-${m}`}>{m}</li>)}</ul>
                </div>
              )}
            </div>
            <div className="sa-modal-foot">
              <button type="button" className="sa-outline-btn sa-modal-back-btn" disabled={busy} onClick={() => setMode(null)}>
                Cancel
              </button>
              <button type="button" className="sa-warm-cta" disabled={busy || noteInvalid} onClick={submit}>
                {busy ? 'Saving…' : mode === 'approve' ? 'Approve & publish' : 'Reject change'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------

const DEFAULT_FILTERS = { status: 'REQUESTED', section: '', page: 1 };

export default function ChangeRequestsPage() {
  const { admin, isAuthenticated } = useSuperAdminAuth();
  return (
    <ChangeRequestsWorkspace
      ready={isAuthenticated}
      canEdit={canDecide(admin)}
      renderShell={(shell, children) => (
        <SuperAdminShell active="change-requests" {...shell}>
          {children}
        </SuperAdminShell>
      )}
    />
  );
}

/** Change Requests list + details inside a console shell (Super Admin or RM, see ApprovalsWorkspace). */
export function ChangeRequestsWorkspace({ ready, canEdit, renderShell }) {
  const api = useApprovalsApi();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = searchParams.get('property'); // a "Changes requested" property
  const selectedId = searchParams.get('id') || requestedId;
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

  useEffect(() => {
    setFiltersState((f) => (f.page === 1 ? f : { ...f, page: 1 }));
  }, [q]);

  useEffect(() => {
    if (!ready || selectedId) return undefined;
    const controller = new AbortController();
    setList((s) => ({ ...s, loading: true, error: null }));
    api.listChangeRequests(
      {
        status: filters.status,
        section: filters.status === 'REQUESTED' ? '' : filters.section,
        q,
        page: filters.page,
        pageSize: PAGE_SIZE,
      },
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
  }, [api, ready, selectedId, filters, q, listReload]);

  const back = useCallback(() => setSearchParams({}), [setSearchParams]);
  const onChanged = useCallback(() => {
    setCountsVersion((n) => n + 1);
    setListReload((n) => n + 1);
  }, []);

  const shell = {
    crumbs: selectedId
      ? [{ label: 'Change Requests', onClick: back }, { label: detailName || 'Change request' }]
      : [{ label: 'Change Requests' }],
    search,
    onSearch: (value) => {
      setSearch(value);
      if (selectedId) back();
    },
    searchPlaceholder: 'Search property, reference or partner…',
    onRefresh: () => {
      setCountsVersion((n) => n + 1);
      setListReload((n) => n + 1);
      if (selectedId) setDetailRefresh((n) => n + 1);
    },
    helpText: "Open a change request to compare the live value with the partner's proposed value, then approve or reject it.",
    toast,
    onToast: setToast,
    changesPending: !selectedId && list.data?.counts?.waiting != null ? list.data.counts.waiting : undefined,
    countsVersion,
    selectedId,
  };

  return renderShell(
    shell,
    <>
      {requestedId ? (
        <RequestedChangeDetail
          key={`${requestedId}-${searchParams.get('round') ?? ''}`}
          propertyId={requestedId}
          round={Number(searchParams.get('round')) || null}
          canEdit={canEdit}
          onBack={back}
          onToast={setToast}
          onChanged={onChanged}
          onName={setDetailName}
          refreshKey={detailRefresh}
        />
      ) : selectedId ? (
        <RequestDetail
          key={selectedId}
          requestId={selectedId}
          canEdit={canEdit}
          onBack={back}
          onToast={setToast}
          onChanged={onChanged}
          onName={setDetailName}
          refreshKey={detailRefresh}
        />
      ) : (
        <RequestList
          list={list}
          filters={{ ...filters, q }}
          setFilters={setFilters}
          onOpen={(id, kind, round) => {
            setToast('');
            setDetailName('');
            setSearchParams(kind === 'REQUESTED' ? { property: id, ...(round ? { round: String(round) } : {}) } : { id });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onRetry={() => setListReload((n) => n + 1)}
          onReset={() => {
            setSearch('');
            setFiltersState(DEFAULT_FILTERS);
          }}
        />
      )}
    </>,
  );
}
