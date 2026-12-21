// Analytics section metadata, filter options, and formatting helpers.
// All performance metrics, trends, breakdowns, and ASP competitor rates are loaded live
// from GET /api/v1/partner/properties/:id/analytics.

export const ANALYTICS_SECTIONS = [
  {
    id: 'room-nights',
    label: 'Room Nights',
    title: 'Performance Overview - Room Nights',
    description: 'Room nights booked during the selected period, compared with the benchmark period.',
    metric: 'roomNights',
    unit: 'nights',
  },
  {
    id: 'revenue',
    label: 'Revenue',
    title: 'Performance Overview - Revenue',
    description: 'Revenue generated during the selected period, compared with the benchmark period.',
    metric: 'revenue',
    unit: 'INR',
  },
  {
    id: 'asp',
    label: 'ASP',
    title: 'Performance Overview - Average Selling Price',
    description: 'Average selling price of rooms with a day-wise competitor price comparison.',
    metric: 'asp',
    unit: 'INR',
  },
  {
    id: 'visits',
    label: 'Property Visits',
    title: 'Performance Overview - Property Visits',
    description: 'Live listing views received from guests on the booking platform.',
    metric: 'visits',
    unit: 'visits',
  },
  {
    id: 'conversion',
    label: 'Conversion',
    title: 'Performance Overview - Conversion',
    description: 'How effectively property visits turn into bookings.',
    metric: 'conversion',
    unit: '%',
  },
];

export const ANALYTICS_FILTER_OPTIONS = {
  duration: [
    { value: '30', label: 'Last 30 days' },
    { value: '60', label: 'Last 60 days' },
    { value: '90', label: 'Last 90 days' },
  ],
  brand: [
    { value: 'all', label: 'All brands' },
    { value: 'triponx', label: 'TriponX' },
    { value: 'mmt', label: 'MakeMyTrip' },
    { value: 'goibibo', label: 'Goibibo' },
  ],
  comparison: [
    { value: 'previous', label: 'Previous period' },
    { value: 'last-year', label: 'Last year' },
    { value: 'market', label: 'Market average' },
  ],
  dateType: [
    { value: 'week', label: 'Week' },
    { value: 'weekday', label: 'Weekday' },
    { value: 'date', label: 'Date' },
  ],
};

export const createInitialAnalyticsFilters = () => ({
  duration: '30',
  brand: 'all',
  comparison: 'previous',
  dateType: 'week',
});

export const INITIAL_ANALYTICS_FILTERS = createInitialAnalyticsFilters();

const filterLabel = (entries, value) =>
  entries.find((entry) => entry.value === value)?.label ?? value;

export const analyticsFilterLabels = (filters) => ({
  Duration: filterLabel(ANALYTICS_FILTER_OPTIONS.duration, filters.duration),
  Brand: filterLabel(ANALYTICS_FILTER_OPTIONS.brand, filters.brand),
  'Comparison Period': filterLabel(ANALYTICS_FILTER_OPTIONS.comparison, filters.comparison),
  'Date Type': filterLabel(ANALYTICS_FILTER_OPTIONS.dateType, filters.dateType),
});

// Competitor figures are null when the peer cohort is too small to share (competitorMeta.sufficientData = false).
export const INSUFFICIENT_DATA = 'Insufficient data';
export const isMissingFigure = (value) => value === null || (typeof value === 'number' && Number.isNaN(value));
const figureOrNull = (value) => (value === null || value === undefined ? null : Number(value) || 0);

export const formatAnalyticsValue = (sectionId, value) => {
  if (isMissingFigure(value)) return INSUFFICIENT_DATA;
  const num = Number(value) || 0;
  if (sectionId === 'revenue') {
    if (num >= 100000) return `INR ${(num / 100000).toFixed(2)} Lakhs`;
    return `INR ${Math.round(num).toLocaleString('en-IN')}`;
  }
  if (sectionId === 'asp') return `INR ${Math.round(num).toLocaleString('en-IN')}`;
  if (sectionId === 'conversion') return `${num.toFixed(1)}%`;
  return Math.round(num).toLocaleString('en-IN');
};

export const formatGrowth = (growth) => {
  const num = Number(growth) || 0;
  return `${num >= 0 ? '+' : ''}${num}%`;
};

/**
 * Normalizes the live API response from GET /partner/properties/:id/analytics
 * into the per-section model map expected by AnalyticsPanel, AspPanel, and analyticsPdf.
 */
export function buildLiveAnalyticsModels(payload, filters) {
  const comparisonLabel = filterLabel(
    ANALYTICS_FILTER_OPTIONS.comparison,
    filters.comparison,
  );
  const kpiMap = new Map((payload?.kpis ?? []).map((k) => [k.id, k]));
  const aspWeek = payload?.aspWeek ?? { id: 'current', label: 'Current 7 days', from: '', to: '' };
  const aspDays = Array.isArray(payload?.aspDays) ? payload.aspDays : [];
  const competitorMeta = payload?.competitorMeta ?? { count: 0, scope: 'none', names: [] };
  const sd = competitorMeta.sufficientData;
  const isSectionInsufficient = (sectionId) => {
    if (sd === false) return true;
    if (sd && typeof sd === 'object') {
      if (sectionId === 'visits') return sd.visits === false;
      if (sectionId === 'conversion') return sd.bookings === false || sd.visits === false;
      return sd.bookings === false;
    }
    return false;
  };
  // Keep null competitor figures as null (never 0) so every view can say "Insufficient data".
  const cleanRows = (rows, insufficient) => (Array.isArray(rows) ? rows.map((row) => (
    row && 'competitor' in row ? { ...row, competitor: insufficient ? null : figureOrNull(row.competitor) } : row
  )) : []);
  const cleanDays = (days, insufficient) => (Array.isArray(days) ? days.map((day) => ({
    ...day,
    competitorMedian: insufficient ? null : figureOrNull(day.competitorMedian),
    competitors: Array.isArray(day.competitors) ? day.competitors : [],
  })) : []);

  return Object.fromEntries(
    ANALYTICS_SECTIONS.map((meta) => {
      const insufficient = isSectionInsufficient(meta.id);
      const apiSection = payload?.sections?.[meta.id];
      const kpi = apiSection?.kpi ?? kpiMap.get(meta.id) ?? {
        id: meta.id,
        section: meta.id,
        label: meta.label,
        value: 0,
        competitorAverage: null,
        growth: 0,
        competitorShare: null,
        previousValue: 0,
      };
      const value = Number(kpi.value) || 0;
      const competitorAverage = insufficient ? null : figureOrNull(kpi.competitorAverage);
      return [
        meta.id,
        {
          section: meta,
          card: kpi,
          value,
          displayValue: formatAnalyticsValue(meta.id, value),
          competitorAverage,
          displayCompetitorAverage: formatAnalyticsValue(meta.id, competitorAverage),
          competitorMeta,
          growth: Number(kpi.growth) || 0,
          competitorShare: insufficient ? null : figureOrNull(kpi.competitorShare),
          insufficientCompetitorData: insufficient,
          comparisonLabel,
          weekly: cleanRows(apiSection?.weekly, insufficient),
          breakdowns: Array.isArray(apiSection?.breakdowns)
            ? apiSection.breakdowns.map((group) => ({ ...group, rows: cleanRows(group?.rows, insufficient) }))
            : [],
          aspWeek: apiSection?.aspWeek ?? aspWeek,
          aspDays: cleanDays(Array.isArray(apiSection?.aspDays) ? apiSection.aspDays : aspDays, insufficient),
        },
      ];
    }),
  );
}
