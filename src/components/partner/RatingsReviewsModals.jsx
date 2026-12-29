import { useEffect, useState } from 'react';
import { ExternalLink, Info, Send, Trash2 } from 'lucide-react';
import { PortalModal } from '../profile/PortalModal.jsx';
import { getReviewQrDataUrl } from '../../lib/utils/reviewQr.js';

function useQrDataUrl(value) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setSrc('');
    setError('');
    getReviewQrDataUrl(value)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setError('QR code could not be generated.');
      });
    return () => {
      active = false;
    };
  }, [value]);

  return { src, error };
}

export function QrCodeModal({ url, onClose }) {
  const { src, error } = useQrDataUrl(url);

  return (
    <PortalModal title="Get Review QR Code" onClose={onClose}>
      <div className="rr-modal">
        <div className="rr-qr-layout">
          <div className="rr-qr-frame">
            {src ? (
              <img src={src} alt="QR code for the guest review collection link" />
            ) : (
              <span>{error || 'Generating QR…'}</span>
            )}
          </div>
          <div className="rr-qr-copy">
            <h3>Collect reviews from guests</h3>
            <p>
              Show this QR code at the front desk or include it in a post-stay message so checked-out guests can rate their stay on TriponX.
            </p>
            <p className="rr-qr-url">{url}</p>
            <a className="btn btn-light btn-sm" href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} aria-hidden="true" />
              Open review link
            </a>
          </div>
        </div>
      </div>
    </PortalModal>
  );
}

export function RatingsInfoModal({ points, onClose }) {
  return (
    <PortalModal title="Know How Ratings and Reviews Work" onClose={onClose}>
      <div className="rr-modal">
        <div className="rr-info-intro">
          <Info size={18} aria-hidden="true" />
          <p>
            Ratings and reviews are collected from verified stays and grouped by channel so you can track guest sentiment accurately.
          </p>
        </div>
        <ul className="rr-info-list">
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>
    </PortalModal>
  );
}

export function ReplyModal({ review, busy, error, onClose, onSubmit, onDelete }) {
  const [text, setText] = useState(review.replyText || '');
  const canSend = !busy && text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    onSubmit(review.id, text.trim());
  };

  return (
    <PortalModal title={review.replied ? 'Edit Reply' : 'Reply to Guest'} onClose={onClose}>
      <div className="rr-modal">
        <div className="rr-reply-context">
          <span className={`rr-brand is-${review.brand}`}>{review.shortName}</span>
          <div>
            <strong>{review.guestName}</strong>
            <span>
              {review.title} · {review.bookingId}
            </span>
          </div>
        </div>
        <blockquote>{review.feedback}</blockquote>
        {error && (
          <div className="pi-notice is-error" role="alert">
            {error}
          </div>
        )}
        <label className="rr-reply-field">
          <span>Your response <span className="req-mark" aria-hidden="true">*</span></span>
          <textarea
            rows="5"
            value={text}
            maxLength={2000}
            disabled={busy}
            placeholder="Thank the guest and share any action you are taking…"
            onChange={(event) => setText(event.target.value)}
          />
          <small className="muted-xs">{text.length} / 2000 characters</small>
        </label>
        <div className="rr-modal-actions">
          {review.replied && onDelete && (
            <button
              type="button"
              className="btn btn-light btn-sm"
              disabled={busy}
              onClick={() => onDelete(review.id)}
            >
              <Trash2 size={14} aria-hidden="true" />
              Remove Reply
            </button>
          )}
          <button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-dark btn-sm"
            disabled={!canSend}
            aria-busy={busy}
            onClick={send}
          >
            <Send size={14} aria-hidden="true" />
            {busy ? 'Saving…' : 'Save Reply'}
          </button>
        </div>
      </div>
    </PortalModal>
  );
}
