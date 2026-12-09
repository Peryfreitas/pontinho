// Offline cache.
// - The page itself comes from the network first, past the browser's own short-lived copy (GitHub Pages lets it
//   keep files for 10 minutes), so opening or refreshing the app shows the latest version. The saved copy is used
//   offline, or when the network is too slow.
// - Scripts and styles have the build's hash in their names and never change, so they come from the cache first.
const CACHE = 'pontinho-v4';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
const SLOW_MS = 4000;

const hashed = (url) => new URL(url).pathname.includes('/assets/');
const assetsOf = (html) => [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(CORE.map((u) => new Request(u, { cache: 'no-cache' })));
      // Also the scripts and styles the page links to, so the very first visit is enough to work offline.
      const page = await c.match('./index.html');
      await c.addAll(assetsOf(page ? await page.text() : ''));
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(req.mode === 'navigate' ? page(req) : file(req));
});

async function saved(cache, req) {
  // ignoreVary: static hosts often send "Vary: Origin", which would hide cached module scripts.
  return (
    (await cache.match(req, { ignoreSearch: true, ignoreVary: true })) ??
    (req.mode === 'navigate' ? await cache.match('./index.html') : undefined)
  );
}

/** The page: network first; the saved copy when offline or slow. */
async function page(req) {
  const cache = await caches.open(CACHE);
  const hit = await saved(cache, req);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    .then(async (res) => {
      if (res.redirected) return fetch(req);
      if (!res.ok) return hit ?? res;
      const html = await res.clone().text();
      await cache.put(req.url.split('?')[0], res.clone());
      await cache.put('./index.html', res.clone());
      forgetOldAssets(cache, html);
      return res;
    })
    .catch(() => hit ?? Response.error());
  if (!hit) return net;
  return Promise.race([net, new Promise((resolve) => setTimeout(() => resolve(hit), SLOW_MS))]);
}

/** Scripts, styles, icon, manifest: the saved copy first. Unhashed files are refreshed in the background. */
async function file(req) {
  const cache = await caches.open(CACHE);
  const hit = await saved(cache, req);
  const net = () =>
    fetch(req, hashed(req.url) ? undefined : { cache: 'no-cache' }).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
  if (hit) {
    if (!hashed(req.url)) net().catch(() => undefined);
    return hit;
  }
  return net().catch(() => Response.error());
}

/** Drops the scripts and styles of earlier versions, so the cache does not grow with every update. */
async function forgetOldAssets(cache, html) {
  const keep = new Set(assetsOf(html).map((a) => new URL(a, self.registration.scope).href));
  if (!keep.size) return;
  for (const k of await cache.keys()) if (hashed(k.url) && !keep.has(k.url)) await cache.delete(k);
}
