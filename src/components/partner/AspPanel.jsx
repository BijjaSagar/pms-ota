import { ChevronLeft, ChevronRight, Download, TrendingUp } from 'lucide-react';
import { INSUFFICIENT_DATA, formatAnalyticsValue } from '../../lib/data/analytics.js';

function AspSummary({ model }) {
  const days = model.aspDays ?? [];
  if (days.length === 0) return null;
  const bestDay = days.reduce((best, day) => (day.property > best.property ? day : best), days[0]);
  const bestRank = Math.min(...days.map((day) => day.rank));
  const maxCompetitors = Math.max(...days.map((day) => day.competitors?.length ?? 0), 0);
  const avgMedian = Math.round(
    days.reduce((sum, day) => sum + (day.competitorMedian || 0), 0) / days.length,
  );
  return (
    <div className="an-asp-summary">
      <div>
        <span>Your average rate</span>
        <strong>{formatAnalyticsValue('asp', model.value)}</strong>
      </div>
      <div>
        <span>Competitor median</span>
        <strong>{model.insufficientCompetitorData ? INSUFFICIENT_DATA : avgMedian > 0 ? formatAnalyticsValue('asp', avgMedian) : '–'}</strong>
      </div>
      <div>
        <span>Best rate day</span>
        <strong>
          {bestDay.day} · {formatAnalyticsValue('asp', bestDay.property)}
        </strong>
      </div>
      <div>
        <span>Best ranking</span>
        <strong>{maxCompetitors > 0 ? `#${bestRank} of ${maxCompetitors + 1}` : 'No peers yet'}</strong>
      </div>
    </div>
  );
}

export function AspPanel({
  model,
  weekOffset,
  minWeekOffset,
  maxWeekOffset,
  csvBusy,
  onWeekChange,
  onDownload,
}) {
  const days = model.aspDays ?? [];
  return (
    <div className="an-section-body">
      <header className="an-section-head">
        <div>
          <span className="an-eyebrow">Performance overview</span>
          <h3>{model.section.title}</h3>
          <p>{model.section.description}</p>
        </div>
        <button type="button" className="btn btn-dark btn-sm" disabled={csvBusy} onClick={onDownload}>
          <Download size={14} aria-hidden="true" />
          {csvBusy ? 'Preparing…' : 'Download ASP Data'}
        </button>
      </header>

      <section className="an-asp-card">
        <div className="an-card-head">
          <div>
            <h3>Day-wise competitor rates</h3>
            <p>{model.aspWeek.label} · property rates against the competitor median.</p>
          </div>
          <div className="an-week-nav" aria-label="ASP week navigation">
            <button
              type="button"
              className="btn btn-light btn-sm"
              disabled={weekOffset <= minWeekOffset}
              onClick={() => onWeekChange(weekOffset - 1)}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              Previous 7 days
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              disabled={weekOffset >= maxWeekOffset}
              onClick={() => onWeekChange(weekOffset + 1)}
            >
              Next 7 days
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>

        <AspSummary model={model} />

        <div className="an-table-scroll">
          <table className="an-asp-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Date</th>
                <th scope="col">Your rate</th>
                <th scope="col">Competitor median</th>
                <th scope="col">Competitor prices</th>
                <th scope="col">Rank</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => {
                const ratio =
                  day.property > 0 && day.competitorMedian > 0
                    ? Math.min(100, (day.competitorMedian / day.property) * 100)
                    : 0;
                return (
                  <tr key={day.date}>
                    <th scope="row" data-label="Day">
                      {day.day}
                    </th>
                    <td data-label="Date">{day.date}</td>
                    <td data-label="Your rate">
                      <strong>{formatAnalyticsValue('asp', day.property)}</strong>
                    </td>
                    <td data-label="Competitor median">
                      <span className="an-compare-line">
                        <i style={{ width: `${ratio}%` }} />
                      </span>
                      {day.competitorMedian === null
                        ? INSUFFICIENT_DATA
                        : day.competitorMedian > 0
                          ? formatAnalyticsValue('asp', day.competitorMedian)
                          : '–'}
                    </td>
                    <td data-label="Competitor prices">
                      <div className="an-competitor-prices">
                        {day.competitors.length === 0 ? (
                          <span style={{ color: 'var(--muted)' }}>No competitors tracked</span>
                        ) : (
                          day.competitors.map((competitor) => (
                            <span key={competitor.name}>
                              {competitor.name}
                              <strong>{formatAnalyticsValue('asp', competitor.price)}</strong>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td data-label="Rank">
                      <span className="an-rank">#{day.rank}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="an-asp-note">
          <TrendingUp size={14} aria-hidden="true" />
          Ranking is based on daily room rates across your property and your tracked competitor hotels or same-city live peers.
        </p>
      </section>
    </div>
  );
}
