import { useState } from 'react';
import { Send, Star } from 'lucide-react';
import { PortalModal as Modal } from '../profile/PortalModal.jsx';
import { submitBookingReview } from '../../lib/api/reviews.js';
import { trackFormSubmit } from '../../lib/analytics/monitoringTracker.js';
import { toUserMessage } from '../../lib/api/userMessage.js';

const GUEST_TYPES = [
  { value: 'COUPLE', label: 'Couple' },
  { value: 'FAMILY', label: 'Family' },
  { value: 'GROUP', label: 'Group' },
  { value: 'SOLO', label: 'Solo' },
  { value: 'BUSINESS', label: 'Business' },
];

const CATEGORIES = [
  { key: 'hospitality', label: 'Hospitality' },
  { key: 'cleanliness', label: 'Cleanliness' },
  { key: 'room', label: 'Room' },
  { key: 'location', label: 'Location' },
  { key: 'food', label: 'Food' },
  { key: 'valueForMoney', label: 'Value for Money' },
];

function StarPicker({ value, onChange, label }) {
  return (
    <div style={{ display: 'inline-flex', gap: 4 }} role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((score) => (
        <button
          key={score}
          type="button"
          role="radio"
          aria-checked={value === score}
          aria-label={`${score} star${score === 1 ? '' : 's'}`}
          onClick={() => onChange(score)}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 2,
            cursor: 'pointer',
            color: score <= value ? '#d39424' : '#d0d7d3',
          }}
        >
          <Star size={20} fill={score <= value ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export function ReviewBookingModal({ booking, onClose, onSubmitted }) {
  const [overallRating, setOverallRating] = useState(5);
  const kids = booking.search?.guests?.kids ?? booking.search?.kids ?? 0;
  const adults = booking.search?.guests?.adults ?? booking.search?.adults ?? 2;
  const [guestType, setGuestType] = useState(
    kids > 0 ? 'FAMILY' : adults === 1 ? 'SOLO' : 'COUPLE',
  );
  const [title, setTitle] = useState('');
  const [feedback, setFeedback] = useState('');
  const [categoryRatings, setCategoryRatings] = useState({
    hospitality: 5,
    cleanliness: 5,
    room: 5,
    location: 5,
    food: 4,
    valueForMoney: 5,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = !submitting && title.trim().length >= 3 && feedback.trim().length >= 10;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      await submitBookingReview(booking.reference, {
        overallRating,
        guestType,
        title: title.trim(),
        feedback: feedback.trim(),
        categoryRatings,
      });
      trackFormSubmit({ formName: 'GUEST_REVIEW', moduleName: 'TRIPS', success: true, recordType: 'BOOKING', recordId: booking.reference });
      await onSubmitted();
      onClose();
    } catch (problem) {
      trackFormSubmit({ formName: 'GUEST_REVIEW', moduleName: 'TRIPS', success: false, reason: `API_${problem?.status ?? 'ERROR'}`, recordType: 'BOOKING', recordId: booking.reference });
      setError(toUserMessage(problem, { fallback: 'Could not submit your review. Please try again.' }));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={`Rate your stay at ${booking.hotel.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
        <p className="muted-sm" style={{ margin: 0 }}>
          Booking <span className="ref-code">{booking.reference}</span> · {booking.room.name}
        </p>

        {error && (
          <p className="field-error" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <strong style={{ display: 'block', fontSize: 13 }}>Overall rating <span className="req-mark" aria-hidden="true">*</span></strong>
            <StarPicker value={overallRating} onChange={setOverallRating} label="Overall rating" />
          </div>
          <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            <span>Traveller type <span className="req-mark" aria-hidden="true">*</span></span>
            <select
              value={guestType}
              onChange={(e) => setGuestType(e.target.value)}
              disabled={submitting}
              style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line, #d5ddd8)' }}
            >
              {GUEST_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
          {CATEGORIES.map((cat) => (
            <div key={cat.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 12 }}>
              <span>{cat.label}</span>
              <select
                aria-label={`${cat.label} rating`}
                value={categoryRatings[cat.key]}
                disabled={submitting}
                onChange={(e) =>
                  setCategoryRatings((cur) => ({ ...cur, [cat.key]: Number(e.target.value) }))
                }
                style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--line, #d5ddd8)' }}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} / 5</option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          <span>Review headline (min 3 characters) <span className="req-mark" aria-hidden="true">*</span></span>
          <input
            type="text"
            value={title}
            maxLength={120}
            required
            disabled={submitting}
            placeholder="e.g., Warm hospitality and spotless rooms"
            onChange={(e) => setTitle(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line, #d5ddd8)' }}
          />
        </label>

        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          <span>Your review (min 10 characters) <span className="req-mark" aria-hidden="true">*</span></span>
          <textarea
            rows={4}
            value={feedback}
            maxLength={2000}
            required
            disabled={submitting}
            placeholder="Share what stood out about the room, staff, cleanliness, and location…"
            onChange={(e) => setFeedback(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line, #d5ddd8)', resize: 'vertical' }}
          />
          <small style={{ color: 'var(--muted)' }}>{feedback.length} / 2000 characters</small>
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!canSubmit} aria-busy={submitting}>
            <Send size={14} aria-hidden="true" />
            {submitting ? 'Submitting…' : 'Submit review'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
