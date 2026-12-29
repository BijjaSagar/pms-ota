// Wishlist — features & data from pms-ota (WishlistPage.tsx); TriponX layout (list tiles + swipeable rows).
// Saved on the traveller's account (synced across devices), so the page needs sign-in.
import { ArrowRight, Heart, Plus, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { hotelDetailsUrl } from '../lib/utils/hotelUrls.js';
import { HotelCard } from '../components/hotels/HotelCard.jsx';
import { TextField } from '../components/Layout.jsx';
import { PortalModal as Modal } from '../components/profile/PortalModal.jsx';
import { useWishlist } from '../lib/context/useWishlist.js';
import { useHotelCards } from '../lib/context/useHotel.js';
import { SIZES, photoProps } from '../lib/utils/photoSrc.js';
import { formatCurrency } from '../lib/utils/pricing.js';
import { trackFormSubmit } from '../lib/analytics/monitoringTracker.js';
import { RequireAuth } from '../components/auth/RequireAuth.jsx';
import '../styles/account.css';
import { toUserMessage } from '../lib/api/userMessage.js';

/** Cards for saved hotel ids (GET /hotels/cards); stays that are no longer listed are skipped. */
function useSavedCards(hotelIds) {
  const { refOf } = useWishlist();
  const refs = useMemo(() => hotelIds.map(refOf).filter(Boolean), [hotelIds, refOf]);
  return useHotelCards(refs);
}

function ListTile({ wishlist, onDelete }) {
  const { items, loading } = useSavedCards(wishlist.hotelIds);
  const pics = items.slice(0, 3);
  return (
    <article className="card list-tile">
      <div className={`mosaic ${pics.length === 1 ? 'one' : ''}`} aria-hidden="true">
        {pics.length > 0
          ? pics.map((h) => <img key={h.id} alt="" {...photoProps(h.image ?? h.images?.[0], { sizes: SIZES.thumb, width: 320, height: 240, base: 320 })} />)
          : <span className="mosaic-empty"><Heart size={16} />{loading ? 'Loading…' : 'Nothing here yet'}</span>}
      </div>
      <div className="list-tile-head">
        <div style={{ minWidth: 0 }}>
          <p className="mini-label">WISHLIST</p>
          <h3 className="list-tile-name">{wishlist.name}</h3>
        </div>
        <div className="row-gap-8 center">
          <span className="fact-pill">{loading ? wishlist.hotelIds.length : items.length} stay{(loading ? wishlist.hotelIds.length : items.length) === 1 ? '' : 's'}</span>
          <button type="button" className="pill-btn danger" data-track-action="DELETE_WISHLIST_CLICKED" data-track-module="WISHLIST" data-track-record-type="WISHLIST" data-track-record-id={wishlist.id} aria-label={`Delete ${wishlist.name} wishlist`} onClick={() => onDelete(wishlist)}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="app-list">
        {items.length > 0 ? items.slice(0, 3).map((hotel) => (
          <Link key={hotel.id} to={hotelDetailsUrl(hotel)} className="app-row" data-track-action="VIEW_HOTEL" data-track-module="WISHLIST" data-track-label={hotel.name} data-track-record-type="PROPERTY" data-track-record-id={hotel.id}>
            <div className="app-row-main">
              <p>{hotel.name}</p>
              <p className="muted-xs">{hotel.location.city}, {hotel.location.country}</p>
            </div>
            <span className="app-row-end">{hotel.soldOut ? 'Sold out' : (hotel.price?.perNight ?? hotel.pricePerNight) != null ? formatCurrency(hotel.price?.perNight ?? hotel.pricePerNight) : ''}</span>
          </Link>
        )) : <p className="app-row muted-sm">{loading ? 'Loading stays…' : 'No stays in this wishlist yet.'}</p>}
      </div>
    </article>
  );
}

export default function WishlistPage() {
  return <RequireAuth><WishlistContent /></RequireAuth>;
}

function WishlistContent() {
  const { ids, count, ready, clearWishlist, wishlists, createWishlist, deleteWishlist } = useWishlist();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [wishlistToDelete, setWishlistToDelete] = useState(null);
  const [name, setName] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);
  const { items: savedHotels, loading: cardsLoading, error: cardsError } = useSavedCards(ids);

  const closeCreate = useCallback(() => { setName(''); setCreateError(''); setIsModalOpen(false); }, []);
  const closeDelete = useCallback(() => setWishlistToDelete(null), []);
  const handleCreateWishlist = async (event) => {
    event?.preventDefault();
    if (creating) return;
    setCreating(true);
    setCreateError('');
    let created = null;
    try {
      created = await createWishlist(name);
    } catch (error) {
      setCreateError(toUserMessage(error, { fallback: 'We couldn’t create your wishlist. Please try again.' }));
    } finally {
      setCreating(false);
    }
    // Form name + outcome only; the wishlist name the guest typed is not sent.
    trackFormSubmit({ formName: 'CREATE_WISHLIST', moduleName: 'WISHLIST', success: Boolean(created), errorCount: created ? 0 : 1, recordType: 'WISHLIST', recordId: created?.id });
    if (created) closeCreate();
  };
  const handleDeleteWishlist = () => {
    if (!wishlistToDelete) return;
    deleteWishlist(wishlistToDelete.id);
    setWishlistToDelete(null);
  };

  return (
    <div className="container acct-page">
      <div className="acct-head">
        <div>
          <span className="acct-kicker"><Heart size={13} aria-hidden="true" />Your shortlist</span>
          <h1 className="h1-lg">Wishlist</h1>
          <p className="section-sub" aria-live="polite">{!ready ? 'Loading your wishlist…' : count === 0 ? 'No stays saved yet' : `${count} ${count === 1 ? 'stay' : 'stays'} saved`}</p>
        </div>
        <div className="row-gap-8 wrap">
          <button type="button" className="pill-btn dark" data-track-action="OPEN_CREATE_WISHLIST" data-track-module="WISHLIST" onClick={() => setIsModalOpen(true)}><Plus size={14} aria-hidden="true" />Create new wishlist</button>
          {count > 0 ? <button type="button" className="pill-btn" data-track-action="CLEAR_WISHLIST" data-track-module="WISHLIST" onClick={clearWishlist}><Trash2 size={14} aria-hidden="true" />Clear all</button> : null}
        </div>
      </div>

      {wishlists.length > 0 ? (
        <section className="acct-section" aria-label="Your wishlists" style={{ marginTop: 0 }}>
          <div className="acct-section-head"><h2 className="h2-sm">Your lists</h2><span className="muted-sm">{wishlists.length} list{wishlists.length === 1 ? '' : 's'}</span></div>
          <div className="rail-grid wl-lists">
            {wishlists.map((w) => <ListTile key={w.id} wishlist={w} onDelete={setWishlistToDelete} />)}
          </div>
        </section>
      ) : null}

      {savedHotels.length > 0 ? (
        <section className="acct-section" aria-label="Saved stays">
          <div className="acct-section-head"><h2 className="h2-sm">Saved stays</h2></div>
          <div className="rail-grid wl-grid">
            {savedHotels.map((hotel, index) => (
              <HotelCard key={hotel.id} hotel={hotel} priority={index === 0} style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }} />
            ))}
          </div>
          <div className="dark-band">
            <div>
              <p>Still deciding?</p>
              <p className="muted-sm">Explore the rest of the collection and add a few more stays to the shortlist.</p>
            </div>
            <Link to="/hotels" className="btn btn-light">Browse all stays<ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </section>
      ) : !ready || (count > 0 && cardsLoading) ? (
        <p className="section-sub" role="status">Loading your saved stays…</p>
      ) : count > 0 && cardsError ? (
        <p className="section-sub" role="alert">{cardsError}</p>
      ) : (
        <div className="card acct-empty">
          <span className="acct-empty-icon"><img src="/wishlist-heart.png" alt="" /></span>
          <h2 className="h2-sm">Nothing saved yet</h2>
          <p className="muted-sm mt-12">Save stays to your wishlist.</p>
          <Link to="/hotels" className="btn btn-primary btn-block">Explore stays</Link>
          <Link to="/" className="link-arrow">Back to home</Link>
        </div>
      )}

      {isModalOpen ? (
        <Modal title="Create a wishlist" onClose={closeCreate}>
          <p className="modal-text">Give your list a name. For example: Goa, Kerala or Family escape.</p>
          <form onSubmit={handleCreateWishlist} className="col-gap-14">
            <TextField label="Wishlist name" required value={name} maxLength={60} error={createError} aria-invalid={createError ? 'true' : undefined} onChange={(e) => { setName(e.target.value); setCreateError(''); }} placeholder="Mumbai" />
            <button type="submit" className="btn btn-primary btn-block" disabled={!name.trim() || creating} aria-busy={creating}>{creating ? 'Creating…' : 'Create wishlist'}</button>
          </form>
        </Modal>
      ) : null}

      {wishlistToDelete ? (
        <Modal title="Delete wishlist?" onClose={closeDelete}>
          <p className="modal-text">Are you sure you want to delete “{wishlistToDelete.name}”? This action cannot be undone.</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={closeDelete}>Cancel</button>
            <button type="button" className="btn btn-danger" data-track-action="CONFIRM_DELETE_WISHLIST" data-track-module="WISHLIST" data-track-record-type="WISHLIST" data-track-record-id={wishlistToDelete.id} onClick={handleDeleteWishlist}>Delete</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
