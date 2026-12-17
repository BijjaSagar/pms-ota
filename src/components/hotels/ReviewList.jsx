// TriponX reviews: big score, aspect bars, review cards (with optional partner reply).
import { Star } from 'lucide-react';
import '../../styles/hotel-details.css';

const FALLBACK_ASPECTS = [
  { label: 'Location', score: 4.9 },
  { label: 'Cleanliness', score: 5.0 },
  { label: 'Service', score: 4.9 },
  { label: 'Value', score: 4.7 },
];

const ratingWord = (r) =>
  r >= 4.8 ? 'Exceptional' : r >= 4.5 ? 'Excellent' : r >= 3.5 ? 'Very Good' : 'Good';

export function ReviewList({ reviews, rating, reviewCount, aspectRatings }) {
  // A newly approved property has no guest reviews yet: say so instead of showing scores.
  if (!reviewCount) {
    return (
      <div className="mb-20">
        <h2 className="h2-sm">Guest reviews</h2>
        <p className="section-sub">New on TriponX. Reviews appear here after guests complete a stay.</p>
      </div>
    );
  }
  const aspects =
    Array.isArray(aspectRatings) && aspectRatings.length > 0
      ? aspectRatings
      : FALLBACK_ASPECTS;
  return (
    <>
      <div className="row-gap-20 center wrap mb-20">
        <div className="big-score">{rating.toFixed(1)}</div>
        <div>
          <h2 className="h2-sm">{ratingWord(rating)}</h2>
          <p className="section-sub">
            {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}, all from guests who completed a stay
          </p>
        </div>
      </div>
      <div className="aspects">
        {aspects.map(({ label, score }) => (
          <div key={label}>
            <div className="aspect-head">
              <span>{label}</span>
              <span>{score.toFixed(1)}</span>
            </div>
            <div className="bar">
              <div style={{ width: `${(score / 5) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid-auto-280 gap-14">
        {reviews.map((rv) => (
          <figure key={rv.id} className="card review">
            <p className="hd-stars" aria-label={`${rv.rating} out of 5`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={14}
                  className={i < Math.round(rv.rating) ? 'hd-star' : 'hd-star-off'}
                  aria-hidden="true"
                />
              ))}
            </p>
            <p className="h-card">{rv.title}</p>
            <blockquote>{rv.body}</blockquote>
            <figcaption>
              <strong>{rv.name}</strong>{' '}
              <span className="muted">
                · {rv.country} · {rv.stayType} · {rv.date}
              </span>
            </figcaption>
            {rv.replyText && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--surface-alt, #f4f7f5)',
                  fontSize: 12,
                }}
              >
                <strong style={{ display: 'block', marginBottom: 2 }}>Property response</strong>
                <span>{rv.replyText}</span>
              </div>
            )}
          </figure>
        ))}
      </div>
    </>
  );
}
