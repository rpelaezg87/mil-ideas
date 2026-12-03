// Service worker: permite abrir la app sin conexión.
// Cambia VERSION en cada publicación para que los teléfonos tomen la versión nueva.
const VERSION = 'mil-ideas-v11';
const SHELL = [
  './', './index.html', './app.js', './store.js', './expenses.js', './tasks.js', './products.js', './config.js', './styles.css',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const isFirebaseSdk = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (req.method !== 'GET' || (url.origin !== location.origin && !isFirebaseSdk)) return;

  // Mostrar lo guardado al instante y actualizar en segundo plano.
  const key = req.mode === 'navigate' ? new URL('./index.html', self.registration.scope).href : req;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(key, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
