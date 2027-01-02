// PL15 — Bookings (5 filters: search, status, payment mode, check-in from, check-in to).
// 100% live from GET /api/v1/super-admin/bookings & POST /api/v1/super-admin/bookings/:ref/reveal-contact.
// Enforces platform privacy rules:
// - Guest contact data is masked by default and shown ONLY after a logged reveal with a reason.
// - Money entries & reveal audit logs are immutable (read-only).
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  listSuperAdminBookings,
  revealBookingGuestContact,
} from '../../lib/api/superAdminBookings.js';
import { toUserMessage } from '../../lib/api/userMessage.js';

const REVEAL_REASONS = [
  'Guest support escalation',
  'Payment or refund dispute',
  'Property check-in issue',
  'Fraud / safety investigation',
  'Legal or compliance request',
];

const STATUS_PILL = {
  CONFIRMED: 'sa-pill-green',
  CHECKED_IN: 'sa-pill-blue',
  COMPLETED: 'sa-pill-green',
  CHECKED_OUT: 'sa-pill-green',
  PENDING_PAYMENT: 'sa-pill-amber',
  CANCELLED: 'sa-pill-red',
  NO_SHOW: 'sa-pill-red',
};

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SuperAdminBookingsPage() {
  const navigate = useNavigate();
  const [toast, setToast] = useSaToast();

  // Filters (PL15: search, status, payment mode, check-in range, city, property, partner, product)
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('');
  const [propertyFilter, setPropertyFilter] = useState('');
  const [partnerFilter, setPartnerFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Live API state
  const [bookings, setBookings] = useState([]);
  const [summary, setSummary] = useState({ count: 0, activeVolume: 0 });
  const [revealLogs, setRevealLogs] = useState([]);
  const [filterOptions, setFilterOptions] = useState({
    cities: [],
    properties: [],
    partners: [],
    products: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Logged guest contact reveals (reference -> { email, phone })
  const [revealedContacts, setRevealedContacts] = useState(() => ({}));
  const [revealModalBooking, setRevealModalBooking] = useState(null);
  const [revealCategory, setRevealCategory] = useState(REVEAL_REASONS[0]);
  const [revealNote, setRevealNote] = useState('');
  const [revealError, setRevealError] = useState('');
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listSuperAdminBookings({
        q: debouncedSearch,
        status: statusFilter,
        paymentMode: paymentFilter,
        city: cityFilter,
        propertyId: propertyFilter,
        partnerId: partnerFilter,
        product: productFilter,
        fromDate,
        toDate,
      });
      setBookings(data?.items ?? []);
      setSummary(data?.summary ?? { count: 0, activeVolume: 0 });
      setRevealLogs(data?.revealLogs ?? []);
      if (data?.filterOptions) {
        setFilterOptions(data.filterOptions);
      }
    } catch (err) {
      setError(toUserMessage(err, { fallback: 'Could not load bookings. Please try again.' }));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, paymentFilter, cityFilter, propertyFilter, partnerFilter, productFilter, fromDate, toDate]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const openRevealModal = (booking) => {
    if (revealedContacts[booking.id]) {
      setRevealedContacts((prev) => {
        const next = { ...prev };
        delete next[booking.id];
        return next;
      });
      return;
    }
    setRevealModalBooking(booking);
    setRevealCategory(REVEAL_REASONS[0]);
    setRevealNote('');
    setRevealError('');
  };

  const handleConfirmReveal = async (e) => {
    e.preventDefault();
    if (!revealModalBooking || revealing) return;
    if (revealNote.trim().length < 8) {
      setRevealError('Enter a specific reason (at least 8 characters) for the audit log.');
      return;
    }
    setRevealing(true);
    setRevealError('');
    try {
      const res = await revealBookingGuestContact(revealModalBooking.id, {
        category: revealCategory,
        reason: revealNote.trim(),
      });
      setRevealedContacts((prev) => ({
        ...prev,
        [revealModalBooking.id]: { email: res.email, phone: res.phone },
      }));
      if (res.log) {
        setRevealLogs((prev) => [res.log, ...prev]);
      }
      setToast(`Guest contact revealed for ${revealModalBooking.id} and logged immutably.`);
      setRevealModalBooking(null);
    } catch (err) {
      setRevealError(toUserMessage(err, { fallback: 'Could not reveal guest contact. Please try again.' }));
    } finally {
      setRevealing(false);
    }
  };

  return (
    <SuperAdminShell
      active="bookings"
      crumbs={[{ label: 'Super Admin' }, { label: 'Bookings' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search booking ref, hotel, city or guest…"
      onRefresh={loadBookings}
      helpText="Platform bookings monitor. Guest email & phone are masked by default and can only be revealed after logging a reason."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Platform Bookings</h1>
          <p className="sa-queue-sub">
            Monitor reservations across all properties. Guest contact details require a logged reveal reason; money &amp; log entries are read-only.
          </p>
        </div>
        <span className="sa-pill sa-pill-green">
          <Lock size={12} aria-hidden="true" /> {summary.count} bookings · ₹{Math.round(summary.activeVolume || 0).toLocaleString('en-IN')} active volume
        </span>
      </section>

      {/* 5 Filters (PL15) */}
      <section className="sa-card sa-bookings-filters">
        <label className="sa-field">
          <span>Search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ref, hotel, city, guest…"
          />
        </label>
        <label className="sa-field">
          <span>Booking status</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CHECKED_IN">Checked in</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING_PAYMENT">Pending payment</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="NO_SHOW">No show</option>
          </select>
        </label>
        <label className="sa-field">
          <span>Payment mode</span>
          <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
            <option value="ALL">All modes</option>
            <option value="PAY_NOW">Pay now</option>
            <option value="PAY_LATER">Pay at hotel</option>
          </select>
        </label>
        <label className="sa-field">
          <span>City</span>
          <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
            <option value="">All cities</option>
            {(filterOptions.cities ?? []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="sa-field">
          <span>Property</span>
          <select value={propertyFilter} onChange={(e) => setPropertyFilter(e.target.value)}>
            <option value="">All properties</option>
            {(filterOptions.properties ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}{p.city ? ` (${p.city})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="sa-field">
          <span>Partner</span>
          <select value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)}>
            <option value="">All partners</option>
            {(filterOptions.partners ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.fullName}</option>
            ))}
          </select>
        </label>
        <label className="sa-field">
          <span>Product</span>
          <select value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
            <option value="">All products</option>
            {(filterOptions.products ?? []).map((pr) => (
              <option key={pr.code} value={pr.code}>{pr.label}</option>
            ))}
          </select>
        </label>
        <label className="sa-field">
          <span>Check-in from</span>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </label>
        <label className="sa-field">
          <span>Check-in to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </label>
      </section>

      {error && (
        <section className="sa-card sa-error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <p>{error}</p>
          <button type="button" className="sa-outline-btn" onClick={loadBookings}>
            <RefreshCw size={13} aria-hidden="true" /> Retry
          </button>
        </section>
      )}

      {/* Bookings Table */}
      <section className="sa-card sa-tabs-card">
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Booking</th>
                <th>Property &amp; Room</th>
                <th>Stay</th>
                <th>Guest &amp; Contact</th>
                <th>Amount (Read-only)</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="sa-empty-cell">Loading platform bookings…</td></tr>
              ) : bookings.length === 0 ? (
                <tr><td colSpan={7} className="sa-empty-cell">No bookings match your filters.</td></tr>
              ) : bookings.map((b) => {
                const revealed = revealedContacts[b.id];
                return (
                  <tr key={b.id}>
                    <td>
                      <strong><code>{b.id}</code></strong>
                      <div className="sa-cell-sub">{b.paymentMode === 'PAY_NOW' ? 'Pay now' : 'Pay at hotel'}</div>
                    </td>
                    <td>
                      <strong>{b.hotel}</strong>
                      <div className="sa-cell-sub">{b.room} · {b.city}</div>
                    </td>
                    <td>
                      <div className="sa-inline-meta"><Calendar size={12} aria-hidden="true" /> {b.checkIn} → {b.checkOut}</div>
                      <div className="sa-cell-sub">{b.guests}</div>
                    </td>
                    <td>
                      <strong>{b.guestName}</strong>
                      <div className="sa-contact-cell">
                        <span>{revealed ? revealed.email : b.guestEmailMasked}</span>
                        <span>{revealed ? revealed.phone : b.guestPhoneMasked}</span>
                      </div>
                      <button
                        type="button"
                        className="sa-link-btn sa-reveal-btn"
                        onClick={() => openRevealModal(b)}
                      >
                        {revealed
                          ? <><EyeOff size={12} aria-hidden="true" /> Hide contact</>
                          : <><Eye size={12} aria-hidden="true" /> Reveal contact (logged)</>}
                      </button>
                    </td>
                    <td>
                      <strong>₹{Math.round(b.amount || 0).toLocaleString('en-IN')}</strong>
                      <div className="sa-cell-sub">Immutable entry</div>
                    </td>
                    <td>
                      <span className={`sa-pill ${STATUS_PILL[b.status] || 'sa-pill-blue'}`}>
                        {b.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="sa-outline-btn sa-btn-sm"
                        onClick={() => navigate(`/super-admin/bookings/${encodeURIComponent(b.id)}`)}
                      >
                        Open <ArrowRight size={12} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Logged Reveal Audit Trail */}
      <section className="sa-card sa-form-card">
        <div className="sa-card-head">
          <h2><ShieldCheck size={16} aria-hidden="true" /> Guest Contact Reveal Audit Log (Read-only)</h2>
          <p>Every contact reveal is permanently recorded in the database with admin identity, timestamp, and reason.</p>
        </div>
        {revealLogs.length === 0 ? (
          <p className="sa-muted-sm">No guest contact reveals recorded yet.</p>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Log ID</th>
                  <th>Booking</th>
                  <th>Revealed by</th>
                  <th>Reason</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {revealLogs.map((log) => (
                  <tr key={log.id}>
                    <td><code>{log.id}</code></td>
                    <td><code>{log.bookingId}</code></td>
                    <td><strong>{log.admin}</strong></td>
                    <td>{log.reason}</td>
                    <td>{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Logged Reveal Reason Modal */}
      {revealModalBooking && (
        <div className="sa-modal-backdrop" role="presentation" onMouseDown={() => setRevealModalBooking(null)}>
          <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-reveal-title" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h2 id="sa-reveal-title">Reveal guest contact ({revealModalBooking.id})</h2>
                <p>Platform policy requires a logged reason before viewing guest email or phone.</p>
              </div>
              <button type="button" className="sa-modal-close" aria-label="Close" onClick={() => setRevealModalBooking(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleConfirmReveal} noValidate>
              <div className="sa-modal-body sa-mgmt-form">
                {revealError && <div className="sa-form-error" role="alert">{revealError}</div>}
                <label className="sa-field sa-field-full">
                  <span>Reason category <strong className="sa-req">*</strong></span>
                  <select value={revealCategory} onChange={(e) => setRevealCategory(e.target.value)}>
                    {REVEAL_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
                <label className="sa-field sa-field-full">
                  <span>Specific audit reason <strong className="sa-req">*</strong></span>
                  <textarea
                    rows={3}
                    value={revealNote}
                    onChange={(e) => { setRevealNote(e.target.value); setRevealError(''); }}
                    placeholder="e.g. Guest called support regarding check-in timing at property…"
                  />
                </label>
              </div>
              <div className="sa-modal-foot">
                <button type="button" className="sa-outline-btn" onClick={() => setRevealModalBooking(null)} disabled={revealing}>
                  Cancel
                </button>
                <button type="submit" className="sa-primary-btn" disabled={revealing}>
                  <Eye size={14} aria-hidden="true" /> {revealing ? 'Logging…' : 'Log & Reveal Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
