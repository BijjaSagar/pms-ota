// Numbered result pages for the hotels list. The page lives in the URL (page=), so back / forward work.
// Shows 1 … 4 5 6 … 20 around the current page; on phones only Prev, "Page x of y", Next.
import { ChevronLeft, ChevronRight } from 'lucide-react';

function pagesAround(page, total) {
  const set = new Set([1, total, page - 1, page, page + 1]);
  const list = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push(`gap-${n}`);
    out.push(n);
  });
  return out;
}

export function Pagination({ page, totalPages, onPage, busy = false, className = '' }) {
  if (!totalPages || totalPages <= 1) return null;
  const go = (n) => () => { if (n !== page && n >= 1 && n <= totalPages) onPage(n); };
  return (
    <nav className={`pager ${className}`} aria-label="Result pages" aria-busy={busy}>
      <button type="button" className="pager-btn pager-step" onClick={go(page - 1)} disabled={page <= 1}
        data-track-action="RESULTS_PAGE" data-track-module="HOTELS" data-track-label="Previous page">
        <ChevronLeft size={16} aria-hidden="true" /><span>Previous</span>
      </button>
      <ol className="pager-list">
        {pagesAround(page, totalPages).map((n) => (typeof n === 'string'
          ? <li key={n} className="pager-gap" aria-hidden="true">…</li>
          : (
            <li key={n}>
              <button type="button" className={`pager-btn ${n === page ? 'is-current' : ''}`} onClick={go(n)}
                aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`}
                data-track-action="RESULTS_PAGE" data-track-module="HOTELS" data-track-label={`Page ${n}`}>{n}</button>
            </li>
          )))}
      </ol>
      <span className="pager-compact" aria-hidden="true">Page {page} of {totalPages}</span>
      <button type="button" className="pager-btn pager-step" onClick={go(page + 1)} disabled={page >= totalPages}
        data-track-action="RESULTS_PAGE" data-track-module="HOTELS" data-track-label="Next page">
        <span>Next</span><ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}
