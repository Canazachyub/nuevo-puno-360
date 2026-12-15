/* Service worker del recorrido 360: guarda en el dispositivo lo que no cambia (tiles, imágenes,
   scripts versionados) para que las visitas siguientes abran al instante.
   - tiles / vendor / archivos con ?v=N  → caché primero (la versión cambia la URL)
   - resto de imágenes y fuentes          → muestra lo guardado y actualiza por detrás
   - páginas HTML                         → red primero, caché si no hay conexión
   - Apps Script, Drive y todo lo demás   → no se toca (siempre red) */
var VER = 'np360-v1';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('np360-') === 0 && k !== VER; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function guardar(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    var copia = res.clone();
    caches.open(VER).then(function (c) { c.put(req, copia); });
  }
  return res;
}
function cachePrimero(req) {
  return caches.match(req).then(function (r) { return r || fetch(req).then(function (res) { return guardar(req, res); }); });
}
function guardadoYActualiza(req) {
  return caches.match(req).then(function (r) {
    var red = fetch(req).then(function (res) { return guardar(req, res); }).catch(function () { return r; });
    return r || red;
  });
}
function redPrimero(req) {
  return fetch(req).then(function (res) { return guardar(req, res); })
    .catch(function () { return caches.match(req).then(function (r) { return r || caches.match('./'); }); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;   // en local (editor) siempre red
  if (u.origin === location.origin) {
    if (req.mode === 'navigate') return e.respondWith(redPrimero(req));
    if (/\/(tiles|vendor)\//.test(u.pathname) || /[?&]v=\d/.test(u.search)) return e.respondWith(cachePrimero(req));
    if (/\.(webp|png|jpe?g|svg)$/i.test(u.pathname)) return e.respondWith(guardadoYActualiza(req));
    return;
  }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(guardadoYActualiza(req));
});
