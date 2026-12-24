// Responsive hotel photos. The API photo endpoint (/hotels/:slug/photos/:id) resizes on `w`
// (320 | 640 | 960 | 1280), so one URL gives a full srcSet. Other URLs (static files, blobs) are left alone.
const WIDTHS = [320, 640, 960, 1280];

/** Our own resizable photo URL? */
function isResizable(url) {
  return typeof url === 'string' && /\/hotels\/[^/?#]+\/photos\/[^/?#]+/.test(url);
}

/** The same photo URL with `w` added or replaced (unchanged when it is not an API photo). */
export function withWidth(url, width) {
  if (!isResizable(url)) return url || undefined;
  const [base, hash = ''] = url.split('#');
  const [path, query = ''] = base.split('?');
  const params = new URLSearchParams(query);
  params.set('w', String(width));
  return `${path}?${params.toString()}${hash ? `#${hash}` : ''}`;
}

/** "url?w=320 320w, url?w=640 640w, ..." or undefined for a non-resizable URL. */
export function photoSrcSet(url) {
  if (!isResizable(url)) return undefined;
  return WIDTHS.map((w) => `${withWidth(url, w)} ${w}w`).join(', ');
}

/** Common `sizes` values for the layouts that show hotel photos. */
export const SIZES = {
  card: '(max-width: 720px) 100vw, (max-width: 1100px) 50vw, 420px',
  listing: '(max-width: 720px) 100vw, (max-width: 1100px) 60vw, 520px',
  thumb: '(max-width: 720px) 50vw, 240px',
  hero: '(max-width: 720px) 100vw, (max-width: 1100px) 70vw, 820px',
  tile: '(max-width: 720px) 50vw, 360px',
  full: '100vw',
};

/**
 * Props for an <img> of a hotel photo: src (default width), srcSet, sizes, lazy loading
 * (or fetchpriority="high" for the first above-the-fold image), async decoding and intrinsic size.
 */
export function photoProps(url, { sizes = SIZES.card, priority = false, width = 640, height = 427, base = 640 } = {}) {
  const srcSet = photoSrcSet(url);
  return {
    src: withWidth(url, base),
    ...(srcSet ? { srcSet, sizes } : {}),
    loading: priority ? 'eager' : 'lazy',
    decoding: 'async',
    ...(priority ? { fetchpriority: 'high' } : {}),
    width,
    height,
  };
}
