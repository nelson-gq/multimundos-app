// Multimundos móvil - service worker: guarda los archivos de la app para que abra sin señal.
// Los datos NO pasan por acá (van directo a la nube y a IndexedDB).
const VERSION = '1.9.0';
const CACHE = 'multimundos-' + VERSION;
const ARCHIVOS = [
  './', 'index.html', 'movil.css', 'movil.js', 'almacen.js', 'manifest.webmanifest',
  'vendor/supabase.js', 'config.js', 'logica.js', 'nube.js', 'whatsapp.js',
  'tema.js', 'logo-datos.js', 'recibo-dibujo.js', 'semanas.js', 'gastos.js', 'carteles.js', 'recibo-movil.js', 'guia-movil.js',
  'img/logo-claro.png',
  'img/logo.png', 'img/globo.png', 'img/icono-192.png', 'img/icono-512.png', 'img/icono-mascara-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('multimundos-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// La app pide pasar a la versión nueva cuando el usuario toca "Actualizar"
self.addEventListener('message', (e) => { if (e.data === 'actualizar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // la nube va directo
  e.respondWith((async () => {
    const guardado = await caches.match(e.request, { ignoreSearch: true });
    if (guardado) return guardado;
    try { return await fetch(e.request); }
    catch (_) { return (await caches.match('index.html')) || Response.error(); }
  })());
});
