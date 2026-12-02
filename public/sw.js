// Offline support: keeps the app itself and viewed illustrations on the device.
// Books are stored separately by the app (Cache Storage "lwr-books-*").
const APP = 'lwr-app-v1';
const IMAGES = 'lwr-images-v1';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP);
    const index = new URL('./', self.registration.scope).href;
    const res = await fetch(index, { cache: 'no-store' });
    const html = await res.clone().text();
    await cache.put(index, res);
    // Cache the hashed JS/CSS bundles the page references.
    const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|webmanifest))"/g)]
      .map((m) => new URL(m[1], index).href);
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('lwr-app-') && key !== APP) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Illustrations from Project Aon: keep once seen.
  if (url.hostname === 'www.projectaon.org' && url.pathname.endsWith('.png')) {
    event.respondWith(cacheFirst(IMAGES, req));
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.includes('/aon/')) return;
  // Always ask the server which version is deployed.
  if (url.pathname.endsWith('/version.json')) return;

  // Pages: try the network for updates, fall back to the stored app.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        (await caches.open(APP)).put(new URL('./', self.registration.scope).href, res.clone());
        return res;
      } catch {
        return (await caches.match(new URL('./', self.registration.scope).href)) ?? Response.error();
      }
    })());
    return;
  }
  event.respondWith(cacheFirst(APP, req));
});

async function cacheFirst(name, req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') (await caches.open(name)).put(req, res.clone());
  return res;
}
