// Super Admin Monitoring Dashboard Container (/admin/monitoring/*).
// Supports both path-based routing (/admin/monitoring/:view) and ?view= query params.
import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ADMIN_MONITORING_VIEWS, AdminShell } from '../../components/admin/AdminShell.jsx';
import { OverviewView } from '../../components/admin/monitoring/OverviewView.jsx';
import { ActivityLogsView } from '../../components/admin/monitoring/ActivityLogsView.jsx';
import { TimelineView } from '../../components/admin/monitoring/TimelineView.jsx';
import { LoginHistoryView } from '../../components/admin/monitoring/LoginHistoryView.jsx';
import { SessionMonitoringView } from '../../components/admin/monitoring/SessionMonitoringView.jsx';
import { PageVisitAnalyticsView } from '../../components/admin/monitoring/PageVisitAnalyticsView.jsx';
import { SecurityAuditLogsView } from '../../components/admin/monitoring/SecurityAuditLogsView.jsx';
import { IpDeviceMonitoringView } from '../../components/admin/monitoring/IpDeviceMonitoringView.jsx';
import { LiveMonitorView } from '../../components/admin/monitoring/LiveMonitorView.jsx';
import { SuspiciousAlertsView } from '../../components/admin/monitoring/SuspiciousAlertsView.jsx';

const VALID_VIEW_IDS = new Set(ADMIN_MONITORING_VIEWS.map((v) => v.id));

function resolveViewId(pathname, paramView, queryView) {
  if (paramView && VALID_VIEW_IDS.has(paramView)) return paramView;
  const sub = String(pathname || '')
    .replace(/^\/admin\/monitoring\/?/, '')
    .split('/')[0];
  if (sub && VALID_VIEW_IDS.has(sub)) return sub;
  if (queryView && VALID_VIEW_IDS.has(queryView)) return queryView;
  return 'overview';
}

export default function AdminMonitoringPage() {
  const { view: paramView } = useParams();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [openAlertCount, setOpenAlertCount] = useState(0);

  const activeView = useMemo(
    () => resolveViewId(pathname, paramView, searchParams.get('view')),
    [pathname, paramView, searchParams],
  );

  const selectView = useCallback(
    (viewId, extraParams = null) => {
      const target = VALID_VIEW_IDS.has(viewId) ? viewId : 'overview';
      const qs = new URLSearchParams();
      if (extraParams) {
        Object.entries(extraParams).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
        });
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      navigate(`/admin/monitoring/${target}${suffix}`);
    },
    [navigate],
  );

  const openActorTimeline = useCallback(
    ({ actorType, actorId, guestId, search, sessionId, hasChanges }) => {
      // A guest visitor has no actor id: their timeline is scoped by the anonymous guest ID.
      selectView(
        'timeline',
        guestId && !actorId
          ? { guestId, search, sessionId, hasChanges }
          : { actorType, actorId, search, sessionId, hasChanges },
      );
    },
    [selectView],
  );

  const renderView = () => {
    switch (activeView) {
      case 'overview':
        return (
          <OverviewView
            onNavigateView={selectView}
            onAlertCountChange={setOpenAlertCount}
          />
        );
      case 'live':
        return <LiveMonitorView onOpenTimeline={openActorTimeline} />;
      case 'activities':
        return <ActivityLogsView onOpenTimeline={openActorTimeline} />;
      case 'timeline':
        return <TimelineView />;
      case 'logins':
        return <LoginHistoryView onOpenTimeline={openActorTimeline} />;
      case 'sessions':
        return <SessionMonitoringView onOpenTimeline={openActorTimeline} />;
      case 'page-visits':
        return <PageVisitAnalyticsView onOpenTimeline={openActorTimeline} />;
      case 'security-logs':
        return <SecurityAuditLogsView onOpenTimeline={openActorTimeline} />;
      case 'ip-devices':
        return <IpDeviceMonitoringView onOpenTimeline={openActorTimeline} />;
      case 'alerts':
        return (
          <SuspiciousAlertsView
            onOpenTimeline={openActorTimeline}
            onAlertCountChange={setOpenAlertCount}
          />
        );
      default:
        return <OverviewView onNavigateView={selectView} onAlertCountChange={setOpenAlertCount} />;
    }
  };

  return (
    <AdminShell
      activeView={activeView}
      onSelectView={selectView}
      openAlertCount={openAlertCount}
    >
      {renderView()}
    </AdminShell>
  );
}
