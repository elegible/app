// Service worker mínimo: guarda la "cáscara" de la app para que abra rápido.
// Los datos (Supabase) siempre se piden a la red.
const CACHE = 'elegible-v52';
const SHELL = ['./', 'index.html', 'admin.html', 'app.js', 'leads.js', 'ventas.js', 'bot.js', 'practica.js', 'eli.js', 'simulacro.js', 'experiencia.js', 'bienvenida.js', 'portada.js', 'plan.js', 'activar.js', 'manifest.webmanifest', 'icon.svg', 'eli.webp', 'bienvenida.webp'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('.mp4')) return;  // el video va directo a la red
  // Red primero, caché si no hay conexión: así siempre se ve la última versión publicada.
  e.respondWith(fetch(e.request).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
