/* Guarda fotos y videos en la pantalla para que siga funcionando si se corta internet. */
var APP = 'app-1', MEDIA = 'media-1', FILES = ['/slides.css', '/slides.js', '/tv.js', '/qrcode.js', '/titulo.woff', '/texto.woff', '/texto-b.woff'];
var busy = {};
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(APP).then(function (c) { return c.addAll(FILES).then(function () { return fetch('/tv').then(function (r) { return c.put('/tv', r); }); }); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('message', function (e) {
  var keep = e.data && e.data.keep; if (!keep) return;
  e.waitUntil(caches.open(MEDIA).then(function (c) {
    return c.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return keep.indexOf(new URL(k.url).pathname) < 0; }).map(function (k) { return c.delete(k); }));
    }).then(function () { return keep.reduce(function (p, u) { return p.then(function () { return store(u); }); }, Promise.resolve()); });
  }));
});
function store(path) {
  if (busy[path]) return busy[path];
  return busy[path] = caches.open(MEDIA).then(function (c) {
    return c.match(path).then(function (hit) { return hit || fetch(path).then(function (r) { if (r.status === 200) return c.put(path, r); }); });
  }).catch(function () {}).then(function () { delete busy[path]; });
}
function part(req, res) {
  var m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || ''); if (!m) return res;
  return res.blob().then(function (b) {
    var a = +m[1], z = m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
    if (a > z) return new Response('', { status: 416 });
    return new Response(b.slice(a, z + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type'), 'Content-Range': 'bytes ' + a + '-' + z + '/' + b.size, 'Content-Length': String(z - a + 1), 'Accept-Ranges': 'bytes' } });
  });
}
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.indexOf('/media/') === 0) {
    return e.respondWith(caches.open(MEDIA).then(function (c) { return c.match(u.pathname); }).then(function (hit) { return hit ? part(e.request, hit) : fetch(e.request); }));
  }
  var isTv = /^\/(tv\/?$|p\/)/.test(u.pathname);
  if (!isTv && FILES.indexOf(u.pathname) < 0) return;
  // Primero la red, para tener siempre la última versión; sin red, la copia guardada.
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); e.waitUntil(caches.open(APP).then(function (c) { return c.put(isTv ? '/tv' : u.pathname, copy); })); }
    return r;
  }).catch(function () { return caches.match(isTv ? '/tv' : u.pathname); }));
});
