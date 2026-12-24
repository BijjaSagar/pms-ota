// Partner Hub > Reports. Every report is generated on the server from the same data the rest of the
// Hub uses (GET /partner/reports/:category, lib/api/reports.js): rows, totals and filtering all
// happen there. The CSV is written here with downloadCsv (which neutralises spreadsheet formulas).
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, BedDouble, Building2, CalendarCheck, Download, FileText, Landmark, Search, Tag, Wallet,
} from 'lucide-react';
import {
  ALL_ROOM_TYPES, BOOKING_DATE_TYPES, BOOKING_REPORT_STATUSES, INITIAL_REPORT_FILTERS, PAYMENT_RANGES, REPORT_CATEGORIES,
  reportCategoryById, validateReportFilters,
} from '../../lib/data/reports.js';
import { getReport, getReportOptions } from '../../lib/api/reports.js';
import { cachedProperties, listProperties } from '../../lib/api/properties.js';
import { useAuth } from '../../lib/context/useAuth.js';
import { downloadCsv } from '../../lib/utils/download.js';
import { CURRENT_PROPERTY, PARTNER_PATHS, currentPropertyId, rememberProperty } from './paths.js';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import '../../styles/partner-reports.css';
import '../../styles/partner.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const CATEGORY_ICONS = {
  inventory: BedDouble,
  rates: Tag,
  bookings: CalendarCheck,
  earnings: Wallet,
  payouts: Landmark,
};

const FALLBACK_CHANNELS = ['B2C', 'MYBIZ', 'B2B', 'CORPORATE_REP', 'BUNDLES', 'GCC', 'POS', 'MY_PARTNER', 'MYPARTNER_CUG']
  .map((code) => ({ code, label: code.replace(/_/g, ' ') }));
const PREVIEW_ROWS = 50;

const formatDate = (value) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
};
const propertyLabel = (p) => p?.propertyName || p?.basic?.propertyName || p?.name || 'Untitled property';

/** A summary figure as the server describes it: { value, format: count | inr | percent }. */
function formatStat({ value, format }) {
  const n = Number(value) || 0;
  if (format === 'inr') return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  if (format === 'percent') return `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
  return n.toLocaleString('en-IN');
}

/** The filters as query parameters for GET /partner/reports/:category. */
function reportParams(category, propertyId, filters) {
  const has = (filter) => category.filters.includes(filter);
  return {
    propertyId,
    ...(has('dates') ? { from: filters.startDate, to: filters.endDate } : {}),
    ...(has('roomType') && filters.roomTypeId ? { roomTypeId: filters.roomTypeId } : {}),
    ...(has('channel') ? { channel: filters.channel } : {}),
    ...(has('dateType') ? { dateType: filters.dateType } : {}),
    ...(has('status') ? { status: filters.status } : {}),
    ...(has('range') ? { range: filters.range } : {}),
  };
}

export function Reports() {
  const [params, setParams] = useSearchParams();
  const category = reportCategoryById(params.get('category'));
  const categoryId = category.id;
  const { user } = useAuth();
  const account = user?.id;
  const [properties, setProperties] = useState(() => cachedProperties(account));
  const [propertiesError, setPropertiesError] = useState('');
  const [chosen, setChosen] = useState(() => currentPropertyId());
  // The remembered property if it is still yours, else your first one.
  const propertyId = properties?.some((p) => p.id === chosen) ? chosen : (properties?.[0]?.id ?? null);
  const hasProperty = Boolean(propertyId) && propertyId !== CURRENT_PROPERTY;
  const [options, setOptions] = useState(null);
  const [filters, setFilters] = useState(INITIAL_REPORT_FILTERS);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null); // { filters, headers, rows }
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const requestRef = useRef({ id: 0, controller: null });

  // Your properties, for the property picker.
  useEffect(() => {
    let active = true;
    listProperties(account)
      .then((found) => { if (active) { setProperties(found ?? []); setPropertiesError(''); } })
      .catch((problem) => { if (active) setPropertiesError(toUserMessage(problem, { fallback: 'Could not load your properties.' })); });
    return () => { active = false; };
  }, [account]);

  // Room types and sales categories for the chosen property, from the server.
  useEffect(() => {
    if (!hasProperty) return undefined;
    const controller = new AbortController();
    setOptions(null);
    getReportOptions(propertyId, { signal: controller.signal })
      .then((data) => setOptions(data))
      .catch(() => { /* the filters fall back to "All room types" and the standard categories */ });
    return () => controller.abort();
  }, [propertyId, hasProperty]);

  // Changing category or property drops the previous result and cancels a running search.
  useEffect(() => {
    requestRef.current.controller?.abort();
    requestRef.current.id += 1;
    setFilters(INITIAL_REPORT_FILTERS);
    setErrors({});
    setResult(null);
    setLoadError('');
    setLoading(false);
  }, [categoryId, propertyId]);

  const chooseProperty = (id) => {
    setChosen(id);
    rememberProperty(id);
  };

  useEffect(() => () => requestRef.current.controller?.abort(), []);

  const setField = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setErrors((current) => (key === 'startDate' || key === 'endDate'
      ? { ...current, startDate: undefined, endDate: undefined }
      : { ...current, [key]: undefined }));
  };

  const selectCategory = (id) => {
    if (id === categoryId) return;
    const next = new URLSearchParams(params);
    if (id === REPORT_CATEGORIES[0].id) next.delete('category');
    else next.set('category', id);
    setParams(next);
  };

  const search = async (event) => {
    event.preventDefault();
    if (!hasProperty) return;
    const nextErrors = validateReportFilters(category, filters);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      trackFormSubmit({ formName: 'PARTNER_REPORT_FILTERS', moduleName: 'PARTNER_REPORTS', success: false, errorCount: Object.keys(nextErrors).length, reason: 'VALIDATION', recordType: 'REPORT', recordId: categoryId });
      return;
    }

    requestRef.current.controller?.abort();
    const controller = new AbortController();
    const id = requestRef.current.id + 1;
    requestRef.current = { id, controller };
    const stale = () => controller.signal.aborted || requestRef.current.id !== id;
    const snapshot = { ...filters };
    setLoading(true);
    setLoadError('');
    try {
      const report = await getReport(categoryId, reportParams(category, propertyId, snapshot), { signal: controller.signal });
      if (stale()) return;
      setResult({ ...report, filters: snapshot });
      trackFormSubmit({ formName: 'PARTNER_REPORT_FILTERS', moduleName: 'PARTNER_REPORTS', success: true, recordType: 'REPORT', recordId: categoryId });
    } catch (problem) {
      if (stale() || problem?.name === 'AbortError') return;
      setResult(null);
      const fields = problem?.fieldErrors ?? {};
      if (fields.from || fields.to) {
        setErrors({ startDate: fields.from ? `Start date ${fields.from}.` : undefined, endDate: fields.to ? `End date ${fields.to}.` : undefined });
      }
      setLoadError(toUserMessage(problem, { fallback: 'Could not generate the report. Please try again.' }));
    } finally {
      if (!stale()) setLoading(false);
    }
  };

  const download = () => {
    if (!result?.rows.length) return;
    const f = result.filters;
    const period = category.filters.includes('dates') ? `${f.startDate}-to-${f.endDate}` : f.range;
    const rows = result.summary?.length
      ? [...result.rows, [], ...result.summary.map((stat) => [stat.label, formatStat(stat)])]
      : result.rows;
    downloadCsv(`${categoryId}-report-${period}.csv`, result.headers, rows, {
      moduleName: 'PARTNER_REPORTS', fileKind: `${categoryId} report`, recordType: 'REPORT', recordId: categoryId,
    });
  };

  const CategoryIcon = CATEGORY_ICONS[categoryId] ?? FileText;
  const dateError = errors.startDate ?? errors.endDate;
  const shows = (filter) => category.filters.includes(filter);

  return (
    <div className="rp-page">
      <header className="rp-head">
        <div>
          <h1 className="rp-title">Reports</h1>
          <p className="rp-sub">Generate inventory, rate, booking and payment reports for any of your properties, straight from your live data.</p>
        </div>
      </header>

      <div className="rp-layout">
        <aside className="rp-sidebar" aria-label="Report categories">
          {REPORT_CATEGORIES.map((item) => {
            const Icon = CATEGORY_ICONS[item.id] ?? FileText;
            return (
              <button type="button" key={item.id}
                className={`rp-category ${item.id === categoryId ? 'is-active' : ''}`}
                data-track-action="SELECT_REPORT_CATEGORY" data-track-module="PARTNER_REPORTS" data-track-record-type="REPORT" data-track-record-id={item.id}
                aria-current={item.id === categoryId ? 'page' : undefined}
                onClick={() => selectCategory(item.id)}>
                <span className="rp-category-icon"><Icon size={17} aria-hidden="true" /></span>
                <span className="rp-category-copy">
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </button>
            );
          })}
        </aside>

        <div className="rp-content">
          {propertiesError ? (
            <div className="pi-notice is-error" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{propertiesError}</span></div>
          ) : properties && properties.length === 0 ? (
            <div className="pi-notice is-info" role="status">
              <AlertCircle size={16} aria-hidden="true" />
              <span>Add a property first, then come back to Reports. <Link to={PARTNER_PATHS.properties}>Your properties</Link></span>
            </div>
          ) : null}

          <form className="rp-filter-card" onSubmit={search} noValidate>
            <div className="rp-filter-head">
              <h2>Apply Filters</h2>
              <p>Choose the report window and filters to generate your {category.label.toLowerCase()} report.</p>
            </div>

            <fieldset disabled={loading || !hasProperty} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <label className="rp-field rp-property-field">
                <span><Building2 size={13} aria-hidden="true" /> Property</span>
                <select value={propertyId ?? ''} onChange={(event) => chooseProperty(event.target.value)}
                  disabled={!properties?.length}>
                  {!properties ? <option value="">Loading your properties…</option> : null}
                  {(properties ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{propertyLabel(p)}{p.city || p.basic?.city ? ` · ${p.city || p.basic?.city}` : ''}</option>
                  ))}
                </select>
              </label>
              <div className="rp-filter-grid">
                {shows('dates') ? (
                  <fieldset className="rp-field rp-date-field">
                    <legend>Select Dates <span aria-hidden="true">*</span></legend>
                    <div className="rp-date-row">
                      <label className="rp-input-wrap">
                        <span className="sr-only">Start date</span>
                        <input type="date" value={filters.startDate} max={filters.endDate || undefined}
                          aria-invalid={Boolean(errors.startDate)}
                          onChange={(event) => setField('startDate', event.target.value)} />
                      </label>
                      <span className="rp-date-sep">to</span>
                      <label className="rp-input-wrap">
                        <span className="sr-only">End date</span>
                        <input type="date" value={filters.endDate} min={filters.startDate || undefined}
                          aria-invalid={Boolean(errors.endDate)}
                          onChange={(event) => setField('endDate', event.target.value)} />
                      </label>
                    </div>
                    {dateError ? <span className="rp-error" role="alert">{dateError}</span> : null}
                  </fieldset>
                ) : null}

                {shows('range') ? (
                  <label className="rp-field">
                    <span>Period</span>
                    <select value={filters.range} onChange={(event) => setField('range', event.target.value)}>
                      {PAYMENT_RANGES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </label>
                ) : null}

                {shows('roomType') ? (
                  <label className="rp-field">
                    <span>Room Type</span>
                    <select value={filters.roomTypeId} onChange={(event) => setField('roomTypeId', event.target.value)}>
                      <option value="">{ALL_ROOM_TYPES}</option>
                      {(options?.roomTypes ?? []).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                    </select>
                  </label>
                ) : null}

                {shows('channel') ? (
                  <label className="rp-field">
                    <span>Sales category</span>
                    <select value={filters.channel} onChange={(event) => setField('channel', event.target.value)}>
                      {(options?.channels ?? FALLBACK_CHANNELS).map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                    </select>
                  </label>
                ) : null}

                {shows('dateType') ? (
                  <label className="rp-field">
                    <span>Dates are</span>
                    <select value={filters.dateType} onChange={(event) => setField('dateType', event.target.value)}>
                      {BOOKING_DATE_TYPES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </label>
                ) : null}

                {shows('status') ? (
                  <label className="rp-field">
                    <span>Status</span>
                    <select value={filters.status} onChange={(event) => setField('status', event.target.value)}>
                      {BOOKING_REPORT_STATUSES.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </label>
                ) : null}
              </div>
            </fieldset>

            <div className="rp-actions">
              <button type="submit" className="btn btn-dark btn-sm" data-track-action="GENERATE_REPORT" data-track-module="PARTNER_REPORTS" data-track-record-type="REPORT" data-track-record-id={categoryId} disabled={loading || !hasProperty}>
                <Search size={14} aria-hidden="true" />{loading ? 'Generating…' : 'Search'}
              </button>
              <button type="button" className="btn btn-light btn-sm" data-track-action="DOWNLOAD_REPORT_CSV" data-track-module="PARTNER_REPORTS" data-track-record-type="REPORT" data-track-record-id={categoryId} disabled={loading || !result?.rows.length} onClick={download}>
                <Download size={14} aria-hidden="true" />Download CSV
              </button>
            </div>
          </form>

          <section className="rp-results" aria-live="polite" aria-busy={loading}>
            {loadError ? (
              <div className="pi-notice is-error" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{loadError}</span></div>
            ) : loading ? (
              <div className="rp-result-state" role="status">
                <span className="rp-result-icon"><CategoryIcon size={22} aria-hidden="true" /></span>
                <h3>Generating report…</h3>
              </div>
            ) : result && result.rows.length === 0 ? (
              <div className="rp-result-state">
                <span className="rp-result-icon"><CategoryIcon size={22} aria-hidden="true" /></span>
                <h3>No {category.label.toLowerCase()} data</h3>
                <p>No {category.label.toLowerCase()} records found for the selected filters.</p>
              </div>
            ) : result ? (
              <div className="rp-result-table">
                {result.summary?.length ? (
                  <dl className="rp-summary">
                    {result.summary.map((stat) => (
                      <div key={stat.label}><dt>{stat.label}</dt><dd>{formatStat(stat)}</dd></div>
                    ))}
                  </dl>
                ) : null}
                <div className="rp-result-meta">
                  <span>{propertyLabel(properties?.find((p) => p.id === result.propertyId))}</span>
                  {shows('dates') ? <span>{formatDate(result.filters.startDate)} – {formatDate(result.filters.endDate)}</span> : null}
                  {shows('range') ? <span>{PAYMENT_RANGES.find((r) => r.id === result.filters.range)?.label}</span> : null}
                  {shows('roomType') ? <span>{options?.roomTypes?.find((r) => r.id === result.filters.roomTypeId)?.name ?? ALL_ROOM_TYPES}</span> : null}
                  {result.truncated ? <span>Large result: the server capped the rows; narrow the dates for the full list</span> : null}
                  <span>{result.rows.length} row{result.rows.length === 1 ? '' : 's'}</span>
                  {result.rows.length > PREVIEW_ROWS ? <span>Showing the first {PREVIEW_ROWS}; the CSV has all rows</span> : null}
                </div>
                <div className="rp-table-wrap">
                  <table className="rp-table">
                    <thead><tr>{result.headers.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                    <tbody>
                      {result.rows.slice(0, PREVIEW_ROWS).map((row, index) => (
                        // eslint-disable-next-line react/no-array-index-key
                        <tr key={index}>{row.map((cell, i) => <td key={result.headers[i]} data-label={result.headers[i]}>{String(cell ?? '')}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rp-result-state">
                <span className="rp-result-icon"><Search size={22} aria-hidden="true" /></span>
                <h3>Ready to generate report</h3>
                <p>{shows('dates') ? 'Select your date range and filters, then click Search.' : 'Choose a period, then click Search.'}</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
