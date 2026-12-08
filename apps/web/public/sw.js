// Offline cache: serve what we have, refresh it in the background (stale-while-revalidate).
const CACHE = 'pontinho-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(CORE);
      // Also the hashed scripts and styles the page links to, so the very first visit is enough to work offline.
      const page = await c.match('./index.html');
      const html = page ? await page.text() : '';
      const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await c.addAll(assets);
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
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // ignoreVary: static hosts often send "Vary: Origin", which would hide cached module scripts.
      const hit =
        (await cache.match(req, { ignoreSearch: true, ignoreVary: true })) ??
        (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit ?? Response.error());
      return hit ?? fresh;
    }),
  );
});
