import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Info, QrCode, RefreshCw } from 'lucide-react';
import { currentPropertyId, routePropertyId } from './paths.js';
import { RatingsOverview } from './RatingsOverview.jsx';
import { ReviewsManagement } from './ReviewsManagement.jsx';
import { QrCodeModal, RatingsInfoModal, ReplyModal } from './RatingsReviewsModals.jsx';
import {
  deletePropertyReviewReply,
  getPropertyReviews,
  savePropertyReviewReply,
} from '../../lib/api/reviews.js';
import {
  GUEST_TYPE_OPTIONS,
  INITIAL_REVIEW_FILTERS,
  RATING_OPTIONS,
  REPLY_OPTIONS,
  REVIEW_INFO_POINTS,
} from '../../lib/data/ratingsReviews.js';
import { downloadReviewsPdf } from '../../lib/utils/reviewsPdf.js';
import { getReviewQrDataUrl } from '../../lib/utils/reviewQr.js';
import '../../styles/partner-properties.css';
import '../../styles/partner-reviews.css';
import { toUserMessage } from '../../lib/api/userMessage.js';

const PAGE_SIZE = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const POSTED_ON_OPTIONS = [
  { value: 'all', label: 'All dates' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
];

const labelOf = (entries, value) =>
  entries.find((entry) => entry.value === value)?.label ?? value;

function matchesPostedOn(postedOn, range) {
  if (range === 'all') return true;
  const days = Number(range);
  if (!Number.isFinite(days)) return true;
  const date = new Date(`${postedOn}T12:00:00`);
  const now = new Date();
  return date.getTime() >= now.getTime() - days * DAY_MS;
}

function matchesKeywords(review, selectedKeywords) {
  if (selectedKeywords.length === 0) return true;
  return selectedKeywords.some((key) => {
    const divider = key.indexOf(':');
    const brand = key.slice(0, divider);
    const keyword = key.slice(divider + 1);
    return review.brand === brand && review.keywords.includes(keyword);
  });
}

function matchesFilters(review, query, filters, selectedKeywords) {
  const search = query.trim().toLowerCase();
  const matchesSearch =
    !search ||
    review.bookingId.toLowerCase().includes(search) ||
    review.guestName.toLowerCase().includes(search);
  const matchesRating =
    filters.rating === 'all' || Math.round(review.rating) === Number(filters.rating);
  return (
    matchesSearch &&
    matchesPostedOn(review.postedOn, filters.postedOn) &&
    matchesRating &&
    (filters.brand === 'all' || review.brand === filters.brand) &&
    (filters.reply === 'all' ||
      (filters.reply === 'replied' ? review.replied : !review.replied)) &&
    (filters.guestType === 'All guest types' || review.guestType === filters.guestType) &&
    (filters.roomName === 'All rooms' || review.roomName === filters.roomName) &&
    matchesKeywords(review, selectedKeywords)
  );
}

export function PropertyRatingsReviews({ property }) {
  const { propertyId: routeParam } = useParams();
  const propertyId = routePropertyId(routeParam);
  const id = property?.id || currentPropertyId(propertyId);

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(INITIAL_REVIEW_FILTERS);
  const [selectedKeywords, setSelectedKeywords] = useState([]);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [page, setPage] = useState(1);
  const [qrOpen, setQrOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [replyReview, setReplyReview] = useState(null);
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  // Only the newest load may update the screen (switching property, Refresh, after a reply …).
  const loadRequestRef = useRef(0);
  useEffect(() => () => { loadRequestRef.current += 1; }, []); // unmounted: ignore late answers

  const load = useCallback(async () => {
    if (!id) return;
    const requestId = ++loadRequestRef.current;
    const stale = () => requestId !== loadRequestRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const payload = await getPropertyReviews(id);
      if (stale()) return;
      setData(payload);
    } catch (problem) {
      if (stale()) return;
      setLoadError(toUserMessage(problem, { fallback: 'Could not load ratings and reviews.' }));
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const reviews = data?.reviews ?? [];
  const summaries = data?.channels ?? [];
  const keywordGroups = data?.keywordGroups ?? [];
  const totalReviews = data?.totalReviews ?? 0;

  const brandOptions = useMemo(() => {
    const dynamic = summaries.map((s) => ({ value: s.id, label: s.name }));
    return [{ value: 'all', label: 'All brands' }, ...dynamic];
  }, [summaries]);

  const roomOptions = useMemo(
    () => ['All rooms', ...(data?.roomNames ?? [])],
    [data?.roomNames],
  );

  const filterOptions = useMemo(
    () => ({
      postedOn: POSTED_ON_OPTIONS,
      rating: RATING_OPTIONS,
      brand: brandOptions,
      reply: REPLY_OPTIONS,
      guestType: GUEST_TYPE_OPTIONS,
      roomName: roomOptions,
    }),
    [brandOptions, roomOptions],
  );

  const filteredReviews = useMemo(
    () => reviews.filter((review) => matchesFilters(review, query, filters, selectedKeywords)),
    [reviews, query, filters, selectedKeywords],
  );

  const pages = Math.max(1, Math.ceil(filteredReviews.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const pagedReviews = filteredReviews.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const reviewUrl =
    typeof window === 'undefined'
      ? ''
      : `${window.location.origin}/trips?reviewProperty=${encodeURIComponent(id)}`;
  const propertyName =
    data?.propertyName || property?.propertyName || property?.name || 'this property';

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const toggleKeyword = (key) => {
    setSelectedKeywords((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
    setPage(1);
  };

  const toggleGroup = (groupId) =>
    setExpandedGroups((current) => ({ ...current, [groupId]: !current[groupId] }));

  const clearAll = () => {
    setQuery('');
    setFilters(INITIAL_REVIEW_FILTERS);
    setSelectedKeywords([]);
    setExpandedGroups({});
    setPage(1);
  };

  const openReply = (review) => {
    setReplyError('');
    setReplyReview(review);
  };

  const saveReply = async (reviewId, replyText) => {
    setReplyBusy(true);
    setReplyError('');
    try {
      await savePropertyReviewReply(id, reviewId, replyText);
      setReplyReview(null);
      await load();
    } catch (problem) {
      setReplyError(toUserMessage(problem, { fallback: 'Could not save reply.' }));
    } finally {
      setReplyBusy(false);
    }
  };

  const removeReply = async (reviewId) => {
    setReplyBusy(true);
    setReplyError('');
    try {
      await deletePropertyReviewReply(id, reviewId);
      setReplyReview(null);
      await load();
    } catch (problem) {
      setReplyError(toUserMessage(problem, { fallback: 'Could not remove reply.' }));
    } finally {
      setReplyBusy(false);
    }
  };

  const pdfFilters = {
    Search: query.trim() || 'All booking IDs',
    'Posted On': labelOf(POSTED_ON_OPTIONS, filters.postedOn),
    Rating: labelOf(RATING_OPTIONS, filters.rating),
    Brand: labelOf(brandOptions, filters.brand),
    'Type of Reply': labelOf(REPLY_OPTIONS, filters.reply),
    'Guest Type': filters.guestType,
    'Room Name': filters.roomName,
    Keywords:
      selectedKeywords.map((key) => key.slice(key.indexOf(':') + 1)).join(', ') || 'All keywords',
  };

  const convertToPdf = async () => {
    setPdfBusy(true);
    setPdfError('');
    try {
      let qrDataUrl = '';
      try {
        qrDataUrl = await getReviewQrDataUrl(reviewUrl);
      } catch {
        qrDataUrl = '';
      }
      await downloadReviewsPdf({
        propertyName,
        summaries,
        totalReviews,
        filters: pdfFilters,
        reviews: filteredReviews,
        qrDataUrl,
      });
    } catch {
      setPdfError('We could not create the PDF. Please try again.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="rr-page">
      <header className="rr-head">
        <div>
          <span className="rr-eyebrow">Reputation management</span>
          <h2 className="rr-title">Ratings &amp; Reviews</h2>
          <p className="rr-sub">
            All ratings and reviews received by your property.
            {data?.pendingReviewBookings > 0 &&
              ` ${data.pendingReviewBookings} checked-out ${data.pendingReviewBookings === 1 ? 'stay is' : 'stays are'} awaiting a guest review.`}
          </p>
        </div>
        <div className="rr-head-actions">
          <button
            type="button"
            className="btn btn-light btn-sm"
            disabled={loading}
            onClick={load}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" className="btn btn-light btn-sm" onClick={() => setQrOpen(true)}>
            <QrCode size={14} aria-hidden="true" />
            Get Review QR Code
          </button>
          <button type="button" className="btn btn-light btn-sm" onClick={() => setInfoOpen(true)}>
            <Info size={14} aria-hidden="true" />
            Know How Ratings and Reviews Work
          </button>
          <button
            type="button"
            className="btn btn-dark btn-sm"
            disabled={pdfBusy || !data}
            aria-busy={pdfBusy}
            onClick={convertToPdf}
          >
            <Download size={14} aria-hidden="true" />
            {pdfBusy ? 'Preparing…' : 'Convert to PDF'}
          </button>
        </div>
      </header>

      {pdfError && (
        <div className="pi-notice is-error" role="alert"><span>{pdfError}</span></div>
      )}
      {loadError && (
        <div className="pi-notice is-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-light btn-sm" onClick={load}>
            Try again
          </button>
        </div>
      )}

      {!data && !loadError ? (
        <div className="rr-empty" role="status">
          Loading ratings and reviews…
        </div>
      ) : (
        data && (
          <>
            <RatingsOverview summaries={summaries} />

            <ReviewsManagement
              totalReviews={totalReviews}
              filteredCount={filteredReviews.length}
              query={query}
              filters={filters}
              selectedKeywords={selectedKeywords}
              expandedGroups={expandedGroups}
              keywordGroups={keywordGroups}
              page={safePage}
              pages={pages}
              reviews={pagedReviews}
              options={filterOptions}
              onQueryChange={(value) => {
                setQuery(value);
                setPage(1);
              }}
              onFilterChange={updateFilter}
              onToggleKeyword={toggleKeyword}
              onToggleGroup={toggleGroup}
              onClearAll={clearAll}
              onPageChange={setPage}
              onReply={openReply}
            />
          </>
        )
      )}

      {qrOpen && <QrCodeModal url={reviewUrl} onClose={() => setQrOpen(false)} />}
      {infoOpen && <RatingsInfoModal points={REVIEW_INFO_POINTS} onClose={() => setInfoOpen(false)} />}
      {replyReview && (
        <ReplyModal
          review={replyReview}
          busy={replyBusy}
          error={replyError}
          onClose={() => setReplyReview(null)}
          onSubmit={saveReply}
          onDelete={removeReply}
        />
      )}
    </div>
  );
}
