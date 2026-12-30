/* Service Worker для For girlfriend (PWA A1) */
const APP_VERSION = '2026.12.30-1';
const CACHE_NAME = `fg-cache-${APP_VERSION}`;
const PRECACHE_RELOAD = ['./', './manifest.json'];
const PRECACHE_ASSETS = ['./apple-touch-icon.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Обходим HTTP-кэш браузера для HTML и манифеста, чтобы не сохранить старую копию
    await Promise.all(
      PRECACHE_RELOAD.map(async url => {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (!res.ok) throw new Error(`Precache failed: ${url} (${res.status})`);
        await cache.put(url, res);
      })
    );
    await cache.addAll(PRECACHE_ASSETS);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k.startsWith('fg-cache-') && k !== CACHE_NAME)
        .map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // version.json и sw.js всегда читаем из сети без кэша
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // Навигация: мгновенный старт из кэша, обновление контролируется через sw.js + баннер
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match('./', { ignoreSearch: true });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') {
          await cache.put('./', res.clone());
        }
        return res;
      } catch (err) {
        return new Response('Нет подключения к сети. Открой приложение один раз с интернетом для сохранения офлайн-копии.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // Статика (иконки, манифест): cache-first
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(req, res.clone());
    }
    return res;
  })());
});
