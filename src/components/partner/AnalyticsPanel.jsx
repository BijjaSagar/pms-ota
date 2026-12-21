import { Download } from 'lucide-react';
import { formatAnalyticsValue, isMissingFigure } from '../../lib/data/analytics.js';

const compactValue = (sectionId, value) => {
  if (isMissingFigure(value)) return 'N/A';
  const num = Number(value) || 0;
  if (sectionId === 'revenue') {
    return num >= 1000 ? `INR ${(num / 1000).toFixed(1)}k` : `INR ${Math.round(num)}`;
  }
  if (sectionId === 'asp') return `INR ${Math.round(num)}`;
  if (sectionId === 'conversion') return `${num.toFixed(1)}%`;
  return Math.round(num).toLocaleString('en-IN');
};

function WeeklyChart({ model }) {
  const rows = model.weekly ?? [];
  const max = Math.max(...rows.map((row) => Math.max(row.property, row.competitor)), 1);
  const peerCount = model.competitorMeta?.count ?? 0;
  const compLabel =
    peerCount > 0
      ? `Competitor Avg (${peerCount} ${peerCount === 1 ? 'peer' : 'peers'})`
      : 'Competitor Avg';
  return (
    <section className="an-chart-card">
      <div className="an-card-head">
        <div>
          <h3>Our Property vs Competitor Avg</h3>
          <p>Live {model.section.label.toLowerCase()} trend compared against the peer average.</p>
          {model.insufficientCompetitorData ? (
            <p className="an-insufficient" role="note">
              Insufficient data: competitor figures are shown once at least {model.competitorMeta?.minCohort ?? 5} comparable properties are available.
            </p>
          ) : null}
        </div>
        <div className="an-legend" aria-label="Chart legend">
          <span>
            <i className="an-legend-swatch is-property" />
            Our Property
          </span>
          <span>
            <i className="an-legend-swatch is-competitor" />
            {compLabel}
          </span>
        </div>
      </div>
      <div className="an-chart-scroll" role="img" aria-label={`Trend comparison for ${model.section.label}`}>
        <div className="an-chart">
          {rows.map((row) => (
            <div className="an-chart-col" key={`${row.label}-${row.date}`}>
              <div className="an-chart-bars">
                <div className="an-bar is-property" style={{ height: `${(row.property / max) * 100}%` }}>
                  <span>{compactValue(model.section.id, row.property)}</span>
                </div>
                <div className="an-bar is-competitor" style={{ height: `${(row.competitor / max) * 100}%` }}>
                  <span>{compactValue(model.section.id, row.competitor)}</span>
                </div>
              </div>
              <span className="an-chart-label">{row.axisLabel}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BreakdownCard({ group, sectionId }) {
  const rows = group.rows ?? [];
  const max = Math.max(...rows.map((row) => Math.max(row.value, row.competitor)), 1);
  return (
    <article className="an-breakdown-card">
      <h4>{group.label}</h4>
      <div className="an-table-scroll">
        {rows.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
            No recorded activity for this breakdown in the selected period.
          </p>
        ) : (
          <table className="an-breakdown-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Our Property</th>
                <th scope="col">Competitor Avg</th>
                <th scope="col">Share</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" data-label="Category">
                    {row.label}
                  </th>
                  <td data-label="Our Property">
                    <span className="an-compare-line">
                      <i style={{ width: `${(row.value / max) * 100}%` }} />
                    </span>
                    <strong>{formatAnalyticsValue(sectionId, row.value)}</strong>
                  </td>
                  <td data-label="Competitor Avg">
                    <span className="an-compare-line is-competitor">
                      <i style={{ width: `${(row.competitor / max) * 100}%` }} />
                    </span>
                    <span>{formatAnalyticsValue(sectionId, row.competitor)}</span>
                  </td>
                  <td data-label="Share">{row.share}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </article>
  );
}

export function AnalyticsPanel({ model, csvBusy, onDownload }) {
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
          {csvBusy ? 'Preparing…' : `Download ${model.section.label} Data`}
        </button>
      </header>

      <WeeklyChart model={model} />

      <section className="an-breakdown-section" aria-label={`${model.section.label} detailed analysis`}>
        <div className="an-card-head">
          <div>
            <h3>Detailed analysis</h3>
            <p>Category-wise performance computed from your live property activity.</p>
          </div>
        </div>
        <div className="an-breakdown-grid">
          {model.breakdowns.map((group) => (
            <BreakdownCard group={group} sectionId={model.section.id} key={group.id} />
          ))}
        </div>
      </section>
    </div>
  );
}
