// Hotel Photo Gallery (Luxe theme): sticky horizontal category tabs + separate
// rounded category cards with 3-column photo grids (+N Photos expand) + Spotlight
// fullscreen zoom viewer.
// Esc closes the spotlight, then the gallery; the browser Back button closes it too.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from 'lucide-react';
import { formatCurrency } from '../../lib/utils/pricing.js';
import '../../styles/photo-gallery.css';
import { SIZES, photoProps } from '../../lib/utils/photoSrc.js';

const PREVIEW_LIMIT = 6;

/** Photos grouped by category, in first-seen order: [{ name, roomId, items: [{ photo, index }] }]. */
function chaptersOf(photos) {
  const groups = new Map();
  photos.forEach((photo, index) => {
    const name = photo.category || 'Property';
    if (!groups.has(name)) groups.set(name, { name, roomId: photo.roomId ?? null, items: [] });
    groups.get(name).items.push({ photo, index });
  });
  return [...groups.values()];
}

function Spotlight({ photos, chapters, index, onIndex, onClose, hotelName, roomOf, onPickRoom }) {
  const photo = photos[index];
  const chapterAt = Math.max(0, chapters.findIndex((c) => c.name === (photo.category || 'Property')));
  const chapter = chapters[chapterAt];
  const posInChapter = chapter.items.findIndex((it) => it.index === index);
  const nextChapter = chapters[chapterAt + 1];
  const room = roomOf(photo);
  const [zoom, setZoom] = useState(null);
  const touch = useRef(null);
  const lastTap = useRef(0);
  const go = useCallback((step) => { setZoom(null); onIndex((index + step + photos.length) % photos.length); }, [index, photos.length, onIndex]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (zoom) setZoom(null); else onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [go, onClose, zoom]);

  useEffect(() => {
    [index + 1, index - 1].forEach((i) => { const p = photos[(i + photos.length) % photos.length]; if (p) { const img = new Image(); img.src = p.url; } });
  }, [index, photos]);

  const zoomAt = (clientX, clientY, el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)), y: Math.min(100, Math.max(0, ((clientY - r.top) / r.height) * 100)) };
  };
  const toggleZoom = (clientX, clientY, el) => setZoom(zoom ? null : zoomAt(clientX, clientY, el));

  return (
    <div className="pj-spot" role="dialog" aria-modal="true" aria-label={`${hotelName}: ${chapter.name}, photo ${posInChapter + 1} of ${chapter.items.length}`}>
      <img className="pj-glow" src={photo.url} alt="" aria-hidden="true" />
      <div className="pj-spot-top">
        <div className="pj-segs" aria-hidden="true">
          {chapter.items.map((it, k) => <span key={it.photo.url} className={k < posInChapter ? 'is-past' : k === posInChapter ? 'is-on' : ''} />)}
        </div>
        <div className="pj-spot-row">
          <p className="pj-spot-title"><span>{hotelName}</span><b>{chapter.name}</b><em>{posInChapter + 1} / {chapter.items.length}</em></p>
          <div className="pj-spot-tools">
            <button type="button" className="pj-round" onClick={() => setZoom(zoom ? null : { x: 50, y: 50 })} aria-label={zoom ? 'Zoom out' : 'Zoom in'}>
              {zoom ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
            </button>
            <button type="button" className="pj-round" onClick={onClose} aria-label="Close photo"><X size={19} aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      <div className="pj-stage"
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touch.current.x;
          const dy = t.clientY - touch.current.y;
          touch.current = null;
          if (!zoom && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
          if (!zoom && dy > 90 && Math.abs(dy) > Math.abs(dx)) { onClose(); return; }
          const frame = e.target.closest?.('.pj-frame');
          const now = Date.now();
          if (frame && now - lastTap.current < 300) { e.preventDefault(); toggleZoom(t.clientX, t.clientY, frame); }
          else if (frame && zoom) setZoom(zoomAt(t.clientX, t.clientY, frame));
          lastTap.current = now;
        }}>
        {photos.length > 1 ? <button type="button" className="pj-side is-prev" onClick={() => go(-1)} aria-label="Previous photo"><ChevronLeft size={22} aria-hidden="true" /></button> : null}
        <figure className={`pj-frame ${zoom ? 'is-zoomed' : ''}`}
          onPointerMove={(e) => { if (zoom && e.pointerType === 'mouse') setZoom(zoomAt(e.clientX, e.clientY, e.currentTarget)); }}
          onDoubleClick={(e) => toggleZoom(e.clientX, e.clientY, e.currentTarget)}>
          <img key={photo.url} src={photo.url} alt={photo.caption || `${hotelName}: ${chapter.name}`} draggable="false"
            style={zoom ? { transform: 'scale(2.2)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
        </figure>
        {photos.length > 1 ? <button type="button" className="pj-side is-next" onClick={() => go(1)} aria-label="Next photo"><ChevronRight size={22} aria-hidden="true" /></button> : null}
      </div>

      <div className="pj-spot-foot">
        <p className="pj-cap">{photo.caption || (zoom ? 'Move to look around · double-click to zoom out' : 'Double-click to zoom · swipe or use ← → to browse')}</p>
        <div className="pj-foot-cards">
          {room ? (
            <div className="pj-roomcard">
              <span><small>This is</small><strong>{room.name}</strong><em>from {formatCurrency(room.from)} / night</em></span>
              <button type="button" className="pj-cta" onClick={() => onPickRoom(room.id)}>Choose this room<ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          ) : null}
          {nextChapter ? (
            <button type="button" className="pj-next" onClick={() => { setZoom(null); onIndex(nextChapter.items[0].index); }}>
              <img src={nextChapter.items[0].photo.url} alt="" />
              <span><small>Next category</small><strong>{nextChapter.name}</strong></span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * open: null (closed) | { index?: number, category?: string }.
 * rooms: the hotel's rooms (a room's photo offers "Choose this room"); onPickRoom(roomId).
 * onChooseRoom(): close and go to the rooms ("Select Room").
 */
export function PhotoGallery({ open, onClose, photos, hotelName, rooms = [], onPickRoom, onChooseRoom }) {
  const chapters = useMemo(() => chaptersOf(photos), [photos]);
  const [viewing, setViewing] = useState(null);
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState({});
  const bodyRef = useRef(null);
  const isOpen = Boolean(open);

  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, {
    id: r.id,
    name: r.name,
    from: Math.min(...(r.ratePlans?.length ? r.ratePlans : [r]).map((p) => p.pricePerNight)),
  }])), [rooms]);
  const roomOf = (photo) => (photo.roomId ? roomById.get(photo.roomId) ?? null : null);

  const scrollToChapter = (i, smooth) => {
    const body = bodyRef.current;
    const el = body?.querySelector(`[data-ch="${i}"]`);
    if (!body || !el) return;
    body.scrollTo({ top: i === 0 ? 0 : el.offsetTop - 16, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    if (!open) { setViewing(null); setExpanded({}); return; }
    if (typeof open.index === 'number') setViewing(open.index);
    const name = open.category ?? (typeof open.index === 'number' ? photos[open.index]?.category : null);
    const at = Math.max(0, chapters.findIndex((c) => c.name === name));
    setActive(at);
    requestAnimationFrame(() => scrollToChapter(at, false));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return undefined;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.history.pushState({ triponxGallery: true }, '');
    const onPop = () => onClose();
    window.addEventListener('popstate', onPop);
    return () => { document.body.style.overflow = overflow; window.removeEventListener('popstate', onPop); };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(() => {
    if (window.history.state?.triponxGallery) window.history.back();
    else onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || viewing !== null) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, viewing, close]);

  const onScroll = () => {
    const body = bodyRef.current;
    if (!body) return;
    let current = 0;
    body.querySelectorAll('[data-ch]').forEach((el) => { if (el.offsetTop - body.scrollTop <= 100) current = Number(el.dataset.ch); });
    if (body.scrollTop > 0 && body.scrollTop + body.clientHeight >= body.scrollHeight - 4) current = chapters.length - 1;
    setActive(current);
  };

  const pickRoom = (roomId) => {
    close();
    setTimeout(() => (onPickRoom ? onPickRoom(roomId) : onChooseRoom?.()), 80);
  };

  if (!isOpen) return null;
  return createPortal(
    <div className="pj" role="dialog" aria-modal="true" aria-label={`${hotelName} photos`}>
      <header className="pj-header">
        <div className="pj-header-inner">
          <div className="pj-head-top">
            <button type="button" className="pj-back" onClick={close} aria-label="Back to hotel">
              <ArrowLeft size={18} aria-hidden="true" />
              <h2>{hotelName}</h2>
            </button>
            <div className="pj-head-right">
              <span className="pj-head-count"><b>{photos.length}</b> {photos.length === 1 ? 'photo' : 'photos'}</span>
              {onChooseRoom ? (
                <button type="button" className="pj-cta" onClick={() => { close(); setTimeout(onChooseRoom, 80); }}>
                  Select room
                </button>
              ) : null}
            </div>
          </div>

          <div className="pj-tab-strip">
            <span className="pj-scope-pill">Property Photos ({photos.length})</span>
            <nav className="pj-tabs" aria-label="Photo categories">
              {chapters.map((c, i) => (
                <button
                  key={c.name}
                  type="button"
                  className={active === i ? 'is-on' : ''}
                  aria-current={active === i ? 'true' : undefined}
                  onClick={() => { setActive(i); scrollToChapter(i, true); }}
                >
                  {c.name}
                  <span>{c.items.length}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <div className="pj-body" ref={bodyRef} onScroll={onScroll}>
        <div className="pj-body-inner">
          {chapters.map((c, i) => {
            const room = c.roomId ? roomById.get(c.roomId) : null;
            const isExpanded = Boolean(expanded[c.name]);
            const hiddenCount = !isExpanded && c.items.length > PREVIEW_LIMIT ? c.items.length - PREVIEW_LIMIT : 0;
            const visibleItems = hiddenCount > 0 ? c.items.slice(0, PREVIEW_LIMIT) : c.items;

            return (
              <section key={c.name} className="pj-card" data-ch={i} aria-labelledby={`pj-h-${i}`}>
                <header className="pj-card-head">
                  <div>
                    <h3 id={`pj-h-${i}`}>{c.name}</h3>
                    <p>{c.items.length} {c.items.length === 1 ? 'photo' : 'photos'}{room ? ` · from ${formatCurrency(room.from)} / night` : ''}</p>
                  </div>
                  <div className="pj-card-actions">
                    {isExpanded && c.items.length > PREVIEW_LIMIT ? (
                      <button type="button" className="pj-text-btn" onClick={() => setExpanded((e) => ({ ...e, [c.name]: false }))}>
                        Show less
                      </button>
                    ) : null}
                    {room ? (
                      <button type="button" className="pj-chip-cta" onClick={() => pickRoom(room.id)}>
                        Choose this room<ArrowRight size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </header>

                <div className="pj-grid">
                  {visibleItems.map(({ photo, index }, idx) => {
                    const isMoreTile = hiddenCount > 0 && idx === visibleItems.length - 1;
                    return (
                      <button
                        key={photo.url}
                        type="button"
                        className={`pj-tile ${isMoreTile ? 'has-more' : ''}`}
                        onClick={() => (isMoreTile ? setExpanded((e) => ({ ...e, [c.name]: true })) : setViewing(index))}
                        aria-label={isMoreTile ? `Show ${hiddenCount} more photos in ${c.name}` : `Open photo: ${photo.caption || c.name}`}
                      >
                        <img alt="" {...photoProps(photo.url, { sizes: SIZES.tile, width: undefined, height: undefined })} />
                        {isMoreTile ? (
                          <span className="pj-more-overlay">+{hiddenCount} Photos</span>
                        ) : photo.caption ? (
                          <span className="pj-tile-cap">{photo.caption}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <p className="pj-end">
            Showing all {photos.length} {photos.length === 1 ? 'photo' : 'photos'} · <button type="button" onClick={close}>Back to {hotelName}</button>
          </p>
        </div>
      </div>

      {viewing !== null ? (
        <Spotlight photos={photos} chapters={chapters} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)}
          hotelName={hotelName} roomOf={roomOf} onPickRoom={pickRoom} />
      ) : null}
    </div>,
    document.body,
  );
}
