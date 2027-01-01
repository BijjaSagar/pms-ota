// PL37 Monitoring: Activity Logs for the Relationship Manager (/rm/activity). Looks only: what the own partners
// did, what anybody did on the own hotels, and the manager's own actions. Filters: whose activity, partner,
// property, module, period, text, only old → new changes; pages of 25. Bank, tax and contact values are hidden
// by the server (field names stay, so a change is still visible).
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileSearch, Lock, RefreshCw, Search } from 'lucide-react';
import { ChangesPanel, ChangesSummary, parseChanges } from '../../components/admin/monitoring/ChangesPanel.jsx';
import { dateTime, num } from '../../lib/api/rmConsole.js';
import { getRmActivityChoices, listRmActivity } from '../../lib/api/rmFeed.js';
import RmShell from './RmShell.jsx';
import { Empty, ErrorState, Loading, Modal, PageHead, useRmData } from './rmUi.jsx';
import '../../styles/admin-monitoring.css';
import './rmFeed.css';

const PAGE_SIZE = 25;
const WHO = [
  ['', 'All'],
  ['PARTNERS', 'Partners'],
  ['ADMINS', 'TriponX staff & you'],
];
const FILTER_KEYS = ['who', 'partnerId', 'propertyId', 'module', 'from', 'to', 'q', 'onlyChanges'];
const TYPE_LABEL = { AUTH: 'Sign-in', NAVIGATION: 'Page', INTERACTION: 'Action', BUSINESS: 'Business', ADMIN: 'Admin', SYSTEM: 'System' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function humanAction(name = '') {
  const text = String(name).replace(/[_-]+/g, ' ').toLowerCase().trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '—';
}

export default function RmActivityPage() {
  const [params, setParams] = useSearchParams();
  const get = (k) => params.get(k) ?? '';
  const who = get('who');
  const partnerId = get('partnerId');
  const propertyId = get('propertyId');
  const mod = get('module');
  const from = DAY.test(get('from')) ? get('from') : '';
  const to = DAY.test(get('to')) ? get('to') : '';
  const q = get('q');
  const onlyChanges = get('onlyChanges') === 'true';
  const page = Math.max(1, Number(get('page')) || 1);
  const [text, setText] = useState(q);
  const [detail, setDetail] = useState(null);

  useEffect(() => { setText(q); }, [q]);

  const update = (patch, keepPage = false) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => {
      if (v === '' || v === null || v === undefined || v === false) next.delete(k); else next.set(k, String(v));
    });
    if (!keepPage) next.delete('page');
    setParams(next, { replace: true });
  };

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const t = setTimeout(() => {
      const value = text.trim().slice(0, 160);
      if (value !== q) update({ q: value });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const choices = useRmData((signal) => getRmActivityChoices({ signal }), []);
  const list = useRmData(
    (signal) => listRmActivity(
      { who, partnerId, propertyId, module: mod, from, to, q, onlyChanges: onlyChanges ? 'true' : '', page, limit: PAGE_SIZE },
      { signal },
    ),
    [who, partnerId, propertyId, mod, from, to, q, onlyChanges, page],
  );

  const properties = useMemo(
    () => (choices.data?.properties ?? []).filter((p) => !partnerId || p.partnerId === partnerId),
    [choices.data, partnerId],
  );
  const filtered = FILTER_KEYS.some((k) => params.get(k));
  const data = list.data;
  const pg = data?.pagination;

  const clear = () => { setText(''); setParams({}, { replace: true }); };

  return (
    <RmShell title="Activity">
      <PageHead
        eyebrow="PL37 · Activity logs"
        title="Activity"
        actions={(
          <button type="button" className="rm-btn" onClick={list.reload} disabled={list.loading}>
            <RefreshCw size={14} aria-hidden="true" className={list.loading ? 'rm-spin' : ''} /> Refresh
          </button>
        )}
      >
        Who did what, when and from where: your partners, your hotels and your own actions. Looks only.
      </PageHead>

      <p className="rm-act-privacy"><Lock size={13} aria-hidden="true" /> Bank, tax and contact details are never shown here; you only see that they changed.</p>

      <div className="rm-tabs is-inline rm-act-who" role="tablist" aria-label="Whose activity">
        {WHO.map(([id, label]) => (
          <button key={id || 'all'} type="button" role="tab" aria-selected={who === id} className={who === id ? 'is-on' : ''} onClick={() => update({ who: id })}>
            {label}
          </button>
        ))}
      </div>

      <section className="rm-toolbar rm-act-filters" aria-label="Filters">
        <label className="rm-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={text}
            maxLength={160}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search action, description or record ID"
            aria-label="Search action, description or record ID"
          />
        </label>
        <select value={partnerId} onChange={(e) => update({ partnerId: e.target.value, propertyId: '' })} aria-label="Partner">
          <option value="">All partners</option>
          {(choices.data?.partners ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={propertyId} onChange={(e) => update({ propertyId: e.target.value })} aria-label="Property">
          <option value="">All properties</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={mod} onChange={(e) => update({ module: e.target.value })} aria-label="Module">
          <option value="">All modules</option>
          {(choices.data?.modules ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
          {mod && !(choices.data?.modules ?? []).includes(mod) && <option value={mod}>{mod}</option>}
        </select>
        <label className="rm-act-date">
          <span>From</span>
          <input type="date" value={from} max={to || undefined} onChange={(e) => update({ from: e.target.value })} />
        </label>
        <label className="rm-act-date">
          <span>To</span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => update({ to: e.target.value })} />
        </label>
        <label className="rm-act-check">
          <input type="checkbox" checked={onlyChanges} onChange={(e) => update({ onlyChanges: e.target.checked ? 'true' : '' })} />
          <span>Only old → new changes</span>
        </label>
        {filtered && (
          <button type="button" className="rm-btn is-ghost is-small" onClick={clear}>Clear</button>
        )}
      </section>
      {choices.error && <ErrorState error={choices.error} onRetry={choices.reload} />}

      {!data && list.loading && <Loading label="Loading activity…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {data && (
        <section className="rm-card is-flush">
          <div className="rm-card-head is-wrap">
            <h3>{num(pg.total)} entr{pg.total === 1 ? 'y' : 'ies'}{filtered ? ' match' : ''}</h3>
            {pg.totalPages > 1 && <span className="rm-muted">Page {pg.page} of {pg.totalPages}</span>}
          </div>
          {data.items.length === 0 ? (
            <Empty
              title={filtered ? 'Nothing matches these filters' : 'No activity yet'}
              action={filtered ? <button type="button" className="rm-btn is-small" onClick={clear}>Clear filters</button> : null}
            >
              {filtered
                ? 'Try another partner, module or period, or clear the filters.'
                : 'When your partners sign in or change their hotels, and when you work in the console, it shows up here.'}
            </Empty>
          ) : (
            <div className="rm-table-wrap">
              <table className="rm-table rm-act-table">
                <thead>
                  <tr>
                    <th>Time</th><th>Who</th><th>Action &amp; module</th><th>Page / record</th><th>Changes</th><th>IP &amp; client</th><th aria-label="Details" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.id}>
                      <td data-label="Time"><strong>{dateTime(row.createdAt)}</strong><small>{TYPE_LABEL[row.activityType] ?? row.activityType}{row.outcome === 'FAILURE' ? ' · failed' : ''}</small></td>
                      <td data-label="Who">
                        {row.partnerId ? <Link to={`/rm/partners/${row.partnerId}`}>{row.actorName}</Link> : row.actorName}
                        <small>{row.actorRole}</small>
                      </td>
                      <td data-label="Action">
                        <span className="rm-act-action">{humanAction(row.actionName)}</span>
                        <small>{row.moduleName}{row.description ? ` · ${row.description}` : ''}</small>
                      </td>
                      <td data-label="Record">
                        {row.property
                          ? <Link to={`/rm/properties/${row.property.id}`}>{row.property.name}</Link>
                          : row.recordType ? <span>{row.recordType}</span> : <span className="rm-muted-text">—</span>}
                        {(row.pageTitle || row.pageUrl) && <small className="rm-act-url" title={row.pageUrl ?? ''}>{row.pageTitle || row.pageUrl}</small>}
                      </td>
                      <td data-label="Changes" className="rm-act-changes">
                        <ChangesSummary changes={row.changes} onOpen={parseChanges(row.changes) ? () => setDetail(row) : undefined} />
                      </td>
                      <td data-label="IP & client">{row.ipAddress ?? '—'}{row.client && <small>{row.client}</small>}</td>
                      <td className="rm-row-action">
                        <button type="button" className="rm-btn is-small" onClick={() => setDetail(row)}>
                          <FileSearch size={13} aria-hidden="true" /> Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pg.totalPages > 1 && (
            <nav className="rm-act-pager" aria-label="Pages">
              <button type="button" className="rm-btn is-small" disabled={pg.page <= 1 || list.loading} onClick={() => update({ page: pg.page - 1 }, true)}>
                <ChevronLeft size={14} aria-hidden="true" /> Newer
              </button>
              <span>Page {pg.page} of {pg.totalPages}</span>
              <button type="button" className="rm-btn is-small" disabled={pg.page >= pg.totalPages || list.loading} onClick={() => update({ page: pg.page + 1 }, true)}>
                Older <ChevronRight size={14} aria-hidden="true" />
              </button>
            </nav>
          )}
        </section>
      )}

      {detail && (
        <Modal title="Activity details" onClose={() => setDetail(null)} wide>
          <dl className="rm-kv rm-act-kv">
            <div><dt>Time</dt><dd>{dateTime(detail.createdAt)}</dd></div>
            <div><dt>Who</dt><dd>{detail.actorName} · {detail.actorRole}</dd></div>
            <div><dt>Action</dt><dd>{humanAction(detail.actionName)}</dd></div>
            <div><dt>Module</dt><dd>{detail.moduleName}</dd></div>
            <div><dt>Kind / outcome</dt><dd>{TYPE_LABEL[detail.activityType] ?? detail.activityType} · {detail.source} · {detail.outcome}</dd></div>
            {detail.description && <div><dt>Description</dt><dd>{detail.description}</dd></div>}
            {detail.property && <div><dt>Property</dt><dd>{detail.property.name}</dd></div>}
            {detail.recordType && <div><dt>Record</dt><dd>{detail.recordType}{detail.recordId ? ` · ${detail.recordId}` : ''}</dd></div>}
            {(detail.pageTitle || detail.pageUrl) && <div><dt>Page</dt><dd>{detail.pageTitle || detail.pageUrl}</dd></div>}
            <div><dt>IP &amp; client</dt><dd>{detail.ipAddress ?? '—'}{detail.client ? ` · ${detail.client}` : ''}</dd></div>
            {detail.requestId && <div><dt>Request ID</dt><dd className="rm-act-mono">{detail.requestId}</dd></div>}
          </dl>
          {parseChanges(detail.changes)
            ? <ChangesPanel changes={detail.changes} title="What changed" />
            : <p className="rm-form-note">This entry changed no data.</p>}
        </Modal>
      )}
    </RmShell>
  );
}
