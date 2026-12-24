import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock3, CreditCard, Download,
  FileText, Landmark, Receipt, RefreshCw, Search, SlidersHorizontal, Users, Wallet,
} from 'lucide-react';
import {
  exportPartnerEarnings,
  getPartnerPayoutReport,
  getPartnerPayoutsStatement,
  listPartnerEarnings,
  listPartnerPayouts,
} from '../../lib/api/payments.js';
import {
  BOOKING_STATUSES, BOOKING_TYPES, BRANDS, DATE_RANGES,
  EMPTY_EARNINGS_SUMMARY, EMPTY_PAYOUTS_SUMMARY,
  INITIAL_EARNINGS_FILTERS, INITIAL_PAYOUT_FILTERS,
  PAYMENT_METHODS, PAYMENT_STATUSES, PAYMENT_TABS, PAYMENT_VIEWS,
  PAGE_SIZE, inrExact, toEarningsApiParams, toPayoutsApiParams,
} from '../../lib/data/paymentsData.js';
import { formatStayDate } from '../../lib/data/sampleBookings.js';
import {
  downloadDetailedStatementPdf, downloadPaymentsPdf, downloadPayoutReportPdf, pdfMoney,
} from '../../lib/utils/paymentPdf.js';
import '../../styles/partner-payments.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

function safeStayDate(iso) {
  if (!iso) return '—';
  const parsed = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return String(iso);
  return formatStayDate(iso);
}

function useDebouncedValue(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const handle = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(handle);
  }, [value, delayMs]);
  return debounced;
}

function StatusChip({ status }) {
  const tone =
    status === 'Settled' || status === 'Completed'
      ? 'settled'
      : status === 'Pending' || status === 'Pending Payment'
        ? 'pending'
        : status === 'Payment due'
          ? 'due'
          : status === 'Past due'
            ? 'overdue'
            : status === 'Refunded'
              ? 'refunded'
              : status === 'Cancelled' || status === 'Failed' || status === 'No-show'
                ? 'failed'
                : 'neutral';
  return <span className={`pm-status is-${tone}`}>{status}</span>;
}

function MetricCard({ icon: Icon, label, value, note, tone }) {
  return (
    <article className={tone ? `pm-metric is-${tone}` : 'pm-metric'}>
      <div className="pm-metric-top">
        <span className="pm-metric-label">{label}</span>
        <span className="pm-metric-icon"><Icon size={16} aria-hidden="true" /></span>
      </div>
      <strong className="pm-metric-value">{value}</strong>
      {note ? <span className="pm-metric-note">{note}</span> : null}
    </article>
  );
}

function FilterSelect({ label, value, options, onChange }) {
  return (
    <label className="pm-field">
      <span>{label}</span>
      <select className="pm-input" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

function SearchField({ value, onChange, placeholder, label }) {
  return (
    <label className="pm-search">
      <Search size={16} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input type="search" value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function SettlementSplit({ summary, open, onToggle }) {
  return (
    <div className="pm-split">
      <button type="button" className="pm-split-head" aria-expanded={open} onClick={onToggle}>
        <span><Landmark size={14} aria-hidden="true" /> Payment Settled breakdown</span>
        <strong>{inrExact(summary.settled)} <span>{open ? 'Hide details' : 'View Details'}</span></strong>
      </button>
      {open ? (
        <div className="pm-split-body">
          <span>Amount Transferred <strong>{inrExact(summary.transferred)}</strong></span>
          <span>Amount Adjusted <strong>{inrExact(summary.adjusted)}</strong></span>
          {summary.collectedAtHotel != null ? (
            <span>Collected at hotel <strong>{inrExact(summary.collectedAtHotel)}</strong></span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const MAX_API_PAGE = 500;

function formatApiError(err, fallback) {
  if (err?.status === 429) {
    const wait = err.retryAfterSeconds ? ` Try again in ${err.retryAfterSeconds}s.` : ' Please wait a moment and try again.';
    return `Too many requests.${wait}`;
  }
  return toUserMessage(err, { fallback });
}

function visiblePages(current, total) {
  const capped = Math.min(total, MAX_API_PAGE);
  if (capped <= 7) {
    return Array.from({ length: capped }, (_, index) => index + 1);
  }
  const items = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(capped - 1, current + 1);
  if (start > 2) items.push('…');
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < capped - 1) items.push('…');
  items.push(capped);
  return items;
}

function Pagination({ page, totalPages, onChange }) {
  const cappedPages = Math.min(totalPages, MAX_API_PAGE);
  const pages = visiblePages(page, cappedPages);
  return (
    <nav className="pm-pagination" aria-label="Report pages">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={14} aria-hidden="true" /> Previous
      </button>
      <div className="pm-page-numbers">
        {pages.map((entry, idx) => (entry === '…' ? (
          <span key={`gap-${idx}`} className="pm-page-gap" aria-hidden="true">…</span>
        ) : (
          <button
            type="button"
            key={entry}
            aria-current={entry === page ? 'page' : undefined}
            className={entry === page ? 'is-current' : ''}
            onClick={() => onChange(entry)}
          >
            {entry}
          </button>
        )))}
      </div>
      <button type="button" disabled={page >= cappedPages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight size={14} aria-hidden="true" />
      </button>
    </nav>
  );
}

function TableState({ loading, error, emptyMessage, onRetry }) {
  if (error) {
    return (
      <div className="pm-state pm-state-error" role="alert">
        <AlertCircle size={18} aria-hidden="true" />
        <span>{error}</span>
        {onRetry ? (
          <button type="button" className="pm-link" onClick={onRetry}>
            <RefreshCw size={13} aria-hidden="true" /> Retry
          </button>
        ) : null}
      </div>
    );
  }
  if (loading) {
    return <div className="pm-state">Loading payment records…</div>;
  }
  return <div className="pm-state">{emptyMessage}</div>;
}

function EarningsFilters({ filters, setFilters, query, setQuery, hasActive, onClear }) {
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  return (
    <section className="pm-card pm-filters" aria-label="Net earnings filters">
      <div className="pm-filters-head">
        <span><SlidersHorizontal size={15} aria-hidden="true" /> Filters</span>
        <button type="button" className="pm-clear" data-track-action="CLEAR_FILTERS" data-track-module="PARTNER_PAYMENTS" disabled={!hasActive} onClick={onClear}>Clear All</button>
      </div>
      <div className="pm-filter-grid">
        <FilterSelect label="Date Range" value={filters.range} options={DATE_RANGES} onChange={set('range')} />
        <FilterSelect label="Booking Status" value={filters.bookingStatus} options={BOOKING_STATUSES} onChange={set('bookingStatus')} />
        <FilterSelect label="Booking Type" value={filters.bookingType} options={BOOKING_TYPES} onChange={set('bookingType')} />
        <FilterSelect label="Payment Status" value={filters.paymentStatus} options={PAYMENT_STATUSES} onChange={set('paymentStatus')} />
        <FilterSelect label="Payment Method" value={filters.paymentMethod} options={PAYMENT_METHODS} onChange={set('paymentMethod')} />
        <FilterSelect label="Brand" value={filters.brand} options={BRANDS} onChange={set('brand')} />
        <SearchField
          label="Search bookings"
          value={query}
          onChange={setQuery}
          placeholder="Search PNR / Booking ID / Guest Name"
        />
      </div>
    </section>
  );
}

function PayoutFilters({ filters, setFilters, query, setQuery, hasActive, onClear }) {
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  return (
    <section className="pm-card pm-filters" aria-label="Payout filters">
      <div className="pm-filters-head">
        <span><SlidersHorizontal size={15} aria-hidden="true" /> Filters</span>
        <button type="button" className="pm-clear" data-track-action="CLEAR_FILTERS" data-track-module="PARTNER_PAYMENTS" disabled={!hasActive} onClick={onClear}>Clear All</button>
      </div>
      <div className="pm-filter-grid pm-filter-grid-two">
        <FilterSelect label="Payment Date Range" value={filters.range} options={DATE_RANGES} onChange={set('range')} />
        <SearchField
          label="Search payment reference"
          value={query}
          onChange={setQuery}
          placeholder="Search by Payment Reference Number"
        />
      </div>
    </section>
  );
}

function EarningsSummary({ summary, open, onToggle }) {
  return (
    <section className="pm-summary" aria-label="Earnings summary">
      <MetricCard icon={Users} label="Net Bookings" value={summary.netBookings} note="Eligible bookings" />
      <MetricCard icon={Wallet} label="Payable to Property" value={inrExact(summary.payable)} note="After deductions" />
      <MetricCard icon={CheckCircle2} label="Payment Settled" value={inrExact(summary.settled)} note="Transferred or collected at hotel" />
      <MetricCard icon={Clock3} label="Payment Pending" value={inrExact(summary.pending)} note="Awaiting settlement" />
      <SettlementSplit summary={summary} open={open} onToggle={onToggle} />
    </section>
  );
}

function PayoutSummary({ summary, open, onToggle }) {
  return (
    <section className="pm-summary pm-summary-three" aria-label="Payout summary">
      <MetricCard icon={Receipt} label="Payments Made" value={summary.paymentsMade} note="Settlement records" />
      <MetricCard icon={Users} label="Bookings Count" value={summary.bookingsCount} note="Bookings covered" />
      <MetricCard icon={Landmark} label="Payment Settled" value={inrExact(summary.settled)} note="Total settled" />
      <SettlementSplit summary={summary} open={open} onToggle={onToggle} />
    </section>
  );
}

const isPayAtHotel = (row) => (row.paymentMethod || 'Pay at Hotel') === 'Pay at Hotel';

function payableNote(row) {
  if (!(Number(row.payable) > 0)) {
    return isPayAtHotel(row) ? null : `(${inrExact(0)})`;
  }
  if (!isPayAtHotel(row)) return `(${inrExact(row.transferred)})`;
  return row.collectedAtHotel ? '(Collected at hotel)' : '(To be collected at hotel)';
}

function deductionsNote(row) {
  const comm = Number(row.commissionAmount) || 0;
  const gst = Number(row.commissionGstAmount) || 0;
  const tds = Number(row.taxWithheldAmount) || 0;
  if (comm + gst + tds <= 0) return null;
  const parts = [];
  if (comm > 0) {
    const rateLabel =
      row.commissionRate !== null && row.commissionRate !== undefined
        ? ` ${(Number(row.commissionRate) * 100).toFixed(row.commissionRate * 100 % 1 === 0 ? 0 : 1)}%`
        : '';
    parts.push(`Comm${rateLabel}: ${inrExact(comm)}`);
  }
  if (gst > 0) parts.push(`GST: ${inrExact(gst)}`);
  if (tds > 0) parts.push(`TDS: ${inrExact(tds)}`);
  return parts.join(' · ');
}

function BookingTable({ rows }) {
  return (
    <div className="pm-table-wrap">
      <table className="pm-table">
        <thead>
          <tr>
            <th>Booking ID</th><th>Guest Name</th><th>Stay Duration</th><th>Booking Status</th>
            <th>Payment Method</th><th>Booking Amount</th>
            <th>Payable to Property<span className="pm-th-sub">(Amount Transferred)</span></th>
            <th>Payment Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td data-label="Booking ID"><strong>{row.id}</strong><span className="pm-cell-sub">{row.pnr}</span></td>
              <td data-label="Guest Name">{row.guest}</td>
              <td data-label="Stay Duration">{row.stay}</td>
              <td data-label="Booking Status"><StatusChip status={row.bookingStatus} /></td>
              <td data-label="Payment Method">
                <strong>{row.paymentMethod || 'Pay at Hotel'}</strong>
                {row.paymentMethodDetail && row.paymentMethodDetail !== row.paymentMethod ? (
                  <span className="pm-cell-sub">{row.paymentMethodDetail}</span>
                ) : null}
              </td>
              <td data-label="Booking Amount">{inrExact(row.bookingAmount)}</td>
              <td data-label="Payable to Property">
                <strong>{inrExact(row.payable)}</strong>
                {payableNote(row) ? <span className="pm-cell-sub">{payableNote(row)}</span> : null}
                {deductionsNote(row) ? <span className="pm-cell-sub">{deductionsNote(row)}</span> : null}
                {Number(row.dueFromProperty) > 0 ? <span className="pm-cell-sub">Payable to TriponX: {inrExact(row.dueFromProperty)}</span> : null}
              </td>
              <td data-label="Payment Status">
                <StatusChip status={row.paymentStatus} />
                <span className="pm-cell-sub">
                  {row.paymentNote
                    || (row.paymentStatus === 'Pending'
                      ? (row.dueDate ? `Due ${safeStayDate(row.dueDate)}` : 'Pending settlement')
                      : `${inrExact(row.transferred)} transferred · ${inrExact(row.adjusted)} adjusted`)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PayoutTable({ rows, onReport, pdfBusy }) {
  return (
    <div className="pm-table-wrap">
      <table className="pm-table">
        <thead>
          <tr>
            <th>Payment Reference Number</th><th>Payment Date</th><th>Number of Bookings</th>
            <th>Payments Settled</th><th>Amount Transferred</th><th>Amount Adjusted</th><th>Reports</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((payout) => (
            <tr key={payout.reference}>
              <td data-label="Payment Reference Number">
                <strong>{payout.reference}</strong>
                {payout.utrReference ? <span className="pm-cell-sub">UTR {payout.utrReference}</span> : null}
              </td>
              <td data-label="Payment Date">{safeStayDate(payout.date)}</td>
              <td data-label="Number of Bookings">{payout.bookings}</td>
              <td data-label="Payments Settled">{inrExact(payout.settled)}</td>
              <td data-label="Amount Transferred">{inrExact(payout.transferred)}</td>
              <td data-label="Amount Adjusted">{inrExact(payout.adjusted)}</td>
              <td data-label="Reports">
                <button type="button" className="pm-link" data-track-action="DOWNLOAD_PAYOUT_REPORT" data-track-module="PARTNER_PAYMENTS" data-track-record-type="PAYOUT" data-track-record-id={payout.id ?? payout.reference} disabled={pdfBusy} onClick={() => onReport(payout)}>
                  <FileText size={13} aria-hidden="true" /> Reports
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OldBookingTable({ rows }) {
  return (
    <div className="pm-table-wrap">
      <table className="pm-table pm-table-old">
        <thead>
          <tr><th>Booking ID</th><th>Guest</th><th>Check-in</th><th>Method</th><th>Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td data-label="Booking ID">{row.id}</td>
              <td data-label="Guest">{row.guest}</td>
              <td data-label="Check-in">{safeStayDate(row.checkIn)}</td>
              <td data-label="Method">{row.paymentMethod || 'Pay at Hotel'}</td>
              <td data-label="Amount">{inrExact(row.payable)}</td>
              <td data-label="Status"><StatusChip status={row.paymentStatus} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OldPayoutTable({ rows }) {
  return (
    <div className="pm-table-wrap">
      <table className="pm-table pm-table-old">
        <thead>
          <tr><th>Payment Reference</th><th>Payment Date</th><th>Bookings</th><th>Settled</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows.map((payout) => (
            <tr key={payout.reference}>
              <td data-label="Payment Reference">{payout.reference}</td>
              <td data-label="Payment Date">{safeStayDate(payout.date)}</td>
              <td data-label="Bookings">{payout.bookings}</td>
              <td data-label="Settled">{inrExact(payout.settled)}</td>
              <td data-label="Status"><StatusChip status={payout.status || 'Settled'} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PartnerPaymentsDashboard({ propertyId, propertyName } = {}) {
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab');
  const requestedLayout = params.get('layout')
    ?? (params.get('view') === 'old' || params.get('view') === 'new' ? params.get('view') : null);
  const tab = PAYMENT_TABS.some((item) => item.id === requestedTab) ? requestedTab : 'earnings';
  const view = PAYMENT_VIEWS.some((item) => item.id === requestedLayout) ? requestedLayout : 'new';

  const [earningsFilters, setEarningsFilters] = useState(INITIAL_EARNINGS_FILTERS);
  const [payoutFilters, setPayoutFilters] = useState(INITIAL_PAYOUT_FILTERS);
  const [earningsQuery, setEarningsQuery] = useState('');
  const [payoutQuery, setPayoutQuery] = useState('');
  const debouncedEarningsQuery = useDebouncedValue(earningsQuery, 300);
  const debouncedPayoutQuery = useDebouncedValue(payoutQuery, 300);

  const [earningsPage, setEarningsPage] = useState(1);
  const [payoutPage, setPayoutPage] = useState(1);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const [earningsState, setEarningsState] = useState({
    loading: true,
    error: '',
    summary: EMPTY_EARNINGS_SUMMARY,
    items: [],
    total: 0,
    totalPages: 1,
    currency: 'INR',
  });

  const [payoutsState, setPayoutsState] = useState({
    loading: true,
    error: '',
    summary: EMPTY_PAYOUTS_SUMMARY,
    items: [],
    total: 0,
    totalPages: 1,
    currency: 'INR',
  });

  const [reloadTick, setReloadTick] = useState(0);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next);
  };

  useEffect(() => { setPdfError(''); }, [tab, propertyId]);

  const handleEarningsFilters = useCallback((updater) => {
    setEarningsPage(1);
    setEarningsFilters(updater);
  }, []);
  const handlePayoutFilters = useCallback((updater) => {
    setPayoutPage(1);
    setPayoutFilters(updater);
  }, []);
  const handleEarningsQuery = useCallback((value) => {
    setEarningsPage(1);
    setEarningsQuery(value);
  }, []);
  const handlePayoutQuery = useCallback((value) => {
    setPayoutPage(1);
    setPayoutQuery(value);
  }, []);

  useEffect(() => {
    if (tab !== 'earnings') return undefined;
    const controller = new AbortController();
    setEarningsState((prev) => ({ ...prev, loading: true, error: '' }));

    listPartnerEarnings(
      toEarningsApiParams(earningsFilters, {
        search: debouncedEarningsQuery,
        page: earningsPage,
        pageSize: PAGE_SIZE,
        propertyId,
      }),
      { signal: controller.signal },
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        // A page past the end (rows removed, filters changed elsewhere): go back to the last page that has rows.
        if (earningsPage > 1 && !(Array.isArray(res.items) && res.items.length)) {
          setEarningsPage(Math.max(1, Math.min(earningsPage - 1, res.pagination?.totalPages ?? 1)));
          return;
        }
        setEarningsState({
          loading: false,
          error: '',
          summary: res.summary ?? EMPTY_EARNINGS_SUMMARY,
          items: Array.isArray(res.items) ? res.items : [],
          total: res.pagination?.total ?? 0,
          totalPages: res.pagination?.totalPages ?? 1,
          currency: res.currency ?? 'INR',
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setEarningsState((prev) => ({
          ...prev,
          loading: false,
          error: formatApiError(err, 'Unable to load net earnings right now.'),
        }));
      });

    return () => { controller.abort(); };
  }, [tab, earningsFilters, debouncedEarningsQuery, earningsPage, propertyId, reloadTick]);

  useEffect(() => {
    if (tab !== 'payouts') return undefined;
    const controller = new AbortController();
    setPayoutsState((prev) => ({ ...prev, loading: true, error: '' }));

    listPartnerPayouts(
      toPayoutsApiParams(payoutFilters, {
        search: debouncedPayoutQuery,
        page: payoutPage,
        pageSize: PAGE_SIZE,
        propertyId,
      }),
      { signal: controller.signal },
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        if (payoutPage > 1 && !(Array.isArray(res.items) && res.items.length)) {
          setPayoutPage(Math.max(1, Math.min(payoutPage - 1, res.pagination?.totalPages ?? 1)));
          return;
        }
        setPayoutsState({
          loading: false,
          error: '',
          summary: res.summary ?? EMPTY_PAYOUTS_SUMMARY,
          items: Array.isArray(res.items) ? res.items : [],
          total: res.pagination?.total ?? 0,
          totalPages: res.pagination?.totalPages ?? 1,
          currency: res.currency ?? 'INR',
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setPayoutsState((prev) => ({
          ...prev,
          loading: false,
          error: formatApiError(err, 'Unable to load payout history right now.'),
        }));
      });

    return () => { controller.abort(); };
  }, [tab, payoutFilters, debouncedPayoutQuery, payoutPage, propertyId, reloadTick]);

  const earningsActive = earningsQuery !== ''
    || Object.keys(INITIAL_EARNINGS_FILTERS).some((key) => earningsFilters[key] !== INITIAL_EARNINGS_FILTERS[key]);
  const payoutActive = payoutQuery !== '' || payoutFilters.range !== INITIAL_PAYOUT_FILTERS.range;

  const retryLoad = useCallback(() => setReloadTick((n) => n + 1), []);

  const runPdf = async (task) => {
    setPdfBusy(true);
    setPdfError('');
    try {
      await task();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setPdfError(formatApiError(err, 'Could not generate PDF report. Please try again.'));
      }
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadCurrent = () => runPdf(async () => {
    if (tab === 'earnings') {
      const res = await exportPartnerEarnings(
        toEarningsApiParams(earningsFilters, { search: earningsQuery, propertyId }),
      );
      const summary = res.summary ?? EMPTY_EARNINGS_SUMMARY;
      const items = Array.isArray(res.items) ? res.items : [];
      const currency = res.currency ?? 'INR';
      const propLabel = propertyName ? `${propertyName} · ` : '';
      const truncNote = res.truncated ? ' · First 500 records shown' : '';
      await downloadPaymentsPdf({
        track: { fileKind: 'net earnings report' },
        title: 'Net Earnings Report',
        subtitle: `${propLabel}Booking-wise earnings and payable amounts · ${earningsFilters.range}${truncNote}`,
        summary: [
          { label: 'Net bookings', value: summary.netBookings },
          { label: 'Payable to property', value: pdfMoney(summary.payable, currency) },
          { label: 'Payment settled', value: pdfMoney(summary.settled, currency) },
          { label: 'Payment pending', value: pdfMoney(summary.pending, currency) },
          { label: 'Collected at hotel', value: pdfMoney(summary.collectedAtHotel, currency) },
        ],
        columns: [
          { key: 'id', label: 'Booking ID', width: 1.3 },
          { key: 'guest', label: 'Guest', width: 1.2 },
          { key: 'stay', label: 'Stay', width: 1.3 },
          { key: 'paymentMethod', label: 'Method', width: 1 },
          { key: 'bookingAmount', label: 'Booking amount', width: 1.2 },
          { key: 'commissionAmount', label: 'Commission', width: 1.1 },
          { key: 'commissionGstAmount', label: 'GST on commission', width: 1.1 },
          { key: 'taxWithheldAmount', label: 'TDS u/s 194-O', width: 1 },
          { key: 'payable', label: 'Payable to property', width: 1.1 },
          { key: 'dueFromProperty', label: 'Payable to TriponX', width: 1.1 },
          { key: 'paymentStatus', label: 'Payment status', width: 1.6 },
        ],
        rows: items.map((row) => ({
          ...row,
          paymentMethod: row.paymentMethod || 'Pay at Hotel',
          bookingAmount: pdfMoney(row.bookingAmount, row.currency || currency),
          commissionAmount: pdfMoney(row.commissionAmount, row.currency || currency),
          commissionGstAmount: pdfMoney(row.commissionGstAmount, row.currency || currency),
          taxWithheldAmount: pdfMoney(row.taxWithheldAmount, row.currency || currency),
          payable: pdfMoney(row.payable, row.currency || currency),
          dueFromProperty: pdfMoney(row.dueFromProperty, row.currency || currency),
          paymentStatus: row.paymentNote ? `${row.paymentStatus} · ${row.paymentNote}` : row.paymentStatus,
        })),
        filename: 'net-earnings-report.pdf',
      });
    } else {
      const res = await getPartnerPayoutsStatement(
        toPayoutsApiParams(payoutFilters, { search: payoutQuery, propertyId }),
      );
      await downloadDetailedStatementPdf({
        summary: res.summary ?? EMPTY_PAYOUTS_SUMMARY,
        payouts: Array.isArray(res.items) ? res.items : [],
        rangeLabel: propertyName ? `${propertyName} · ${payoutFilters.range}` : payoutFilters.range,
        currency: res.currency ?? 'INR',
        truncated: Boolean(res.truncated),
      });
    }
  });

  const downloadReport = (payout) => runPdf(async () => {
    const res = await getPartnerPayoutReport(payout.reference);
    await downloadPayoutReportPdf(res.payout ?? payout, res.bookings ?? [], {
      truncated: Boolean(res.truncated),
    });
  });

  const downloadStatement = () => runPdf(async () => {
    const res = await getPartnerPayoutsStatement(
      toPayoutsApiParams(payoutFilters, { search: payoutQuery, propertyId }),
    );
    await downloadDetailedStatementPdf({
      summary: res.summary ?? EMPTY_PAYOUTS_SUMMARY,
      payouts: Array.isArray(res.items) ? res.items : [],
      rangeLabel: propertyName ? `${propertyName} · ${payoutFilters.range}` : payoutFilters.range,
      currency: res.currency ?? 'INR',
      truncated: Boolean(res.truncated),
    });
  });

  return (
    <div className="pm-page">
      <header className="pm-head">
        <div>
          <span className="pm-eyebrow">Payments management</span>
          <h2 className="pm-title">{propertyName ? `Payments · ${propertyName}` : 'Payments'}</h2>
          <p className="pm-sub">Track booking revenue, settlements, pending payments and payout history in one place.</p>
        </div>
        <div className="pm-head-actions">
          <div className="pm-view-switch" role="group" aria-label="Dashboard view">
            {PAYMENT_VIEWS.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={view === item.id}
                data-track-action="PAYMENTS_VIEW" data-track-module="PARTNER_PAYMENTS" data-track-label={item.label}
                className={view === item.id ? 'is-current' : ''}
                onClick={() => updateParam('layout', item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-dark btn-sm" data-track-action="DOWNLOAD_PAYMENTS_PDF" data-track-module="PARTNER_PAYMENTS" disabled={pdfBusy} onClick={downloadCurrent}>
            <Download size={14} aria-hidden="true" /> {pdfBusy ? 'Preparing…' : 'Convert to PDF'}
          </button>
        </div>
      </header>

      {pdfError ? (
        <div className="pm-state pm-state-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{pdfError}</span>
        </div>
      ) : null}

      <div className="pm-tabs" role="tablist" aria-label="Payments sections">
        {PAYMENT_TABS.map((item) => (
          <button
            type="button"
            role="tab"
            key={item.id}
            aria-selected={tab === item.id}
            data-track-action="PAYMENTS_TAB" data-track-module="PARTNER_PAYMENTS" data-track-label={item.label}
            className={tab === item.id ? 'is-current' : ''}
            onClick={() => updateParam('tab', item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'earnings' ? (
        <>
          <EarningsFilters
            filters={earningsFilters}
            setFilters={handleEarningsFilters}
            query={earningsQuery}
            setQuery={handleEarningsQuery}
            hasActive={earningsActive}
            onClear={() => { handleEarningsFilters(INITIAL_EARNINGS_FILTERS); handleEarningsQuery(''); }}
          />
          {view === 'new' ? (
            <EarningsSummary
              summary={earningsState.summary}
              open={settlementOpen}
              onToggle={() => setSettlementOpen((open) => !open)}
            />
          ) : null}
          <section className="pm-card">
            <div className="pm-results-head">
              <div>
                <h3>{view === 'new' ? 'Booking-wise earnings' : 'Net earnings (compact view)'}</h3>
                <p>{earningsState.total} booking payment records</p>
              </div>
              <span className="pm-badge"><CreditCard size={13} aria-hidden="true" /> {earningsState.currency}</span>
            </div>
            {earningsState.loading || earningsState.error || earningsState.items.length === 0 ? (
              <TableState
                loading={earningsState.loading}
                error={earningsState.error}
                emptyMessage="No booking payment records match the selected filters."
                onRetry={retryLoad}
              />
            ) : (
              view === 'new'
                ? <BookingTable rows={earningsState.items} />
                : <OldBookingTable rows={earningsState.items} />
            )}
            {!earningsState.loading && !earningsState.error && earningsState.items.length > 0 ? (
              <Pagination page={earningsPage} totalPages={earningsState.totalPages} onChange={setEarningsPage} />
            ) : null}
          </section>
        </>
      ) : (
        <>
          <PayoutFilters
            filters={payoutFilters}
            setFilters={handlePayoutFilters}
            query={payoutQuery}
            setQuery={handlePayoutQuery}
            hasActive={payoutActive}
            onClear={() => { handlePayoutFilters(INITIAL_PAYOUT_FILTERS); handlePayoutQuery(''); }}
          />
          {view === 'new' ? (
            <>
              <div className="pm-statement-action">
                <button type="button" className="btn btn-dark btn-sm" data-track-action="DOWNLOAD_SETTLEMENT_STATEMENT" data-track-module="PARTNER_PAYMENTS" disabled={pdfBusy} onClick={downloadStatement}>
                  <Download size={14} aria-hidden="true" /> Download Detailed Statement
                </button>
              </div>
              <PayoutSummary
                summary={payoutsState.summary}
                open={settlementOpen}
                onToggle={() => setSettlementOpen((open) => !open)}
              />
            </>
          ) : null}
          <section className="pm-card">
            <div className="pm-results-head">
              <div>
                <h3>{view === 'new' ? 'Payment settlement details' : 'Payout history (compact view)'}</h3>
                <p>{payoutsState.total} settlement records</p>
              </div>
              <span className="pm-badge"><Receipt size={13} aria-hidden="true" /> Payouts</span>
            </div>
            {payoutsState.loading || payoutsState.error || payoutsState.items.length === 0 ? (
              <TableState
                loading={payoutsState.loading}
                error={payoutsState.error}
                emptyMessage="No payout settlement records found for the selected range."
                onRetry={retryLoad}
              />
            ) : (
              view === 'new'
                ? <PayoutTable rows={payoutsState.items} onReport={downloadReport} pdfBusy={pdfBusy} />
                : <OldPayoutTable rows={payoutsState.items} />
            )}
            {!payoutsState.loading && !payoutsState.error && payoutsState.items.length > 0 ? (
              <Pagination page={payoutPage} totalPages={payoutsState.totalPages} onChange={setPayoutPage} />
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
