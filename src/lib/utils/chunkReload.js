// After a deploy, an open tab may ask for a lazy page file (chunk) that no longer exists.
// We reload the page once so the browser gets the new build. The "already reloaded" flag lives in the
// URL (`?_r=<time>`) for that one load only and is removed from the address bar at start-up; it is
// then kept in memory. Nothing is written to localStorage / sessionStorage / cookies.
const PARAM = '_r';
const FLAG_TTL_MS = 60 * 1000;

let reloadedAt = 0;

/** Call once at start-up (before the router reads the URL): reads and removes the reload flag. */
export function consumeReloadFlag() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(PARAM)) return;
    const at = Number(url.searchParams.get(PARAM));
    if (Number.isFinite(at) && Math.abs(Date.now() - at) < FLAG_TTL_MS) reloadedAt = at;
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // A malformed URL never blocks the app.
  }
}

const CHUNK_ERROR = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|ChunkLoadError|Loading (CSS )?chunk [\w-]+ failed|Unable to preload CSS/i;

export function isChunkLoadError(error) {
  if (!error) return false;
  if (error.name === 'ChunkLoadError') return true;
  return CHUNK_ERROR.test(String(error.message ?? error));
}

/** Reloads once to pick up the new build. Returns false when this load already was that reload. */
export function reloadForNewBuild() {
  if (typeof window === 'undefined' || reloadedAt) return false;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set(PARAM, String(Date.now()));
    reloadedAt = Date.now();
    window.location.replace(url.toString());
    return true;
  } catch {
    return false;
  }
}
