// Partner Hub > Action Center. Tasks are derived live for the property last opened:
//   - listing gaps from GET /partner/properties/:id/information/content-score (checks with a `task`)
//   - today's operations from GET /partner/properties/:id/bookings (arrivals, departures, pending payment)
//   - tasks and permission requests of the partner's Relationship Manager (GET /partner/rm)
//   - the TriponX partner terms while the current version is not accepted (PartnerAgreementCard)
// Refresh re-reads all; nothing is marked done unless the data says so (or the partner ticks a manager task).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle, ArrowUpRight, CalendarCheck, Check, ChevronDown, Clock3, KeyRound, RefreshCw, ShieldCheck, UserRound,
} from 'lucide-react';
import { ACTION_FAQS } from '../../lib/data/actionCenter.js';
import { getContentScore } from '../../lib/api/properties.js';
import { listPropertyBookings } from '../../lib/api/bookings.js';
import { decidePermission, getManagerItems, markManagerTaskDone, revokePermission } from '../../lib/api/partnerRm.js';
import {
  CURRENT_PROPERTY, PARTNER_PATHS, currentPropertyId, propertyDetailsPath, propertyInformationSectionPath,
} from './paths.js';
import '../../styles/partner-action-center.css';
import '../../styles/partner.css';
import { toUserMessage } from '../../lib/api/userMessage.js';
import { PartnerAgreementCard } from './PartnerAgreementCard.jsx';

const SECTION_LABEL = {
  basic: 'Basic info', location: 'Location', amenities: 'Amenities', rooms: 'Rooms & rate plans', photos: 'Photos & videos', policies: 'Rules & policies',
};

/** Partner Hub page a manager's task opens (ids from the RM console). */
function managerLinkPath(link, propertyId) {
  const view = { overview: 'overview', bookings: 'bookings', rates: 'rates-inventory', 'property-information': 'property-information', reviews: 'reviews', analytics: 'analytics' }[link];
  if (view) return propertyDetailsPath(propertyId, view);
  return { payments: PARTNER_PATHS.payments, promotions: PARTNER_PATHS.marginOffers, reports: PARTNER_PATHS.reports }[link] ?? null;
}

const shortDate = (iso) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** "From your Relationship Manager": tasks to tick off and permission requests to decide. */
function ManagerCategory({ data, error, firstLoad, open, onToggle, onChanged, navigate }) {
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');
  const act = async (key, run) => {
    setBusy(key);
    setActionError('');
    try {
      await run();
      await onChanged();
    } catch (err) {
      setActionError(toUserMessage(err, { fallback: 'Could not save. Please try again.' }));
    } finally {
      setBusy('');
    }
  };
  const tasks = data?.tasks ?? [];
  const permissions = data?.permissions ?? [];
  const count = tasks.length + permissions.filter((p) => p.status === 'REQUESTED').length;
  const manager = data?.manager;
  return (
    <article className={`ac-category ac-manager ${open ? 'is-open' : ''}`}>
      <button type="button" className="ac-category-head" aria-expanded={open} aria-controls="ac-category-manager" onClick={onToggle}>
        <span className="ac-category-icon"><UserRound size={19} aria-hidden="true" /></span>
        <span className="ac-category-copy">
          <strong>From your Relationship Manager</strong>
          <small>{manager ? `${manager.name}${manager.phone ? ` · ${manager.phone}` : ''} · ${manager.email}` : 'Tasks and requests from TriponX.'}</small>
        </span>
        <span className="ac-count">{firstLoad ? '…' : plural(count, 'task')}</span>
        <ChevronDown size={18} aria-hidden="true" className={`ac-chevron ${open ? 'is-open' : ''}`} />
      </button>
      {open ? (
        <div className="ac-task-list" id="ac-category-manager">
          {error || actionError ? (
            <div className="pi-notice is-error" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{actionError || error}</span></div>
          ) : null}
          {firstLoad ? <p className="ac-sub" role="status">Loading…</p> : null}
          {!firstLoad && !error && count === 0 && permissions.length === 0 ? <p className="ac-sub">Nothing from your manager right now.</p> : null}
          {permissions.map((p) => (
            <div className="ac-task ac-task-permission" key={p.id}>
              <div className="ac-task-top">
                <span className="ac-task-icon"><KeyRound size={18} aria-hidden="true" /></span>
                <span className={`ac-chip ac-priority ${p.status === 'REQUESTED' ? 'high' : 'low'}`}>{p.status === 'REQUESTED' ? 'Your decision' : 'Allowed'}</span>
              </div>
              <h3>{p.status === 'REQUESTED' ? `${p.requestedBy} asks to edit ${p.property.name}` : `${p.requestedBy} may edit ${p.property.name}`}</h3>
              <p>
                {p.sections.map((x) => SECTION_LABEL[x] ?? x).join(', ')} · {p.status === 'REQUESTED' ? `for ${plural(p.days, 'day')}` : `until ${new Date(p.validUntil).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`}
              </p>
              <p className="ac-quote">“{p.reason}”</p>
              {p.edits?.length ? (
                <div className="ac-edits">
                  <strong>Changes made on this permission</strong>
                  <ul>
                    {p.edits.slice(0, 5).map((x, i) => (
                      <li key={`${x.at}-${i}`}>
                        {SECTION_LABEL[x.section] ?? 'Property'} · edited by {x.by} at {new Date(x.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      </li>
                    ))}
                  </ul>
                  {p.edits.length > 5 ? <small>and {p.edits.length - 5} more</small> : null}
                </div>
              ) : null}
              <div className="ac-task-foot">
                {p.status === 'REQUESTED' ? (
                  <>
                    <button type="button" className="ac-action" disabled={Boolean(busy)} onClick={() => act(`allow-${p.id}`, () => decidePermission(p.id, true))}>
                      {busy === `allow-${p.id}` ? 'Saving…' : `Allow for ${plural(p.days, 'day')}`}
                    </button>
                    <button type="button" className="ac-action is-quiet" disabled={Boolean(busy)} onClick={() => act(`decline-${p.id}`, () => decidePermission(p.id, false))}>
                      {busy === `decline-${p.id}` ? 'Saving…' : 'Decline'}
                    </button>
                  </>
                ) : (
                  <button type="button" className="ac-action is-quiet" disabled={Boolean(busy)} onClick={() => act(`revoke-${p.id}`, () => revokePermission(p.id))}>
                    {busy === `revoke-${p.id}` ? 'Saving…' : 'End now'}
                  </button>
                )}
              </div>
            </div>
          ))}
          {tasks.map((t) => {
            const to = t.link ? managerLinkPath(t.link, t.propertyId) : null;
            return (
              <div className="ac-task" key={t.id}>
                <div className="ac-task-top">
                  <span className="ac-task-icon"><ArrowUpRight size={18} aria-hidden="true" /></span>
                  <span className={`ac-chip ac-priority ${t.late ? 'high' : 'medium'}`}>{t.late ? 'Late · ' : ''}Due {shortDate(t.due)}</span>
                </div>
                <h3>{t.title}</h3>
                <p>{t.body}</p>
                <p className="ac-task-meta">{t.property ? `${t.property} · ` : ''}from {t.setBy}</p>
                <div className="ac-task-foot">
                  {to ? (
                    <button type="button" className="ac-action is-quiet" onClick={() => navigate(to)}>Open page <ArrowUpRight size={15} aria-hidden="true" /></button>
                  ) : null}
                  <button type="button" className="ac-action" disabled={Boolean(busy)} onClick={() => act(`done-${t.id}`, () => markManagerTaskDone(t.id))}>
                    <Check size={15} aria-hidden="true" /> {busy === `done-${t.id}` ? 'Saving…' : 'Mark as done'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Bigger content-score gaps first. */
const priorityFor = (missing) => (missing >= 3 ? 'High' : missing >= 1.5 ? 'Medium' : 'Low');
const PRIORITY_ORDER = { High: 0, Medium: 1, Low: 2 };

function contentTasks(score, propertyId) {
  return (score?.areas ?? []).flatMap((area) => (area.checks ?? [])
    .filter((check) => check.task && check.earned < check.points)
    .map((check) => {
      const missing = Math.round((check.points - check.earned) * 10) / 10;
      return {
        id: `content-${area.id}-${check.id}`,
        title: check.label,
        description: `${check.task} (+${missing} content score point${missing === 1 ? '' : 's'})`,
        priority: priorityFor(missing),
        actionLabel: `Open ${area.label}`,
        to: propertyInformationSectionPath(propertyId, area.sectionId),
      };
    }))
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
}

function bookingTasks(data, propertyId) {
  const stats = data?.stats;
  if (!stats) return [];
  const pending = (data.bookings ?? []).filter((b) => b.status === 'Pending').length;
  const tasks = [];
  if (stats.arrivalsToday > 0) {
    tasks.push({
      id: 'arrivals-today',
      title: `Check in ${plural(stats.arrivalsToday, 'arrival')} due today`,
      description: 'Guests arriving today are not checked in yet.',
      priority: 'High',
      actionLabel: 'View check-ins',
      to: propertyDetailsPath(propertyId, 'check-ins'),
    });
  }
  if (stats.departuresToday > 0) {
    tasks.push({
      id: 'departures-today',
      title: `Check out ${plural(stats.departuresToday, 'guest')} leaving today`,
      description: 'Checked-in guests are due to leave today.',
      priority: 'Medium',
      actionLabel: 'View check-outs',
      to: propertyDetailsPath(propertyId, 'check-outs'),
    });
  }
  if (pending > 0) {
    tasks.push({
      id: 'pending-payment',
      title: `${plural(pending, 'booking')} awaiting payment`,
      description: 'These bookings are not confirmed until the guest’s payment goes through.',
      priority: 'Low',
      actionLabel: 'View bookings',
      to: propertyDetailsPath(propertyId, 'bookings'),
    });
  }
  return tasks;
}

export function ActionCenter() {
  const navigate = useNavigate();
  const propertyId = currentPropertyId();
  const hasProperty = Boolean(propertyId) && propertyId !== CURRENT_PROPERTY;
  const [score, setScore] = useState(null);
  const [bookings, setBookings] = useState(null);
  const [loading, setLoading] = useState(hasProperty);
  const [manager, setManager] = useState(null);
  const [errors, setErrors] = useState({ score: '', bookings: '', manager: '' });
  const [refreshedAt, setRefreshedAt] = useState(null);
  const [openCategories, setOpenCategories] = useState({ manager: true, 'listing-quality': true, operations: true });
  const [openFaqs, setOpenFaqs] = useState({ 'how-works': true });
  const requestRef = useRef({ id: 0, controller: null });

  const load = useCallback(async () => {
    if (!hasProperty) return;
    requestRef.current.controller?.abort();
    const controller = new AbortController();
    const id = requestRef.current.id + 1;
    requestRef.current = { id, controller };
    const stale = () => controller.signal.aborted || requestRef.current.id !== id;
    setLoading(true);
    const [scoreResult, bookingsResult, managerResult] = await Promise.allSettled([
      getContentScore(propertyId),
      listPropertyBookings(propertyId, { signal: controller.signal }),
      getManagerItems(propertyId, { signal: controller.signal }),
    ]);
    if (stale()) return;
    const message = (result, fallback) => (result.status === 'rejected' ? toUserMessage(result.reason, { fallback }) : '');
    if (scoreResult.status === 'fulfilled') setScore(scoreResult.value);
    if (bookingsResult.status === 'fulfilled') setBookings(bookingsResult.value);
    if (managerResult.status === 'fulfilled') setManager(managerResult.value);
    setErrors({
      score: message(scoreResult, 'Could not load your content score.'),
      bookings: message(bookingsResult, 'Could not load today’s bookings.'),
      manager: message(managerResult, 'Could not load the tasks of your manager.'),
    });
    setRefreshedAt(new Date());
    setLoading(false);
  }, [hasProperty, propertyId]);

  useEffect(() => {
    load();
    const current = requestRef;
    return () => current.current.controller?.abort();
  }, [load]);

  const categories = useMemo(() => [
    {
      id: 'listing-quality',
      title: 'Improve listing quality',
      summary: score ? `Content score ${score.total} / 100 (${score.level}).` : 'Complete the details guests look for.',
      Icon: ShieldCheck,
      tasks: contentTasks(score, propertyId),
      error: errors.score,
      empty: 'Your listing content is complete. Nothing to do here.',
    },
    {
      id: 'operations',
      title: 'Today’s bookings',
      summary: bookings?.stats ? `Hotel date ${bookings.stats.today}.` : 'Arrivals, departures and unpaid bookings.',
      Icon: CalendarCheck,
      tasks: bookingTasks(bookings, propertyId),
      error: errors.bookings,
      empty: 'No arrivals, departures or unpaid bookings need attention today.',
    },
  ], [score, bookings, errors, propertyId]);

  const managerCount = (manager?.tasks.length ?? 0) + (manager?.permissions ?? []).filter((p) => p.status === 'REQUESTED').length;
  const showManager = Boolean(manager?.manager || managerCount || manager?.permissions?.length || errors.manager);
  const allTasks = categories.flatMap((c) => c.tasks);
  const actionsNeeded = allTasks.length + managerCount;
  const highPriorityCount = allTasks.filter((t) => t.priority === 'High').length;
  const firstLoad = loading && !refreshedAt;

  const toggleCategory = (id) => setOpenCategories((current) => ({ ...current, [id]: !current[id] }));
  const toggleFaq = (id) => setOpenFaqs((current) => ({ ...current, [id]: !current[id] }));

  return (
    <div className="ac-page">
      <header className="ac-head">
        <div>
          <h1 className="ac-title">Action Center</h1>
          <p className="ac-sub">Things to do for your property, worked out from your live listing and booking data.</p>
        </div>
        <button type="button" className="ac-refresh" data-track-action="REFRESH_ACTION_CENTER" data-track-module="PARTNER_ACTION_CENTER" onClick={load} disabled={!hasProperty || loading}>
          <RefreshCw size={15} aria-hidden="true" />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <PartnerAgreementCard />

      {!hasProperty ? (
        <div className="pi-notice is-info" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <span>Open one of your properties first to see its actions. <Link to={PARTNER_PATHS.properties}>Your properties</Link></span>
        </div>
      ) : (
        <section className="ac-summary" aria-label="Action Center summary">
          <div className="ac-summary-item">
            <span className="ac-summary-label">Actions needed</span>
            <strong>{firstLoad ? '–' : actionsNeeded}</strong>
          </div>
          <div className="ac-summary-item">
            <span className="ac-summary-label">High priority</span>
            <strong>{firstLoad ? '–' : highPriorityCount}</strong>
          </div>
          <div className="ac-summary-item ac-summary-time" aria-live="polite">
            <Clock3 size={15} aria-hidden="true" />
            <span>{refreshedAt ? `Checked ${refreshedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Checking…'}</span>
          </div>
        </section>
      )}

      <div className="ac-layout">
        {hasProperty ? (
          <section className="ac-board" aria-label="Recommended actions" aria-busy={loading}>
            {showManager ? (
              <ManagerCategory
                data={manager}
                error={errors.manager}
                firstLoad={firstLoad}
                open={openCategories.manager}
                onToggle={() => toggleCategory('manager')}
                onChanged={load}
                navigate={navigate}
              />
            ) : null}
            {categories.map((category) => {
              const { Icon } = category;
              const open = openCategories[category.id];
              const contentId = `ac-category-${category.id}`;
              return (
                <article className={`ac-category ${open ? 'is-open' : ''}`} key={category.id}>
                  <button type="button" className="ac-category-head"
                    aria-expanded={open} aria-controls={contentId}
                    onClick={() => toggleCategory(category.id)}>
                    <span className="ac-category-icon"><Icon size={19} aria-hidden="true" /></span>
                    <span className="ac-category-copy">
                      <strong>{category.title}</strong>
                      <small>{category.summary}</small>
                    </span>
                    <span className="ac-count">{firstLoad ? '…' : plural(category.tasks.length, 'task')}</span>
                    <ChevronDown size={18} aria-hidden="true" className={`ac-chevron ${open ? 'is-open' : ''}`} />
                  </button>

                  {open ? (
                    <div className="ac-task-list" id={contentId}>
                      {category.error ? (
                        <div className="pi-notice is-error" role="alert">
                          <AlertCircle size={16} aria-hidden="true" /><span>{category.error}</span>
                        </div>
                      ) : null}
                      {firstLoad ? <p className="ac-sub" role="status">Loading…</p> : null}
                      {!firstLoad && !category.error && category.tasks.length === 0 ? (
                        <p className="ac-sub">{category.empty}</p>
                      ) : null}
                      {category.tasks.map((task) => (
                        <div className="ac-task" key={task.id}>
                          <div className="ac-task-top">
                            <span className="ac-task-icon"><ArrowUpRight size={18} aria-hidden="true" /></span>
                            <span className={`ac-chip ac-priority ${task.priority.toLowerCase()}`}>{task.priority} priority</span>
                          </div>
                          <h3>{task.title}</h3>
                          <p>{task.description}</p>
                          <div className="ac-task-foot">
                            <button type="button" className="ac-action" data-track-action="ACTION_CENTER_TASK" data-track-module="PARTNER_ACTION_CENTER" data-track-label={task.title} data-track-record-type="TASK" data-track-record-id={task.id} onClick={() => navigate(task.to)}>
                              {task.actionLabel}
                              <ArrowUpRight size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </section>
        ) : <div />}

        <aside className="ac-rail" aria-label="Action Center information">
          <div className="ac-info-card">
            <div className="ac-info-head">
              <span>Actions needed</span>
              <strong>{hasProperty && !firstLoad ? actionsNeeded : '–'}</strong>
            </div>
            <div className="ac-info-body">
              <h2>Action Center information</h2>
              <p className="ac-info-lead">Short answers to help you use the Action Center.</p>

              <div className="ac-faq">
                {ACTION_FAQS.map((faq) => {
                  const open = Boolean(openFaqs[faq.id]);
                  const contentId = `ac-faq-${faq.id}`;
                  return (
                    <div className={`ac-faq-item ${open ? 'is-open' : ''}`} key={faq.id}>
                      <button type="button" className="ac-faq-q"
                        aria-expanded={open} aria-controls={contentId}
                        onClick={() => toggleFaq(faq.id)}>
                        <span>{faq.question}</span>
                        <ChevronDown size={16} aria-hidden="true" className={`ac-chevron ${open ? 'is-open' : ''}`} />
                      </button>
                      {open ? (
                        <div className="ac-faq-a" id={contentId}>
                          {faq.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                          {faq.points.length ? (
                            <ul>{faq.points.map((point) => <li key={point}>{point}</li>)}</ul>
                          ) : null}
                          {faq.note ? <p className="ac-faq-note">{faq.note}</p> : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
