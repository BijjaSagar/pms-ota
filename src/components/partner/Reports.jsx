// Partner Hub > Reports. Every report is generated from live APIs and downloaded with downloadCsv
// (which neutralises spreadsheet formulas):
//   inventory / rates -> GET /partner/properties/:id/rates/calendar (31 nights per request)
//   bookings          -> GET /partner/properties/:id/bookings
//   earnings          -> GET /partner/payments/earnings/export
//   payouts           -> GET /partner/payments/payouts/statement
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, BedDouble, CalendarCheck, Download, FileText, Landmark, Search, Tag, Wallet,
} from 'lucide-react';
import {
  ALL_ROOM_TYPES, BOOKING_DATE_TYPES, BOOKING_REPORT_STATUSES, INITIAL_REPORT_FILTERS, PAYMENT_RANGES, REPORT_CATEGORIES,
  daysBetween, reportCategoryById, validateReportFilters,
} from '../../lib/data/reports.js';
import { getRateDefaults, getRatesCalendar, MAX_CALENDAR_DAYS } from '../../lib/api/rates.js';
import { listPropertyBookings } from '../../lib/api/bookings.js';
import { exportPartnerEarnings, getPartnerPayoutsStatement } from '../../lib/api/payments.js';
import { downloadCsv } from '../../lib/utils/download.js';
import { CURRENT_PROPERTY, PARTNER_PATHS, currentPropertyId } from './paths.js';
import '../../styles/partner-reports.css';
import '../../styles/partner.css';

const CATEGORY_ICONS = {
  inventory: BedDouble,
  rates: Tag,
  bookings: CalendarCheck,
  earnings: Wallet,
  payouts: Landmark,
};

const CHANNELS = ['B2C', 'MYBIZ', 'B2B', 'CORPORATE_REP', 'BUNDLES', 'GCC', 'POS', 'MY_PARTNER', 'MYPARTNER_CUG'];
const PREVIEW_ROWS = 50;

const formatDate = (value) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
};
const shiftIso = (iso, days) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const amount = (value) => (value === null || value === undefined || value === '' ? '' : Number(value).toFixed(2));

/** Nightly calendar for [from, to], in windows of MAX_CALENDAR_DAYS. */
async function loadCalendarRange(propertyId, from, to, channel, signal) {
  const windows = [];
  for (let start = from; start <= to; start = shiftIso(start, MAX_CALENDAR_DAYS)) {
    const last = shiftIso(start, MAX_CALENDAR_DAYS - 1);
    const days = daysBetween(start, last < to ? last : to);
    // One window at a time: keeps well inside the API's rate limits.
    // eslint-disable-next-line no-await-in-loop
    windows.push(await getRatesCalendar(propertyId, { from: start, days, channel }, { signal }));
  }
  return windows.flatMap((page) => page.rooms ?? []);
}

const REPORTS = {
  async inventory({ propertyId, filters, signal }) {
    const rooms = await loadCalendarRange(propertyId, filters.startDate, filters.endDate, 'B2C', signal);
    const rows = rooms
      .filter((room) => filters.roomType === ALL_ROOM_TYPES || room.name === filters.roomType)
      .flatMap((room) => room.inventory.map((night) => [
        night.date, room.name, night.rooms, night.sold, night.available, night.stopSell ? 'Yes' : 'No', night.minNights,
        night.source === 'calendar' ? 'Calendar' : 'Default',
      ]))
      .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    return {
      headers: ['Date', 'Room type', 'Rooms to sell', 'Sold', 'Available', 'Stop sell', 'Min nights', 'Source'],
      rows,
    };
  },
  async rates({ propertyId, filters, signal }) {
    const rooms = await loadCalendarRange(propertyId, filters.startDate, filters.endDate, filters.channel, signal);
    const rows = rooms
      .filter((room) => filters.roomType === ALL_ROOM_TYPES || room.name === filters.roomType)
      .flatMap((room) => room.plans.flatMap((plan) => plan.rates.map((night) => [
        night.date, room.name, plan.name || plan.code, filters.channel.replace(/_/g, ' '),
        amount(night.rate), amount(night.singleRate), amount(night.extraAdultRate), amount(night.childRate),
        night.source === 'calendar' ? 'Calendar' : 'Default',
      ])))
      .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]));
    return {
      headers: ['Date', 'Room type', 'Rate plan', 'Sales category', '2 guests (INR)', '1 guest (INR)', 'Extra adult (INR)', 'Extra child (INR)', 'Source'],
      rows,
    };
  },
  async bookings({ propertyId, filters, signal }) {
    const data = await listPropertyBookings(propertyId, { signal });
    const rows = (data?.bookings ?? [])
      .filter((b) => {
        const date = String(b[filters.dateType] ?? '').slice(0, 10);
        return date >= filters.startDate && date <= filters.endDate;
      })
      .filter((b) => filters.status === 'All' || b.status === filters.status)
      .filter((b) => filters.roomType === ALL_ROOM_TYPES || b.roomType === filters.roomType || b.room === filters.roomType)
      .map((b) => [
        b.reference, b.bookedOn, b.guest?.name ?? '', b.room || b.roomType, b.plan, b.checkIn, b.checkOut, b.nights,
        b.roomCount, b.adults, b.kids, b.status, b.payment?.mode ?? '', b.payment?.state ?? '', amount(b.amount),
      ]);
    return {
      headers: ['Booking ID', 'Booked on', 'Guest', 'Room', 'Plan', 'Check-in', 'Check-out', 'Nights', 'Rooms', 'Adults', 'Children', 'Status', 'Payment mode', 'Payment', 'Amount (INR)'],
      rows,
    };
  },
  async earnings({ propertyId, filters, signal }) {
    const data = await exportPartnerEarnings({ range: filters.range, propertyId }, { signal });
    const rows = (data?.items ?? []).map((item) => [
      item.id, item.pnr ?? '', item.guest, item.checkIn ?? '', item.checkOut ?? '', item.bookingStatus, item.bookingType,
      amount(item.bookingAmount), amount(item.commissionAmount), amount(item.commissionGstAmount ?? 0), amount(item.taxWithheldAmount), amount(item.payable),
      item.paymentMethod ?? '', amount(item.dueFromProperty ?? 0),
      item.paymentStatus, item.paymentNote ?? '', item.dueDate ?? '', amount(item.transferred), amount(item.adjusted),
      // Pay-at-hotel: the property's share it kept from the guest's payment.
      amount(item.collectedAtHotel ? item.payable : 0),
    ]);
    // Summary line: the totals the dashboard shows (incl. commission, GST on commission and TDS
    // payable to TriponX on pay-at-hotel bookings).
    const summary = data?.summary;
    if (summary) {
      rows.push([
        'TOTAL', '', `${summary.netBookings ?? 0} eligible bookings`, '', '', '', '',
        '', '', '', '', amount(summary.payable),
        '', amount(summary.dueFromProperty ?? 0),
        '', 'Payable to TriponX = commission, GST on commission and TDS on pay-at-hotel bookings', '', amount(summary.transferred), amount(summary.adjusted),
        amount(summary.collectedAtHotel ?? 0),
      ]);
    }
    return {
      headers: ['Booking ID', 'PNR', 'Guest', 'Check-in', 'Check-out', 'Booking status', 'Booking type', 'Booking amount (INR)', 'Commission (INR)', 'GST on commission (INR)', 'TDS u/s 194-O (INR)', 'Payable to property (INR)', 'Payment method', 'Payable to TriponX (INR)', 'Payment status', 'Payment note', 'Due date', 'Transferred (INR)', 'Adjusted (INR)', 'Collected at hotel (INR)'],
      rows,
    };
  },
  async payouts({ propertyId, filters, signal }) {
    const data = await getPartnerPayoutsStatement({ range: filters.range, propertyId }, { signal });
    const rows = (data?.items ?? []).map((item) => [
      item.reference, item.date, item.bookings, amount(item.settled), amount(item.transferred), amount(item.adjusted),
      item.status, item.utrReference ?? '',
    ]);
    return {
      headers: ['Payout reference', 'Date', 'Bookings', 'Settled (INR)', 'Transferred (INR)', 'Adjusted (INR)', 'Status', 'UTR reference'],
      rows,
    };
  },
};

export function Reports() {
  const [params, setParams] = useSearchParams();
  const category = reportCategoryById(params.get('category'));
  const categoryId = category.id;
  const propertyId = currentPropertyId();
  const hasProperty = propertyId && propertyId !== CURRENT_PROPERTY;
  const [filters, setFilters] = useState(INITIAL_REPORT_FILTERS);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null); // { filters, headers, rows }
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [roomTypes, setRoomTypes] = useState([]);
  const requestRef = useRef({ id: 0, controller: null });

  // Room types for the filter, from the property's real rooms.
  useEffect(() => {
    if (!hasProperty) return undefined;
    const controller = new AbortController();
    getRateDefaults(propertyId, { signal: controller.signal })
      .then((data) => setRoomTypes((data?.rooms ?? []).map((room) => room.name)))
      .catch(() => { /* the filter falls back to "All room types" */ });
    return () => controller.abort();
  }, [propertyId, hasProperty]);

  // Changing category drops the previous result and cancels a running search.
  useEffect(() => {
    requestRef.current.controller?.abort();
    requestRef.current.id += 1;
    setFilters(INITIAL_REPORT_FILTERS);
    setErrors({});
    setResult(null);
    setLoadError('');
    setLoading(false);
  }, [categoryId]);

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
    if (Object.keys(nextErrors).length > 0) return;

    requestRef.current.controller?.abort();
    const controller = new AbortController();
    const id = requestRef.current.id + 1;
    requestRef.current = { id, controller };
    const stale = () => controller.signal.aborted || requestRef.current.id !== id;
    const snapshot = { ...filters };
    setLoading(true);
    setLoadError('');
    try {
      const report = await REPORTS[categoryId]({ propertyId, filters: snapshot, signal: controller.signal });
      if (stale()) return;
      setResult({ ...report, filters: snapshot });
    } catch (problem) {
      if (stale() || problem?.name === 'AbortError') return;
      setResult(null);
      setLoadError(problem?.message || 'Could not generate the report. Please try again.');
    } finally {
      if (!stale()) setLoading(false);
    }
  };

  const download = () => {
    if (!result?.rows.length) return;
    const f = result.filters;
    const period = category.filters.includes('dates') ? `${f.startDate}-to-${f.endDate}` : f.range;
    downloadCsv(`${categoryId}-report-${period}.csv`, result.headers, result.rows);
  };

  const CategoryIcon = CATEGORY_ICONS[categoryId] ?? FileText;
  const dateError = errors.startDate ?? errors.endDate;
  const shows = (filter) => category.filters.includes(filter);

  return (
    <div className="rp-page">
      <header className="rp-head">
        <div>
          <h1 className="rp-title">Reports</h1>
          <p className="rp-sub">Generate inventory, rate, booking and payment reports for this property from your live data.</p>
        </div>
      </header>

      <div className="rp-layout">
        <aside className="rp-sidebar" aria-label="Report categories">
          {REPORT_CATEGORIES.map((item) => {
            const Icon = CATEGORY_ICONS[item.id] ?? FileText;
            return (
              <button type="button" key={item.id}
                className={`rp-category ${item.id === categoryId ? 'is-active' : ''}`}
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
          {!hasProperty ? (
            <div className="pi-notice is-info" role="status">
              <AlertCircle size={16} aria-hidden="true" />
              <span>Open one of your properties first, then come back to Reports. <Link to={PARTNER_PATHS.properties}>Your properties</Link></span>
            </div>
          ) : null}

          <form className="rp-filter-card" onSubmit={search} noValidate>
            <div className="rp-filter-head">
              <h2>Apply Filters</h2>
              <p>Choose the report window and filters to generate your {category.label.toLowerCase()} report.</p>
            </div>

            <fieldset disabled={loading || !hasProperty} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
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
                    <select value={filters.roomType} onChange={(event) => setField('roomType', event.target.value)}>
                      {[ALL_ROOM_TYPES, ...roomTypes].map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </label>
                ) : null}

                {shows('channel') ? (
                  <label className="rp-field">
                    <span>Sales category</span>
                    <select value={filters.channel} onChange={(event) => setField('channel', event.target.value)}>
                      {CHANNELS.map((option) => <option key={option} value={option}>{option.replace(/_/g, ' ')}</option>)}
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
              <button type="submit" className="btn btn-dark btn-sm" disabled={loading || !hasProperty}>
                <Search size={14} aria-hidden="true" />{loading ? 'Generating…' : 'Search'}
              </button>
              <button type="button" className="btn btn-light btn-sm" disabled={loading || !result?.rows.length} onClick={download}>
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
                <div className="rp-result-meta">
                  {shows('dates') ? <span>{formatDate(result.filters.startDate)} – {formatDate(result.filters.endDate)}</span> : null}
                  {shows('range') ? <span>{PAYMENT_RANGES.find((r) => r.id === result.filters.range)?.label}</span> : null}
                  {shows('roomType') ? <span>{result.filters.roomType}</span> : null}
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
