// "Changes needed" / "Rejected" banner and the admin note shown under a flagged field (see lib/reviewFlags.js).
import { AlertTriangle, ArrowRight, Flag, XCircle } from 'lucide-react';
import { PROPERTY_INFO_SECTIONS } from '../../lib/data/partner.js';
import { REVIEW_STEPS, flagsByStep, reviewFlags } from '../../lib/reviewFlags.js';
import '../../styles/review-flags.css';

const STEP_LABEL = { ...Object.fromEntries(PROPERTY_INFO_SECTIONS.map(({ id, label }) => [id, label])), other: 'Other' };
const dateOf = (iso) => {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date) : '';
};

/** Admin note under a flagged field. Renders nothing without a flag. */
export function FlagNote({ flag, className = '' }) {
  if (!flag) return null;
  return (
    <span className={`rf-note ${className}`} role="note">
      <Flag size={13} aria-hidden="true" />
      <span><strong>TriponX:</strong> {flag.note || 'Please check this.'}</span>
    </span>
  );
}

/**
 * Top of the wizard. `review` from reviewOf(property); `fallbackNote` = property.reviewNote (older data without review).
 * Lists every flag (label + note) by step so nothing is hidden, even a field the page cannot point at.
 */
// `onlySteps`: show just these steps' fixes (the step on screen), without links to other steps.
export function ReviewBanner({ review, status, fallbackNote, onOpenStep, onlySteps = null }) {
  const rejected = review ? review.decision === 'REJECT' : status === 'REJECTED';
  const message = review?.message || fallbackNote;
  if (!review && !message) return null;
  const groups = flagsByStep(review);
  const steps = [...REVIEW_STEPS, 'other'].filter((step) => groups[step].length && (!onlySteps || onlySteps.includes(step)));
  const flags = onlySteps ? steps.flatMap((step) => groups[step]) : reviewFlags(review);
  const reviewed = dateOf(review?.decidedAt);
  const Icon = rejected ? XCircle : AlertTriangle;

  return (
    <section className={`rf-banner ${rejected ? 'is-rejected' : ''}`} aria-label={rejected ? 'Rejected' : 'Changes needed'}>
      <div className="rf-banner-head">
        <span className="rf-banner-icon"><Icon size={20} aria-hidden="true" /></span>
        <div className="rf-banner-text">
          <strong className="rf-banner-title">
            {rejected ? 'Rejected' : 'Changes needed'}
            {!rejected && flags.length > 0 && <span className="rf-count">{flags.length} to fix</span>}
          </strong>
          {reviewed && <small>Reviewed by TriponX on {reviewed}{review?.round ? ` · round ${review.round}` : ''}</small>}
        </div>
      </div>
      {message && <p className="rf-banner-message">{message}</p>}
      {steps.length > 0 && (
        <div className="rf-banner-groups">
          {steps.map((step) => (
            <div key={step} className="rf-group">
              {onOpenStep && step !== 'other' ? (
                <button type="button" className="rf-group-head" onClick={() => onOpenStep(step)}>
                  {STEP_LABEL[step]}<span className="rf-count">Fix {groups[step].length}</span><ArrowRight size={14} aria-hidden="true" />
                </button>
              ) : (
                <span className="rf-group-head">{STEP_LABEL[step]}<span className="rf-count">Fix {groups[step].length}</span></span>
              )}
              <ul>
                {groups[step].map((flag) => (
                  <li key={flag.fieldKey}><strong>{flag.label}</strong>{flag.note ? <> · {flag.note}</> : null}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {!rejected && (
        <p className="rf-banner-hint">
          {onlySteps
            ? <>Fix the highlighted details below and press <strong>Save</strong>. When every flagged step is saved, the property goes back to TriponX for review on its own.</>
            : <>Fix the highlighted details and press <strong>Save</strong> in that step. When every flagged step is saved, the property goes back to TriponX for review on its own.</>}
        </p>
      )}
    </section>
  );
}

/** Short version for a "Your properties" card. */
export function ReviewCardNote({ review, status, fallbackNote }) {
  const rejected = review ? review.decision === 'REJECT' : status === 'REJECTED';
  const message = review?.message || fallbackNote;
  if (!review && !message) return null;
  const count = reviewFlags(review).length;
  return (
    <div className={`rf-card ${rejected ? 'is-rejected' : ''}`}>
      <strong className="rf-card-title">
        {rejected ? <XCircle size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
        {rejected ? 'Rejected' : 'Changes needed'}
        {!rejected && count > 0 && <span className="rf-count">{count} to fix</span>}
      </strong>
      {message && <p>{message}</p>}
    </div>
  );
}
