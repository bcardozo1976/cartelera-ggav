'use strict';
// Cartelera digital. Sin dependencias: solo Node 18 o superior.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.ADMIN_PASSWORD || '';
const TZ = process.env.ZONA_HORARIA || 'America/Argentina/Buenos_Aires';
const DATA = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR || path.join(__dirname, 'data');
const PERSISTENT = !process.env.RAILWAY_ENVIRONMENT || !!process.env.RAILWAY_VOLUME_MOUNT_PATH;
const MEDIA = path.join(DATA, 'media'), DBFILE = path.join(DATA, 'db.json');
const MAX_UPLOAD = 300 * 1024 * 1024;
fs.mkdirSync(MEDIA, { recursive: true });

const STATIC = {
  'admin.html': 'text/html; charset=utf-8', 'tv.html': 'text/html; charset=utf-8',
  'admin.js': 'text/javascript; charset=utf-8', 'tv.js': 'text/javascript; charset=utf-8',
  'slides.js': 'text/javascript; charset=utf-8', 'qrcode.js': 'text/javascript; charset=utf-8',
  'sw.js': 'text/javascript; charset=utf-8', 'slides.css': 'text/css; charset=utf-8',
  'manifest.json': 'application/manifest+json; charset=utf-8', 'icono-192.png': 'image/png', 'icono-512.png': 'image/png',
  'titulo.woff': 'font/woff', 'texto.woff': 'font/woff', 'texto-b.woff': 'font/woff'
};
const MIME = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm' };
const UPLOAD_TYPES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp',
  'video/mp4': 'mp4', 'video/quicktime': 'mp4', 'video/x-m4v': 'mp4', 'video/webm': 'webm'
};
// Cambia con cada publicación: las pantallas lo ven y se recargan solas.
const BUILD = crypto.createHash('sha1').update(Object.keys(STATIC).map(f => fs.readFileSync(path.join(__dirname, f), 'latin1')).join('')).digest('hex').slice(0, 10);

const id = (n = 8) => crypto.randomBytes(n).toString('hex').slice(0, n);

/* ---------- datos ---------- */
function seed() {
  const base = { active: true, days: [], from: '', to: '', dateFrom: '', dateTo: '', screens: [], dur: 12, theme: 'grupo' };
  return {
    settings: { name: 'Grupo Gastronómico Alto Valle', logo: '', ticker: '' },
    screens: [],
    items: [
      { ...base, id: id(), type: 'qr', name: 'Pedí online', title: 'Pedí online, directo a nuestra cocina', text: 'Escaneá el código y elegí entre Chévere, K-Chip y Sabor Casero.', url: 'https://pedidos.grupoaltovalle.com.ar' },
      { ...base, id: id(), type: 'qr', name: 'Cliente VIP', theme: 'chevere', title: 'Sumate a Cliente VIP', text: 'Sumá monedas con cada compra y canjealas por descuentos.', url: 'https://club.grupoaltovalle.com.ar' },
      { ...base, id: id(), type: 'list', name: 'Horarios', title: 'Nuestros horarios', text: 'San Martín 376, Cipolletti', rows: [
        { n: 'Lunes a viernes, mediodía', p: '12:00 a 14:30' }, { n: 'Lunes a viernes, noche', p: '20:30 a 23:00' },
        { n: 'Sábados', p: '20:30 a 23:00' }, { n: 'Domingos', p: '12:00 a 14:00' }] }
    ]
  };
}
let db;
if (fs.existsSync(DBFILE)) db = JSON.parse(fs.readFileSync(DBFILE, 'utf8'));
else { db = seed(); save(); }
function save() {
  fs.writeFileSync(DBFILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DBFILE + '.tmp', DBFILE);
}
function usedMedia() {
  const s = new Set(db.items.map(i => i.media).filter(Boolean));
  if (db.settings.logo) s.add(db.settings.logo);
  return s;
}
// Borra archivos que ya no usa nadie (se deja un día de margen por si se están editando).
function cleanMedia() {
  const used = usedMedia();
  for (const f of fs.readdirSync(MEDIA)) {
    const p = path.join(MEDIA, f);
    try { if (!used.has(f) && Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.unlinkSync(p); } catch (e) {}
  }
}
cleanMedia(); setInterval(cleanMedia, 6 * 36e5).unref();
function dropMedia(f) { if (f && !usedMedia().has(f)) fs.unlink(path.join(MEDIA, f), () => {}); }
function diskUsed() {
  let t = 0;
  for (const f of fs.readdirSync(MEDIA)) try { t += fs.statSync(path.join(MEDIA, f)).size; } catch (e) {}
  return t;
}

/* ---------- horarios ---------- */
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function now(at) {
  const p = {}; fmt.formatToParts(at || new Date()).forEach(x => { p[x.type] = x.value; });
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, time: `${p.hour}:${p.minute}`, day: new Date(date + 'T12:00:00Z').getUTCDay() };
}
function isLive(it, t) {
  if (!it.active) return false;
  // Si el horario cruza la medianoche, la madrugada pertenece al día anterior.
  let { date, day } = t, inTime = true;
  if (it.from && it.to && it.from !== it.to) {
    if (it.from < it.to) inTime = t.time >= it.from && t.time < it.to;
    else if (t.time < it.to) {
      day = (day + 6) % 7;
      date = new Date(new Date(date + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
    } else inTime = t.time >= it.from;
  } else if (it.from && !it.to) inTime = t.time >= it.from;
  else if (it.to && !it.from) inTime = t.time < it.to;
  return inTime && !(it.days.length && !it.days.includes(day)) &&
    !(it.dateFrom && date < it.dateFrom) && !(it.dateTo && date > it.dateTo);
}

/* ---------- validación ---------- */
const str = (v, n) => String(v == null ? '' : v).slice(0, n).trim();
const hhmm = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '';
const ymd = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '';
const mediaName = v => /^[a-f0-9]{16}\.(jpg|png|gif|webp|mp4|webm)$/.test(v) && fs.existsSync(path.join(MEDIA, v)) ? v : '';
// [] = todas las pantallas; ['none'] = ninguna.
function cleanScreens(v) {
  const a = Array.isArray(v) ? v : [], ok = db.screens.map(s => s.id).filter(s => a.includes(s));
  return ok.length ? ok : a.length ? ['none'] : [];
}
// Texto que corre: general (en Ajustes) o propio de cada pantalla.
const COLORS = ['crema', 'rojo', 'amarillo', 'negro'];
const cleanTick = t => ({ text: String(t && t.text || '').slice(0, 600).split(/[\r\n]+/).map(x => x.trim()).filter(Boolean).join('\n'), color: COLORS.includes(t && t.color) ? t.color : 'crema', hi: !!(t && t.hi) });
const generalTick = () => cleanTick({ text: db.settings.ticker, color: db.settings.tickColor, hi: db.settings.tickHi });
function screenTick(s) {
  const mode = s.tick && s.tick.mode, t = mode === 'none' ? null : mode === 'own' ? cleanTick(s.tick) : generalTick();
  return t && t.text ? t : null;
}
// Cada pantalla puede tener su orden. Lo que se agregó después de ordenar va al final.
function inOrder(s, items) {
  if (!s.order) return items;
  const pos = i => { const n = s.order.indexOf(i.id); return n < 0 ? 1e9 : n; };
  return items.slice().sort((a, b) => pos(a) - pos(b));
}
function cleanItem(b) {
  const type = ['image', 'video', 'promo', 'list', 'qr'].includes(b.type) ? b.type : null;
  if (!type) throw bad('Tipo de contenido desconocido.');
  const it = {
    type, name: str(b.name, 80), active: b.active !== false, media: mediaName(b.media),
    theme: ['grupo', 'chevere', 'kchip', 'casero'].includes(b.theme) ? b.theme : 'grupo',
    title: str(b.title, 120), text: str(b.text, 240), price: str(b.price, 24), oldPrice: str(b.oldPrice, 24),
    url: str(b.url, 400), fit: b.fit === 'cover' ? 'cover' : 'contain',
    rows: (Array.isArray(b.rows) ? b.rows : []).slice(0, 14).map(r => ({ n: str(r && r.n, 70), p: str(r && r.p, 24) })).filter(r => r.n || r.p),
    dur: Math.min(300, Math.max(3, parseInt(b.dur, 10) || 10)),
    days: [...new Set((Array.isArray(b.days) ? b.days : []).filter(d => Number.isInteger(d) && d >= 0 && d < 7))],
    from: hhmm(b.from), to: hhmm(b.to), dateFrom: ymd(b.dateFrom), dateTo: ymd(b.dateTo),
    screens: cleanScreens(b.screens)
  };
  if ((type === 'image' || type === 'video') && !it.media) throw bad('Falta subir el archivo.');
  if (!it.name) it.name = it.title || { image: 'Foto', video: 'Video', promo: 'Promo', list: 'Lista', qr: 'Código QR' }[type];
  return it;
}
function bad(msg, code = 400) { const e = new Error(msg); e.code = code; e.pub = true; return e; }

/* ---------- sesión ---------- */
const sign = v => crypto.createHmac('sha256', 'cartelera|' + PASSWORD).update(v).digest('hex');
const same = (a, b) => { const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(x, y); };
function authed(req) {
  if (!PASSWORD) return false;
  const m = /(?:^|;\s*)cart=(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return !!m && +m[1] > Date.now() && same(m[2], sign(m[1]));
}
const fails = new Map();
setInterval(() => fails.clear(), 10 * 60e3).unref();

/* ---------- vinculación ---------- */
const pairs = new Map(); // token -> { code, slug, at }
function newPair() {
  for (const [k, v] of pairs) if (Date.now() - v.at > 30 * 60e3) pairs.delete(k);
  if (pairs.size > 500) throw bad('Hay demasiadas pantallas esperando. Probá en unos minutos.', 429);
  let code; do code = String(crypto.randomInt(1000, 10000)); while ([...pairs.values()].some(p => p.code === code));
  const token = id(24); pairs.set(token, { code, slug: '', at: Date.now() });
  return { token, code };
}
const seen = new Map(); // id de pantalla -> { at, now }

/* ---------- http ---------- */
function json(res, code, obj, headers) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((ok, no) => {
    let s = '', n = 0; req.setEncoding('utf8');
    req.on('data', c => { n += c.length; if (n > 2e5) { no(bad('Demasiados datos.', 413)); req.destroy(); } else s += c; });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { no(bad('Datos inválidos.')); } });
    req.on('error', no);
  });
}
function sendFile(req, res, file, type, cache) {
  fs.stat(file, (err, st) => {
    if (err) return json(res, 404, { error: 'No existe.' });
    const h = { 'Content-Type': type, 'Cache-Control': cache, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
    let start = 0, end = st.size - 1, code = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, st.size - +m[2]);
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      code = 206; h['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    h['Content-Length'] = st.size ? end - start + 1 : 0;
    res.writeHead(code, h);
    if (req.method === 'HEAD' || !st.size) return res.end();
    const s = fs.createReadStream(file, { start, end });
    s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
  });
}
function upload(req) {
  return new Promise((ok, no) => {
    const ext = UPLOAD_TYPES[(req.headers['content-type'] || '').split(';')[0]];
    if (!ext) return no(bad('Ese formato no se puede mostrar. Usá fotos JPG o PNG, o videos MP4.'));
    if (+req.headers['content-length'] > MAX_UPLOAD) return no(bad('El archivo pesa más de 300 MB.', 413));
    const name = id(16) + '.' + ext, tmp = path.join(MEDIA, name + '.part'), out = fs.createWriteStream(tmp);
    let n = 0, done = false;
    const fail = e => { if (done) return; done = true; out.destroy(); fs.unlink(tmp, () => {}); no(e); };
    req.on('data', c => { n += c.length; if (n > MAX_UPLOAD) fail(bad('El archivo pesa más de 300 MB.', 413)); });
    req.on('aborted', () => fail(bad('Se cortó la subida.'))); req.on('error', fail);
    out.on('error', e => fail(e.code === 'ENOSPC' ? bad('No queda espacio. Borrá videos viejos o agrandá el volumen en Railway.', 507) : e));
    out.on('finish', () => { if (done) return; done = true; if (!n) { fs.unlink(tmp, () => {}); return no(bad('El archivo está vacío.')); } fs.renameSync(tmp, path.join(MEDIA, name)); ok({ media: name }); });
    req.pipe(out);
  });
}
function state() {
  const t = now();
  return {
    settings: db.settings, persistent: PERSISTENT, used: diskUsed(), time: t.time,
    items: db.items.map(i => ({ ...i, live: isLive(i, t) })),
    screens: db.screens.map(s => { const v = seen.get(s.id); return { ...s, online: !!v && Date.now() - v.at < 70e3, seenAt: v ? v.at : s.seenAt || 0, now: v ? v.now : '' }; })
  };
}

async function route(req, res) {
  const u = new URL(req.url, 'http://x'), p = u.pathname, M = req.method;
  if (M === 'GET' || M === 'HEAD') {
    if (p === '/' ) { res.writeHead(302, { Location: '/admin' }); return res.end(); }
    if (p === '/admin' || p === '/admin/') return sendFile(req, res, path.join(__dirname, 'admin.html'), STATIC['admin.html'], 'no-cache');
    if (/^\/(tv|TV)\/?$/.test(p) || /^\/p\/\w+\/?$/.test(p)) return sendFile(req, res, path.join(__dirname, 'tv.html'), STATIC['tv.html'], 'no-cache');
    if (p === '/salud') return json(res, 200, { ok: true });
    const f = p.slice(1);
    if (Object.prototype.hasOwnProperty.call(STATIC, f)) return sendFile(req, res, path.join(__dirname, f), STATIC[f], 'no-cache');
    const m = /^\/media\/([a-f0-9]{16}\.(\w+))$/.exec(p);
    if (m && MIME[m[2]]) return sendFile(req, res, path.join(MEDIA, m[1]), MIME[m[2]], 'public, max-age=31536000, immutable');
  }
  let m;
  // --- pantallas (sin clave) ---
  if (p === '/api/pair' && M === 'POST') return json(res, 200, newPair());
  if ((m = /^\/api\/pair\/(\w+)$/.exec(p)) && M === 'GET') {
    const v = pairs.get(m[1]); if (!v) throw bad('Código vencido.', 404);
    v.at = Date.now(); return json(res, 200, { slug: v.slug });
  }
  if ((m = /^\/api\/play\/(\w+)$/.exec(p)) && M === 'GET') {
    const s = db.screens.find(x => x.slug === m[1]); if (!s) throw bad('Esta pantalla ya no existe.', 404);
    if (!u.searchParams.has('preview')) {
      const old = seen.get(s.id);
      seen.set(s.id, { at: Date.now(), now: str(u.searchParams.get('now'), 8) });
      if (!old || Date.now() - (s.seenAt || 0) > 6e5) { s.seenAt = Date.now(); save(); }
    }
    const t = now();
    return json(res, 200, {
      build: BUILD, name: db.settings.name, logo: db.settings.logo, ticker: screenTick(s), rot: s.rot,
      items: inOrder(s, db.items.filter(i => isLive(i, t) && (!i.screens.length || i.screens.includes(s.id))))
        .map(({ active, days, from, to, dateFrom, dateTo, screens, name, ...i }) => i)
    });
  }
  // --- ingreso ---
  if (p === '/api/login' && M === 'POST') {
    if (!PASSWORD) throw bad('Falta crear la variable ADMIN_PASSWORD en Railway.', 503);
    const ip = req.headers['x-real-ip'] || req.socket.remoteAddress, n = fails.get(ip) || 0;
    if (n >= 10) throw bad('Demasiados intentos. Esperá 10 minutos.', 429);
    const b = await body(req);
    if (!same(String(b.password || ''), PASSWORD)) { fails.set(ip, n + 1); throw bad('La clave no es correcta.', 401); }
    fails.delete(ip);
    const exp = String(Date.now() + 90 * 864e5), sec = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return json(res, 200, { ok: true }, { 'Set-Cookie': `cart=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${90 * 86400}${sec}` });
  }
  if (!p.startsWith('/api/')) throw bad('No existe.', 404);
  if (!authed(req)) throw bad(PASSWORD ? 'Ingresá con tu clave.' : 'Falta crear la variable ADMIN_PASSWORD en Railway.', 401);
  // --- administración ---
  if (p === '/api/logout' && M === 'POST') return json(res, 200, {}, { 'Set-Cookie': 'cart=; Path=/; Max-Age=0' });
  if (p === '/api/state' && M === 'GET') return json(res, 200, state());
  if (p === '/api/upload' && M === 'PUT') return json(res, 200, await upload(req));
  if (p === '/api/items' && M === 'POST') {
    const b = await body(req), it = cleanItem(b), old = b.id && db.items.find(x => x.id === b.id);
    if (b.id && !old) throw bad('Ese contenido ya no existe.', 404);
    if (old) { const prev = old.media; Object.keys(old).forEach(k => k !== 'id' && delete old[k]); Object.assign(old, it); if (prev !== it.media) dropMedia(prev); }
    else db.items.unshift({ id: id(), ...it });
    save(); return json(res, 200, state());
  }
  if (p === '/api/order' && M === 'POST') {
    const o = (await body(req)).ids || [];
    const pos = i => { const n = o.indexOf(i.id); return n < 0 ? -1 : n; };
    db.items.sort((a, b) => pos(a) - pos(b)); save(); return json(res, 200, state());
  }
  if ((m = /^\/api\/items\/(\w+)$/.exec(p)) && M === 'DELETE') {
    const it = db.items.find(x => x.id === m[1]); db.items = db.items.filter(x => x.id !== m[1]);
    save(); if (it) dropMedia(it.media); return json(res, 200, state());
  }
  if (p === '/api/screens' && M === 'POST') {
    const b = await body(req), name = str(b.name, 40) || 'Pantalla ' + (db.screens.length + 1), rot = [0, 90, 180, 270].includes(+b.rot) ? +b.rot : 0;
    if (b.id) {
      const s = db.screens.find(x => x.id === b.id); if (!s) throw bad('Esa pantalla ya no existe.', 404);
      s.name = name; s.rot = rot;
      if (b.tick) s.tick = { mode: ['own', 'none'].includes(b.tick.mode) ? b.tick.mode : 'general', ...cleanTick(b.tick) };
    } else {
      const pr = [...pairs.values()].find(x => x.code === str(b.code, 4) && !x.slug);
      if (!pr) throw bad('No encontramos ese código. Fijate el que muestra la pantalla ahora.', 404);
      const s = { id: id(), slug: id(6), name, rot, seenAt: 0 };
      db.screens.push(s); pr.slug = s.slug;
    }
    save(); return json(res, 200, state());
  }
  if (p === '/api/assign' && M === 'POST') {
    const b = await body(req), ids = Array.isArray(b.ids) ? b.ids : [], all = db.screens.map(s => s.id);
    if (!all.includes(b.screen)) throw bad('Esa pantalla ya no existe.', 404);
    db.items.forEach(i => {
      const was = i.screens.length ? i.screens : all, on = was.includes(b.screen);
      if (on === ids.includes(i.id)) return;
      const next = all.filter(s => s === b.screen ? !on : was.includes(s));
      i.screens = next.length === all.length ? [] : next.length ? next : ['none'];
    });
    db.screens.find(s => s.id === b.screen).order = [...new Set(ids)].filter(x => db.items.some(i => i.id === x));
    save(); return json(res, 200, state());
  }
  if ((m = /^\/api\/screens\/(\w+)$/.exec(p)) && M === 'DELETE') {
    db.screens = db.screens.filter(x => x.id !== m[1]); seen.delete(m[1]);
    // Lo que era solo para esa pantalla queda sin pantalla, para que no aparezca en las demás.
    db.items.forEach(i => { i.screens = cleanScreens(i.screens); });
    save(); return json(res, 200, state());
  }
  if (p === '/api/settings' && M === 'POST') {
    const b = await body(req), prev = db.settings.logo;
    db.settings = { name: str(b.name, 80), logo: mediaName(b.logo), ticker: '' };
    const g = cleanTick(b.tick); Object.assign(db.settings, { ticker: g.text, tickColor: g.color, tickHi: g.hi });
    save(); if (prev !== db.settings.logo) dropMedia(prev); return json(res, 200, state());
  }
  throw bad('No existe.', 404);
}

if (require.main === module) {
  http.createServer((req, res) => {
    route(req, res).catch(e => {
      if (!e.pub) console.error(e);
      if (res.headersSent) return res.destroy();
      json(res, e.pub ? e.code : 500, { error: e.pub ? e.message : 'Algo falló en el servidor. Probá de nuevo.' });
      if (!req.complete) req.resume();
    });
  }).listen(PORT, () => {
    console.log('Cartelera lista en el puerto ' + PORT);
    if (!PASSWORD) console.warn('ATENCIÓN: falta ADMIN_PASSWORD; el panel queda cerrado hasta que la crees.');
    if (!PERSISTENT) console.warn('ATENCIÓN: no hay volumen; al republicar se pierden fotos y pantallas.');
  });
}
module.exports = { isLive, now };
