// Guarda la app en el movil para que funcione sin cobertura. Subir la version al publicar cambios.
const VERSION = 'zumbi-14';
const ARCHIVOS = ['./', 'index.html', 'estilo.css', 'gabarito.woff2', 'zumbido.wav', 'zumbido-no.wav', 'comun.js', 'qrcode.js', 'app.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('zumbi-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Primero la copia guardada: con mala cobertura la app abre igual de rapido.
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
