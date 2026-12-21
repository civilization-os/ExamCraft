/* ExamCraft AI minimal app-shell service worker.
 * 只缓存基础静态壳与图标，绝不缓存 /api/*、/classroom/*、/openmaic/* 或动态请求，避免旧数据或代理响应污染。
 */
const CACHE_NAME = 'examcraft-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API, OpenMAIC classroom proxy, or SSE/WS paths
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/classroom/') ||
    url.pathname.startsWith('/openmaic/') ||
    url.pathname.startsWith('/_next/')
  ) {
    return;
  }

  // Navigation requests: network-first so deployments always serve latest index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Static hashed assets: let browser + cache serve normally without risking stale 404 HTML
  if (url.pathname === '/manifest.webmanifest' || url.pathname.endsWith('.png')) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
  }
});
