// Сервис-воркер магазина: страница «нет соединения» и быстрый повторный запуск.
// Данные магазина (каталог, цены, остатки, заказы, вход, админка) НИКОГДА не кэшируются.
// Если меняете логику кэша, увеличьте VERSION: старые кэши удалятся сами.
const VERSION = 'v1';
const STATIC = `static-${VERSION}`;
const IMAGES = `images-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const MAX_ASSETS = 120;
const MAX_IMAGES = 80;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((c) => c.addAll([OFFLINE_URL, '/favicon.svg', '/icons/icon-192.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC && k !== IMAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache, max) {
  const keys = await cache.keys();
  if (keys.length > max) await cache.delete(keys[0]);
}

// Файлы сборки с хэшем в имени: из кэша, при отсутствии из сети
async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;

  const res = await fetch(req);
  if (res.ok) {
    cache.put(req, res.clone());
    trim(cache, MAX_ASSETS);
  }
  return res;
}

// Фото: показываем сохранённое сразу, а в фоне обновляем
async function staleWhileRevalidate(req) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(req);

  const net = fetch(req)
    .then((res) => {
      if (res.ok) {
        cache.put(req, res.clone());
        trim(cache, MAX_IMAGES);
      }
      return res;
    })
    .catch(() => hit);

  return hit || net;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const p = url.pathname;
  // Всё динамическое идёт напрямую в сеть
  if (p.startsWith('/api/') || p.startsWith('/admin') || p.endsWith('.php') || p === '/sw.js') return;

  // Страницы: сначала сеть, без сети страница «нет соединения»
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
    return;
  }

  if (p.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req));
    return;
  }

  if (p.startsWith('/uploads/') && req.destination === 'image') {
    event.respondWith(staleWhileRevalidate(req));
  }
});