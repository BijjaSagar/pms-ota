// Users / Partners / Admins tab strip shared by the monitoring views. Each actor group
// gets its own tab: travellers, partners and back-office admins are never mixed in one list.
import { useEffect, useState } from 'react';
import { Building2, ShieldCheck, UserRound } from 'lucide-react';
import { formatNumber, normalizePagedResponse } from './monitoringUtils.jsx';

export const ACTOR_TABS = [
  { id: 'USER', label: 'Users', hint: 'Travellers', Icon: UserRound },
  { id: 'PARTNER', label: 'Partners', hint: 'Property partners', Icon: Building2 },
  { id: 'ADMIN', label: 'Admins', hint: 'Back-office team', Icon: ShieldCheck },
];

export const DEFAULT_ACTOR_TAB = 'USER';

/** Signed-in vs guest split inside the Users tab (`visitor` query param; ALL is never sent). */
export const VISITOR_OPTIONS = [
  { id: 'ALL', label: 'All' },
  { id: 'SIGNED_IN', label: 'Signed in' },
  { id: 'GUEST', label: 'Guests' },
];

/** Small segmented control "All · Signed in · Guests". Render it for the Users tab only. */
export function VisitorFilter({ value = 'ALL', onChange, idPrefix = 'activity' }) {
  return (
    <div className="adm-visitor-filter" role="radiogroup" aria-label="Signed-in travellers or guest visitors">
      <span className="adm-visitor-filter-label" id={`${idPrefix}-visitor-label`}>
        Show
      </span>
      <div className="adm-visitor-seg" aria-labelledby={`${idPrefix}-visitor-label`}>
        {VISITOR_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`adm-visitor-seg-btn ${active ? 'is-active' : ''}`}
              onClick={() => {
                if (!active) onChange?.(opt.id);
              }}
              data-track-action="ADMIN_VISITOR_FILTER"
              data-track-module="ADMIN_MONITORING"
              data-track-label={`Visitor filter ${opt.label}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Tab strip. `idPrefix` builds the tab ids (`${idPrefix}-tab-USER`) and the panel id
 * (`${idPrefix}-tab-panel`) the tabs control; give the panel that id + role="tabpanel".
 */
export function ActorTabs({
  value,
  onChange,
  counts = {},
  idPrefix = 'activity',
  ariaLabel = 'Whose activity to show',
  trackAction = 'ADMIN_ACTIVITY_TAB',
  trackLabel = 'Activity tab',
}) {
  return (
    <div className="adm-card adm-actor-tabs" role="tablist" aria-label={ariaLabel}>
      {ACTOR_TABS.map(({ id, label, hint, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-tab-panel`}
            className={`adm-actor-tab ${active ? 'is-active' : ''}`}
            onClick={() => {
              if (!active) onChange?.(id);
            }}
            data-track-action={trackAction}
            data-track-module="ADMIN_MONITORING"
            data-track-label={`${trackLabel} ${label}`}
          >
            <Icon size={16} aria-hidden="true" />
            <span className="adm-actor-tab-text">
              <strong>{label}</strong>
              <small>{hint}</small>
            </span>
            <span className="adm-actor-tab-count">
              {counts[id] == null ? '–' : formatNumber(counts[id])}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Row count per tab for the applied filters: one `limit: 1` request per tab.
 * `fetcher(params, { signal })` is the view's list API; `pickPayload` picks the paged
 * part of the response when it is nested (e.g. page visits).
 */
export function useActorTabCounts(fetcher, applied, pickPayload, refreshKey = 0) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      ACTOR_TABS.map((tab) =>
        fetcher(
          // The signed-in / guest split belongs to the Users tab only.
          { ...applied, actorType: tab.id, visitor: tab.id === 'USER' ? applied.visitor : undefined, page: 1, limit: 1 },
          { signal: controller.signal },
        )
          .then((res) => [tab.id, normalizePagedResponse(pickPayload ? pickPayload(res) : res, 1, 1).total])
          .catch(() => [tab.id, null]),
      ),
    ).then((entries) => {
      if (!controller.signal.aborted) setCounts(Object.fromEntries(entries));
    });
    return () => controller.abort();
    // fetcher / pickPayload are module-level functions in every caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, refreshKey]);
  return counts;
}
