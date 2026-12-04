const CACHE_NAME = 'byeolsup-atelier-v2';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/illustrations/hero-atelier.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 외부 AI API, 폰트 및 Vite 개발 서버 HMR 요청은 네트워크 직통 처리
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.includes('react-refresh')
  ) {
    return;
  }

  // HTML 내비게이션: 네트워크 우선, 오프라인 시 캐시된 index.html 반환
  // (/v1/ 은 보관해 둔 이전 버전 — 새 버전 화면과 따로 캐시)
  if (req.mode === 'navigate') {
    const shellKey = url.pathname.startsWith('/v1/') ? '/v1/index.html' : '/index.html';
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(shellKey, clone));
          return res;
        })
        .catch(() => caches.match(shellKey))
    );
    return;
  }

  // 정적 리소스(삽화, JS/CSS, 아이콘): 캐시 우선 + 백그라운드/네트워크 갱신
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      });
    })
  );
});
