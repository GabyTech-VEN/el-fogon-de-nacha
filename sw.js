/* Service Worker · El Fogón de Nacha
   - Páginas (HTML): primero red, si no hay conexión usa la copia guardada.
   - Archivos estáticos (íconos, SDK de Firebase, fuentes): copia guardada y se actualiza en segundo plano.
   - Los datos en vivo de Firebase (menú, puntos, pedidos) NUNCA se guardan en caché.
   Cambia VERSION cada vez que publiques cambios para forzar la actualización. */
const VERSION = 'fogon-v3';
const ESTATICOS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', evento => {
  evento.waitUntil(
    caches.open(VERSION).then(cache => cache.addAll(ESTATICOS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(c => c !== VERSION).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

function esDatoEnVivo(url) {
  return url.hostname.endsWith('firebaseio.com') ||
         url.hostname.endsWith('firebasedatabase.app') ||
         url.hostname.includes('googleapis.com') && !url.hostname.startsWith('fonts.') ||
         url.hostname.includes('identitytoolkit') ||
         url.hostname.includes('securetoken') ||
         url.pathname.startsWith('/__/auth/');
}

self.addEventListener('fetch', evento => {
  const req = evento.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (esDatoEnVivo(url)) return;              // deja pasar Firebase en vivo
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  // Páginas: red primero
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    evento.respondWith(
      fetch(req)
        .then(res => {
          const copia = res.clone();
          caches.open(VERSION).then(c => c.put(req, copia));
          return res;
        })
        .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // Estáticos: caché primero y actualización en segundo plano
  const cacheable = url.origin === self.location.origin ||
                    url.hostname === 'www.gstatic.com' ||
                    url.hostname === 'fonts.googleapis.com' ||
                    url.hostname === 'fonts.gstatic.com';
  if (!cacheable) return;

  evento.respondWith(
    caches.open(VERSION).then(async cache => {
      const guardada = await cache.match(req);
      const red = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      }).catch(() => guardada);
      return guardada || red;
    })
  );
});
