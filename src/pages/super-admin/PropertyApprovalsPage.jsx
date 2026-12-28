// Super Admin — Partner Approvals Queue & Property Review Details
// Static UI-only implementation: shows multiple properties first, then opens full property review on click.
import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  Info,
  LogOut,
  MapPin,
  Menu,
  Play,
  RotateCw,
  X,
} from 'lucide-react';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';
import { RouteLoading } from '../../components/AppStatus.jsx';
import {
  ALTERNATE_REVIEWERS,
  DECISION_OPTIONS,
  STATIC_ABSENT_CATEGORIES,
  STATIC_AUTOMATIC_CHECKS,
  STATIC_CHECKLIST_SECTIONS,
  STATIC_MEDIA_FILTERS,
  STATIC_MEDIA_FLAG_REASONS,
  STATIC_PROPERTY_APPROVALS,
  STATIC_PROPERTY_FAQS,
  SUPER_ADMIN_NAV_GROUPS,
} from './propertyApprovalsData.js';
import './superAdmin.css';

const QUEUE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending review' },
  { id: 'resubmission', label: 'Resubmissions' },
  { id: 'changes_requested', label: 'Changes requested' },
  { id: 'sla_risk', label: 'SLA at risk' },
];

const REJECT_REASONS = [
  'Documents look fake',
  'Duplicate listing',
  "Property doesn't exist",
  'Not allowed category',
  'Other',
];

const CATEGORY_FILTERS = ['All types', 'Resort', 'Heritage', 'Villa', 'Boutique Hotel', 'Homestay'];

function buildInitialSectionsFor(property) {
  const [city = property.location, state = 'India'] = property.location.split(',').map((s) => s.trim());
  const emailSlug = property.name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'property';

  return STATIC_CHECKLIST_SECTIONS.map((sec) => {
    if (sec.id === 'basic') {
      return {
        ...sec,
        fields: sec.fields.map((f) => {
          if (f.id === 'bi-name') return { ...f, value: property.name };
          if (f.id === 'bi-type') return { ...f, value: property.category };
          if (f.id === 'bi-rating') return { ...f, value: `${property.stars} ${property.stars === 1 ? 'star' : 'stars'}` };
          if (f.id === 'bi-email') return { ...f, value: `reservations@${emailSlug}.in · Verified` };
          if (f.id === 'bi-mobile') return { ...f, value: `${property.phone} · Verified` };
          return { ...f };
        }),
      };
    }
    if (sec.id === 'location') {
      return {
        ...sec,
        fields: sec.fields.map((f) => {
          if (f.id === 'loc-apt') return { ...f, value: property.name };
          if (f.id === 'loc-city') return { ...f, value: city };
          if (f.id === 'loc-state') return { ...f, value: state };
          return { ...f };
        }),
      };
    }
    if (sec.id === 'legal') {
      return {
        ...sec,
        fields: sec.fields.map((f) => {
          if (f.id === 'leg-name') return { ...f, value: property.partnerName };
          if (f.id === 'leg-holder') return { ...f, value: property.partnerName };
          if (f.id === 'leg-pan') return { ...f, value: `${property.pan} (ends with ${property.pan.slice(-4)})` };
          return { ...f };
        }),
      };
    }
    return {
      ...sec,
      fields: sec.fields.map((f) => ({
        ...f,
        ...(Array.isArray(f.items) ? { items: f.items.map((item) => ({ ...item })) } : {}),
      })),
    };
  });
}

export default function PropertyApprovalsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, authReady, logout } = useSuperAdminAuth();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All types');
  const [selectedPropertyId, setSelectedPropertyId] = useState(null);
  const [changesModalOpen, setChangesModalOpen] = useState(false);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveTiming, setApproveTiming] = useState('now');
  const [approveScheduleDate, setApproveScheduleDate] = useState('2026-12-30');
  const [approveNewBadge, setApproveNewBadge] = useState(true);
  const [approveInternalNote, setApproveInternalNote] = useState('Clean listing. Good photos.');
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);
  const [rejectMessage, setRejectMessage] = useState(
    "The PAN card and GST certificate don't match government records. We can't list this property.",
  );
  const [rejectAfterPolicy, setRejectAfterPolicy] = useState('block30');
  const [rejectSuspendPartner, setRejectSuspendPartner] = useState(false);
  const [emailNote, setEmailNote] = useState('');
  const [notifyChannels, setNotifyChannels] = useState({ email: true, sms: true, partnerHub: true });
  const [absentCategories, setAbsentCategories] = useState(STATIC_ABSENT_CATEGORIES);
  const [customAbsent, setCustomAbsent] = useState('');
  const [mediaFilter, setMediaFilter] = useState('all');
  const [selectedMediaId, setSelectedMediaId] = useState('pv-bath-deluxe');
  const [fullscreenMediaOpen, setFullscreenMediaOpen] = useState(false);
  const [toast, setToast] = useState('');

  // Per-property review state so edits persist when going back to queue and re-opening
  const [reviewStates, setReviewStates] = useState(() =>
    Object.fromEntries(
      STATIC_PROPERTY_APPROVALS.map((prop) => [
        prop.id,
        {
          sections: buildInitialSectionsFor(prop),
          activeSectionId: 'basic',
          partnerPreview: false,
          faqsAllCorrect: false,
          decision: 'changes',
          message: prop.defaultMessage,
          reviewer: prop.reviewer,
        },
      ]),
    ),
  );

  const selectedProperty = useMemo(
    () => STATIC_PROPERTY_APPROVALS.find((p) => p.id === selectedPropertyId) ?? null,
    [selectedPropertyId],
  );

  const activeReview = selectedPropertyId ? reviewStates[selectedPropertyId] : null;

  const updateActiveReview = (updater) => {
    if (!selectedPropertyId) return;
    setReviewStates((prev) => ({
      ...prev,
      [selectedPropertyId]: updater(prev[selectedPropertyId]),
    }));
  };

  // Queue filtering
  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return STATIC_PROPERTY_APPROVALS.filter((prop) => {
      if (statusFilter === 'pending' && prop.statusKey !== 'pending') return false;
      if (statusFilter === 'resubmission' && prop.statusKey !== 'resubmission') return false;
      if (statusFilter === 'changes_requested' && prop.statusKey !== 'changes_requested') return false;
      if (statusFilter === 'sla_risk' && !prop.slaRisk) return false;
      if (categoryFilter !== 'All types' && prop.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        prop.name.toLowerCase().includes(q) ||
        prop.id.toLowerCase().includes(q) ||
        prop.partnerName.toLowerCase().includes(q) ||
        prop.location.toLowerCase().includes(q) ||
        prop.pan.toLowerCase().includes(q) ||
        prop.phone.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, statusFilter, categoryFilter]);

  const queueStats = useMemo(
    () => ({
      pending: STATIC_PROPERTY_APPROVALS.filter((p) => p.statusKey !== 'changes_requested').length,
      resubmissions: STATIC_PROPERTY_APPROVALS.filter((p) => p.statusKey === 'resubmission').length,
      slaRisk: STATIC_PROPERTY_APPROVALS.filter((p) => p.slaRisk).length,
      avgCompleteness: Math.round(
        STATIC_PROPERTY_APPROVALS.reduce((s, p) => s + p.completeness, 0) /
          STATIC_PROPERTY_APPROVALS.length,
      ),
    }),
    [],
  );

  // Derived metrics for currently opened property detail
  const sections = activeReview?.sections ?? STATIC_CHECKLIST_SECTIONS;
  const activeSection = useMemo(
    () => sections.find((s) => s.id === activeReview?.activeSectionId) ?? sections[0],
    [sections, activeReview?.activeSectionId],
  );

  const flaggedItems = useMemo(
    () =>
      sections.flatMap((sec) =>
        sec.fields
          .filter((f) => f.state === 'flagged')
          .map((f) => ({
            sectionId: sec.id,
            sectionTitle: f.sectionHint || sec.title,
            fieldId: f.id,
            label: f.label,
            note: f.note || '',
          })),
      ),
    [sections],
  );

  const totalFlags = flaggedItems.length;
  const selectedAbsentCategories = useMemo(
    () => absentCategories.filter((c) => c.selected),
    [absentCategories],
  );

  const reviewedCount = useMemo(
    () =>
      sections.filter((sec) => {
        if (sec.status === 'approved') return true;
        return sec.fields.length > 0 && sec.fields.every((f) => f.state === 'approved');
      }).length,
    [sections],
  );

  const setFieldState = (sectionId, fieldId, nextState) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const fields = sec.fields.map((f) =>
          f.id === fieldId ? { ...f, state: f.state === nextState ? 'pending' : nextState } : f,
        );
        const flagCount = fields.filter((f) => f.state === 'flagged').length;
        const allApproved = fields.every((f) => f.state === 'approved');
        return {
          ...sec,
          fields,
          status: flagCount > 0 ? 'flagged' : allApproved ? 'approved' : 'pending',
          meta: flagCount > 0 ? `${flagCount} ${flagCount === 1 ? 'flag' : 'flags'}` : sec.meta,
        };
      }),
    }));
  };

  const setAmenityItemAnswer = (sectionId, categoryFieldId, itemId, nextAnswer) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) =>
        sec.id !== sectionId
          ? sec
          : {
              ...sec,
              fields: sec.fields.map((f) =>
                f.id !== categoryFieldId
                  ? f
                  : {
                      ...f,
                      items: (f.items || []).map((item) =>
                        item.id === itemId ? { ...item, answer: nextAnswer } : item,
                      ),
                    },
              ),
            },
      ),
    }));
  };

  const markSectionAllCorrect = (sectionId) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) =>
        sec.id !== sectionId
          ? sec
          : {
              ...sec,
              status: 'approved',
              fields: sec.fields.map((f) => ({ ...f, state: 'approved' })),
            },
      ),
    }));
    setToast(`Marked all fields in "${activeSection.title}" as correct.`);
  };

  const markRestMediaOk = () => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) => {
        if (sec.id !== 'photos') return sec;
        const fields = sec.fields.map((f) =>
          f.state === 'pending' ? { ...f, state: 'approved' } : f,
        );
        const flagCount = fields.filter((f) => f.state === 'flagged').length;
        const allApproved = fields.every((f) => f.state === 'approved');
        return {
          ...sec,
          fields,
          status: flagCount > 0 ? 'flagged' : allApproved ? 'approved' : 'pending',
          meta: flagCount > 0 ? `${flagCount} ${flagCount === 1 ? 'flag' : 'flags'}` : `${fields.length}/${fields.length}`,
        };
      }),
    }));
    setToast('Marked all unchecked photos and videos as OK.');
  };

  const setMediaItemDecision = (mediaId, nextState, reasonOverride) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) => {
        if (sec.id !== 'photos') return sec;
        const fields = sec.fields.map((f) => {
          if (f.id !== mediaId) return f;
          if (nextState === 'approved') {
            return { ...f, state: 'approved' };
          }
          const chosenReason = reasonOverride || f.flagReason || 'Blurry';
          const badge = chosenReason === 'Watermark' ? 'Watermark other site' : chosenReason;
          return {
            ...f,
            state: 'flagged',
            flagReason: chosenReason,
            flagBadge: badge,
            note: f.note || `Flagged (${chosenReason}). Please upload a replacement photo.`,
          };
        });
        const flagCount = fields.filter((f) => f.state === 'flagged').length;
        const allApproved = fields.every((f) => f.state === 'approved');
        return {
          ...sec,
          fields,
          status: flagCount > 0 ? 'flagged' : allApproved ? 'approved' : 'pending',
          meta: flagCount > 0 ? `${flagCount} ${flagCount === 1 ? 'flag' : 'flags'}` : `${fields.length}/${fields.length}`,
        };
      }),
    }));
  };

  const setMediaReason = (mediaId, reason) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) => {
        if (sec.id !== 'photos') return sec;
        return {
          ...sec,
          fields: sec.fields.map((f) => {
            if (f.id !== mediaId) return f;
            const badge = reason === 'Watermark' ? 'Watermark other site' : reason;
            return {
              ...f,
              flagReason: reason,
              flagBadge: badge,
              note: `Flagged (${reason}). Please upload a replacement photo.`,
            };
          }),
        };
      }),
    }));
  };

  const setMediaAsCover = (mediaId) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) => {
        if (sec.id !== 'photos') return sec;
        return {
          ...sec,
          fields: sec.fields.map((f) => {
            const baseTitle = f.title || f.label.replace(/^Cover\s*·\s*/i, '');
            if (f.id === mediaId) {
              return { ...f, isCover: true, label: `Cover · ${baseTitle}` };
            }
            return { ...f, isCover: false, label: baseTitle };
          }),
        };
      }),
    }));
    const target = activeSection.fields.find((f) => f.id === mediaId);
    setToast(`Set "${target?.title || target?.label}" as property cover photo.`);
  };

  const updateFieldNote = (sectionId, fieldId, note) => {
    updateActiveReview((cur) => ({
      ...cur,
      sections: cur.sections.map((sec) =>
        sec.id !== sectionId
          ? sec
          : {
              ...sec,
              fields: sec.fields.map((f) => (f.id === fieldId ? { ...f, note } : f)),
            },
      ),
    }));
  };

  const toggleAbsentCategory = (id) => {
    setAbsentCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)),
    );
  };

  const addCustomAbsentCategory = () => {
    const label = customAbsent.trim();
    if (!label) return;
    setAbsentCategories((prev) => [
      ...prev,
      { id: `abs-custom-${Date.now()}`, label, section: 'Missing category', selected: true },
    ]);
    setCustomAbsent('');
  };

  const handleDecisionSubmit = () => {
    if (!selectedProperty || !activeReview) return;
    if (activeReview.decision === 'approve') {
      setApproveTiming('now');
      setApproveNewBadge(true);
      setApproveInternalNote('Clean listing. Good photos.');
      setApproveModalOpen(true);
    } else if (activeReview.decision === 'reject') {
      setRejectReason(REJECT_REASONS[0]);
      setRejectMessage(
        "The PAN card and GST certificate don't match government records. We can't list this property.",
      );
      setRejectAfterPolicy('block30');
      setRejectSuspendPartner(false);
      setRejectModalOpen(true);
    } else {
      const firstWord = selectedProperty.partnerName.split(' ')[0] || 'Partner';
      setEmailNote(
        `Hi ${firstWord}, your listing looks great. Please fix the ${totalFlags} ${totalFlags === 1 ? 'item' : 'items'} below and submit again. We'll review it within 24 hours.`,
      );
      setChangesModalOpen(true);
    }
  };

  const handleConfirmApprove = () => {
    if (!selectedProperty) return;
    setApproveModalOpen(false);
    const whenText =
      approveTiming === 'schedule' && approveScheduleDate
        ? `scheduled to go live on ${approveScheduleDate}`
        : 'approved and published live';
    const badgeText = approveNewBadge ? ' with "New on TriponX" badge' : '';
    setToast(`Static preview: "${selectedProperty.name}" ${whenText}${badgeText}.`);
  };

  const needsSecondAdmin = rejectReason === 'Documents look fake' || rejectSuspendPartner;

  const handleConfirmReject = () => {
    if (!selectedProperty) return;
    setRejectModalOpen(false);
    const policyText =
      rejectAfterPolicy === 'block30' ? 'resubmit blocked for 30 days' : 'resubmit allowed';
    const suspendText = rejectSuspendPartner ? ' · partner suspension requested' : '';
    setToast(
      needsSecondAdmin
        ? `Static preview: rejection for "${selectedProperty.name}" (${rejectReason}) sent for 2nd Super Admin approval (${policyText}${suspendText}).`
        : `Static preview: "${selectedProperty.name}" rejected (${rejectReason} · ${policyText}).`,
    );
  };

  const handleConfirmSendChanges = () => {
    if (!selectedProperty) return;
    const channels = [
      notifyChannels.email && 'Email',
      notifyChannels.sms && 'SMS',
      notifyChannels.partnerHub && 'Partner Hub notice',
    ].filter(Boolean);
    const absentCount = selectedAbsentCategories.length;
    setChangesModalOpen(false);
    setToast(
      `Sent ${totalFlags} flagged ${totalFlags === 1 ? 'change' : 'changes'}${absentCount > 0 ? ` + ${absentCount} absent ${absentCount === 1 ? 'category' : 'categories'}` : ''} to ${selectedProperty.partnerName}${channels.length ? ` via ${channels.join(', ')}` : ''}.`,
    );
  };

  const handleReassign = () => {
    if (!activeReview) return;
    const idx = ALTERNATE_REVIEWERS.findIndex((r) => r.name === activeReview.reviewer.name);
    const next = ALTERNATE_REVIEWERS[(idx + 1) % ALTERNATE_REVIEWERS.length];
    updateActiveReview((cur) => ({ ...cur, reviewer: next }));
    setToast(`Reassigned review to ${next.name}.`);
  };

  const ctaLabel =
    activeReview?.decision === 'approve'
      ? 'Approve & go live'
      : activeReview?.decision === 'reject'
        ? 'Reject listing'
        : `Send to partner · ${totalFlags} ${totalFlags === 1 ? 'flag' : 'flags'}`;

  if (!authReady) {
    return <RouteLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/super-admin/login" state={{ from: location }} replace />;
  }

  const handleSignOut = async () => {
    await logout();
    navigate('/super-admin/login', { replace: true });
  };

  return (
    <div className="sa-shell">
      {/* Mobile Drawer Backdrop */}
      <div
        className={`sa-backdrop ${sidebarOpen ? 'is-open' : ''}`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />

      {/* Left Sidebar */}
      <aside className={`sa-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Super Admin navigation">
        <div className="sa-brand-row">
          <div className="sa-brand">
            <span className="sa-brand-mark" aria-hidden="true">T</span>
            <div className="sa-brand-text">
              <strong>TriponX</strong>
              <span>SUPER ADMIN</span>
            </div>
          </div>
          <button
            type="button"
            className="sa-sidebar-close"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <nav className="sa-nav">
          {SUPER_ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <span className="sa-nav-group-label">{group.label}</span>
              <div className="sa-nav-list">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`sa-nav-item ${item.active ? 'is-active' : ''}`}
                    aria-current={item.active ? 'page' : undefined}
                    onClick={() => {
                      setSidebarOpen(false);
                      if (item.id === 'dashboard') {
                        navigate('/super-admin/dashboard');
                      } else if (item.id === 'partner-approvals') {
                        setSelectedPropertyId(null);
                      } else if (item.id === 'change-requests') {
                        navigate('/super-admin/change-requests');
                      } else {
                        setToast(`${item.label} module will be implemented next (currently viewing Partner Approvals).`);
                      }
                    }}
                  >
                    <span className="sa-nav-dot" aria-hidden="true" />
                    <span className="sa-nav-item-label">{item.label}</span>
                    {item.badge != null && (
                      <span className={`sa-nav-badge ${item.badgeTone === 'warm' ? 'is-warm' : 'is-dark'}`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content Shell */}
      <div className="sa-main">
        {/* Top Utility Header */}
        <header className="sa-topbar">
          <div className="sa-topbar-left">
            <button
              type="button"
              className="sa-menu-btn"
              aria-label="Open Super Admin menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <div className="sa-breadcrumb">
              {selectedProperty ? (
                <>
                  <button
                    type="button"
                    className="sa-breadcrumb-link"
                    onClick={() => {
                      setSelectedPropertyId(null);
                      setToast('');
                    }}
                  >
                    Partner Approvals
                  </button>
                  <span className="sa-breadcrumb-sep">/</span>
                  <span className="sa-breadcrumb-current">{selectedProperty.name}</span>
                </>
              ) : (
                <span className="sa-breadcrumb-current">Partner Approvals</span>
              )}
            </div>
          </div>

          <div className="sa-topbar-right">
            <input
              type="search"
              className="sa-search"
              placeholder="Search partner, property, PAN, phone or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Help"
              onClick={() =>
                setToast(
                  selectedProperty
                    ? 'Review each checklist section, flag issues, and send decision to partner.'
                    : 'Select any submitted property from the queue to open its full approval checklist.',
                )
              }
            >
              ?
            </button>
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Refresh"
              onClick={() => setToast('Approval queue is up to date (static preview).')}
            >
              <RotateCw size={15} aria-hidden="true" />
              <span className="sa-ping-dot" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sa-top-icon-btn"
              aria-label="Sign out"
              title="Sign out"
              onClick={handleSignOut}
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="sa-content">
          {toast && (
            <div className="sa-toast" role="status">
              <span>{toast}</span>
              <button type="button" aria-label="Dismiss message" onClick={() => setToast('')}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {/* ===================== VIEW 1: MULTIPLE PROPERTIES QUEUE ===================== */}
          {!selectedProperty ? (
            <>
              <section className="sa-queue-head">
                <div>
                  <h1 className="sa-hero-title">Partner Approvals</h1>
                  <p className="sa-queue-sub">
                    Review submitted and resubmitted partner properties before publishing them live on TriponX.
                  </p>
                </div>
              </section>

              {/* Queue KPI Strip */}
              <section className="sa-kpi-grid" aria-label="Approval queue metrics">
                <div className="sa-card sa-kpi-card">
                  <span>Pending review</span>
                  <strong>{queueStats.pending}</strong>
                  <small>Active in queue</small>
                </div>
                <div className="sa-card sa-kpi-card">
                  <span>Resubmissions</span>
                  <strong>{queueStats.resubmissions}</strong>
                  <small>Updated after flags</small>
                </div>
                <div className="sa-card sa-kpi-card">
                  <span>SLA at risk</span>
                  <strong className="is-warn">{queueStats.slaRisk}</strong>
                  <small>Waiting &gt; 36 h of 48 h SLA</small>
                </div>
                <div className="sa-card sa-kpi-card">
                  <span>Avg completeness</span>
                  <strong>{queueStats.avgCompleteness}%</strong>
                  <small>Across {STATIC_PROPERTY_APPROVALS.length} submissions</small>
                </div>
              </section>

              {/* Filter Bar */}
              <section className="sa-card sa-filter-bar" aria-label="Filter submissions">
                <div className="sa-filter-pills" role="tablist" aria-label="Filter by status">
                  {QUEUE_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === f.id}
                      className={`sa-filter-pill ${statusFilter === f.id ? 'is-active' : ''}`}
                      onClick={() => setStatusFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  className="sa-filter-select"
                  aria-label="Filter by property type"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  {CATEGORY_FILTERS.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </section>

              {/* Properties List */}
              <section className="sa-queue-list" aria-label="Submitted properties">
                {filteredProperties.length === 0 ? (
                  <div className="sa-card sa-queue-empty">
                    <h3>No matching properties</h3>
                    <p>Try clearing your search or switching status filters.</p>
                    <button
                      type="button"
                      className="sa-outline-btn"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('all');
                        setCategoryFilter('All types');
                      }}
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  filteredProperties.map((prop) => {
                    const propReview = reviewStates[prop.id];
                    const liveFlags = propReview.sections.reduce(
                      (sum, sec) => sum + sec.fields.filter((f) => f.state === 'flagged').length,
                      0,
                    );
                    const liveReviewed = propReview.sections.filter(
                      (sec) => sec.status === 'approved' || sec.fields.every((f) => f.state === 'approved'),
                    ).length;

                    return (
                      <article
                        key={prop.id}
                        className="sa-card sa-queue-row"
                        onClick={() => {
                          setSelectedPropertyId(prop.id);
                          setToast('');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        <div className="sa-queue-row-main">
                          <div
                            className="sa-hero-thumb sa-queue-thumb"
                            style={{ background: prop.thumbGradient }}
                            aria-hidden="true"
                          />
                          <div className="sa-hero-info">
                            <div className="sa-hero-pills">
                              <span
                                className={`sa-pill ${prop.statusKey === 'changes_requested' ? 'sa-pill-red' : 'sa-pill-amber'}`}
                              >
                                {prop.statusLabel}
                              </span>
                              <span className="sa-pill sa-pill-blue">{prop.resubmissionLabel}</span>
                              <span className="sa-prop-id">{prop.id}</span>
                            </div>

                            <h2 className="sa-queue-title">{prop.name}</h2>

                            <div className="sa-hero-meta">
                              <span>{prop.category} · <strong>{prop.stars}★</strong></span>
                              <span className="sa-inline-meta">
                                <MapPin size={12} aria-hidden="true" />
                                {prop.location}
                              </span>
                              <span>Partner <strong>{prop.partnerName}</strong></span>
                              <span className={`sa-inline-meta ${prop.slaRisk ? 'is-sla-warn' : ''}`}>
                                <Clock size={12} aria-hidden="true" />
                                Waiting <strong>{prop.waitingDuration}</strong> ({prop.slaLabel})
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="sa-queue-row-side">
                          <div className="sa-queue-metric">
                            <div className="sa-queue-metric-top">
                              <span>Completeness</span>
                              <strong>{prop.completeness}%</strong>
                            </div>
                            <div className="sa-progress-track" aria-hidden="true">
                              <div className="sa-progress-fill" style={{ width: `${prop.completeness}%` }} />
                            </div>
                            <small>
                              {liveReviewed}/{propReview.sections.length} reviewed ·{' '}
                              <span className={liveFlags > 0 ? 'sa-flag-txt' : ''}>
                                {liveFlags} {liveFlags === 1 ? 'flag' : 'flags'}
                              </span>
                            </small>
                          </div>

                          <div className="sa-queue-reviewer">
                            <span className="sa-reviewer-avatar" aria-hidden="true">
                              {propReview.reviewer.initials}
                            </span>
                            <button
                              type="button"
                              className="sa-review-open-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPropertyId(prop.id);
                                setToast('');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                            >
                              Review
                              <ArrowRight size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </section>
            </>
          ) : (
            /* ===================== VIEW 2: SINGLE PROPERTY APPROVAL DETAILS ===================== */
            <>
              <div>
                <button
                  type="button"
                  className="sa-back-btn"
                  onClick={() => {
                    setSelectedPropertyId(null);
                    setToast('');
                  }}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  Back to all property approvals ({STATIC_PROPERTY_APPROVALS.length})
                </button>
              </div>

              {/* Property Hero Banner */}
              <section className="sa-card sa-hero" aria-label="Property submission overview">
                <div className="sa-hero-left">
                  <div
                    className="sa-hero-thumb"
                    style={{ background: selectedProperty.thumbGradient }}
                    aria-hidden="true"
                  />
                  <div className="sa-hero-info">
                    <div className="sa-hero-pills">
                      <span
                        className={`sa-pill ${selectedProperty.statusKey === 'changes_requested' ? 'sa-pill-red' : 'sa-pill-amber'}`}
                      >
                        {selectedProperty.statusLabel}
                      </span>
                      <span className="sa-pill sa-pill-blue">{selectedProperty.resubmissionLabel}</span>
                      <span className="sa-prop-id">Property ID · {selectedProperty.id}</span>
                    </div>
                    <h1 className="sa-hero-title">{selectedProperty.name}</h1>
                    <div className="sa-hero-meta">
                      <span>{selectedProperty.category} · <strong>{selectedProperty.stars}★</strong></span>
                      <span>{selectedProperty.location}</span>
                      <span>Partner <strong>{selectedProperty.partnerName}</strong></span>
                      <span>Submitted <strong>{selectedProperty.submittedAt}</strong></span>
                      <span>Waiting <strong>{selectedProperty.waitingDuration}</strong> ({selectedProperty.slaLabel})</span>
                    </div>
                  </div>
                </div>

                <div className="sa-hero-right">
                  <span className="sa-completeness-label">Profile completeness</span>
                  <strong className="sa-completeness-val">{selectedProperty.completeness}%</strong>
                  <div className="sa-progress-track" aria-hidden="true">
                    <div
                      className="sa-progress-fill"
                      style={{ width: `${selectedProperty.completeness}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* 3-Column Approval Workspace */}
              <div className="sa-workspace-grid">
                {/* Column 1: Review Checklist */}
                <aside className="sa-card sa-checklist-card" aria-label="Review checklist">
                  <div className="sa-checklist-head">REVIEW CHECKLIST</div>
                  <div className="sa-checklist-list">
                    {sections.map((sec) => {
                      const isActive = sec.id === activeSection.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          className={`sa-check-row ${isActive ? 'is-active' : ''}`}
                          aria-current={isActive ? 'step' : undefined}
                          onClick={() => updateActiveReview((cur) => ({ ...cur, activeSectionId: sec.id }))}
                        >
                          <span className={`sa-check-badge is-${sec.status}`} aria-hidden="true">
                            {sec.status === 'approved' ? (
                              <Check size={12} strokeWidth={2.8} />
                            ) : sec.status === 'flagged' ? (
                              '!'
                            ) : (
                              sec.number
                            )}
                          </span>
                          <span className="sa-check-title">{sec.title}</span>
                          <span className={`sa-check-meta ${sec.status === 'flagged' ? 'is-flagged' : ''}`}>
                            {sec.meta}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="sa-checklist-foot">
                    <span>{reviewedCount} of {sections.length} sections reviewed</span>
                    <div className="sa-progress-track" aria-hidden="true">
                      <div
                        className="sa-progress-fill"
                        style={{ width: `${Math.round((reviewedCount / sections.length) * 100)}%` }}
                      />
                    </div>
                  </div>
                </aside>

                {/* Column 2: Active Section Fields + Property FAQs */}
                <main className="sa-center-col">
                  {activeSection.id === 'photos' ? (() => {
                    const mediaItems = activeSection.fields;
                    const checkedCount = mediaItems.filter((m) => m.state === 'approved').length;
                    const flaggedCount = mediaItems.filter((m) => m.state === 'flagged').length;
                    const visibleMedia = mediaItems.filter((m) => {
                      if (mediaFilter === 'all') return m.mediaType !== 'video';
                      if (mediaFilter === 'flagged') return m.state === 'flagged';
                      return m.category === mediaFilter;
                    });
                    const selectedMedia =
                      mediaItems.find((m) => m.id === selectedMediaId) ??
                      visibleMedia[0] ??
                      mediaItems[0];

                    return (
                      <>
                        {/* Top Card: Photos & Videos Grid */}
                        <section className="sa-card sa-section-card" aria-labelledby="sa-media-h">
                          <div className="sa-section-head sa-media-head">
                            <div>
                              <h2 id="sa-media-h">Photos &amp; Videos</h2>
                              <p>
                                {activeSection.totalPhotosDisplay ?? 38} photos · {activeSection.totalVideosDisplay ?? 1} video ·{' '}
                                {checkedCount} checked · {flaggedCount} flagged · auto quality scan done
                              </p>
                            </div>
                            <div className="sa-head-actions">
                              <button
                                type="button"
                                className="sa-media-head-btn"
                                onClick={markRestMediaOk}
                              >
                                Mark rest as OK
                              </button>
                              <button
                                type="button"
                                className="sa-media-head-btn"
                                onClick={() => setFullscreenMediaOpen(true)}
                              >
                                Open full screen
                              </button>
                            </div>
                          </div>

                          {/* Filter Pills Bar */}
                          <div className="sa-media-filter-bar" role="tablist" aria-label="Filter media">
                            <div className="sa-media-filter-left">
                              {STATIC_MEDIA_FILTERS.map((flt) => {
                                const isActive = mediaFilter === flt.id;
                                return (
                                  <button
                                    key={flt.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    className={`sa-media-pill ${isActive ? 'is-active' : ''}`}
                                    onClick={() => setMediaFilter(flt.id)}
                                  >
                                    <span>{flt.label}</span>
                                    <span className="sa-media-pill-count">{flt.displayCount}</span>
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              role="tab"
                              aria-selected={mediaFilter === 'flagged'}
                              className={`sa-media-pill is-flagged-filter ${mediaFilter === 'flagged' ? 'is-active' : ''}`}
                              onClick={() => setMediaFilter(mediaFilter === 'flagged' ? 'all' : 'flagged')}
                            >
                              <Flag size={12} aria-hidden="true" />
                              <span>Flagged</span>
                              <span className="sa-media-pill-count">{flaggedCount}</span>
                            </button>
                          </div>

                          {/* 4-Column Media Tiles Grid */}
                          {visibleMedia.length === 0 ? (
                            <div className="sa-media-empty">
                              No media items match this filter.
                            </div>
                          ) : (
                            <div className="sa-media-grid">
                              {visibleMedia.map((item) => {
                                const isSelected = selectedMedia?.id === item.id;
                                const isFlagged = item.state === 'flagged';
                                const isApproved = item.state === 'approved';
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    className={`sa-media-tile ${isFlagged ? 'is-flagged' : ''} ${isSelected ? 'is-selected' : ''}`}
                                    style={{ background: item.gradient }}
                                    onClick={() => setSelectedMediaId(item.id)}
                                    aria-pressed={isSelected}
                                  >
                                    <span
                                      className={`sa-media-status ${
                                        isApproved ? 'is-ok' : isFlagged ? 'is-flag' : 'is-pending'
                                      }`}
                                    >
                                      {isApproved ? (
                                        <>
                                          <Check size={11} strokeWidth={2.8} aria-hidden="true" /> OK
                                        </>
                                      ) : isFlagged ? (
                                        <>
                                          <Flag size={10} strokeWidth={2.5} aria-hidden="true" />{' '}
                                          {item.flagBadge || item.flagReason || 'Flagged'}
                                        </>
                                      ) : (
                                        'Not checked'
                                      )}
                                    </span>

                                    {item.mediaType === 'video' && (
                                      <span className="sa-media-play" aria-hidden="true">
                                        <Play size={18} fill="currentColor" />
                                      </span>
                                    )}

                                    <span className="sa-media-caption">{item.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </section>

                        {/* Bottom Card: Selected Media Inspector */}
                        {selectedMedia && (
                          <section className="sa-card sa-media-inspector" aria-label="Selected media details">
                            <div
                              className="sa-media-preview"
                              style={{ background: selectedMedia.gradient }}
                            >
                              {selectedMedia.mediaType === 'video' && (
                                <span className="sa-media-play is-lg" aria-hidden="true">
                                  <Play size={24} fill="currentColor" />
                                </span>
                              )}
                              <span className="sa-media-caption is-preview">
                                {selectedMedia.label} · {selectedMedia.resolution} · {selectedMedia.fileSize}
                              </span>
                            </div>

                            <div className="sa-media-detail">
                              <div className="sa-media-detail-head">
                                <h3>{selectedMedia.label}</h3>
                                <p>
                                  Uploaded {selectedMedia.uploadedAt} · tagged to {selectedMedia.taggedTo}
                                </p>
                              </div>

                              <div className="sa-media-checks">
                                {(selectedMedia.checks || []).map((chk, idx) => (
                                  <div
                                    key={`${selectedMedia.id}-chk-${idx}`}
                                    className={`sa-media-check-box is-${chk.tone}`}
                                  >
                                    <span className="sa-media-check-mark" aria-hidden="true">
                                      {chk.tone === 'error' ? '!' : '✓'}
                                    </span>
                                    <div className="sa-media-check-copy">
                                      <strong>{chk.title}</strong>
                                      {chk.detail && <span>{chk.detail}</span>}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="sa-media-reasons-block">
                                <span className="sa-media-reasons-label">Reason sent to partner</span>
                                <div className="sa-media-reasons">
                                  {STATIC_MEDIA_FLAG_REASONS.map((reason) => {
                                    const isReasonActive = (selectedMedia.flagReason || 'Blurry') === reason;
                                    return (
                                      <button
                                        key={reason}
                                        type="button"
                                        className={`sa-media-reason-pill ${isReasonActive ? 'is-active' : ''}`}
                                        onClick={() => setMediaReason(selectedMedia.id, reason)}
                                      >
                                        {reason}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="sa-media-actions">
                                <button
                                  type="button"
                                  className="sa-media-btn-ok"
                                  onClick={() => {
                                    setMediaItemDecision(selectedMedia.id, 'approved');
                                    setToast(`Marked "${selectedMedia.label}" as OK.`);
                                  }}
                                >
                                  <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                                  Photo is fine
                                </button>
                                <button
                                  type="button"
                                  className="sa-media-btn-flag"
                                  onClick={() => {
                                    const r = selectedMedia.flagReason || 'Blurry';
                                    setMediaItemDecision(selectedMedia.id, 'flagged', r);
                                    setToast(`Flagged "${selectedMedia.label}" (${r}).`);
                                  }}
                                >
                                  <Flag size={13} strokeWidth={2.3} aria-hidden="true" />
                                  {selectedMedia.state === 'flagged' ? 'Keep flag' : 'Flag photo'}
                                </button>
                                {selectedMedia.mediaType !== 'video' && (
                                  <button
                                    type="button"
                                    className="sa-media-btn-cover"
                                    disabled={selectedMedia.isCover}
                                    onClick={() => setMediaAsCover(selectedMedia.id)}
                                  >
                                    {selectedMedia.isCover ? 'Cover photo' : 'Set as cover'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })() : (
                  <section className="sa-card sa-section-card" aria-labelledby="sa-section-h">
                    <div className="sa-section-head">
                      <div>
                        <h2 id="sa-section-h">{activeSection.title}</h2>
                        <p>{activeSection.subtitle}</p>
                      </div>
                      <div className="sa-head-actions">
                        <button
                          type="button"
                          className="sa-outline-btn"
                          onClick={() => markSectionAllCorrect(activeSection.id)}
                        >
                          Mark all correct
                        </button>
                        <button
                          type="button"
                          className={`sa-outline-btn ${activeReview.partnerPreview ? 'is-active' : ''}`}
                          onClick={() =>
                            updateActiveReview((cur) => ({ ...cur, partnerPreview: !cur.partnerPreview }))
                          }
                        >
                          {activeReview.partnerPreview ? 'Exit partner view' : 'View as partner sees'}
                        </button>
                      </div>
                    </div>

                    {activeReview.partnerPreview && (
                      <div className="sa-partner-preview-banner">
                        Partner Preview Mode: Showing how {selectedProperty.partnerName} sees submitted values and flagged notes.
                      </div>
                    )}

                    {activeSection.id === 'amenities' ? (
                      <div className="sa-amenity-stack">
                        {activeSection.fields.map((catField) => {
                          const items = catField.items || [];
                          const yesCount = items.filter((it) => it.answer === 'yes').length;
                          const isCatApproved = catField.state === 'approved';
                          const isCatFlagged = catField.state === 'flagged';

                          return (
                            <div
                              key={catField.id}
                              className={`sa-amenity-panel ${isCatFlagged ? 'is-flagged' : ''}`}
                            >
                              <div className="sa-amenity-panel-head">
                                <div>
                                  <h3>{catField.label}</h3>
                                  <span>
                                    {yesCount} Yes · {items.length - yesCount} No ({items.length} items)
                                  </span>
                                </div>
                                <div className="sa-field-actions">
                                  <button
                                    type="button"
                                    className={`sa-mark-btn ${isCatApproved ? 'is-approved' : ''}`}
                                    aria-label={`Mark ${catField.label} correct`}
                                    aria-pressed={isCatApproved}
                                    onClick={() => setFieldState(activeSection.id, catField.id, 'approved')}
                                  >
                                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className={`sa-mark-btn ${isCatFlagged ? 'is-flagged' : ''}`}
                                    aria-label={`Flag ${catField.label}`}
                                    aria-pressed={isCatFlagged}
                                    onClick={() => setFieldState(activeSection.id, catField.id, 'flagged')}
                                  >
                                    <Flag size={13} strokeWidth={2.2} aria-hidden="true" />
                                  </button>
                                </div>
                              </div>

                              {isCatFlagged && (
                                <div className="sa-flag-note">
                                  <Flag size={12} aria-hidden="true" />
                                  <span>
                                    {catField.note ||
                                      `Flagged "${catField.label}" for partner review — please update and resubmit.`}
                                  </span>
                                </div>
                              )}

                              <div className="sa-amenity-grid">
                                {items.map((item) => (
                                  <div key={item.id} className="sa-field-card sa-amenity-item-card">
                                    <span className="sa-amenity-item-name">{item.label}</span>
                                    <div
                                      className="sa-yesno-group"
                                      role="radiogroup"
                                      aria-label={`${item.label} availability`}
                                    >
                                      {[
                                        ['yes', 'Yes'],
                                        ['no', 'No'],
                                      ].map(([opt, optLabel]) => (
                                        <button
                                          key={opt}
                                          type="button"
                                          role="radio"
                                          aria-checked={item.answer === opt}
                                          className={`sa-yesno-btn ${item.answer === opt ? 'is-on' : ''}`}
                                          onClick={() =>
                                            setAmenityItemAnswer(activeSection.id, catField.id, item.id, opt)
                                          }
                                        >
                                          {optLabel}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                    <div className="sa-fields-grid">
                      {activeSection.fields.map((field) => {
                        const isFlagged = field.state === 'flagged';
                        const isApproved = field.state === 'approved';
                        return (
                          <div
                            key={field.id}
                            className={`sa-field-card ${field.span === 'full' ? 'is-full' : ''} ${isFlagged ? 'is-flagged' : ''}`}
                          >
                            <div className="sa-field-top">
                              <div className="sa-field-copy">
                                <span className="sa-field-label">{field.label}</span>
                                <p className="sa-field-value">{field.value}</p>
                              </div>
                              <div className="sa-field-actions">
                                <button
                                  type="button"
                                  className={`sa-mark-btn ${isApproved ? 'is-approved' : ''}`}
                                  aria-label={`Mark ${field.label} correct`}
                                  aria-pressed={isApproved}
                                  onClick={() => setFieldState(activeSection.id, field.id, 'approved')}
                                >
                                  <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className={`sa-mark-btn ${isFlagged ? 'is-flagged' : ''}`}
                                  aria-label={`Flag ${field.label}`}
                                  aria-pressed={isFlagged}
                                  onClick={() => setFieldState(activeSection.id, field.id, 'flagged')}
                                >
                                  <Flag size={13} strokeWidth={2.2} aria-hidden="true" />
                                </button>
                              </div>
                            </div>

                            {isFlagged && (
                              <div className="sa-flag-note">
                                <Flag size={12} aria-hidden="true" />
                                <span>
                                  {field.note || 'Flagged for partner review — please update this field and resubmit.'}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </section>
                  )}

                  {/* Property FAQs Card (shown on Policies section, not Photos & Videos) */}
                  {activeSection.id === 'policies' && (
                  <section className="sa-card sa-section-card" aria-labelledby="sa-faq-h">
                    <div className="sa-section-head" style={{ marginBottom: 10 }}>
                      <div>
                        <h2 id="sa-faq-h">Property FAQs</h2>
                        <p>{STATIC_PROPERTY_FAQS.length} questions answered by partner</p>
                      </div>
                      <button
                        type="button"
                        className={`sa-outline-btn ${activeReview.faqsAllCorrect ? 'is-active' : ''}`}
                        onClick={() => {
                          updateActiveReview((cur) => ({ ...cur, faqsAllCorrect: true }));
                          setToast('All 3 Property FAQs marked as correct.');
                        }}
                      >
                        {activeReview.faqsAllCorrect ? 'All correct ✓' : 'Mark all correct'}
                      </button>
                    </div>

                    <div className="sa-faq-list">
                      {STATIC_PROPERTY_FAQS.map((faq) => (
                        <div key={faq.id} className="sa-faq-row">
                          <strong>{faq.question}</strong>
                          <span>{faq.answer}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                  )}
                </main>

                {/* Column 3: Decision, Automatic Checks, Reviewer */}
                <aside className="sa-right-col" aria-label="Approval decision and checks">
                  <section className="sa-card sa-side-card">
                    <h2 className="sa-side-title">Decision</h2>
                    <div className="sa-decision-list" role="radiogroup" aria-label="Approval decision">
                      {DECISION_OPTIONS.map((opt) => {
                        const isSelected = activeReview.decision === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`sa-decision-opt ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => updateActiveReview((cur) => ({ ...cur, decision: opt.id }))}
                          >
                            <span className="sa-radio" aria-hidden="true" />
                            <span>
                              <strong>{opt.title}</strong>
                              <small>{opt.description}</small>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <label htmlFor="sa-partner-msg" className="sa-msg-label">
                      Message to partner
                    </label>
                    <textarea
                      id="sa-partner-msg"
                      className="sa-msg-input"
                      value={activeReview.message}
                      onChange={(e) => updateActiveReview((cur) => ({ ...cur, message: e.target.value }))}
                    />

                    <button type="button" className="sa-primary-cta" onClick={handleDecisionSubmit}>
                      {ctaLabel}
                    </button>
                    <p className="sa-cta-hint">Approve unlocks once every section is reviewed.</p>
                  </section>

                  <section className="sa-card sa-side-card">
                    <h2 className="sa-side-title">Automatic checks</h2>
                    <div className="sa-auto-list">
                      {STATIC_AUTOMATIC_CHECKS.map((chk) => (
                        <div key={chk.id} className={`sa-auto-item is-${chk.tone}`}>
                          <strong>
                            {chk.tone === 'success' ? (
                              <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                            ) : chk.tone === 'warning' ? (
                              <AlertCircle size={13} strokeWidth={2.4} aria-hidden="true" />
                            ) : (
                              <Info size={13} strokeWidth={2.4} aria-hidden="true" />
                            )}
                            {chk.title}
                          </strong>
                          <span>
                            {chk.id === 'chk-pan'
                              ? `Name matches “${selectedProperty.partnerName.toUpperCase()}”`
                              : chk.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="sa-card sa-side-card">
                    <h2 className="sa-side-title">Reviewer</h2>
                    <div className="sa-reviewer-row">
                      <div className="sa-reviewer-left">
                        <span className="sa-reviewer-avatar" aria-hidden="true">
                          {activeReview.reviewer.initials}
                        </span>
                        <div>
                          <strong>{activeReview.reviewer.name}</strong>
                          <small>{activeReview.reviewer.assignedAt}</small>
                        </div>
                      </div>
                      <button type="button" className="sa-outline-btn" onClick={handleReassign}>
                        Reassign
                      </button>
                    </div>
                  </section>
                </aside>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Fullscreen Media Preview Modal */}
      {fullscreenMediaOpen && activeSection.id === 'photos' && (() => {
        const mediaItems = activeSection.fields;
        const current = mediaItems.find((m) => m.id === selectedMediaId) ?? mediaItems[0];
        if (!current) return null;
        return (
          <div
            className="sa-modal-backdrop"
            role="presentation"
            onMouseDown={() => setFullscreenMediaOpen(false)}
          >
            <div
              className="sa-modal sa-fullscreen-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`${current.label} full screen preview`}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="sa-modal-head">
                <div>
                  <h2>{current.label}</h2>
                  <p>
                    {current.resolution} · {current.fileSize} · Tagged to {current.taggedTo}
                  </p>
                </div>
                <button
                  type="button"
                  className="sa-modal-close"
                  aria-label="Close full screen preview"
                  onClick={() => setFullscreenMediaOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="sa-fullscreen-stage" style={{ background: current.gradient }}>
                {current.mediaType === 'video' && (
                  <span className="sa-media-play is-lg" aria-hidden="true">
                    <Play size={28} fill="currentColor" />
                  </span>
                )}
                <span className="sa-media-caption is-preview">
                  {current.label} · {current.resolution} · {current.fileSize}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Approve & Go Live Confirmation Modal */}
      {approveModalOpen && selectedProperty && (
        <div
          className="sa-modal-backdrop"
          role="presentation"
          onMouseDown={() => setApproveModalOpen(false)}
        >
          <div
            className="sa-modal sa-approve-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-approve-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sa-approve-body">
              <span className="sa-approve-icon" aria-hidden="true">
                <Check size={22} strokeWidth={2.4} />
              </span>

              <div className="sa-approve-head">
                <h2 id="sa-approve-title">Approve and go live?</h2>
                <p>
                  {selectedProperty.name} · {selectedProperty.partnerName}
                </p>
              </div>

              <ul className="sa-approve-checklist">
                <li>
                  <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  <span>
                    All {sections.length} sections reviewed · {totalFlags} open{' '}
                    {totalFlags === 1 ? 'flag' : 'flags'}
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  <span>PAN, GST and bank account verified</span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  <span>32 photos approved · cover photo set</span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  <span>4 room types · 9 rateplans · inventory loaded for 365 days</span>
                </li>
              </ul>

              <div className="sa-approve-options-block">
                <span className="sa-approve-label">Go-live options</span>
                <div className="sa-approve-pills">
                  <button
                    type="button"
                    className={`sa-approve-pill ${approveTiming === 'now' ? 'is-dark' : ''}`}
                    aria-pressed={approveTiming === 'now'}
                    onClick={() => setApproveTiming('now')}
                  >
                    Live now
                  </button>
                  <button
                    type="button"
                    className={`sa-approve-pill ${approveTiming === 'schedule' ? 'is-dark' : ''}`}
                    aria-pressed={approveTiming === 'schedule'}
                    onClick={() => setApproveTiming('schedule')}
                  >
                    Schedule date
                  </button>
                  <button
                    type="button"
                    className={`sa-approve-pill ${approveNewBadge ? 'is-checked' : ''}`}
                    aria-pressed={approveNewBadge}
                    onClick={() => setApproveNewBadge((v) => !v)}
                  >
                    {approveNewBadge && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
                    Add &ldquo;New on TriponX&rdquo; badge
                  </button>
                </div>

                {approveTiming === 'schedule' && (
                  <div className="sa-approve-schedule-row">
                    <label htmlFor="sa-approve-date">Go-live date</label>
                    <input
                      id="sa-approve-date"
                      type="date"
                      className="sa-modal-note-input"
                      value={approveScheduleDate}
                      onChange={(e) => setApproveScheduleDate(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="sa-approve-note-block">
                <label htmlFor="sa-approve-note" className="sa-approve-label">
                  Internal note (partner does not see)
                </label>
                <textarea
                  id="sa-approve-note"
                  className="sa-approve-textarea"
                  value={approveInternalNote}
                  onChange={(e) => setApproveInternalNote(e.target.value)}
                  placeholder="Add an internal review note…"
                />
              </div>

              <div className="sa-approve-foot">
                <button
                  type="button"
                  className="sa-approve-cancel"
                  onClick={() => setApproveModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-approve-publish"
                  onClick={handleConfirmApprove}
                >
                  Approve &amp; publish
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Listing Confirmation Modal */}
      {rejectModalOpen && selectedProperty && (
        <div
          className="sa-modal-backdrop"
          role="presentation"
          onMouseDown={() => setRejectModalOpen(false)}
        >
          <div
            className="sa-modal sa-approve-modal sa-reject-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-reject-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sa-approve-body">
              <span className="sa-reject-icon" aria-hidden="true">
                <X size={20} strokeWidth={2.4} />
              </span>

              <div className="sa-approve-head">
                <h2 id="sa-reject-title">Reject this listing?</h2>
                <p>
                  {selectedProperty.name} · {selectedProperty.partnerName}
                </p>
              </div>

              <div className="sa-approve-options-block">
                <span className="sa-approve-label">Reason (required)</span>
                <div className="sa-approve-pills">
                  {REJECT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className={`sa-approve-pill ${rejectReason === reason ? 'is-dark' : ''}`}
                      aria-pressed={rejectReason === reason}
                      onClick={() => setRejectReason(reason)}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sa-approve-note-block">
                <label htmlFor="sa-reject-msg" className="sa-approve-label">
                  Message to partner
                </label>
                <textarea
                  id="sa-reject-msg"
                  className="sa-approve-textarea"
                  value={rejectMessage}
                  onChange={(e) => setRejectMessage(e.target.value)}
                  placeholder="Explain why this listing is being rejected…"
                />
              </div>

              <div className="sa-approve-options-block">
                <span className="sa-approve-label">After rejection</span>
                <div className="sa-approve-pills">
                  <button
                    type="button"
                    className={`sa-approve-pill ${rejectAfterPolicy === 'block30' ? 'is-dark' : ''}`}
                    aria-pressed={rejectAfterPolicy === 'block30'}
                    onClick={() => setRejectAfterPolicy('block30')}
                  >
                    Block resubmit for 30 days
                  </button>
                  <button
                    type="button"
                    className={`sa-approve-pill ${rejectAfterPolicy === 'allow' ? 'is-dark' : ''}`}
                    aria-pressed={rejectAfterPolicy === 'allow'}
                    onClick={() => setRejectAfterPolicy('allow')}
                  >
                    Allow resubmit
                  </button>
                  <button
                    type="button"
                    className={`sa-approve-pill is-danger-pill ${rejectSuspendPartner ? 'is-danger-on' : ''}`}
                    aria-pressed={rejectSuspendPartner}
                    onClick={() => setRejectSuspendPartner((v) => !v)}
                  >
                    Also suspend partner account
                  </button>
                </div>
              </div>

              {needsSecondAdmin && (
                <div className="sa-reject-warn-banner" role="note">
                  <span className="sa-reject-warn-mark" aria-hidden="true">!</span>
                  <div>
                    <strong>Second admin needed</strong>
                    <span>
                      {rejectReason === 'Documents look fake'
                        ? 'Rejecting with "fake documents" needs approval from another Super Admin.'
                        : 'Suspending a partner account needs approval from another Super Admin.'}
                    </span>
                  </div>
                </div>
              )}

              <div className="sa-approve-foot">
                <button
                  type="button"
                  className="sa-approve-cancel"
                  onClick={() => setRejectModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-reject-submit"
                  onClick={handleConfirmReject}
                >
                  {needsSecondAdmin ? 'Send for 2nd approval' : 'Reject listing'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request Changes Modal (Flagged Fields + Absent Categories List) */}
      {changesModalOpen && selectedProperty && (
        <div
          className="sa-modal-backdrop"
          role="presentation"
          onMouseDown={() => setChangesModalOpen(false)}
        >
          <div
            className="sa-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-req-changes-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sa-modal-head">
              <div>
                <h2 id="sa-req-changes-title">Request changes</h2>
                <p>
                  {selectedProperty.name} · {selectedProperty.partnerName}
                </p>
              </div>
              <button
                type="button"
                className="sa-modal-close"
                aria-label="Close modal"
                onClick={() => setChangesModalOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="sa-modal-body">
              <p className="sa-modal-intro">
                {totalFlags} {totalFlags === 1 ? 'field' : 'fields'} will be sent back. The partner can only edit these.
              </p>

              {/* Flagged Fields List */}
              {flaggedItems.length === 0 ? (
                <div className="sa-modal-empty">
                  No flagged fields selected. You can still send absent categories below or go back to flag fields.
                </div>
              ) : (
                <div className="sa-modal-flags">
                  {flaggedItems.map((item) => (
                    <div key={`${item.sectionId}-${item.fieldId}`} className="sa-modal-flag-item">
                      <div className="sa-modal-flag-top">
                        <div className="sa-modal-flag-title">
                          <Flag size={13} aria-hidden="true" />
                          <div>
                            <strong>{item.label}</strong>
                            <span>{item.sectionTitle}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="sa-modal-remove"
                          onClick={() => setFieldState(item.sectionId, item.fieldId, 'flagged')}
                        >
                          Remove
                        </button>
                      </div>
                      <input
                        type="text"
                        className="sa-modal-note-input"
                        value={item.note}
                        placeholder="Add a short instruction for the partner…"
                        onChange={(e) => updateFieldNote(item.sectionId, item.fieldId, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Absent / Missing Categories Section */}
              <div className="sa-absent-box">
                <div className="sa-absent-head">
                  <div>
                    <strong>Absent categories to send to partner</strong>
                    <span>Partner will be notified to complete these missing sections</span>
                  </div>
                  <span className="sa-absent-count">{selectedAbsentCategories.length} selected</span>
                </div>

                <div className="sa-absent-list">
                  {absentCategories.map((cat) => (
                    <label
                      key={cat.id}
                      className={`sa-absent-chip ${cat.selected ? 'is-selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={cat.selected}
                        onChange={() => toggleAbsentCategory(cat.id)}
                      />
                      <span>{cat.label}</span>
                      <small>{cat.section}</small>
                    </label>
                  ))}
                </div>

                <div className="sa-absent-add">
                  <input
                    type="text"
                    className="sa-modal-note-input"
                    placeholder="Add another absent category (e.g. Pool Safety Rules)…"
                    value={customAbsent}
                    onChange={(e) => setCustomAbsent(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomAbsentCategory();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="sa-outline-btn"
                    onClick={addCustomAbsentCategory}
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* Note on top of email */}
              <label htmlFor="sa-email-note" className="sa-msg-label" style={{ marginTop: 14 }}>
                Note on top of the email
              </label>
              <textarea
                id="sa-email-note"
                className="sa-msg-input"
                value={emailNote}
                onChange={(e) => setEmailNote(e.target.value)}
              />

              {/* Channels & SLA */}
              <div className="sa-modal-channels-row">
                <div className="sa-modal-channels">
                  <label className="sa-check-opt">
                    <input
                      type="checkbox"
                      checked={notifyChannels.email}
                      onChange={(e) => setNotifyChannels((c) => ({ ...c, email: e.target.checked }))}
                    />
                    <span>Email</span>
                  </label>
                  <label className="sa-check-opt">
                    <input
                      type="checkbox"
                      checked={notifyChannels.sms}
                      onChange={(e) => setNotifyChannels((c) => ({ ...c, sms: e.target.checked }))}
                    />
                    <span>SMS</span>
                  </label>
                  <label className="sa-check-opt">
                    <input
                      type="checkbox"
                      checked={notifyChannels.partnerHub}
                      onChange={(e) => setNotifyChannels((c) => ({ ...c, partnerHub: e.target.checked }))}
                    />
                    <span>Partner Hub notice</span>
                  </label>
                </div>
                <span className="sa-reply-sla">
                  Reply needed within <strong>7 days</strong>
                </span>
              </div>
            </div>

            <div className="sa-modal-foot">
              <button
                type="button"
                className="sa-outline-btn sa-modal-back-btn"
                onClick={() => setChangesModalOpen(false)}
              >
                Back to review
              </button>
              <button
                type="button"
                className="sa-warm-cta"
                disabled={totalFlags === 0 && selectedAbsentCategories.length === 0}
                onClick={handleConfirmSendChanges}
              >
                Send {totalFlags} {totalFlags === 1 ? 'change' : 'changes'}
                {selectedAbsentCategories.length > 0 ? ` & ${selectedAbsentCategories.length} absent` : ''} to partner
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
