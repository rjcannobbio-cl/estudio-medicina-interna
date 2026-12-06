// Service worker: funciona sin internet y se actualiza solo cuando hay conexión.
// VERSION la reescribe tools/build-index.mjs en cada publicación.
const VERSION = '651261d772-b8ccbb';
const CACHE = 'estudio-' + VERSION;
const BASE = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'content/index.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(BASE);
    try {
      const indice = await (await fetch('content/index.json', { cache: 'no-cache' })).json();
      const archivos = indice.especialidades.flatMap(e => e.temas.map(t => t.archivo));
      await cache.addAll(archivos);
    } catch (e) { /* se cachearán al usarlos */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Red primero (para recibir contenido nuevo), caché si no hay conexión.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      const enCache = await cache.match(req, { ignoreSearch: true });
      if (enCache) return enCache;
      if (req.mode === 'navigate') return cache.match('index.html');
      throw e;
    }
  })());
});
