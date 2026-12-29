/* Service worker · Campaña de aceituna
   Sube el número de VERSION cada vez que cambies index.html, para que los móviles se actualicen. */
const VERSION = 'aceituna-v20';
const SHELL = ['./', 'index.html', 'app.js', 'firebase-config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const LIBS = [
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js'
];
const INDEX = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await Promise.all(LIBS.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

// Página: red primero (con límite de 4 s por si no hay cobertura) y, si falla, la copia guardada.
async function page(req) {
  const c = await caches.open(VERSION);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(no, 4000))]);
    if (res && res.ok) c.put(INDEX, res.clone());
    return res;
  } catch (err) {
    return (await c.match(INDEX)) || (await c.match(req, { ignoreSearch: true })) || Response.error();
  }
}

// Archivos propios y fuentes: sirve lo guardado y lo actualiza en segundo plano.
async function swr(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req);
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await net) || Response.error();
}

// Precio del aceite y código de la app (app.js): siempre intenta la red y, sin cobertura, usa lo último guardado.
async function netFirst(req) {
  const c = await caches.open(VERSION);
  try {
    const res = await Promise.race([fetch(req, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(no, 4000))]);
    if (res && res.ok) c.put(req, res.clone());
    return res;
  } catch (err) {
    return (await c.match(req, { ignoreSearch: true })) || Response.error();
  }
}

// Librerías de Firebase (la URL lleva la versión, no cambia nunca).
async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) { const c = await caches.open(VERSION); c.put(req, res.clone()); }
  return res;
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    e.respondWith(r.mode === 'navigate' ? page(r) : /\/(precios\.json|parcelas_geo\.json|app\.js|firebase-config\.js)$/.test(u.pathname) ? netFirst(r) : swr(r));
  } else if (u.href.startsWith('https://www.gstatic.com/firebasejs/')) {
    e.respondWith(cacheFirst(r));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(swr(r));
  }
  // Todo lo demás (Firestore, Auth…) va directo a la red, sin tocar.
});
