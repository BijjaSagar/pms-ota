import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BedDouble, CreditCard, Download, Eye, RefreshCw, RotateCcw, Tag, Target } from 'lucide-react';
import { currentPropertyId, propertyAnalyticsSectionPath, routePropertyId } from './paths.js';
import { AnalyticsPanel } from './AnalyticsPanel.jsx';
import { AspPanel } from './AspPanel.jsx';
import { getPropertyAnalytics } from '../../lib/api/analytics.js';
import {
  ANALYTICS_FILTER_OPTIONS,
  ANALYTICS_SECTIONS,
  analyticsFilterLabels,
  buildLiveAnalyticsModels,
  createInitialAnalyticsFilters,
  formatAnalyticsValue,
  formatGrowth,
} from '../../lib/data/analytics.js';
import { downloadAnalyticsPdf } from '../../lib/utils/analyticsPdf.js';
import { downloadCsv } from '../../lib/utils/download.js';
import '../../styles/partner-properties.css';
import '../../styles/partner-analytics.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const KPI_ICONS = {
  'room-nights': BedDouble,
  revenue: CreditCard,
  asp: Tag,
  visits: Eye,
  conversion: Target,
};

const FILTER_FIELDS = [
  ['duration', 'Duration'],
  ['brand', 'Brand'],
  ['comparison', 'Comparison Period'],
  ['dateType', 'Date Type'],
];

const MIN_WEEK_OFFSET = -12;
const MAX_WEEK_OFFSET = 12;

export function PropertyAnalytics({ property }) {
  const { propertyId: routeParam } = useParams();
  const propertyId = routePropertyId(routeParam);
  const id = property?.id || currentPropertyId(propertyId);
  const [params] = useSearchParams();
  const [filters, setFilters] = useState(() => createInitialAnalyticsFilters());
  const [weekOffset, setWeekOffset] = useState(0);
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  // Only the newest load may update the screen (filter changes and Refresh can overlap).
  const loadRequestRef = useRef(0);

  const activeSection =
    ANALYTICS_SECTIONS.find((section) => section.id === params.get('section'))?.id ??
    ANALYTICS_SECTIONS[0].id;
  const propertyName =
    payload?.propertyName || property?.propertyName || property?.name || 'this property';

  const load = useCallback(
    async (signal) => {
      if (!id) return;
      const requestId = ++loadRequestRef.current;
      const stale = () => signal?.aborted || requestId !== loadRequestRef.current;
      setLoading(true);
      setLoadError('');
      try {
        const data = await getPropertyAnalytics(
          id,
          {
            duration: filters.duration,
            brand: filters.brand,
            comparison: filters.comparison,
            dateType: filters.dateType,
            weekOffset,
          },
          signal ? { signal } : undefined,
        );
        if (stale()) return;
        setPayload(data);
      } catch (problem) {
        if (stale() || problem?.name === 'AbortError') return;
        setLoadError(toUserMessage(problem, { fallback: 'Unable to load analytics right now.' }));
      } finally {
        if (!stale()) setLoading(false);
      }
    },
    [id, filters.duration, filters.brand, filters.comparison, filters.dateType, weekOffset],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const models = useMemo(
    () => buildLiveAnalyticsModels(payload, filters),
    [payload, filters],
  );
  const model = models[activeSection];
  const filterLabels = analyticsFilterLabels(filters);
  const kpis = ANALYTICS_SECTIONS.map((sec) => {
    const m = models[sec.id];
    return {
      id: sec.id,
      section: sec.id,
      label: m.card.label || sec.label,
      display: payload ? m.displayValue : '–',
      competitorDisplay: payload ? m.displayCompetitorAverage : '–',
      growth: m.growth,
      competitorShare: m.competitorShare,
    };
  });
  const peerCount = payload?.competitorMeta?.count ?? 0;

  const setFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const resetFilters = () => {
    setFilters(() => createInitialAnalyticsFilters());
    setWeekOffset(0);
  };

  const downloadSectionCsv = () => {
    if (!payload) return;
    setCsvBusy(true);
    try {
      if (activeSection === 'asp') {
        downloadCsv(
          'analytics-asp-data.csv',
          ['Day', 'Date', 'Your Rate', 'Competitor Median', 'Competitor Prices', 'Rank'],
          model.aspDays.map((day) => [
            day.day,
            day.date,
            formatAnalyticsValue('asp', day.property),
            formatAnalyticsValue('asp', day.competitorMedian),
            day.competitors
              .map((competitor) => `${competitor.name}: ${formatAnalyticsValue('asp', competitor.price)}`)
              .join(' | ') || 'No competitors tracked',
            `#${day.rank}`,
          ]),
          { moduleName: 'PARTNER_HUB', fileKind: 'analytics ASP data' },
        );
      } else {
        const rows = [
          ...model.weekly.map((row) => [
            'Trend',
            row.axisLabel,
            formatAnalyticsValue(model.section.id, row.property),
            formatAnalyticsValue(model.section.id, row.competitor),
          ]),
          ...model.breakdowns.flatMap((group) =>
            group.rows.map((row) => [
              group.label,
              row.label,
              formatAnalyticsValue(model.section.id, row.value),
              formatAnalyticsValue(model.section.id, row.competitor),
            ]),
          ),
        ];
        downloadCsv(
          `analytics-${activeSection}-data.csv`,
          ['Analysis', 'Category', 'Our Property', 'Competitor Avg'],
          rows,
          { moduleName: 'PARTNER_HUB', fileKind: `analytics ${activeSection} data` },
        );
      }
    } finally {
      setCsvBusy(false);
    }
  };

  const convertToPdf = async () => {
    if (!payload) return;
    setPdfBusy(true);
    setPdfError('');
    try {
      await downloadAnalyticsPdf({
        propertyName,
        filters: filterLabels,
        activeSectionId: activeSection,
        models,
      });
    } catch {
      setPdfError('We could not create the PDF. Please try again.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="an-page">
      <header className="an-head">
        <div>
          <span className="an-eyebrow">Business intelligence</span>
          <h2 className="an-title">Analytics</h2>
          <p className="an-sub">
            Live comparison of <strong>Our Property</strong> against{' '}
            <strong>
              Competitor Avg{peerCount > 0 ? ` (${peerCount} ${peerCount === 1 ? 'peer' : 'peers'})` : ''}
            </strong>{' '}
            computed dynamically from database activity.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-light btn-sm"
            disabled={loading}
            onClick={() => load()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-dark btn-sm"
            disabled={pdfBusy || !payload}
            aria-busy={pdfBusy}
            onClick={convertToPdf}
          >
            <Download size={14} aria-hidden="true" />
            {pdfBusy ? 'Preparing…' : 'Convert to PDF'}
          </button>
        </div>
      </header>

      <section className="an-filter-card" aria-label="Analytics filters">
        <div className="an-filter-grid">
          {FILTER_FIELDS.map(([key, label]) => (
            <label className="an-field" key={key}>
              <span>{label}</span>
              <select value={filters[key]} onChange={(event) => setFilter(key, event.target.value)}>
                {ANALYTICS_FILTER_OPTIONS[key].map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button type="button" className="btn btn-light btn-sm" onClick={resetFilters}>
          <RotateCcw size={14} aria-hidden="true" />
          Reset filters
        </button>
      </section>

      {pdfError && (
        <div className="pi-notice is-error" role="alert">
          <span>{pdfError}</span>
        </div>
      )}

      {loadError && (
        <div className="pi-notice is-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-light btn-sm" onClick={() => load()}>
            Try again
          </button>
        </div>
      )}

      <section className="an-kpi-grid" aria-label="Performance KPIs">
        {kpis.map((card) => {
          const Icon = KPI_ICONS[card.id];
          return (
            <Link
              key={card.id}
              to={propertyAnalyticsSectionPath(id, card.section)}
              className={`an-kpi ${card.section === activeSection ? 'is-active' : ''}`}
              aria-current={card.section === activeSection ? 'page' : undefined}
            >
              <span className="an-kpi-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="an-kpi-label">{card.label}</span>
              <strong>{card.display}</strong>
              <span className="an-kpi-foot" style={{ marginTop: 2 }}>
                <span>Comp. avg: <strong>{card.competitorDisplay}</strong></span>
              </span>
              <span className="an-kpi-foot">
                <span className="an-growth">{payload ? formatGrowth(card.growth) : '–'}</span>
                <span>{!payload ? 'Loading…' : card.competitorShare === null ? 'Insufficient data' : `${card.competitorShare}% share`}</span>
              </span>
            </Link>
          );
        })}
      </section>

      <nav className="an-tabs" role="tablist" aria-label="Analytics sections">
        {ANALYTICS_SECTIONS.map((section) => (
          <Link
            key={section.id}
            role="tab"
            aria-selected={section.id === activeSection}
            to={propertyAnalyticsSectionPath(id, section.id)}
            className={`an-tab ${section.id === activeSection ? 'is-current' : ''}`}
          >
            {section.label}
          </Link>
        ))}
      </nav>

      {!payload && loading ? (
        <div className="an-chart-card" role="status" style={{ textAlign: 'center', padding: 32 }}>
          Loading live analytics…
        </div>
      ) : activeSection === 'asp' ? (
        <AspPanel
          model={model}
          weekOffset={weekOffset}
          minWeekOffset={MIN_WEEK_OFFSET}
          maxWeekOffset={MAX_WEEK_OFFSET}
          csvBusy={csvBusy}
          onWeekChange={setWeekOffset}
          onDownload={downloadSectionCsv}
        />
      ) : (
        <AnalyticsPanel model={model} csvBusy={csvBusy} onDownload={downloadSectionCsv} />
      )}
    </div>
  );
}
