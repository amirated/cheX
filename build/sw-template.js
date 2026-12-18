/* VoltChess offline cache (service worker). Generated at build time from build/sw-template.js:
 * __VERSION__, __PRECACHE__ and __RELEASE_FILES__ are filled in by build/offline.ts.
 *
 * - /assets/* (file names carry a content hash, so they never change): from the cache, else the
 *   network, and kept. The game's start-up files are fetched when this worker installs.
 * - Pages: always from the network when there is one (so a new release shows up at once), and
 *   the copy kept for when there isn't (offline, the game still opens for local play).
 * - Other files from this site (icons, study data): network first, the cached copy offline.
 * - Anything on another site (game server, sign-in, analytics) and /cdn-cgi/: left alone.
 */
const VERSION = '__VERSION__';
/** Fetched when this worker installs: what the game needs to start. */
const PRECACHE = __PRECACHE__;
/** Every hashed file of this release (the rest are cached when first used). */
const RELEASE_FILES = __RELEASE_FILES__;
const ASSETS = 'voltchess-assets';
const PAGES = 'voltchess-pages';
/** Hashed files no current page uses are dropped after this many releases have passed them by. */
const KEEP_RELEASES = 3;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(ASSETS);
      // One by one, so a single missing file doesn't stop the rest.
      await Promise.all(
        PRECACHE.map(async (url) => {
          if (await cache.match(url)) return;
          try {
            const res = await fetch(url, { cache: 'no-cache' });
            if (res.ok) await cache.put(url, res);
          } catch {
            /* offline while installing: fetched on first use instead */
          }
        }),
      );
      // The game's page, so it opens offline even if this visit started before the worker existed.
      try {
        const page = await fetch('/', { cache: 'no-cache' });
        if (page.ok) await (await caches.open(PAGES)).put(pageKey(new URL('/', self.location.origin)), page);
      } catch {
        /* cached on the next visit instead */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await pruneAssets();
      await self.clients.claim();
    })(),
  );
});

/** Keep the files of the last few releases (an open tab may still load them); drop older ones. */
async function pruneAssets() {
  const meta = await caches.open('voltchess-meta');
  const prev = await meta.match('releases').then((r) => (r ? r.json() : [])).catch(() => []);
  const releases = [{ version: VERSION, files: RELEASE_FILES }, ...prev.filter((r) => r.version !== VERSION)].slice(0, KEEP_RELEASES);
  await meta.put('releases', new Response(JSON.stringify(releases)));
  const keep = new Set(releases.flatMap((r) => r.files));
  const cache = await caches.open(ASSETS);
  for (const req of await cache.keys()) if (!keep.has(new URL(req.url).pathname)) await cache.delete(req);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/cdn-cgi/')) return;

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, url.pathname));
  } else if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, PAGES, pageKey(url)));
  } else if (url.pathname !== '/sw.js') {
    event.respondWith(networkFirst(req, ASSETS, url.pathname));
  }
});

/** A page's cache key: its path without the query (?room=…, ?about), so every room opens offline. */
function pageKey(url) {
  return url.origin + url.pathname;
}

async function cacheFirst(req, path) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(path);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(path, res.clone());
  return res;
}

async function networkFirst(req, cacheName, key) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') await cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}
