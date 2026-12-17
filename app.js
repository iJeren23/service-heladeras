/* Service de Heladeras — app del técnico.
 * Funciona sin internet: todo se guarda en el celular (IndexedDB) y los cambios
 * se mandan a la planilla de Google Sheets cuando hay señal. */
'use strict';

// ============================================================ Constantes
const MESES_SERVICE = 6;
// Dirección del script de la planilla (no es secreta: sin la clave no da acceso a nada)
const URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbymXQtQbCI5kxp7Ain24PhA7jx3w2iLBORt_xZLp2Lxmpd0F9_oIDxAiIeEamF20_fq/exec';
const METROS_POR_CUADRA = 100;

const ZONAS = {
  'Soriano': ['Mercedes', 'Dolores', 'Cardona', 'Egaña', 'Palmitas', 'Risso', 'José E. Rodó', 'Santa Catalina', 'Cañada Nieto', 'Villa Soriano', 'Florencio Sánchez', 'La Concordia'],
  'Río Negro': ['Fray Bentos', 'Young', 'Nuevo Berlín', 'San Javier', 'Greco'],
  'Paysandú': ['Guichón'],
};

// Centro aproximado de cada localidad (para el mapa y los datos de ejemplo)
const CENTRO = {
  'Mercedes': [-33.2524, -58.0305], 'Dolores': [-33.5328, -58.2153], 'Cardona': [-33.8708, -57.3745],
  'Egaña': [-33.6858, -57.5962], 'Palmitas': [-33.5070, -57.8047], 'Risso': [-33.4380, -57.7760],
  'José E. Rodó': [-33.6942, -57.5336], 'Santa Catalina': [-33.7928, -57.4892], 'Cañada Nieto': [-33.7111, -58.1243],
  'Villa Soriano': [-33.3975, -58.3197], 'Fray Bentos': [-33.1325, -58.2956], 'Young': [-32.6981, -57.6267],
  'Nuevo Berlín': [-32.9822, -58.0567], 'San Javier': [-32.6639, -58.1333], 'Greco': [-32.8056, -57.0580],
  'Guichón': [-32.3548, -57.1997], 'Florencio Sánchez': [-33.8778, -57.3967],
};

// Distintas formas de escribir lo mismo en la planilla -> nombre que usa la app
const ALIAS = { 'greeco': 'Greco', 'concordia': 'La Concordia', 'je rodo': 'José E. Rodó', 'jose enrique rodo': 'José E. Rodó', 'rodo': 'José E. Rodó' };
const clave = (s) => sinTildes(s).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
function nombreCanonico(texto, opciones) {
  const k = clave(texto);
  if (!k) return '';
  return opciones.find((o) => clave(o) === k) || (ALIAS[k] && opciones.includes(ALIAS[k]) ? ALIAS[k] : String(texto).trim());
}
const canonDep = (d) => nombreCanonico(d, Object.keys(ZONAS));
const canonCiudad = (c) => nombreCanonico(c, Object.values(ZONAS).flat());

// Columnas de la planilla (mismo orden que en Google Sheets)
const CAMPOS = ['numero', 'comercio', 'telefono', 'departamento', 'ciudad', 'direccion', 'modelo', 'lat', 'lng',
  'ultima_visita', 'proxima_visita', 'estado', 'notas', 'foto', 'actualizado'];

// ============================================================ Íconos
const IC = {
  casa: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.3"/><circle cx="4" cy="12" r="1.3"/><circle cx="4" cy="18" r="1.3"/>',
  mapa: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  lupa: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  atras: '<path d="M15 5l-7 7 7 7"/>',
  check: '<path d="M4 12.5l5 5L20 7"/>',
  ruta: '<path d="M3 11l18-8-8 18-2-8z"/>',
  tel: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  camara: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
  nota: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  baja: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  mira: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  flecha: '<path d="M9 5l7 7-7 7"/>',
  alerta: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.01"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  heladera: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 9h14M9 5v2M9 12v4"/>',
  nube: '<path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>',
  capas: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  puntos: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.7-4.3L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.7 4.3L21 15"/><path d="M21 20v-5h-5"/>',
  ordenar: '<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>',
  abajo: '<path d="M6 9l6 6 6-6"/>',
  cerrar: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const icono = (n) => `<span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ''}</svg></span>`;

// ============================================================ Utilidades
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');

function hoyISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function aFecha(iso) { if (!iso) return null; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return y ? new Date(y, m - 1, d) : null; }
function aISO(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function sumarMeses(iso, meses) {
  const d = aFecha(iso); const dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + meses);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ultimo)); return aISO(d);
}
function fechaLinda(iso) { const d = aFecha(iso); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '—'; }
function diasHasta(iso) { const d = aFecha(iso); if (!d) return null; return Math.round((d - aFecha(hoyISO())) / 86400000); }
function sinTildes(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

function distanciaM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Ubicación válida: dentro de la zona de Uruguay (descarta el "0, 0" que dejó la app vieja)
function tieneGPS(e) {
  if (!e || e.lat === '' || e.lng === '') return false;
  const la = parseFloat(e.lat), ln = parseFloat(e.lng);
  return !isNaN(la) && !isNaN(ln) && la < -29 && la > -36 && ln < -52 && ln > -59;
}
function distanciaA(e) { if (!S.pos || !tieneGPS(e)) return null; return distanciaM(S.pos, { lat: parseFloat(e.lat), lng: parseFloat(e.lng) }); }
function textoDistancia(m) {
  if (m == null) return '';
  const c = Math.round(m / METROS_POR_CUADRA);
  if (c <= 0) return 'Acá nomás';
  if (c === 1) return 'a 1 cuadra';
  if (c <= 40) return `a ${c} cuadras`;
  return `a ${(m / 1000).toLocaleString('es-UY', { maximumFractionDigits: 1 })} km`;
}

// Estado de mantenimiento
function vencida(e) { const d = diasHasta(e.proxima_visita); return d == null || d < 0; }
function activa(e) { return e.estado !== 'baja'; }
function textoEstado(e) {
  if (!activa(e)) return 'De baja';
  const d = diasHasta(e.proxima_visita);
  if (d == null) return 'Sin visita registrada';
  if (d < 0) return `Vencida hace ${-d} ${-d === 1 ? 'día' : 'días'}`;
  if (d === 0) return 'Vence hoy';
  return `Al día — faltan ${d} ${d === 1 ? 'día' : 'días'}`;
}

// ============================================================ Base de datos local (IndexedDB)
let db;
function abrirDB() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('service-heladeras', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('equipos', { keyPath: 'numero' });
      d.createObjectStore('pendientes', { keyPath: 'id' });
      d.createObjectStore('config');
    };
    r.onsuccess = () => { db = r.result; ok(); };
    r.onerror = () => mal(r.error);
  });
}
function op(store, modo, fn) {
  return new Promise((ok, mal) => {
    const t = db.transaction(store, modo); const req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req ? req.result : undefined);
    t.onerror = () => mal(t.error); t.onabort = () => mal(t.error);
  });
}
const DB = {
  todos: (s) => op(s, 'readonly', (o) => o.getAll()),
  leer: (s, k) => op(s, 'readonly', (o) => o.get(k)),
  poner: (s, v, k) => op(s, 'readwrite', (o) => (k === undefined ? o.put(v) : o.put(v, k))),
  borrar: (s, k) => op(s, 'readwrite', (o) => o.delete(k)),
  vaciar: (s) => op(s, 'readwrite', (o) => o.clear()),
};

// ============================================================ Estado en memoria
const S = {
  equipos: new Map(),
  pendientes: 0,
  config: { url: '', clave: '' },
  pos: null,
  sincronizando: false,
  sinRed: false,
  repetidos: [],
  orden: 'urgencia',
  ultimaSync: 0,
  errorSync: '',
  filtroMapa: 'todas',
  filtroCerca: 'vencidas',
};
const conectado = () => !!(S.config.url && S.config.clave);
const listaActivas = () => [...S.equipos.values()].filter(activa);

async function guardarEquipo(e, { subir = true } = {}) {
  e.actualizado = Date.now();
  S.equipos.set(e.numero, e);
  await DB.poner('equipos', e);
  if (subir && conectado()) {
    await DB.poner('pendientes', { id: 'g:' + e.numero, tipo: 'guardar', numero: e.numero, v: e.actualizado });
    await contarPendientes();
    programarSync();
  }
}
async function contarPendientes() { S.pendientes = (await DB.todos('pendientes')).length; pintarEstado(); }

function equipoVacio() { const e = {}; CAMPOS.forEach((c) => (e[c] = '')); e.estado = 'activa'; return e; }
function agregarNota(e, texto) {
  const linea = `${fechaLinda(hoyISO())} — ${texto.trim()}`;
  e.notas = e.notas ? `${linea}\n${e.notas}` : linea;
}

// ============================================================ Sincronización con Google Sheets
async function llamarServidor(cuerpo) {
  const r = await fetch(S.config.url, { method: 'POST', body: JSON.stringify({ clave: S.config.clave, ...cuerpo }) });
  if (!r.ok) throw new Error('El servidor respondió ' + r.status);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'Error en la planilla');
  return j;
}
function paraEnviar(e) { const o = {}; CAMPOS.forEach((c) => (o[c] = e[c] ?? '')); return o; }

let timerSync;
function programarSync(ms = 1500) { clearTimeout(timerSync); timerSync = setTimeout(sincronizar, ms); }

async function sincronizar() {
  if (!conectado() || S.sincronizando) return;
  if (!navigator.onLine) { pintarEstado(); return; }
  S.sincronizando = true; S.errorSync = ''; pintarEstado();
  try {
    const pend = await DB.todos('pendientes');
    // 1) Datos de equipos (todos juntos)
    const guardar = pend.filter((p) => p.tipo === 'guardar');
    if (guardar.length) {
      const equipos = guardar.map((p) => S.equipos.get(p.numero)).filter(Boolean).map(paraEnviar);
      await llamarServidor({ accion: 'guardar', equipos });
      for (const p of guardar) {
        const actual = await DB.leer('pendientes', p.id);
        if (actual && actual.v === p.v) await DB.borrar('pendientes', p.id); // si se editó mientras subía, queda pendiente
      }
    }
    // 2) Fotos (de a una, pesan más)
    for (const p of pend.filter((x) => x.tipo === 'foto')) {
      const r = await llamarServidor({ accion: 'foto', numero: p.numero, imagen: p.imagen });
      const e = S.equipos.get(p.numero);
      if (e) { e.foto = r.foto; if (e.foto_local === p.imagen) delete e.foto_local; await DB.poner('equipos', e); }
      await DB.borrar('pendientes', p.id);
    }
    // 3) Bajar la planilla completa
    const r = await llamarServidor({ accion: 'leer' });
    await mezclar(r.equipos || []);
    S.repetidos = r.repetidos || [];
    S.ultimaSync = Date.now();
    S.sinRed = false;
    await DB.poner('config', S.ultimaSync, 'ultimaSync');
  } catch (err) {
    // TypeError = no hubo conexión (señal débil, sin datos): no es un error de la planilla
    S.sinRed = err instanceof TypeError || !navigator.onLine;
    S.errorSync = S.sinRed ? '' : (err.message || 'No se pudo conectar');
    console.warn('Sincronización:', err);
  } finally {
    S.sincronizando = false;
    await contarPendientes();
    refrescarSiSePuede();
  }
}

async function mezclar(remotos) {
  const pend = new Set((await DB.todos('pendientes')).map((p) => p.numero));
  const vistos = new Set();
  for (const raw of remotos) {
    const rem = equipoVacio();
    CAMPOS.forEach((c) => (rem[c] = raw[c] == null ? '' : String(raw[c])));
    rem.numero = rem.numero.trim();
    if (!rem.numero) continue;
    rem.estado = rem.estado === 'baja' ? 'baja' : 'activa';
    rem.departamento = canonDep(rem.departamento);
    rem.ciudad = canonCiudad(rem.ciudad);
    // Si la ciudad es conocida, manda su departamento (ej.: Guichón es de Paysandú)
    const depDeCiudad = Object.keys(ZONAS).find((d) => ZONAS[d].includes(rem.ciudad));
    if (depDeCiudad) rem.departamento = depDeCiudad;
    if (!tieneGPS(rem)) { rem.lat = ''; rem.lng = ''; }
    rem.actualizado = 0;
    vistos.add(rem.numero);
    const loc = S.equipos.get(rem.numero);
    if (loc && pend.has(rem.numero)) continue; // tiene cambios sin subir: gana lo del celular
    if (loc && loc.foto_local && !rem.foto) rem.foto_local = loc.foto_local;
    S.equipos.set(rem.numero, rem);
    await DB.poner('equipos', rem);
  }
  // Lo que se borró de la planilla, se borra del celular (salvo que tenga cambios sin subir)
  for (const num of [...S.equipos.keys()]) {
    if (!vistos.has(num) && !pend.has(num)) { S.equipos.delete(num); await DB.borrar('equipos', num); }
  }
}

function pintarEstado() {
  const b = $('#estadoSync'); if (!b) return;
  let clase = '', txt;
  if (!conectado()) { clase = 'demo'; txt = 'Sin planilla'; }
  else if (S.sincronizando) { clase = 'pendiente girando'; txt = 'Subiendo…'; }
  else if (!navigator.onLine || S.sinRed) { clase = S.pendientes ? 'pendiente' : 'demo'; txt = S.pendientes ? `Sin señal · ${S.pendientes}` : 'Sin señal'; }
  else if (S.errorSync) { clase = 'error'; txt = 'Error al subir'; }
  else if (S.pendientes) { clase = 'pendiente'; txt = `${S.pendientes} por subir`; }
  else { txt = 'Al día'; }
  b.className = 'estado-sync ' + clase;
  b.innerHTML = `<span class="punto"></span>${esc(txt)}`;
}

// ============================================================ Ubicación
let ultimoRepintadoPos = 0;
function iniciarGPS() {
  if (!('geolocation' in navigator)) return;
  navigator.geolocation.watchPosition((p) => {
    const nueva = { lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy };
    const movio = !S.pos || distanciaM(S.pos, nueva) > 40;
    S.pos = nueva;
    if (movio && Date.now() - ultimoRepintadoPos > 15000) { ultimoRepintadoPos = Date.now(); refrescarSiSePuede(true); }
    actualizarYoEnMapa();
  }, () => {}, { enableHighAccuracy: true, maximumAge: 20000, timeout: 30000 });
}
function pedirUbicacionAhora() {
  return new Promise((ok, mal) => {
    if (!('geolocation' in navigator)) return mal(new Error('Este celular no tiene GPS disponible'));
    navigator.geolocation.getCurrentPosition(
      (p) => { S.pos = { lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }; ok(S.pos); },
      (e) => mal(new Error(e.code === 1 ? 'Falta dar permiso de ubicación a la app' : 'No se pudo obtener la ubicación. Probá al aire libre.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}

// ============================================================ Avisos, hojas y menús
let timerToast;
function aviso(texto, accion, ic = 'check') {
  const t = $('#toast');
  t.innerHTML = `<span class="toast-ic">${icono(ic)}</span><span class="toast-txt">${esc(texto)}</span>${accion ? `<button type="button">${esc(accion.texto)}</button>` : ''}`;
  t.hidden = false; t.classList.remove('saliendo');
  const cerrar = () => { t.classList.add('saliendo'); setTimeout(() => { t.hidden = true; t.classList.remove('saliendo'); }, 220); };
  if (accion) t.querySelector('button').onclick = () => { cerrar(); accion.fn(); };
  clearTimeout(timerToast); timerToast = setTimeout(cerrar, accion ? 8000 : 3000);
}

// Hoja que sube desde abajo (bottom sheet)
let cerrarHoja = null, cerrarMenu = null;
function cerrarFlotantes() { if (cerrarHoja) cerrarHoja(null); if (cerrarMenu) cerrarMenu(); }
function hoja({ titulo, sub = '', html = '', botones = [], alAbrir }) {
  return new Promise((resolver) => {
    const m = $('#modal');
    m.innerHTML = `<div class="hoja" role="dialog" aria-modal="true"><span class="hoja-asa"></span>
      ${titulo ? `<h3>${esc(titulo)}</h3>` : ''}${sub ? `<p class="hoja-sub">${sub}</p>` : ''}${html}
      ${botones.length ? `<div class="pila">${botones.map((b, i) => `<button type="button" class="btn ${b.clase || ''}" data-i="${i}">${b.texto}</button>`).join('')}</div>` : ''}</div>`;
    m.hidden = false; m.classList.remove('saliendo');
    let hecho = false;
    const cerrar = (valor) => {
      if (hecho) return; hecho = true; cerrarHoja = null;
      m.classList.add('saliendo');
      setTimeout(() => { m.hidden = true; m.innerHTML = ''; m.classList.remove('saliendo'); }, 240);
      resolver(valor);
    };
    m.onclick = (ev) => {
      if (ev.target === m) return cerrar(null);
      const b = ev.target.closest('button[data-i]'); if (!b) return;
      const def = botones[+b.dataset.i];
      cerrar(def.valor === undefined ? def.texto : (typeof def.valor === 'function' ? def.valor(m) : def.valor));
    };
    cerrarHoja = cerrar;
    if (alAbrir) alAbrir(m, cerrar);
    const primero = m.querySelector('textarea, input'); if (primero) setTimeout(() => primero.focus(), 280);
  });
}
const ventana = hoja;

// Lista para elegir una opción (reemplaza los desplegables nativos)
function elegir(titulo, opciones, actual) {
  return hoja({
    titulo,
    html: `<ul class="opciones">${opciones.map((o, i) => `<li><button type="button" class="opcion ${o === actual ? 'activa' : ''}" data-op="${i}" style="--i:${i}">
      <span>${esc(o)}</span>${o === actual ? icono('check') : ''}</button></li>`).join('')}</ul>`,
    alAbrir(m, cerrar) {
      m.querySelectorAll('[data-op]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); cerrar(opciones[+b.dataset.op]); }));
    },
  });
}

// Menú desplegable anclado a un botón
function abrirMenu(ancla, items) {
  const capa = $('#popover');
  capa.innerHTML = `<div class="pop" role="menu">${items.map((it, i) => (it === '-' ? '<hr>' : `<button type="button" role="menuitem" class="pop-item ${it.peligro ? 'peligro' : ''} ${it.activo ? 'activo' : ''}" data-i="${i}" style="--i:${i}">
      <span class="pop-ic">${icono(it.ic)}</span><span class="pop-txt">${esc(it.texto)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.activo ? `<span class="pop-check">${icono('check')}</span>` : ''}</button>`)).join('')}</div>`;
  capa.hidden = false; capa.classList.remove('saliendo');
  const pop = capa.firstElementChild;
  const r = ancla.getBoundingClientRect();
  const izq = r.left + r.width / 2 < innerWidth / 2;
  const arriba = r.bottom + pop.offsetHeight + 16 > innerHeight;
  pop.style.top = (arriba ? Math.max(12, r.top - pop.offsetHeight - 8) : r.bottom + 8) + 'px';
  if (izq) { pop.style.left = Math.max(12, r.left) + 'px'; } else { pop.style.right = Math.max(12, innerWidth - r.right) + 'px'; }
  pop.style.transformOrigin = `${arriba ? 'bottom' : 'top'} ${izq ? 'left' : 'right'}`;
  const cerrar = () => { cerrarMenu = null; capa.classList.add('saliendo'); setTimeout(() => { capa.hidden = true; capa.innerHTML = ''; capa.classList.remove('saliendo'); }, 160); };
  cerrarMenu = cerrar;
  capa.onclick = (ev) => {
    const b = ev.target.closest('[data-i]');
    cerrar();
    if (b) { const it = items[+b.dataset.i]; setTimeout(() => it.accion(), 120); }
  };
}

// Animación de "¡Visita registrada!"
function celebrar(titulo, sub) {
  return new Promise((ok) => {
    const x = $('#exito');
    x.innerHTML = `<div class="exito-centro"><svg class="exito-check" viewBox="0 0 96 96">
        <circle class="ec-fondo" cx="48" cy="48" r="44"/><circle class="ec-aro" cx="48" cy="48" r="44"/>
        <path class="ec-tilde" d="M29 50l13 13 26-28"/></svg>
      <p class="exito-titulo">${esc(titulo)}</p><p class="exito-sub">${sub}</p></div>
      <div class="confeti">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`;
    x.hidden = false; x.classList.remove('saliendo');
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    setTimeout(() => { x.classList.add('saliendo'); setTimeout(() => { x.hidden = true; x.innerHTML = ''; ok(); }, 300); }, 1500);
  });
}

// Números que cuentan hasta su valor y anillo que se dibuja
function animarNumeros(raiz, sinAnim) {
  raiz.querySelectorAll('[data-contar]').forEach((el) => {
    const fin = +el.dataset.contar;
    if (sinAnim || fin === 0) { el.textContent = fin; return; }
    const t0 = performance.now(), dur = 900;
    const paso = (t) => {
      const p = Math.min(1, (t - t0) / dur), k = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(fin * k);
      if (p < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
  raiz.querySelectorAll('.anillo-prog').forEach((c) => {
    const fin = c.dataset.fin;
    if (sinAnim) { c.style.transition = 'none'; c.style.strokeDashoffset = fin; return; }
    requestAnimationFrame(() => requestAnimationFrame(() => (c.style.strokeDashoffset = fin)));
  });
}

// ============================================================ Componentes
function estadoCorto(e) {
  if (!activa(e)) return { clase: 'baja', titulo: 'De baja', detalle: 'retirada' };
  const d = diasHasta(e.proxima_visita);
  if (d == null) return { clase: 'mal', titulo: 'Vencida', detalle: 'sin visita' };
  if (d < 0) return { clase: 'mal', titulo: 'Vencida', detalle: `hace ${-d} d` };
  if (d === 0) return { clase: 'mal', titulo: 'Vence hoy', detalle: '' };
  return { clase: d <= 30 ? 'pronto' : 'ok', titulo: d <= 30 ? 'Por vencer' : 'Al día', detalle: d <= 30 ? `en ${d} d` : `hasta ${fechaCorta(e.proxima_visita)}` };
}
function fechaCorta(iso) { const d = aFecha(iso); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}` : '—'; }
function iniciales(t) {
  const p = String(t || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter((x) => x.length > 1 || /\d/.test(x));
  return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
}
function distCorta(m) {
  if (m == null) return '';
  const c = Math.round(m / METROS_POR_CUADRA);
  return c <= 40 ? `${c} ${c === 1 ? 'cuadra' : 'cuadras'}` : `${(m / 1000).toLocaleString('es-UY', { maximumFractionDigits: 1 })} km`;
}
function itemEquipo(e, i = 0) {
  const est = estadoCorto(e); const d = distanciaA(e);
  return `<li style="--i:${Math.min(i, 14)}"><a class="fila ${est.clase}" href="#/equipo/${encodeURIComponent(e.numero)}">
    <span class="avatar">${esc(iniciales(e.comercio))}</span>
    <span class="fila-cuerpo"><b>${esc(e.comercio || 'Sin nombre')}</b>
      <span>N° ${esc(e.numero)} · ${esc(e.direccion || e.ciudad || 'Sin dirección')}</span></span>
    <span class="fila-lado"><span class="etq">${esc(est.titulo)}</span>
      <small>${[est.detalle, d != null ? distCorta(d) : ''].filter(Boolean).map(esc).join(' · ')}</small></span></a></li>`;
}
function listaEquipos(arr, vacio = 'No hay heladeras para mostrar.') {
  return arr.length ? `<ul class="grupo">${arr.map(itemEquipo).join('')}</ul>`
    : `<div class="vacio"><span class="vacio-ic">${icono('check')}</span><p>${vacio}</p></div>`;
}
function esqueleto(n = 4) {
  return `<ul class="grupo esqueleto">${Array.from({ length: n }, () => '<li><div class="fila"><span class="avatar sk"></span><span class="fila-cuerpo"><b class="sk sk-l"></b><span class="sk sk-c"></span></span></div></li>').join('')}</ul>`;
}
const porUrgencia = (a, b) => (a.proxima_visita || '0000').localeCompare(b.proxima_visita || '0000') || a.comercio.localeCompare(b.comercio);
function porCercania(a, b) {
  const da = distanciaA(a), dbb = distanciaA(b);
  if (da == null && dbb == null) return porUrgencia(a, b);
  if (da == null) return 1; if (dbb == null) return -1; return da - dbb;
}
const ORDENES = {
  urgencia: { texto: 'Más atrasadas primero', corto: 'Urgencia', ic: 'reloj', fn: porUrgencia },
  cercania: { texto: 'Más cercanas primero', corto: 'Cercanía', ic: 'pin', fn: porCercania },
  nombre: { texto: 'Por nombre (A-Z)', corto: 'Nombre', ic: 'ordenar', fn: (a, b) => a.comercio.localeCompare(b.comercio) },
};
const ordenar = (arr) => arr.sort(ORDENES[S.orden].fn);
function botonOrden() { return `<button class="desplegable" data-accion="menu-orden">${icono('ordenar')}<span>${ORDENES[S.orden].corto}</span>${icono('abajo')}</button>`; }
function contar(arr) { const v = arr.filter(vencida).length; return { total: arr.length, vencidas: v, aldia: arr.length - v }; }
function anillo(c, tam = 132, grosor = 12, centro = true) {
  const r = (tam - grosor) / 2, L = 2 * Math.PI * r;
  const p = c.total ? c.aldia / c.total : 0;
  return `<div class="anillo" style="width:${tam}px;height:${tam}px">
    <svg viewBox="0 0 ${tam} ${tam}"><circle class="anillo-fondo" cx="${tam / 2}" cy="${tam / 2}" r="${r}" stroke-width="${grosor}"/>
      <circle class="anillo-prog" cx="${tam / 2}" cy="${tam / 2}" r="${r}" stroke-width="${grosor}" stroke-dasharray="${L}" style="stroke-dashoffset:${L}" data-fin="${L * (1 - p)}"/></svg>
    ${centro ? `<div class="anillo-centro"><b data-contar="${Math.round(p * 100)}">0</b><span>% al día</span></div>` : ''}</div>`;
}
function seccion(titulo, extra = '', n = null) {
  return `<div class="sec"><h2>${esc(titulo)}${n != null ? ` <span class="sec-n">${n}</span>` : ''}</h2>${extra}</div>`;
}

// ============================================================ Vistas
const VISTAS = {};
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

VISTAS.inicio = () => {
  const act = listaActivas();
  const c = contar(act);
  const pronto = act.filter((e) => { const d = diasHasta(e.proxima_visita); return d != null && d >= 0 && d <= 30; }).length;
  const hoy = new Date(); const h = hoy.getHours();
  const saludo = h < 12 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
  const prioridad = act.filter(vencida).sort(S.pos ? porCercania : porUrgencia).slice(0, 4);
  const cargando = conectado() && !S.equipos.size && S.sincronizando;
  const acceso = (href, ic, t) => `<a class="acceso" href="${href}"><span class="acceso-ic">${icono(ic)}</span><span>${t}</span></a>`;
  return {
    titulo: 'Inicio', tituloBarra: 'Service de Heladeras', sinEncabezado: true,
    html: `
      <section class="saludo">
        <p>${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]}</p>
        <h1>${saludo}</h1>
      </section>
      <section class="resumen">
        ${anillo(c)}
        <div class="resumen-datos">
          <p class="rd-titulo">${c.total} heladeras activas</p>
          <a class="rd-fila" href="#/estado/aldia"><span class="punto ok"></span><span>Al día</span><b data-contar="${c.aldia}">0</b></a>
          <a class="rd-fila" href="#/estado/vencidas"><span class="punto mal"></span><span>Vencidas</span><b data-contar="${c.vencidas}">0</b></a>
          <div class="rd-fila tenue"><span class="punto pronto"></span><span>Por vencer (30 d)</span><b data-contar="${pronto}">0</b></div>
        </div>
      </section>
      ${!conectado() ? `<a class="aviso" href="#/ajustes"><span class="aviso-ic">${icono('nube')}</span><span><b>Modo de prueba</b><small>Conectá la planilla de Google</small></span>${icono('flecha')}</a>` : ''}
      <div class="accesos">
        ${acceso('#/zonas', 'capas', 'Zonas')}
        ${acceso('#/cerca', 'pin', 'Cerca mío')}
        ${acceso('#/nuevo', 'mas', 'Nuevo')}
        ${acceso('#/buscar', 'lupa', 'Buscar')}
      </div>
      ${seccion('Para visitar primero', `<a class="ver-todo" href="#/estado/vencidas">Ver todas</a>`)}
      <p class="sec-sub">${S.pos ? 'Vencidas más cerca de donde estás' : 'Las que llevan más tiempo vencidas'}</p>
      ${cargando ? esqueleto(4) : listaEquipos(prioridad, '¡No hay heladeras vencidas! Todo al día.')}`,
  };
};

VISTAS.estado = ([tipo]) => {
  const venc = tipo === 'vencidas';
  const arr = ordenar(listaActivas().filter((e) => vencida(e) === venc));
  return {
    titulo: venc ? 'Vencidas' : 'Al día', sup: `${arr.length} heladeras`, atras: '#/',
    html: `<div class="herramientas">${botonOrden()}</div>${listaEquipos(arr)}`,
  };
};

// En la ruta, un nombre vacío viaja como "-"
const aRuta = (s) => encodeURIComponent(s || '-');
const deRuta = (s) => (s === '-' ? '' : s);
const nombreZona = (s) => s || 'Sin dato';

function itemZona(href, nombre, detalle, c, i) {
  return `<li style="--i:${i}"><a class="fila zona" href="${href}">
    ${anillo(c, 46, 6, false)}
    <span class="fila-cuerpo"><b>${esc(nombre)}</b><span>${detalle}</span></span>
    <span class="fila-lado">${c.vencidas ? `<span class="etq mal">${c.vencidas} vencidas</span>` : c.total ? '<span class="etq ok">Al día</span>' : '<span class="etq gris">Vacía</span>'}</span>
    <span class="chev">${icono('flecha')}</span></a></li>`;
}

VISTAS.zonas = () => {
  const act = listaActivas();
  const deps = [...new Set([...Object.keys(ZONAS), ...act.map((e) => e.departamento)])];
  const filas = deps.map((dep, i) => {
    const arr = act.filter((e) => e.departamento === dep);
    const nCiu = new Set([...(ZONAS[dep] || []), ...arr.map((e) => e.ciudad)]).size;
    return itemZona(`#/zona/${aRuta(dep)}`, nombreZona(dep), `${arr.length} heladeras · ${nCiu} ${nCiu === 1 ? 'ciudad' : 'ciudades'}`, contar(arr), i);
  });
  return { titulo: 'Zonas', sup: 'Departamentos', html: `<ul class="grupo">${filas.join('')}</ul>` };
};

VISTAS.zona = ([depR]) => {
  const dep = deRuta(depR);
  const act = listaActivas().filter((e) => e.departamento === dep);
  const ciudades = [...new Set([...(ZONAS[dep] || []), ...act.map((e) => e.ciudad)])]
    .map((ciu) => ({ ciu, c: contar(act.filter((e) => e.ciudad === ciu)) }))
    .sort((a, b) => b.c.vencidas - a.c.vencidas || b.c.total - a.c.total);
  const filas = ciudades.map(({ ciu, c }, i) => itemZona(`#/ciudad/${aRuta(dep)}/${aRuta(ciu)}`, nombreZona(ciu), `${c.total} heladeras`, c, i));
  return { titulo: nombreZona(dep), sup: `${act.length} heladeras · ${ciudades.length} ciudades`, atras: '#/zonas', html: `<ul class="grupo">${filas.join('')}</ul>` };
};

VISTAS.ciudad = ([depR, ciuR]) => {
  const dep = deRuta(depR), ciu = deRuta(ciuR);
  const arr = listaActivas().filter((e) => e.departamento === dep && e.ciudad === ciu);
  const c = contar(arr);
  const venc = ordenar(arr.filter(vencida));
  const ok = ordenar(arr.filter((e) => !vencida(e)));
  return {
    titulo: nombreZona(ciu), sup: nombreZona(dep), atras: '#/zona/' + aRuta(dep),
    html: `<div class="pastillas">
        <span class="pastilla ok"><b data-contar="${c.aldia}">0</b> al día</span>
        <span class="pastilla mal"><b data-contar="${c.vencidas}">0</b> vencidas</span>
        <a class="pastilla accion" href="#/mapa/${aRuta(ciu)}">${icono('mapa')} Mapa</a>
      </div>
      ${arr.length ? `<div class="herramientas">${botonOrden()}</div>` : ''}
      ${venc.length ? `${seccion('Vencidas', '', venc.length)}${listaEquipos(venc)}` : ''}
      ${ok.length ? `${seccion('Al día', '', ok.length)}${listaEquipos(ok)}` : ''}
      ${!arr.length ? '<div class="vacio"><span class="vacio-ic">' + icono('heladera') + '</span><p>No hay heladeras cargadas acá.</p></div>' : ''}`,
  };
};

VISTAS.cerca = () => {
  const f = S.filtroCerca;
  let arr = listaActivas().filter(tieneGPS);
  if (f === 'vencidas') arr = arr.filter(vencida);
  arr.sort(porCercania);
  const seg = `<div class="segmento ${f === 'todas' ? 'der' : ''}"><span class="seg-thumb"></span>
    <button data-accion="filtro-cerca" data-v="vencidas">Sólo vencidas</button><button data-accion="filtro-cerca" data-v="todas">Todas</button></div>`;
  if (!S.pos) {
    return { titulo: 'Cerca mío', sup: 'Ordenadas por distancia', html: `${seg}<div class="tarjeta centro"><span class="pulso">${icono('mira')}</span>
      <h3>Activá tu ubicación</h3><p class="sub">Para ver qué heladeras tenés cerca, la app necesita saber dónde estás.</p>
      <button class="btn primario" data-accion="pedir-ubicacion">Usar mi ubicación</button></div>` };
  }
  return { titulo: 'Cerca mío', sup: 'Distancia en línea recta · 1 cuadra ≈ 100 m', html: `${seg}${listaEquipos(arr.slice(0, 60), 'No hay heladeras vencidas con ubicación GPS cargada.')}` };
};

VISTAS.buscar = () => ({
  titulo: 'Buscar', sup: 'Por número de equipo o comercio',
  html: `<div class="buscador">${icono('lupa')}<input id="q" type="search" inputmode="search" autocomplete="off" placeholder="Ej: 10234 o Almacén" aria-label="Buscar"><button class="limpiar" id="limpiar" hidden aria-label="Borrar">${icono('cerrar')}</button></div>
    <div id="resultados"></div>`,
  despues() {
    const q = $('#q'); const out = $('#resultados'); const lim = $('#limpiar');
    const recientes = () => {
      const arr = [...S.equipos.values()].filter((e) => e.ultima_visita).sort((a, b) => b.ultima_visita.localeCompare(a.ultima_visita)).slice(0, 5);
      return arr.length ? `${seccion('Visitadas recientemente')}${listaEquipos(arr)}` : '';
    };
    const buscar = () => {
      const t = sinTildes(q.value.trim()); lim.hidden = !t;
      if (!t) { out.innerHTML = recientes(); return; }
      const todos = [...S.equipos.values()];
      const exacto = todos.filter((e) => sinTildes(e.numero) === t);
      const parecidos = todos.filter((e) => sinTildes(e.numero) !== t && (sinTildes(e.numero).includes(t) || sinTildes(e.comercio).includes(t) || sinTildes(e.direccion).includes(t)));
      const res = [...exacto, ...parecidos.sort(porUrgencia)].slice(0, 40);
      out.innerHTML = (res.length ? `<p class="sec-sub">${res.length} resultado${res.length === 1 ? '' : 's'}</p>` : '') + listaEquipos(res, `No se encontró nada con “${esc(q.value)}”.`);
    };
    q.addEventListener('input', buscar);
    lim.onclick = () => { q.value = ''; buscar(); q.focus(); };
    buscar();
  },
});

VISTAS.equipo = ([num]) => {
  const e = S.equipos.get(num);
  if (!e) return { titulo: 'No encontrado', atras: '#/', html: `<div class="vacio"><p>No existe el equipo N° ${esc(num)}.</p></div>` };
  const d = distanciaA(e);
  const est = estadoCorto(e);
  const color = !activa(e) ? 'gris' : vencida(e) ? 'mal' : est.clase === 'pronto' ? 'pronto' : 'ok';
  const foto = e.foto_local || e.foto;
  const notas = (e.notas || '').split('\n').filter(Boolean).map((l, i) => {
    const m = l.match(/^(\d{2}\/\d{2}\/\d{4}) — (.*)$/);
    return `<li style="--i:${i}">${m ? `<span class="fecha">${m[1]}</span><span>${esc(m[2])}</span>` : `<span>${esc(l)}</span>`}</li>`;
  }).join('');
  const dato = (ic, t, v) => `<li><span class="dato-ic">${icono(ic)}</span><span class="dl">${t}</span><span class="dv">${v}</span></li>`;
  const tel = e.telefono ? e.telefono.replace(/[^\d+]/g, '') : '';
  return {
    titulo: e.comercio, tituloBarra: `N° ${e.numero}`, atras: 'atras', sinEncabezado: true,
    menu: () => [
      { ic: 'editar', texto: 'Editar datos', accion: () => (location.hash = '#/editar/' + encodeURIComponent(e.numero)) },
      { ic: 'mira', texto: 'Guardar ubicación aquí', sub: 'Estoy en el comercio', accion: () => ACCIONES['gps-aqui']() },
      { ic: 'nota', texto: 'Agregar nota', accion: () => ACCIONES.nota() },
      '-',
      activa(e) ? { ic: 'baja', texto: 'Dar de baja', peligro: true, accion: () => ACCIONES.baja() }
        : { ic: 'sync', texto: 'Volver a activar', accion: () => ACCIONES.reactivar() },
    ],
    accionFija: activa(e) ? `<button class="btn exito" data-accion="visita">${icono('check')} ¡Visita hecha!</button>` : '',
    html: `
      <section class="ficha-hero ${color}">
        <div class="fh-estado"><span class="fh-ic">${icono(color === 'mal' ? 'alerta' : color === 'gris' ? 'baja' : 'check')}</span>
          <div><b>${esc(textoEstado(e))}</b><small>${activa(e) ? `Próxima visita · ${fechaLinda(e.proxima_visita)}` : 'Equipo retirado'}</small></div></div>
        <span class="fh-num">Equipo N° ${esc(e.numero)}</span>
        <h1>${esc(e.comercio)}</h1>
        <p class="fh-dir">${esc(e.direccion || 'Sin dirección')} · ${esc([e.ciudad, e.departamento].filter(Boolean).join(', '))}</p>
        ${d != null ? `<span class="fh-dist">${icono('pin')} ${textoDistancia(d)}</span>` : ''}
      </section>
      <div class="redondos">
        <a href="${urlRuta(e)}" target="_blank" rel="noopener"><span>${icono('ruta')}</span>Llegar</a>
        ${tel ? `<a href="tel:${esc(tel)}"><span>${icono('tel')}</span>Llamar</a>` : `<a class="off" aria-disabled="true"><span>${icono('tel')}</span>Sin tel.</a>`}
        <label><span>${icono('camara')}</span>Foto<input type="file" accept="image/*" capture="environment" id="inFoto" hidden></label>
        <a href="#" data-accion="nota"><span>${icono('nota')}</span>Nota</a>
      </div>
      ${seccion('Datos del equipo')}
      <ul class="grupo datos">
        ${dato('heladera', 'Modelo', esc(e.modelo || '—'))}
        ${dato('tel', 'Teléfono', esc(e.telefono || '—'))}
        ${dato('calendario', 'Última visita', fechaLinda(e.ultima_visita))}
        ${dato('reloj', 'Próxima visita', fechaLinda(e.proxima_visita))}
        ${dato('pin', 'Ubicación', tieneGPS(e) ? 'Cargada' : '<button class="link" data-accion="gps-aqui">Guardar aquí</button>')}
      </ul>
      ${foto ? `${seccion('Foto')}<div class="foto-marco"><img class="foto" src="${esc(foto)}" alt="Foto de la heladera" loading="lazy"></div>` : ''}
      ${seccion('Historial', '<button class="ver-todo" data-accion="nota">+ Nota</button>')}
      <div class="tarjeta">${notas ? `<ul class="historial">${notas}</ul>` : '<p class="sub" style="margin:0">Sin notas todavía.</p>'}</div>`,
    despues() {
      const inp = $('#inFoto');
      if (inp) inp.onchange = () => inp.files[0] && ponerFoto(e.numero, inp.files[0]);
    },
  };
};

function urlRuta(e) {
  const destino = tieneGPS(e) ? `${e.lat},${e.lng}` : `${e.direccion}, ${e.ciudad}, ${e.departamento}, Uruguay`;
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destino)}`;
}

// ---------- Formulario (alta / edición)
function vistaFormulario(e, nuevo) {
  const campo = (nombre, etiqueta, extra = '', valor = e[nombre]) => `<label class="campo"><span>${etiqueta}</span><input class="ent" name="${nombre}" value="${esc(valor)}" ${extra}></label>`;
  const selector = (nombre, etiqueta) => `<div class="campo"><span>${etiqueta}</span>
    <button type="button" class="ent selector" data-sel="${nombre}"><span class="sel-valor">${esc(e[nombre]) || '<i>Elegir…</i>'}</span>${icono('abajo')}</button>
    <input type="hidden" name="${nombre}" value="${esc(e[nombre])}"></div>`;
  return {
    titulo: nuevo ? 'Comercio nuevo' : 'Editar datos', sup: nuevo ? 'Alta de equipo' : `Equipo N° ${e.numero}`, atras: 'atras', formulario: true,
    accionFija: `<button class="btn primario" type="submit" form="form">${icono('check')} Guardar</button>`,
    html: `<form id="form" novalidate>
      <div class="form-grupo">
        ${campo('numero', 'Número de equipo *', `inputmode="numeric" autocomplete="off" ${nuevo ? '' : 'readonly'}`)}
        ${campo('comercio', 'Nombre del comercio *', 'autocomplete="off"')}
        ${campo('telefono', 'Teléfono', 'type="tel" inputmode="tel"')}
      </div>
      <div class="form-grupo">
        ${selector('departamento', 'Departamento *')}
        ${selector('ciudad', 'Ciudad *')}
        ${campo('direccion', 'Dirección', 'placeholder="Calle, número y esquina"')}
        <div class="campo"><span>Ubicación GPS</span>
          <button type="button" class="ent selector" data-accion="gps-form"><span id="gpsTexto" class="sel-valor">${tieneGPS(e) ? `${(+e.lat).toFixed(5)}, ${(+e.lng).toFixed(5)}` : '<i>Usar mi ubicación (estoy en el comercio)</i>'}</span>${icono('mira')}</button>
          <input type="hidden" name="lat" value="${esc(e.lat)}"><input type="hidden" name="lng" value="${esc(e.lng)}"></div>
      </div>
      <div class="form-grupo">
        ${campo('modelo', 'Modelo de heladera')}
        ${campo('ultima_visita', 'Última visita', `type="date" max="${hoyISO()}"`)}
        ${campo('proxima_visita', 'Próxima visita', 'type="date"')}
        <p class="ayuda">Al cargar la última visita, la próxima se calcula sola (6 meses después).</p>
        ${nuevo ? '<label class="campo"><span>Notas técnicas</span><textarea class="ent" name="notas" placeholder="Opcional"></textarea></label>' : ''}
      </div>
      <div id="errores"></div>
    </form>`,
    despues() {
      const f = $('#form');
      const poner = (nombre, valor) => {
        f[nombre].value = valor;
        f.querySelector(`[data-sel="${nombre}"] .sel-valor`).innerHTML = valor ? esc(valor) : '<i>Elegir…</i>';
      };
      f.querySelectorAll('[data-sel]').forEach((b) => (b.onclick = async () => {
        const n = b.dataset.sel;
        const ops = n === 'departamento' ? Object.keys(ZONAS) : (ZONAS[f.departamento.value] || []);
        if (!ops.length) { aviso('Primero elegí el departamento', null, 'alerta'); return; }
        const v = await elegir(n === 'departamento' ? 'Departamento' : 'Ciudad', ops, f[n].value);
        if (v == null) return;
        poner(n, v);
        if (n === 'departamento' && !(ZONAS[v] || []).includes(f.ciudad.value)) poner('ciudad', '');
      }));
      f.ultima_visita.onchange = () => { if (f.ultima_visita.value) f.proxima_visita.value = sumarMeses(f.ultima_visita.value, MESES_SERVICE); };
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const datos = Object.fromEntries(new FormData(f));
        const errores = [];
        datos.numero = (datos.numero || '').trim();
        if (!datos.numero) errores.push('Falta el número de equipo.');
        else if (nuevo && S.equipos.has(datos.numero)) errores.push(`Ya existe el equipo N° ${datos.numero} (${S.equipos.get(datos.numero).comercio}).`);
        if (!datos.comercio.trim()) errores.push('Falta el nombre del comercio.');
        if (!datos.departamento) errores.push('Elegí el departamento.');
        if (!datos.ciudad) errores.push('Elegí la ciudad.');
        if (errores.length) {
          $('#errores').innerHTML = `<div class="error-caja">${icono('alerta')}<div>${errores.map((x) => `<p>${esc(x)}</p>`).join('')}</div></div>`;
          $('#errores').scrollIntoView({ block: 'center', behavior: 'smooth' }); return;
        }
        const eq = nuevo ? equipoVacio() : { ...e };
        ['numero', 'comercio', 'telefono', 'departamento', 'ciudad', 'direccion', 'modelo', 'lat', 'lng', 'ultima_visita', 'proxima_visita']
          .forEach((c) => (eq[c] = (datos[c] || '').trim()));
        if (nuevo) {
          agregarNota(eq, 'Alta del comercio');
          if (datos.notas && datos.notas.trim()) agregarNota(eq, datos.notas);
        }
        await guardarEquipo(eq);
        aviso(nuevo ? 'Comercio dado de alta' : 'Cambios guardados');
        location.replace('#/equipo/' + encodeURIComponent(eq.numero));
      };
    },
  };
}
VISTAS.nuevo = () => vistaFormulario(equipoVacio(), true);
VISTAS.editar = ([num]) => (S.equipos.has(num) ? vistaFormulario(S.equipos.get(num), false) : VISTAS.equipo([num]));

// ---------- Mapa
let mapa = null, capaEquipos = null, marcadorYo = null;
VISTAS.mapa = ([ciudadR]) => {
  const ciudad = deRuta(ciudadR);
  const f = S.filtroMapa;
  const sinGps = listaActivas().filter((e) => !tieneGPS(e) && (!ciudad || e.ciudad === ciudad)).length;
  return {
    titulo: ciudad ? ciudad : 'Mapa', atras: ciudad ? 'atras' : null, claseMain: 'vista-mapa', sinEncabezado: true, barraSolida: true,
    html: `<div id="mapa"></div><div class="mapa-cargando" id="mapaCargando"><span class="spinner"></span></div>
      <div class="mapa-controles"><div class="segmento flotante ${f === 'vencidas' ? 'der' : ''}"><span class="seg-thumb"></span>
        <button data-accion="filtro-mapa" data-v="todas">Todas</button><button data-accion="filtro-mapa" data-v="vencidas">Sólo vencidas</button></div>
        ${!conectado() ? `<a class="sin-gps demo" href="#/ajustes">${icono('alerta')} Datos de ejemplo: ubicaciones inventadas</a>` : ''}
        ${sinGps ? `<a class="sin-gps" href="#/sinubicacion${ciudad ? '/' + aRuta(ciudad) : ''}">${icono('pin')} ${sinGps} sin ubicación ${icono('flecha')}</a>` : ''}</div>
      <div class="mapa-leyenda"><span><i class="punto ok"></i>Al día</span><span><i class="punto mal"></i>Vencida</span><span><i class="punto yo-p"></i>Vos</span></div>
      <button class="btn-flotante" data-accion="centrar-yo" aria-label="Ir a mi ubicación">${icono('mira')}</button>`,
    despues() { armarMapa(ciudad); },
  };
};
function armarMapa(ciudad) {
  if (!window.L) { $('#mapa').innerHTML = '<div class="vacio" style="padding-top:120px"><p>El mapa necesita señal la primera vez que se abre.<br>Volvé a intentar cuando tengas internet.</p></div>'; $('#mapaCargando').remove(); return; }
  if (mapa) { mapa.remove(); mapa = null; marcadorYo = null; }
  mapa = L.map('mapa', { zoomControl: false, attributionControl: true }).setView([-33.1, -57.8], 8);
  const capa = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
  const listo = () => { const c = $('#mapaCargando'); if (c) { c.classList.add('fuera'); setTimeout(() => c.remove(), 400); } };
  capa.once('load', listo); setTimeout(listo, 4000);
  capaEquipos = L.layerGroup().addTo(mapa);
  let arr = listaActivas().filter(tieneGPS);
  if (S.filtroMapa === 'vencidas') arr = arr.filter(vencida);
  arr.forEach((e, i) => {
    const v = vencida(e);
    const icon = L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14],
      html: `<span class="pin ${v ? 'mal' : 'ok'}" style="--i:${i % 30}">${v ? '!' : ''}</span>` });
    const d = distanciaA(e);
    const m = L.marker([+e.lat, +e.lng], { icon });
    m.bindPopup(`<div class="pop-mapa"><span class="etq ${v ? 'mal' : 'ok'}">${v ? 'Vencida' : 'Al día'}</span>
      <b>${esc(e.comercio)}</b><span>N° ${esc(e.numero)} · ${esc(e.direccion)}</span>${d != null ? `<span>${textoDistancia(d)}</span>` : ''}
      <a class="btn primario chico" href="#/equipo/${encodeURIComponent(e.numero)}">Ver ficha</a></div>`, { closeButton: false });
    capaEquipos.addLayer(m);
  });
  const deCiudad = ciudad ? listaActivas().filter((e) => e.ciudad === ciudad && tieneGPS(e)) : [];
  if (deCiudad.length) mapa.fitBounds(L.latLngBounds(deCiudad.map((e) => [+e.lat, +e.lng])), { paddingTopLeft: [30, 90], paddingBottomRight: [30, 120], maxZoom: 16 });
  else if (ciudad && CENTRO[ciudad]) mapa.setView(CENTRO[ciudad], 15);
  else if (S.pos) mapa.setView([S.pos.lat, S.pos.lng], 14);
  else if (arr.length) mapa.fitBounds(L.latLngBounds(arr.map((e) => [+e.lat, +e.lng])), { padding: [40, 40] });
  actualizarYoEnMapa();
}
function actualizarYoEnMapa() {
  if (!mapa || !S.pos || !window.L) return;
  const ll = [S.pos.lat, S.pos.lng];
  if (marcadorYo) marcadorYo.setLatLng(ll);
  else marcadorYo = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="yo"></div>', iconSize: [22, 22] }), zIndexOffset: 1000 }).addTo(mapa).bindPopup('Estás acá');
}

// ---------- Heladeras sin ubicación GPS
VISTAS.sinubicacion = ([ciudadR]) => {
  const ciudad = ciudadR ? deRuta(ciudadR) : '';
  const arr = listaActivas().filter((e) => !tieneGPS(e) && (!ciudad || e.ciudad === ciudad))
    .sort((a, b) => a.ciudad.localeCompare(b.ciudad) || porUrgencia(a, b));
  return {
    titulo: 'Sin ubicación', sup: `${arr.length} heladeras${ciudad ? ' · ' + ciudad : ''}`, atras: 'atras',
    html: `<div class="aviso estatico"><span class="aviso-ic">${icono('mira')}</span><span><b>Cargalas en la próxima visita</b>
      <small>Abrí la ficha estando en el comercio y tocá ⋯ → “Guardar ubicación aquí”.</small></span></div>
      <div style="height:14px"></div>${listaEquipos(arr, 'Todas las heladeras tienen ubicación.')}`,
  };
};

// ---------- Enlace de conexión: #/conectar/<id del script> completa sola la dirección (la clave se escribe a mano)
VISTAS.conectar = ([id]) => {
  if (id && /^[\w-]{20,}$/.test(id)) S.urlSugerida = `https://script.google.com/macros/s/${id}/exec`;
  setTimeout(() => location.replace('#/ajustes'), 0);
  return { titulo: 'Conectar', html: '' };
};

// ---------- Ajustes
VISTAS.ajustes = () => {
  const bajas = [...S.equipos.values()].filter((e) => !activa(e)).sort((a, b) => a.comercio.localeCompare(b.comercio));
  const ult = S.ultimaSync ? new Date(S.ultimaSync).toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
  return {
    titulo: 'Ajustes', sup: 'Planilla y datos', atras: '#/', formulario: true,
    html: `
      ${seccion('Planilla de Google')}
      <form id="fConf" class="form-grupo">
        <div class="estado-conexion ${conectado() ? (S.errorSync ? 'mal' : 'ok') : ''}">
          <span class="punto"></span><div><b>${conectado() ? (S.errorSync ? 'Con problemas' : 'Conectada') : 'Sin conectar'}</b>
          <small>${conectado() ? `Última sincronización: ${esc(ult)}${S.pendientes ? ` · ${S.pendientes} sin subir` : ''}` : 'Los datos quedan sólo en este celular'}</small></div></div>
        <label class="campo"><span>Dirección del script</span><input class="ent" name="url" value="${esc(S.config.url || S.urlSugerida || URL_SCRIPT)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
        ${S.urlSugerida && !conectado() ? '<p class="ayuda" style="margin:-4px 2px 12px">✓ Dirección cargada. Escribí la clave y tocá “Guardar y conectar”.</p>' : ''}
        <label class="campo"><span>Clave</span><input class="ent" name="clave" type="text" value="${esc(S.config.clave)}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="text" placeholder="12 letras y números">
        <div id="errConf"></div></label>
        <button class="btn primario" type="submit">Guardar y conectar</button>
        ${conectado() ? `<button class="btn" type="button" data-accion="sync">${icono('sync')} Sincronizar ahora</button>` : ''}
        ${S.errorSync ? `<p class="error-campo">Último error: ${esc(S.errorSync)}</p>` : ''}
        ${S.repetidos.length ? `<div class="aviso"><span class="aviso-ic">${icono('alerta')}</span><span><b>Números repetidos en la planilla</b><small>${esc(S.repetidos.join(', '))} — la app sólo muestra la primera fila de cada uno.</small></span></div>` : ''}
      </form>
      ${seccion('Equipos dados de baja', '', bajas.length)}
      ${listaEquipos(bajas, 'No hay equipos de baja.')}
      ${seccion('Datos de este celular')}
      <div class="pila">
        ${!conectado() ? '<button class="btn" data-accion="ejemplo">Cargar datos de ejemplo</button>' : ''}
        <button class="btn peligro" data-accion="borrar-local">Borrar los datos de este celular</button>
      </div>
      <p class="version">Service de Heladeras · versión 2.1</p>`,
    despues() {
      $('#fConf').onsubmit = async (ev) => {
        ev.preventDefault();
        const f = ev.target, btn = f.querySelector('button[type=submit]'), err = $('#errConf');
        const mostrarError = (t) => { err.innerHTML = `<div class="error-caja">${icono('alerta')}<div><p>${esc(t)}</p></div></div>`; };
        err.innerHTML = '';
        const url = (f.url.value || '').trim();
        const clave = (f.clave.value || '').replace(/\s+/g, '').toLowerCase();
        if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return mostrarError('Falta la dirección del script (tiene que empezar con https://script.google.com/).');
        if (!clave) return mostrarError('Escribí la clave.');
        if (!navigator.onLine) return mostrarError('No hay señal. Para conectar la primera vez hace falta internet.');
        btn.disabled = true; btn.innerHTML = '<span class="spinner chico"></span> Conectando…';
        // Primero se prueba la clave, sin tocar los datos del celular
        let prueba;
        try {
          const r = await fetch(url, { method: 'POST', body: JSON.stringify({ clave, accion: 'leer' }) });
          prueba = await r.json();
        } catch (e) { prueba = { ok: false, error: 'No se pudo llegar a la planilla. Revisá la señal y probá de nuevo.' }; }
        if (!prueba.ok) {
          btn.disabled = false; btn.textContent = 'Guardar y conectar';
          return mostrarError(prueba.error === 'Clave incorrecta' ? 'La clave no es correcta. Revisala: son 12 letras y números en minúscula.' : prueba.error || 'No se pudo conectar.');
        }
        const antes = conectado() && S.config.url === url;
        S.config = { url, clave };
        await DB.poner('config', S.config, 'conexion');
        if (!antes) { await DB.vaciar('pendientes'); await DB.vaciar('equipos'); S.equipos.clear(); }
        await mezclar(prueba.equipos || []);
        S.repetidos = prueba.repetidos || []; S.errorSync = ''; S.sinRed = false;
        S.ultimaSync = Date.now(); await DB.poner('config', S.ultimaSync, 'ultimaSync');
        await contarPendientes();
        aviso(`Conectado. ${listaActivas().length} heladeras activas.`);
        location.hash = '#/';
      };
    },
  };
};

// ============================================================ Acciones (botones)
const equipoActual = () => S.equipos.get(rutaActual().params[0]);
const ACCIONES = {
  async visita() {
    const e = equipoActual(); if (!e) return;
    const antes = { ...e };
    const hoy = hoyISO();
    e.ultima_visita = hoy;
    e.proxima_visita = sumarMeses(hoy, MESES_SERVICE);
    agregarNota(e, 'Visita de service realizada');
    await guardarEquipo(e);
    await celebrar('¡Visita registrada!', `Próxima visita: <b>${fechaLinda(e.proxima_visita)}</b>`);
    render({ sinAnim: true });
    aviso('Visita guardada', { texto: 'Deshacer', fn: async () => { await guardarEquipo({ ...antes }); render({ sinAnim: true }); aviso('Visita deshecha', null, 'sync'); } });
  },
  async nota() {
    const e = equipoActual(); if (!e) return;
    const texto = await hoja({
      titulo: 'Agregar nota', sub: `${esc(e.comercio)} · N° ${esc(e.numero)}`,
      html: `<textarea class="ent" id="txtNota" placeholder="Ej: se cambió el termostato"></textarea>
        <div class="sugerencias">${['Se cambió el termostato', 'Limpieza de condensador', 'Cambio de compresor', 'No se ubicó'].map((s) => `<button type="button" class="sugerencia">${s}</button>`).join('')}</div>`,
      botones: [{ texto: 'Guardar nota', clase: 'primario', valor: (m) => m.querySelector('#txtNota').value }, { texto: 'Cancelar', clase: 'fantasma', valor: null }],
      alAbrir(m) { m.querySelectorAll('.sugerencia').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); m.querySelector('#txtNota').value = b.textContent; })); },
    });
    if (!texto || !texto.trim()) return;
    agregarNota(e, texto);
    await guardarEquipo(e); render({ sinAnim: true }); aviso('Nota guardada');
  },
  async baja() {
    const e = equipoActual(); if (!e) return;
    const motivo = await hoja({
      titulo: `¿Dar de baja el N° ${e.numero}?`,
      sub: `<b>${esc(e.comercio)}</b> — la heladera se retira y deja de aparecer en listas y mapa. Se puede reactivar desde Ajustes.`,
      html: '<label class="campo"><span>Motivo (opcional)</span><input class="ent" id="motivo" placeholder="Ej: cerró el comercio"></label>',
      botones: [{ texto: 'Sí, dar de baja', clase: 'peligro lleno', valor: (m) => m.querySelector('#motivo').value || ' ' }, { texto: 'Cancelar', clase: 'fantasma', valor: null }],
    });
    if (!motivo) return;
    e.estado = 'baja';
    agregarNota(e, 'Equipo dado de baja' + (motivo.trim() ? `: ${motivo.trim()}` : ''));
    await guardarEquipo(e); render({ sinAnim: true }); aviso('Equipo dado de baja', null, 'baja');
  },
  async reactivar() {
    const e = equipoActual(); if (!e) return;
    e.estado = 'activa'; agregarNota(e, 'Equipo reactivado');
    await guardarEquipo(e); render({ sinAnim: true }); aviso('Equipo activo de nuevo');
  },
  async 'gps-aqui'() {
    const e = equipoActual(); if (!e) return;
    try {
      aviso('Buscando tu ubicación…', null, 'mira');
      const p = await pedirUbicacionAhora();
      e.lat = p.lat.toFixed(6); e.lng = p.lng.toFixed(6);
      await guardarEquipo(e); render({ sinAnim: true }); aviso('Ubicación del comercio guardada', null, 'pin');
    } catch (err) { aviso(err.message, null, 'alerta'); }
  },
  async 'gps-form'() {
    try {
      aviso('Buscando tu ubicación…', null, 'mira');
      const p = await pedirUbicacionAhora(); const f = $('#form');
      f.lat.value = p.lat.toFixed(6); f.lng.value = p.lng.toFixed(6);
      $('#gpsTexto').innerHTML = `<b>${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</b> · ±${Math.round(p.precision)} m`;
      aviso('Ubicación tomada', null, 'pin');
    } catch (err) { aviso(err.message, null, 'alerta'); }
  },
  async 'pedir-ubicacion'() { try { await pedirUbicacionAhora(); render({ sinAnim: true }); } catch (err) { aviso(err.message, null, 'alerta'); } },
  'filtro-cerca'(b) { moverSegmento(b, () => { S.filtroCerca = b.dataset.v; render({ sinAnim: true }); }); },
  'filtro-mapa'(b) { moverSegmento(b, () => { S.filtroMapa = b.dataset.v; render({ sinAnim: true }); }); },
  'menu-orden'(b) {
    abrirMenu(b, Object.entries(ORDENES).map(([k, o]) => ({ ic: o.ic, texto: o.texto, activo: S.orden === k, accion: () => { S.orden = k; DB.poner('config', k, 'orden'); render({ sinAnim: true }); } })));
  },
  async 'centrar-yo'() {
    try { const p = S.pos || await pedirUbicacionAhora(); if (mapa) { mapa.flyTo([p.lat, p.lng], 15, { duration: .8 }); actualizarYoEnMapa(); } } catch (err) { aviso(err.message, null, 'alerta'); }
  },
  async sync() {
    if (!navigator.onLine) return aviso('No hay señal. Los cambios se suben solos cuando vuelva.', null, 'nube');
    await sincronizar();
    aviso(S.sinRed ? 'No hay señal. Los cambios se suben solos cuando vuelva.' : S.errorSync ? 'Error: ' + S.errorSync : 'Todo sincronizado', null, S.errorSync ? 'alerta' : 'check');
  },
  async ejemplo() { await cargarEjemplo(); aviso('Datos de ejemplo cargados'); location.hash = '#/'; },
  async 'borrar-local'() {
    const ok = await hoja({
      titulo: '¿Borrar los datos de este celular?',
      sub: conectado() ? (S.pendientes ? `<b>Atención: hay ${S.pendientes} cambios sin subir que se van a perder.</b> ` : '') + 'Lo que ya está en la planilla no se borra: se vuelve a bajar al sincronizar.' : 'Como no hay planilla conectada, se pierden todos los datos.',
      botones: [{ texto: 'Sí, borrar', clase: 'peligro lleno', valor: true }, { texto: 'Cancelar', clase: 'fantasma', valor: false }],
    });
    if (!ok) return;
    await DB.vaciar('equipos'); await DB.vaciar('pendientes'); S.equipos.clear();
    await contarPendientes(); aviso('Datos borrados', null, 'baja'); sincronizar(); render({ sinAnim: true });
  },
};
function moverSegmento(b, luego) {
  const seg = b.closest('.segmento');
  const der = b === seg.querySelectorAll('button')[1];
  seg.classList.toggle('der', der);
  setTimeout(luego, 220);
}
function menuGeneral() {
  return [
    { ic: 'sync', texto: 'Sincronizar ahora', sub: conectado() ? (S.pendientes ? `${S.pendientes} cambios sin subir` : 'Todo al día') : 'Sin planilla conectada', accion: () => ACCIONES.sync() },
    { ic: 'mas', texto: 'Comercio nuevo', accion: () => (location.hash = '#/nuevo') },
    { ic: 'baja', texto: 'Equipos de baja', accion: () => (location.hash = '#/ajustes') },
    '-',
    { ic: 'ajustes', texto: 'Ajustes', accion: () => (location.hash = '#/ajustes') },
  ];
}

async function ponerFoto(numero, archivo) {
  const e = S.equipos.get(numero); if (!e) return;
  try {
    aviso('Procesando foto…', null, 'camara');
    const imagen = await achicarImagen(archivo, 1280, 0.72);
    e.foto_local = imagen;
    await guardarEquipo(e, { subir: false });
    if (conectado()) {
      await DB.poner('pendientes', { id: 'f:' + numero, tipo: 'foto', numero, imagen });
      await contarPendientes(); programarSync(500);
    }
    render({ sinAnim: true }); aviso('Foto guardada', null, 'camara');
  } catch (err) { aviso('No se pudo usar la foto', null, 'alerta'); console.error(err); }
}
function achicarImagen(archivo, max, calidad) {
  return new Promise((ok, mal) => {
    const img = new Image(); const url = URL.createObjectURL(archivo);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', calidad));
    };
    img.onerror = mal; img.src = url;
  });
}

// ============================================================ Datos de ejemplo (sólo modo de prueba)
async function cargarEjemplo() {
  let semilla = 7; const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const rubros = ['Almacén', 'Autoservicio', 'Kiosco', 'Supermercado', 'Panadería', 'Despensa', 'Minimercado', 'Rotisería'];
  const nombres = ['El Sol', 'Don José', 'La Esquina', 'Central', 'Los Abuelos', 'San Martín', 'El Puerto', 'La Amistad', 'Mi Barrio', 'Artigas', 'El Trébol', 'Doña Rosa', 'Las Acacias', 'El Paraíso', 'Del Centro', 'La Plaza'];
  const calles = ['Rodó', 'Artigas', 'Colón', 'Giménez', '18 de Julio', 'Treinta y Tres', 'Sánchez', 'Rincón', 'Florida', 'Zorrilla', 'Lavalleja', 'Oribe'];
  const modelos = ['Inelro 230L', 'Inelro 350L', 'Frider H-280', 'Metalfrio VB40', 'Briket 2800', 'Gafa HCF 300'];
  const cupo = { 'Mercedes': 14, 'Fray Bentos': 10, 'Young': 7, 'Dolores': 7, 'Cardona': 4, 'Guichón': 4 };
  let num = 10100;
  for (const [dep, ciudades] of Object.entries(ZONAS)) {
    for (const ciu of ciudades) {
      if (!CENTRO[ciu]) continue;
      const n = cupo[ciu] || 2;
      for (let i = 0; i < n; i++) {
        const [la, ln] = CENTRO[ciu];
        const e = equipoVacio();
        e.numero = String(num += Math.ceil(azar() * 37));
        e.comercio = `${rubros[Math.floor(azar() * rubros.length)]} ${nombres[Math.floor(azar() * nombres.length)]}`;
        e.telefono = '09' + String(Math.floor(azar() * 9e6) + 1e6);
        e.departamento = dep; e.ciudad = ciu;
        e.direccion = `${calles[Math.floor(azar() * calles.length)]} ${Math.floor(azar() * 1400) + 100}`;
        e.modelo = modelos[Math.floor(azar() * modelos.length)];
        e.lat = (la + (azar() - 0.5) * 0.018).toFixed(6); e.lng = (ln + (azar() - 0.5) * 0.022).toFixed(6);
        const hace = Math.floor(azar() * 260) + 5; const u = new Date(); u.setDate(u.getDate() - hace);
        e.ultima_visita = aISO(u); e.proxima_visita = sumarMeses(e.ultima_visita, MESES_SERVICE);
        e.notas = `${fechaLinda(e.ultima_visita)} — Visita de service realizada`;
        e.actualizado = Date.now();
        S.equipos.set(e.numero, e); await DB.poner('equipos', e);
      }
    }
  }
}

// ============================================================ Navegación
function rutaActual() {
  const partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  return { nombre: partes[0] || 'inicio', params: partes.slice(1) };
}
const TABS = ['inicio', 'zonas', 'mapa', 'cerca', 'buscar'];
const TAB = { sinubicacion: 'mapa', inicio: 'inicio', estado: 'inicio', zonas: 'zonas', zona: 'zonas', ciudad: 'zonas', mapa: 'mapa', cerca: 'cerca', buscar: 'buscar' };
const PROF = { inicio: 0, zonas: 0, mapa: 0, cerca: 0, buscar: 0, estado: 1, zona: 1, ajustes: 1, sinubicacion: 1, nuevo: 2, ciudad: 2, equipo: 3, editar: 4 };
let vistaActual = null, rutaPrevia = null;

function render({ sinAnim = false } = {}) {
  const r = rutaActual();
  const nombre = VISTAS[r.nombre] ? r.nombre : 'inicio';
  if (nombre !== 'mapa' && mapa) { mapa.remove(); mapa = null; marcadorYo = null; }
  const v = VISTAS[nombre](r.params);
  vistaActual = { ...v, ruta: nombre };

  // Dirección de la transición
  let dir = null;
  if (!sinAnim && rutaPrevia !== null) {
    const a = PROF[rutaPrevia] ?? 0, b = PROF[nombre] ?? 0;
    dir = b > a ? 'adelante' : b < a ? 'atras' : 'lado';
  } else if (!sinAnim) dir = 'lado';
  rutaPrevia = nombre;

  const main = $('#vista');
  main.className = v.claseMain || '';
  main.classList.toggle('quieto', sinAnim);
  main.innerHTML = (v.sinEncabezado ? '' : `<header class="encabezado">${v.sup ? `<p>${esc(v.sup)}</p>` : ''}<h1>${esc(v.titulo)}</h1></header>`) + v.html;
  if (dir) { main.classList.remove('anim-adelante', 'anim-atras', 'anim-lado'); void main.offsetWidth; main.classList.add('anim-' + dir); }

  $('#titulo').textContent = v.tituloBarra || v.titulo;
  document.title = v.titulo + ' · Service de Heladeras';
  $('#barra').classList.toggle('solida', !!v.barraSolida);
  const bv = $('#btnVolver');
  bv.hidden = !v.atras;
  bv.onclick = () => (v.atras === 'atras' ? (history.length > 1 ? history.back() : (location.hash = '#/')) : (location.hash = v.atras));
  $('#btnMenu').onclick = (ev) => abrirMenu(ev.currentTarget, v.menu ? v.menu() : menuGeneral());

  const af = $('#accionFija');
  af.innerHTML = v.accionFija || ''; af.hidden = !v.accionFija;
  document.body.classList.toggle('con-accion', !!v.accionFija);

  // Pestañas inferiores con indicador deslizante
  const tab = TAB[nombre];
  document.querySelectorAll('#menu a').forEach((a) => a.classList.toggle('activo', a.dataset.tab === tab));
  const ind = $('#indicador'); const idx = TABS.indexOf(tab);
  ind.style.opacity = idx < 0 ? 0 : 1;
  if (idx >= 0) ind.style.transform = `translateX(${idx * 100}%)`;

  alDesplazar();
  if (v.despues) v.despues();
  animarNumeros(main, sinAnim);
}

function alDesplazar() { $('#barra').classList.toggle('desplazada', window.scrollY > 24); }

// Repinta después de sincronizar o moverse, pero nunca encima de un formulario o ventana abierta
function refrescarSiSePuede(porGPS = false) {
  pintarEstado();
  if (!vistaActual || vistaActual.formulario || !$('#modal').hidden || !$('#popover').hidden || !$('#exito').hidden) return;
  if (vistaActual.ruta === 'buscar') return;
  if (porGPS && vistaActual.ruta === 'mapa') return;
  const y = window.scrollY; render({ sinAnim: true }); window.scrollTo(0, y);
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-accion]');
  if (!b || !ACCIONES[b.dataset.accion]) return;
  ev.preventDefault();
  ACCIONES[b.dataset.accion](b);
});

// ============================================================ Arranque
async function iniciar() {
  const t0 = performance.now();
  document.querySelectorAll('[data-ic]').forEach((s) => (s.outerHTML = icono(s.dataset.ic)));
  $('#btnVolver').innerHTML = icono('atras');
  $('#btnMenu').innerHTML = icono('puntos');
  $('#estadoSync').onclick = () => (location.hash = '#/ajustes');
  await abrirDB();
  S.config = (await DB.leer('config', 'conexion')) || { url: '', clave: '' };
  S.ultimaSync = (await DB.leer('config', 'ultimaSync')) || 0;
  S.orden = (await DB.leer('config', 'orden')) || 'urgencia';
  (await DB.todos('equipos')).forEach((e) => S.equipos.set(e.numero, e));
  if (!conectado() && !S.equipos.size && !(await DB.leer('config', 'yaInicio'))) await cargarEjemplo();
  await DB.poner('config', true, 'yaInicio');
  await contarPendientes();
  window.addEventListener('hashchange', () => { cerrarFlotantes(); window.scrollTo(0, 0); render(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrarFlotantes(); });
  window.addEventListener('scroll', alDesplazar, { passive: true });
  window.addEventListener('online', () => { pintarEstado(); sincronizar(); });
  window.addEventListener('offline', pintarEstado);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
  setInterval(sincronizar, 3 * 60 * 1000);

  // La pantalla de carga se queda al menos 1,4 s para que se vea la animación
  const espera = Math.max(0, 1400 - (performance.now() - t0));
  await new Promise((ok) => setTimeout(ok, espera));
  render();
  const sp = $('#splash'); sp.classList.add('fuera'); setTimeout(() => sp.remove(), 600);

  iniciarGPS();
  sincronizar();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Cuando se instala una versión nueva de la app, se recarga sola una vez
    const habia = !!navigator.serviceWorker.controller;
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !recargado) { recargado = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
}
iniciar().catch((err) => {
  console.error(err);
  const sp = $('#splash'); if (sp) sp.remove();
  $('#vista').innerHTML = `<div class="aviso"><span><b>No se pudo abrir la app.</b><small>${esc(err.message)}</small></span></div>`;
});
