// Partner Hub > More > Margin Offers (static UI design with local interactive state, no backend).
import { useMemo, useState } from 'react';
import {
  BadgePercent,
  BedDouble,
  CalendarDays,
  Eye,
  IndianRupee,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { PortalModal } from '../profile/PortalModal.jsx';
import {
  INITIAL_MARGIN_OFFERS,
  MARGIN_OFFER_CHANNELS,
  MARGIN_OFFER_STATUSES,
  MARGIN_OFFER_TYPES,
  OFFER_TEMPLATES,
} from '../../lib/data/marginOffers.js';
import { inr } from '../../lib/data/sampleBookings.js';
import '../../styles/partner-properties.css';
import '../../styles/partner-margin-offers.css';

const CHANNEL_CHOICES = ['TriponX', 'MakeMyTrip', 'Goibibo', 'B2B'];

const emptyForm = () => ({
  name: '',
  code: '',
  type: 'margin-booster',
  extraMarginPct: '2',
  discountPct: '10',
  minNights: '1',
  bookingWindow: '01 Jan 2027 – 31 Jan 2027',
  stayWindow: '01 Jan 2027 – 15 Feb 2027',
  applicableRooms: 'All Room Types',
  channels: ['TriponX'],
  stackable: false,
  description: '',
});

const typeLabelFor = (value) =>
  MARGIN_OFFER_TYPES.find((t) => t.value === value)?.label ?? 'Margin Booster';

export function MarginOffers() {
  const [offers, setOffers] = useState(() => INITIAL_MARGIN_OFFERS);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailOffer, setDetailOffer] = useState(null);
  const [form, setForm] = useState(() => emptyForm());

  const statusCounts = useMemo(() => {
    const counts = { all: offers.length, active: 0, scheduled: 0, draft: 0, expired: 0 };
    offers.forEach((item) => {
      if (counts[item.status] !== undefined) counts[item.status] += 1;
    });
    return counts;
  }, [offers]);

  const kpis = useMemo(() => {
    const active = offers.filter((o) => o.status === 'active');
    const avgMargin = active.length
      ? active.reduce((sum, o) => sum + Number(o.extraMarginPct || 0), 0) / active.length
      : 0;
    const totalBookings = offers.reduce((sum, o) => sum + Number(o.bookings || 0), 0);
    const totalRevenue = offers.reduce((sum, o) => sum + Number(o.incrementalRevenue || 0), 0);
    return {
      activeCount: active.length,
      avgMargin: `+${avgMargin.toFixed(1)}%`,
      totalBookings,
      totalRevenue,
    };
  }, [offers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offers.filter((offer) => {
      if (statusFilter !== 'all' && offer.status !== statusFilter) return false;
      if (typeFilter !== 'all' && offer.type !== typeFilter) return false;
      if (channelFilter !== 'all' && !offer.channels.includes(channelFilter)) return false;
      if (q) {
        const hay = `${offer.name} ${offer.code} ${offer.typeLabel} ${offer.applicableRooms}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [offers, statusFilter, typeFilter, channelFilter, search]);

  const resetFilters = () => {
    setStatusFilter('all');
    setTypeFilter('all');
    setChannelFilter('all');
    setSearch('');
  };

  const openFromTemplate = (tpl) => {
    setForm({
      name: tpl.title,
      code: tpl.id.replace('tpl-', 'TPX-').toUpperCase(),
      type: tpl.type,
      extraMarginPct: String(tpl.extraMarginPct),
      discountPct: String(tpl.discountPct),
      minNights: String(tpl.minNights),
      bookingWindow: '20 Dec 2026 – 31 Jan 2027',
      stayWindow: '20 Dec 2026 – 28 Feb 2027',
      applicableRooms: tpl.applicableRooms,
      channels: [...tpl.channels],
      stackable: true,
      description: tpl.description,
    });
    setCreateOpen(true);
  };

  const toggleChannel = (ch) => {
    setForm((current) => {
      const exists = current.channels.includes(ch);
      const next = exists
        ? current.channels.filter((item) => item !== ch)
        : [...current.channels, ch];
      return { ...current, channels: next.length ? next : ['TriponX'] };
    });
  };

  const handleCreate = (event) => {
    event.preventDefault();
    const title = form.name.trim();
    if (!title) return;
    const code = form.code.trim().toUpperCase() || `TPX-${Math.floor(100 + Math.random() * 900)}`;
    const nextOffer = {
      id: `mo-${Date.now()}`,
      code,
      name: title,
      type: form.type,
      typeLabel: typeLabelFor(form.type),
      status: 'active',
      extraMarginPct: Number(form.extraMarginPct) || 0,
      discountPct: Number(form.discountPct) || 0,
      channels: form.channels.length ? form.channels : ['TriponX'],
      bookingWindow: form.bookingWindow.trim() || 'Ongoing',
      stayWindow: form.stayWindow.trim() || 'All stay dates',
      applicableRooms: form.applicableRooms.trim() || 'All Room Types',
      minNights: Math.max(1, Number(form.minNights) || 1),
      bookings: 0,
      incrementalRevenue: 0,
      visibilityBoost: 'Newly added',
      stackable: Boolean(form.stackable),
      description: form.description.trim() || 'Promotional margin offer created for partner visibility.',
    };
    setOffers((current) => [nextOffer, ...current]);
    setCreateOpen(false);
    setForm(emptyForm());
  };

  const toggleStatus = (id) => {
    setOffers((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const nextStatus = item.status === 'active' ? 'draft' : 'active';
        return { ...item, status: nextStatus };
      }),
    );
  };

  const removeOffer = (id) => {
    setOffers((current) => current.filter((item) => item.id !== id));
    if (detailOffer?.id === id) setDetailOffer(null);
  };

  return (
    <div className="mo-page">
      <header className="mo-head">
        <div className="mo-head-copy">
          <span className="mo-eyebrow">Growth &amp; Promotions</span>
          <h1 className="mo-title">Margin Offers</h1>
          <p className="mo-sub">
            Boost search ranking and fill unsold nights by configuring margin boosters, early-bird
            deals, and targeted promotions across your sales channels.
          </p>
        </div>
        <div className="mo-head-actions">
          <button
            type="button"
            className="btn btn-dark btn-sm"
            onClick={() => {
              setForm(emptyForm());
              setCreateOpen(true);
            }}
          >
            <Plus size={15} aria-hidden="true" />
            Create Margin Offer
          </button>
        </div>
      </header>

      <section className="mo-kpi-grid" aria-label="Margin offers summary">
        <article className="mo-kpi">
          <div className="mo-kpi-top">
            <span className="mo-kpi-label">Active Offers</span>
            <span className="mo-kpi-icon"><Tag size={16} aria-hidden="true" /></span>
          </div>
          <strong className="mo-kpi-value">{kpis.activeCount}</strong>
          <span className="mo-kpi-note">{offers.length} total configured offers</span>
        </article>

        <article className="mo-kpi">
          <div className="mo-kpi-top">
            <span className="mo-kpi-label">Avg. Extra Margin</span>
            <span className="mo-kpi-icon"><BadgePercent size={16} aria-hidden="true" /></span>
          </div>
          <strong className="mo-kpi-value">{kpis.avgMargin}</strong>
          <span className="mo-kpi-note">Across currently active boosters</span>
        </article>

        <article className="mo-kpi">
          <div className="mo-kpi-top">
            <span className="mo-kpi-label">Incremental Bookings</span>
            <span className="mo-kpi-icon"><TrendingUp size={16} aria-hidden="true" /></span>
          </div>
          <strong className="mo-kpi-value">{kpis.totalBookings.toLocaleString('en-IN')}</strong>
          <span className="mo-kpi-note">Attributed to margin promotions</span>
        </article>

        <article className="mo-kpi">
          <div className="mo-kpi-top">
            <span className="mo-kpi-label">Incremental Revenue</span>
            <span className="mo-kpi-icon"><IndianRupee size={16} aria-hidden="true" /></span>
          </div>
          <strong className="mo-kpi-value">{inr(kpis.totalRevenue)}</strong>
          <span className="mo-kpi-note">Gross booking value from offers</span>
        </article>
      </section>

      <section aria-labelledby="mo-templates-title">
        <div className="mo-section-head" style={{ marginBottom: 12 }}>
          <div>
            <h2 id="mo-templates-title">Recommended Margin Boosters</h2>
            <p>Quick-start templates tailored to increase visibility and conversion.</p>
          </div>
        </div>
        <div className="mo-templates">
          {OFFER_TEMPLATES.map((tpl) => (
            <article key={tpl.id} className="mo-template-card">
              <div className="mo-template-top">
                <span className="mo-template-badge">
                  <Sparkles size={12} aria-hidden="true" />
                  {tpl.badge}
                </span>
                <span className="mo-template-impact">{tpl.impact}</span>
              </div>
              <h3>{tpl.title}</h3>
              <p>{tpl.description}</p>
              <div className="mo-template-foot">
                <span className="mo-template-meta">
                  +{tpl.extraMarginPct}% margin
                  {tpl.discountPct > 0 ? ` · ${tpl.discountPct}% guest off` : ''}
                </span>
                <button
                  type="button"
                  className="btn btn-light btn-sm"
                  onClick={() => openFromTemplate(tpl)}
                >
                  Use template
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mo-controls" aria-label="Filter margin offers">
        <div className="mo-tabs" role="tablist" aria-label="Offer status">
          {MARGIN_OFFER_STATUSES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`mo-tab ${statusFilter === tab.id ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label}
              <span className="mo-tab-count">{statusCounts[tab.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="mo-filter-row">
          <div className="mo-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by offer name, code, or room…"
              aria-label="Search margin offers"
            />
          </div>

          <select
            className="mo-select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by offer type"
          >
            {MARGIN_OFFER_TYPES.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select
            className="mo-select"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            aria-label="Filter by channel"
          >
            {MARGIN_OFFER_CHANNELS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <button type="button" className="btn btn-light btn-sm" onClick={resetFilters}>
            <RotateCcw size={14} aria-hidden="true" />
            Reset
          </button>
        </div>
      </section>

      <section aria-label="Configured margin offers">
        {filtered.length === 0 ? (
          <div className="mo-empty">
            <h3>No margin offers match your filters</h3>
            <p>Try clearing the search or status filters, or create a new margin offer.</p>
            <button type="button" className="btn btn-light btn-sm" onClick={resetFilters}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className="mo-list">
            {filtered.map((offer) => (
              <article key={offer.id} className="mo-offer-card">
                <div className="mo-offer-main">
                  <div className="mo-offer-badges">
                    <span className={`mo-status is-${offer.status}`}>{offer.status}</span>
                    <span className="mo-chip">{offer.typeLabel}</span>
                    <span className="mo-code">{offer.code}</span>
                  </div>

                  <h3 className="mo-offer-title">{offer.name}</h3>
                  <p className="mo-offer-desc">{offer.description}</p>

                  <div className="mo-offer-meta">
                    <span>
                      <CalendarDays size={13} aria-hidden="true" />
                      Book: {offer.bookingWindow}
                    </span>
                    <span>
                      <CalendarDays size={13} aria-hidden="true" />
                      Stay: {offer.stayWindow}
                    </span>
                    <span>
                      <BedDouble size={13} aria-hidden="true" />
                      {offer.applicableRooms} · Min {offer.minNights} {offer.minNights === 1 ? 'night' : 'nights'}
                    </span>
                  </div>

                  <div className="mo-channel-row">
                    {offer.channels.map((ch) => (
                      <span key={ch} className="mo-channel-pill">{ch}</span>
                    ))}
                    <span className="mo-channel-pill">
                      {offer.stackable ? 'Stackable' : 'Non-stackable'}
                    </span>
                  </div>
                </div>

                <div className="mo-offer-metrics">
                  <div className="mo-metric-box">
                    <span>Extra Margin</span>
                    <strong className="is-accent">+{offer.extraMarginPct}%</strong>
                  </div>
                  <div className="mo-metric-box">
                    <span>Guest Discount</span>
                    <strong>{offer.discountPct > 0 ? `${offer.discountPct}% Off` : 'Rate Parity'}</strong>
                  </div>
                  <div className="mo-metric-box">
                    <span>Bookings</span>
                    <strong>{offer.bookings.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="mo-metric-box">
                    <span>Revenue</span>
                    <strong>{offer.incrementalRevenue > 0 ? inr(offer.incrementalRevenue) : '—'}</strong>
                  </div>
                </div>

                <div className="mo-offer-actions">
                  <button
                    type="button"
                    className="btn btn-light btn-sm"
                    onClick={() => setDetailOffer(offer)}
                  >
                    <Eye size={14} aria-hidden="true" />
                    Details
                  </button>
                  {offer.status !== 'expired' && (
                    <button
                      type="button"
                      className="btn btn-light btn-sm"
                      onClick={() => toggleStatus(offer.id)}
                    >
                      {offer.status === 'active' ? (
                        <>
                          <Pause size={14} aria-hidden="true" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play size={14} aria-hidden="true" />
                          Activate
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-light btn-sm"
                    onClick={() => removeOffer(offer.id)}
                    aria-label={`Remove ${offer.name}`}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {createOpen && (
        <PortalModal title="Create Margin Offer" onClose={() => setCreateOpen(false)}>
          <form className="mo-form" onSubmit={handleCreate}>
            <div className="mo-form-grid">
              <label className="mo-field">
                <span>Offer Name *</span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  placeholder="e.g. Weekend Visibility Booster"
                  onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
                />
              </label>

              <label className="mo-field">
                <span>Offer Code</span>
                <input
                  type="text"
                  maxLength={24}
                  value={form.code}
                  placeholder="e.g. WKND-BOOST"
                  onChange={(e) => setForm((c) => ({ ...c, code: e.target.value }))}
                />
              </label>
            </div>

            <div className="mo-form-grid">
              <label className="mo-field">
                <span>Offer Type</span>
                <select
                  value={form.type}
                  onChange={(e) => setForm((c) => ({ ...c, type: e.target.value }))}
                >
                  {MARGIN_OFFER_TYPES.filter((t) => t.value !== 'all').map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="mo-field">
                <span>Applicable Rooms</span>
                <input
                  type="text"
                  maxLength={80}
                  value={form.applicableRooms}
                  onChange={(e) => setForm((c) => ({ ...c, applicableRooms: e.target.value }))}
                />
              </label>
            </div>

            <div className="mo-form-grid">
              <label className="mo-field">
                <span>Extra OTA Margin (%)</span>
                <input
                  type="number"
                  min="0"
                  max="25"
                  step="0.5"
                  value={form.extraMarginPct}
                  onChange={(e) => setForm((c) => ({ ...c, extraMarginPct: e.target.value }))}
                />
              </label>

              <label className="mo-field">
                <span>Guest Discount (%)</span>
                <input
                  type="number"
                  min="0"
                  max="60"
                  step="1"
                  value={form.discountPct}
                  onChange={(e) => setForm((c) => ({ ...c, discountPct: e.target.value }))}
                />
              </label>
            </div>

            <div className="mo-form-grid">
              <label className="mo-field">
                <span>Booking Window</span>
                <input
                  type="text"
                  value={form.bookingWindow}
                  onChange={(e) => setForm((c) => ({ ...c, bookingWindow: e.target.value }))}
                />
              </label>

              <label className="mo-field">
                <span>Stay Window</span>
                <input
                  type="text"
                  value={form.stayWindow}
                  onChange={(e) => setForm((c) => ({ ...c, stayWindow: e.target.value }))}
                />
              </label>
            </div>

            <div className="mo-field">
              <span>Channels</span>
              <div className="mo-check-row">
                {CHANNEL_CHOICES.map((ch) => {
                  const active = form.channels.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      className={`mo-check-pill ${active ? 'is-on' : ''}`}
                      onClick={() => toggleChannel(ch)}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="mo-field">
              <span>Description</span>
              <textarea
                rows={3}
                maxLength={300}
                value={form.description}
                placeholder="Describe when this offer applies and its goal…"
                onChange={(e) => setForm((c) => ({ ...c, description: e.target.value }))}
              />
            </label>

            <div className="modal-actions">
              <button type="button" className="btn btn-light btn-sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-dark btn-sm">
                <Plus size={14} aria-hidden="true" />
                Save Offer
              </button>
            </div>
          </form>
        </PortalModal>
      )}

      {detailOffer && (
        <PortalModal title={detailOffer.name} onClose={() => setDetailOffer(null)}>
          <div className="mo-form">
            <div className="mo-offer-badges">
              <span className={`mo-status is-${detailOffer.status}`}>{detailOffer.status}</span>
              <span className="mo-chip">{detailOffer.typeLabel}</span>
              <span className="mo-code">{detailOffer.code}</span>
            </div>
            <p className="mo-offer-desc">{detailOffer.description}</p>
            <div className="mo-detail-grid">
              <div>
                <span>Extra Margin</span>
                <strong>+{detailOffer.extraMarginPct}%</strong>
              </div>
              <div>
                <span>Guest Discount</span>
                <strong>{detailOffer.discountPct > 0 ? `${detailOffer.discountPct}% Off` : 'None (Rate Parity)'}</strong>
              </div>
              <div>
                <span>Booking Window</span>
                <strong>{detailOffer.bookingWindow}</strong>
              </div>
              <div>
                <span>Stay Window</span>
                <strong>{detailOffer.stayWindow}</strong>
              </div>
              <div>
                <span>Applicable Rooms</span>
                <strong>{detailOffer.applicableRooms}</strong>
              </div>
              <div>
                <span>Visibility Impact</span>
                <strong>{detailOffer.visibilityBoost}</strong>
              </div>
              <div>
                <span>Bookings</span>
                <strong>{detailOffer.bookings.toLocaleString('en-IN')}</strong>
              </div>
              <div>
                <span>Incremental Revenue</span>
                <strong>{detailOffer.incrementalRevenue > 0 ? inr(detailOffer.incrementalRevenue) : '—'}</strong>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-dark btn-sm" onClick={() => setDetailOffer(null)}>
                Close
              </button>
            </div>
          </div>
        </PortalModal>
      )}
    </div>
  );
}
