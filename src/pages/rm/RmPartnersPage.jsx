// RM02 My partners (/rm/partners): the partners assigned to the manager, never those of another manager.
// Search (company, owner, city) and filters (status, city from the own portfolio). Looks only.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { day, listMyPartners } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import { Empty, ErrorState, Loading, PageHead, Pill, useRmData } from './rmUi.jsx';

export default function RmPartnersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const city = params.get('city') ?? '';
  const [text, setText] = useState(q);

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() === q) return;
      const next = new URLSearchParams(params);
      if (text.trim()) next.set('q', text.trim()); else next.delete('q');
      setParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [text, q, params, setParams]);

  const { data, error, loading, reload } = useRmData(
    (signal) => listMyPartners({ q, status, city }, { signal }),
    [q, status, city],
  );

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const filtered = Boolean(q || status || city);

  return (
    <RmShell title="My partners">
      <PageHead eyebrow="RM02 · My partners" title="My partners">
        Only the partners your Super Admin assigned to you.
      </PageHead>

      <section className="rm-toolbar" aria-label="Search and filters">
        <label className="rm-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={text}
            maxLength={100}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search company, owner or city"
            aria-label="Search company, owner or city"
          />
        </label>
        <select value={status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {(data?.filters.statuses ?? []).map((s) => <option key={s} value={s}>{s === 'ACTIVE' ? 'Active' : 'Suspended'}</option>)}
        </select>
        <select value={city} onChange={(e) => setFilter('city', e.target.value)} aria-label="City">
          <option value="">All cities</option>
          {(data?.filters.cities ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {filtered && (
          <button type="button" className="rm-btn is-ghost is-small" onClick={() => { setText(''); setParams({}, { replace: true }); }}>
            Clear
          </button>
        )}
      </section>

      {!data && loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <section className="rm-card is-flush">
          <div className="rm-card-head">
            <h3>{filtered ? `${data.items.length} of ${data.total} partners` : `${data.total} partner${data.total === 1 ? '' : 's'}`}</h3>
          </div>
          {data.items.length === 0 ? (
            <Empty title={filtered ? 'No partner matches' : 'No partners assigned yet'}>
              {filtered ? 'Try another search or clear the filters.' : 'When your Super Admin assigns partners to you, they appear here.'}
            </Empty>
          ) : (
            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead>
                  <tr>
                    <th>Partner</th><th>Owner</th><th>Status</th><th className="num">Properties</th>
                    <th className="num">Open tasks</th><th className="num">Open tickets</th><th>Assigned since</th><th aria-label="Open" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.id}>
                      <td data-label="Partner"><strong>{p.company}</strong><small>{p.cities.join(', ') || 'No city yet'}</small></td>
                      <td data-label="Owner">{p.owner}<small>{p.email}</small></td>
                      <td data-label="Status"><Pill status={p.status}>{p.status === 'ACTIVE' ? 'Active' : 'Suspended'}</Pill></td>
                      <td data-label="Properties" className="num">{p.properties}<small>{p.liveProperties} live</small></td>
                      <td data-label="Open tasks" className="num">{p.openTasks}</td>
                      <td data-label="Open tickets" className="num">{p.openTickets}</td>
                      <td data-label="Assigned since">{day(p.assignedSince)}</td>
                      <td className="rm-row-action"><Link className="rm-btn is-small" to={`/rm/partners/${p.id}`}>Open</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </RmShell>
  );
}
