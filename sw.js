/* momenTA service worker
   - HTML (navigasi): network-first, fallback ke cache saat offline
   - Aset statis (CSS, JS, gambar, ikon, font): cache-first
   - TIDAK menyentuh wa.me, Google Maps, API, atau request non-GET */
const VERSION = 'momenta-v1';
const PAGES = VERSION + '-pages';
const ASSETS = VERSION + '-assets';
const PRECACHE = ['/', '/manifest.json', '/icon-192.png', '/icon-512.png', '/icon.svg'];

/* CDN/font statis yang dipakai halaman (bukan API) */
const STATIC_HOSTS = [
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(ASSETS)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

const isStaticAsset = (req, url) =>
  ['style', 'script', 'image', 'font'].includes(req.destination) ||
  /\.(?:css|js|png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname);

const cacheable = (res) => res && (res.ok || res.type === 'opaque');

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  /* Lintas origin: hanya CDN/font statis; selain itu (wa.me, API, maps) dibiarkan ke jaringan */
  if (!sameOrigin && !STATIC_HOSTS.includes(url.hostname)) return;
  if (sameOrigin && url.pathname.startsWith('/api/')) return;

  /* HTML: network-first */
  if (req.mode === 'navigate' || (sameOrigin && req.headers.get('accept') && req.headers.get('accept').includes('text/html'))) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
    );
    return;
  }

  /* Aset statis: cache-first */
  if (isStaticAsset(req, url)) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(ASSETS).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
  }
});
