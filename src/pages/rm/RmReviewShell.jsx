// Frame for the review screens shared with the Super Admin Portal (Partner approvals, Change requests):
// the RM console shell with search, refresh and the screen's messages, and the RM approvals API in context,
// so the shared screens talk to /api/v1/rm/* (own hotels only) instead of the Super Admin routes.
import { RefreshCw, Search, X } from 'lucide-react';
import { rmApprovalsApi } from '../../lib/api/rmConsole.js';
import { ApprovalsApiProvider } from '../../lib/context/ApprovalsApiContext.jsx';
import RmShell from './RmShell.jsx';
import '../super-admin/superAdmin.css';

export function RmReviewFrame({ title, eyebrow, intro, shell, children }) {
  return (
    <RmShell title={title}>
      <div className="rm-review">
        {!shell.selectedId && (
          <header className="rm-page-head">
            <div>
              <span className="rm-eyebrow">{eyebrow}</span>
              <h2>{title}</h2>
              <p>{intro}</p>
            </div>
          </header>
        )}
        <div className="rm-toolbar">
          <label className="rm-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={shell.search}
              maxLength={100}
              onChange={(e) => shell.onSearch(e.target.value)}
              placeholder={shell.searchPlaceholder}
              aria-label={shell.searchPlaceholder}
            />
          </label>
          <button type="button" className="rm-btn" onClick={shell.onRefresh}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
        </div>
        {shell.toast && (
          <div className={`rm-banner ${shell.toast.tone === 'error' ? 'is-bad' : 'is-ok'}`} role={shell.toast.tone === 'error' ? 'alert' : 'status'}>
            <span>{shell.toast.text}</span>
            <button type="button" className="rm-banner-close" onClick={() => shell.onToast('')} aria-label="Dismiss"><X size={14} /></button>
          </div>
        )}
        <div className="sa-embed">{children}</div>
      </div>
    </RmShell>
  );
}

/** Puts the RM approvals API in context for the shared review screens below it. */
export function RmApprovalsApi({ children }) {
  return <ApprovalsApiProvider value={rmApprovalsApi}>{children}</ApprovalsApiProvider>;
}
