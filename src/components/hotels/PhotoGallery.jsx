// "Photo Journal": TriponX's hotel photo gallery (Luxe design). Light throughout.
//   Journal   -> photos as numbered chapters (a room's photos under the room, others by tag), each laid out
//                editorially (one wide photo, then pairs); a chapter rail on the side (a dock on phones).
//   Spotlight -> one photo on ivory with its own colours blurred behind it, story-style progress segments,
//                double-click / double-tap to zoom, swipe, a "next chapter" card, and, for a room's photo,
//                that room's price with "Choose this room".
// Esc closes the spotlight, then the journal; the browser Back button closes it too.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from 'lucide-react';
import { formatCurrency } from '../../lib/utils/pricing.js';
import '../../styles/photo-gallery.css';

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
const num = (i) => String(i + 1).padStart(2, '0');

/** Rows of a chapter: one wide photo, then pairs, repeating (a lone last photo goes wide). */
function rowsOf(items) {
  const rows = [];
  let i = 0;
  while (i < items.length) {
    if (rows.length % 2 === 0 || i === items.length - 1) { rows.push([items[i]]); i += 1; }
    else { rows.push(items.slice(i, i + 2)); i += 2; }
  }
  return rows;
}

function Spotlight({ photos, chapters, index, onIndex, onClose, hotelName, roomOf, onPickRoom }) {
  const photo = photos[index];
  const chapterAt = Math.max(0, chapters.findIndex((c) => c.name === (photo.category || 'Property')));
  const chapter = chapters[chapterAt];
  const posInChapter = chapter.items.findIndex((it) => it.index === index);
  const nextChapter = chapters[chapterAt + 1];
  const room = roomOf(photo);
  const [zoom, setZoom] = useState(null); // null | { x, y } origin in %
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
          <p className="pj-spot-title"><span>Chapter {num(chapterAt)}</span><b>{chapter.name}</b><em>{posInChapter + 1} / {chapter.items.length}</em></p>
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
              <span><small>Next chapter</small><strong>{nextChapter.name}</strong></span>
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
 * onChooseRoom(): close and go to the rooms ("See rooms").
 */
export function PhotoGallery({ open, onClose, photos, hotelName, rooms = [], onPickRoom, onChooseRoom }) {
  const chapters = useMemo(() => chaptersOf(photos), [photos]);
  const [viewing, setViewing] = useState(null);
  const [active, setActive] = useState(0);
  const bodyRef = useRef(null);
  const isOpen = Boolean(open);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, {
    id: r.id, name: r.name, from: Math.min(...(r.ratePlans?.length ? r.ratePlans : [r]).map((p) => p.pricePerNight)),
  }])), [rooms]);
  const roomOf = (photo) => (photo.roomId ? roomById.get(photo.roomId) ?? null : null);

  const scrollToChapter = (i, smooth) => {
    const body = bodyRef.current;
    const el = body?.querySelector(`[data-ch="${i}"]`);
    if (!body || !el) return;
    body.scrollTo({ top: i === 0 ? 0 : el.offsetTop - 12, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    if (!open) { setViewing(null); return; }
    if (typeof open.index === 'number') setViewing(open.index);
    const name = open.category ?? (typeof open.index === 'number' ? photos[open.index]?.category : null);
    const at = Math.max(0, chapters.findIndex((c) => c.name === name));
    setActive(at);
    requestAnimationFrame(() => scrollToChapter(at, false));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lock the page; Back closes the journal instead of leaving the page.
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
    body.querySelectorAll('[data-ch]').forEach((el) => { if (el.offsetTop - body.scrollTop <= 120) current = Number(el.dataset.ch); });
    if (body.scrollTop > 0 && body.scrollTop + body.clientHeight >= body.scrollHeight - 4) current = chapters.length - 1;
    setActive(current);
  };
  const pickRoom = (roomId) => {
    close();
    setTimeout(() => (onPickRoom ? onPickRoom(roomId) : onChooseRoom?.()), 80);
  };

  if (!isOpen) return null;
  return createPortal(
    <div className="pj" role="dialog" aria-modal="true" aria-label={`${hotelName} photo journal`}>
      <header className="pj-head">
        <button type="button" className="pj-round" onClick={close} aria-label="Back to the hotel"><ArrowLeft size={19} aria-hidden="true" /></button>
        <div className="pj-head-title">
          <small>Photo journal</small>
          <h2>{hotelName}</h2>
        </div>
        <p className="pj-head-count"><b>{photos.length}</b> {photos.length === 1 ? 'photo' : 'photos'} · <b>{chapters.length}</b> {chapters.length === 1 ? 'chapter' : 'chapters'}</p>
        {onChooseRoom ? <button type="button" className="pj-cta is-head" onClick={() => { close(); setTimeout(onChooseRoom, 80); }}>See rooms</button> : null}
      </header>

      <div className="pj-main">
        <nav className="pj-rail" aria-label="Chapters">
          {chapters.map((c, i) => (
            <button key={c.name} type="button" className={active === i ? 'is-on' : ''} aria-current={active === i ? 'true' : undefined}
              onClick={() => { setActive(i); scrollToChapter(i, true); }}>
              <img src={c.items[0].photo.url} alt="" loading="lazy" />
              <span><small>{num(i)}</small><strong>{c.name}</strong><em>{c.items.length} {c.items.length === 1 ? 'photo' : 'photos'}</em></span>
            </button>
          ))}
        </nav>

        <div className="pj-body" ref={bodyRef} onScroll={onScroll}>
          {chapters.map((c, i) => {
            const room = c.roomId ? roomById.get(c.roomId) : null;
            return (
              <section key={c.name} className="pj-chapter" data-ch={i} aria-labelledby={`pj-h-${i}`}>
                <header className="pj-ch-head">
                  <span className="pj-ch-num">{num(i)}</span>
                  <div>
                    <h3 id={`pj-h-${i}`}>{c.name}</h3>
                    <p>{c.items.length} {c.items.length === 1 ? 'photo' : 'photos'}{room ? ` · from ${formatCurrency(room.from)} / night` : ''}</p>
                  </div>
                  {room ? (
                    <button type="button" className="pj-chip-cta" onClick={() => pickRoom(room.id)}>Choose this room<ArrowRight size={14} aria-hidden="true" /></button>
                  ) : null}
                </header>
                <div className="pj-rows">
                  {rowsOf(c.items).map((row) => (
                    <div key={row[0].photo.url} className={`pj-row is-${row.length}`}>
                      {row.map(({ photo, index }) => (
                        <button key={photo.url} type="button" className="pj-shot" onClick={() => setViewing(index)}
                          aria-label={`Open photo: ${photo.caption || c.name}`}>
                          <img src={photo.url} alt="" loading="lazy" decoding="async" />
                          {photo.caption ? <span>{photo.caption}</span> : null}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          <p className="pj-end">End of the journal · <button type="button" onClick={close}>Back to {hotelName}</button></p>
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
