const CACHE = 'id-watermark-v4';
const PREFIX = 'id-watermark-';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// 整批預快取：任一檔失敗即 install 失敗（舊版 SW 繼續服務），全成功才 skipWaiting
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// 只刪除 id-watermark- 開頭且非目前版本的舊快取
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(e) {
  const req = e.request;
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) e.waitUntil(cache.put(req, res.clone()).catch(() => {}));
    return res;
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (await cache.match('./index.html'));
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(e) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(e.request, { ignoreSearch: true });
  const update = fetch(e.request)
    .then((res) => {
      if (res && res.ok) return cache.put(e.request, res.clone()).catch(() => {}).then(() => res);
      return res;
    })
    .catch(() => null);
  if (hit) { e.waitUntil(update); return hit; }
  const res = await update;
  return res || Response.error();
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') e.respondWith(networkFirst(e));
  else e.respondWith(staleWhileRevalidate(e));
});
