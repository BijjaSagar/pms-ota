// All photos of a hotel — TriponX layout; every photo opens the lightbox.
import { Link, useParams } from 'react-router-dom';
import { hotelDetailsUrl } from '../lib/utils/hotelUrls.js';
import { ArrowLeft } from '../components/Icons.jsx';
import { Gallery } from '../components/hotels/Gallery.jsx';
import { AuthLoading } from '../components/auth/RequireAuth.jsx';
import { useHotel } from '../lib/context/useHotel.js';
import NotFoundPage from './NotFoundPage.jsx';
import '../styles/hotel-details.css';

export default function HotelGalleryPage() {
  const { slug } = useParams();
  // This hotel only, loaded on demand by slug or public hotel code.
  const { hotel, loading, error, notFound, retry } = useHotel(slug);
  if (!hotel && loading) return <AuthLoading label="Loading photos…" />;
  if (!hotel && error && !notFound) {
    return (
      <div className="container stay-wrap">
        <div className="card empty-state" role="alert">
          <p className="h-card">We couldn’t load these photos</p>
          <p className="muted-sm mb-16">{error}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={retry}>Try again</button>
        </div>
      </div>
    );
  }
  if (!hotel) return <NotFoundPage />;

  return (
    <div className="container stay-wrap">
      <div className="section-head">
        <div>
          <p className="crumbs"><Link to={hotelDetailsUrl(hotel)}>{hotel.name}</Link> / Photos</p>
          <h1 className="display-md">{hotel.name}</h1>
          <p className="section-sub">{hotel.images.length} photos · {hotel.location.city}, {hotel.location.country}</p>
        </div>
        <Link to={hotelDetailsUrl(hotel)} className="btn btn-outline btn-sm"><ArrowLeft size={16} width={2} />Back to hotel</Link>
      </div>
      <Gallery images={hotel.images} name={hotel.name} variant="all" />
    </div>
  );
}
