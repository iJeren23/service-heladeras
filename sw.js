/* Service worker: guarda la app en el celular para que abra sin internet.
 * Con señal usa siempre la versión más nueva; sin señal, la guardada. */
const VERSION = 'heladeras-v8';
const APP = ['./', './index.html', './estilos.css', './app.js', './manifest.json', './icono.svg', './icono-192.png', './icono-512.png'];
const EXTERNOS = ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
const MAPAS = 'heladeras-mapas';
const MAX_TESELAS = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(async (c) => {
    // cache: 'reload' evita que se guarde una copia vieja que tenga el navegador
    await c.addAll(APP.map((u) => new Request(u, { cache: 'reload' })));
    await Promise.all(EXTERNOS.map((u) => c.add(u).catch(() => {})));
  }).then(() => self.skipWaiting()));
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

  // Pedazos del mapa y fotos: primero lo guardado (no cambian)
  if (url.hostname === 'tile.openstreetmap.org' || (url.hostname === 'drive.google.com' && url.pathname.startsWith('/thumbnail'))) {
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

  // La app: primero internet (versión nueva); si no hay señal o tarda, lo guardado
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const deRed = fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(req, r.clone()); return r; });
    const espera = new Promise((ok) => setTimeout(ok, 3500, null));
    try {
      const r = await Promise.race([deRed, espera]);
      if (r) return r;
    } catch { /* sin señal */ }
    const guardada = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    if (guardada) return guardada;
    try { return await deRed; } catch { return new Response('', { status: 504 }); }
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
