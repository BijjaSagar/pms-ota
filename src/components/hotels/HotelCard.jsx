// Ported from pms-ota/src/components/hotels/HotelCard.tsx — same props and behaviour, TriponX styling.
import { CheckCircle2, Coffee, Heart, Image, MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { hotelDetailsUrl } from '../../lib/utils/hotelUrls.js';
import { useWishlist } from '../../lib/context/useWishlist.js';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { Badge, Stars } from '../ui/Badge.jsx';
import { SIZES, photoProps } from '../../lib/utils/photoSrc.js';
import '../../styles/hotels.css';

/** Highlights only from real listing data (ratings from verified reviews, room flags from the API). */
const TOP_RATED_MIN_REVIEWS = 3;
function getHighlights(hotel) {
  const rooms = hotel.rooms ?? [];
  const items = [];
  if (hotel.reviewCount >= TOP_RATED_MIN_REVIEWS && hotel.rating >= 4.5) items.push({ label: 'Top rated by guests', Icon: Star });
  if (hotel.freeCancellation || rooms.some((room) => room.refundable)) items.push({ label: 'Free cancellation on some rooms', Icon: CheckCircle2 });
  if (rooms.some((room) => room.breakfast || room.ratePlans?.some((plan) => plan.code !== 'EP'))) items.push({ label: 'Breakfast available', Icon: Coffee });
  return items;
}

// Renders a hotel card (search / cards endpoints) or a full hotel. `priority`: first card above the fold.
export function HotelCard({ hotel, className = '', style, priority = false }) {
  const { isSaved, toggleWishlist } = useWishlist();
  const saved = isSaved(hotel.id);
  const highlights = getHighlights(hotel);
  const photoCount = hotel.images?.length ?? 0;
  const image = hotel.image ?? hotel.images?.[0] ?? null;
  const perNight = hotel.price?.perNight ?? hotel.pricePerNight ?? null;
  const location = hotel.location ?? {};

  return (
    <article style={style} className={`hcard ${hotel.soldOut ? 'is-soldout' : ''} ${className}`}>
      <div className="hcard-media">
        <Link to={hotelDetailsUrl(hotel)} aria-label={`View ${hotel.name}`} className="hcard-img-link">
          {image ? (
            <img alt={`${hotel.name}${location.city ? ` in ${location.city}` : ''}`} className="hcard-img"
              {...photoProps(image, { priority, sizes: SIZES.card, width: 640, height: 480 })} />
          ) : null}
        </Link>
        <div className="hcard-top">
          <Badge tone="image">{hotel.propertyType}</Badge>
          <button
            type="button"
            onClick={() => toggleWishlist(hotel.id)}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${hotel.name} from saved stays` : `Save ${hotel.name}`}
            className={`hcard-heart ${saved ? 'is-saved' : ''}`}
          >
            <Heart size={16} />
          </button>
        </div>
        <Link to={`/hotels/${hotel.slug}/photos`} onClick={(e) => e.stopPropagation()} className="hcard-media-link"
          aria-label={`View photos and videos for ${hotel.name}`}>
          <Image size={14} aria-hidden="true" />{photoCount} {photoCount === 1 ? 'photo' : 'photos'}
        </Link>
      </div>

      <div className="hcard-body">
        <div className="hcard-row">
          <p className="hcard-place"><MapPin size={14} aria-hidden="true" /><span>{[location.city, location.country].filter(Boolean).join(', ')}</span></p>
          <Stars count={hotel.stars} />
        </div>
        <Link to={hotelDetailsUrl(hotel)} className="hcard-name-link">
          <h3 className="hcard-name">{hotel.name}</h3>
        </Link>
        {highlights.length > 0 && (
          <div className="hcard-highlights">
            {highlights.map(({ label, Icon }) => (
              <p key={label}><Icon size={14} aria-hidden="true" />{label}</p>
            ))}
          </div>
        )}

        <div className="hcard-foot">
          <p className="hcard-rating">
            {hotel.reviewCount > 0 ? (
              <>
                <span className="score">{Number(hotel.rating ?? 0).toFixed(1)}</span>
                <span className="muted-xs">({hotel.reviewCount} reviews)</span>
              </>
            ) : (
              <span className="muted-xs">New · no reviews yet</span>
            )}
          </p>
          {hotel.soldOut ? (
            <p className="hcard-soldout">Sold out for these dates</p>
          ) : perNight != null ? (
            <div className="hcard-price">
              <p className="muted-xs">from</p>
              <p className="hcard-now">{formatCurrency(perNight)}</p>
              <p className="muted-xs">Per Night · plus taxes</p>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
