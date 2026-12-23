/* PaisaFlow Service Worker — Offline-First App Shell Cache */
const CACHE_NAME = 'paisaflow-shell-v10';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './styles/main.css',
  './styles/tokens.css',
  './styles/base.css',
  './styles/layout.css',
  './styles/components.css',
  './styles/responsive.css',
  './styles/print.css',
  './src/main.js',
  './src/config/constants.js',
  './src/domain/dates.js',
  './src/domain/money.js',
  './src/domain/khata.js',
  './src/domain/budgets.js',
  './src/domain/ledger.js',
  './src/domain/wealth.js',
  './src/domain/parsers.js',
  './src/domain/analytics.js',
  './src/storage/schema.js',
  './src/storage/repository.js',
  './src/storage/crypto.js',
  './src/storage/receipts.js',
  './src/state/store.js',
  './src/ui/dom.js',
  './src/ui/backNav.js',
  './src/ui/charts.js',
  './src/ui/mobile.js',
  './src/ui/overview.js',
  './src/ui/ledger.js',
  './src/ui/wealth.js',
  './src/ui/budgets.js',
  './src/ui/khata.js',
  './src/ui/modals/txModal.js',
  './src/ui/modals/importModals.js',
  './src/ui/modals/securityReport.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML/CSS/JS so GitHub Pages updates arrive promptly while still working 100% offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
