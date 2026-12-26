/* Red primero, caché como respaldo. Sube la versión al añadir archivos. */
const CACHE = 'futbollog-v3';
const ASSETS = [
  './', './index.html', './style.css', './manifest.json',
  './vendor/chart.umd.js', './vendor/leaflet.js', './vendor/leaflet.css',
  ...['core','icons','sync','home','matches','calendar','stats','profiles','api','database','settings','app'].map(n => `./js/${n}.js`),
  ...['equipos','jugadores','competiciones','estadios','partidos'].map(n => `./data/${n}.csv`),
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('futbollog-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const own = url.origin === location.origin;
  // Sheets, API y mapas no se cachean
  if (e.request.method !== 'GET' || (!own && !FONT_HOSTS.includes(url.hostname))) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: own })) || Response.error())
  );
});
