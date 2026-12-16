/* Service worker: guarda la app en el celular para que abra sin internet. */
const VERSION = 'heladeras-v6';
const APP = ['./', './index.html', './estilos.css', './app.js', './manifest.json', './icono.svg', './icono-192.png', './icono-512.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
const MAPAS = 'heladeras-mapas';
const MAX_TESELAS = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== MAPAS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // La planilla siempre va directo a internet
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;

  // Pedazos del mapa: se guardan los que ya se vieron, para poder usarlos sin señal
  if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open(MAPAS).then(async (c) => {
      const guardada = await c.match(req);
      if (guardada) return guardada;
      try {
        const r = await fetch(req);
        if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); recortar(c); }
        return r;
      } catch { return new Response('', { status: 504 }); }
    }));
    return;
  }

  // Fotos de Drive: primero lo guardado
  if (url.hostname === 'drive.google.com' && url.pathname.startsWith('/thumbnail')) {
    e.respondWith(caches.open(MAPAS).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { c.put(req, r.clone()); return r; })));
    return;
  }

  // La app: responde con lo guardado y actualiza en segundo plano
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const guardada = await c.match(req, { ignoreSearch: true });
    const red = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (guardada) { e.waitUntil(red); return guardada; }
    const r = await red;
    if (r) return r;
    if (req.mode === 'navigate') return c.match('./index.html');
    return new Response('', { status: 504 });
  }));
});

let recortando = false;
async function recortar(c) {
  if (recortando) return; recortando = true;
  try {
    const ks = await c.keys();
    for (let i = 0; i < ks.length - MAX_TESELAS; i++) await c.delete(ks[i]);
  } finally { recortando = false; }
}
