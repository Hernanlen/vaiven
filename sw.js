// Guarda solo la aplicación, para que abra sin internet.
// Nunca toca lo que viene de Audius o de YouTube (incluido /api/audio): no se conserva entre visitas.
const CAJA = 'vaiven-app-7';
const PIEZAS = [
  './', 'index.html', 'privacidad.html', 'css/app.css', 'css/privacidad.css', 'manifest.webmanifest',
  'js/app.js', 'js/piezas.js', 'js/almacen.js', 'js/audius.js', 'js/youtube.js', 'js/catalogo.js', 'js/etiquetas.js', 'js/motor.js', 'js/escena.js', 'js/color.js', 'js/invidious.js', 'js/recomendar.js',
  'assets/fuentes/familjen-grotesk.woff2', 'assets/iconos/icono-192.png', 'assets/iconos/icono-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CAJA).then((c) => c.addAll(PIEZAS.map((p) => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('vaiven-') && n !== CAJA).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (u.pathname.includes('/api/')) return; // las búsquedas no se guardan
  // Primero la red, para tener siempre la última versión; si no hay, la copia guardada.
  e.respondWith((async () => {
    const c = await caches.open(CAJA);
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok && r.status === 200) e.waitUntil(c.put(e.request.mode === 'navigate' && !u.pathname.endsWith('privacidad.html') ? 'index.html' : e.request, r.clone()));
      return r;
    } catch {
      return (await c.match(e.request.mode === 'navigate' && !u.pathname.endsWith('privacidad.html') ? 'index.html' : e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
