'use strict';
const $ = s => document.querySelector(s);
function h(tag, a, ...kids) {
  const e = document.createElement(tag);
  for (const k in a || {}) { const v = a[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
let S = null, tab = 'c';
const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], WEEK = [1, 2, 3, 4, 5, 6, 0];
const KIND = { image: 'Foto', video: 'Video', promo: 'Promo', list: 'Lista de precios', qr: 'Código QR' };

let tt; function toast(m) { const t = $('#toast'); t.textContent = m; try { t.hidePopover(); } catch (e) {} if (t.showPopover) t.showPopover(); clearTimeout(tt); tt = setTimeout(() => { if (t.hidePopover) t.hidePopover(); else t.textContent = ''; }, 3500); }
async function api(method, url, data) {
  let r; try { r = await fetch(url, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data && JSON.stringify(data) }); } catch (e) { throw new Error('Sin conexión. Revisá internet y probá de nuevo.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/login') { login(j.error); }
  if (!r.ok) throw new Error(j.error || 'No se pudo completar.'); return j;
}
async function act(p, msg) { try { S = await p; draw(); if (msg) toast(msg); return true; } catch (e) { toast(e.message); return false; } }

/* ---------- ingreso ---------- */
function login(msg) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('#app').hidden = true; $('#login').hidden = false; const e = $('#login .err'); e.hidden = !msg || !/ADMIN_PASSWORD/.test(msg); e.textContent = msg || ''; }
$('#login form').addEventListener('submit', async ev => {
  ev.preventDefault(); const e = $('#login .err');
  try { await api('POST', '/api/login', { password: ev.target.p.value }); ev.target.reset(); await load(); } catch (x) { e.textContent = x.message; e.hidden = false; }
});
async function load() { S = await api('GET', '/api/state'); $('#login').hidden = true; $('#app').hidden = false; draw(); }

/* ---------- vistas ---------- */
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; draw(); scrollTo(0, 0); }));
function draw() {
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.t === tab));
  ['c', 'p', 'a'].forEach(t => { $('#t-' + t).hidden = t !== tab; });
  $('#warn').replaceChildren(...(S.persistent ? [] : [h('p', { class: 'warn' }, h('b', {}, 'Falta el volumen en Railway. '), 'Sin eso, las fotos y las pantallas se borran cada vez que se actualiza el sistema. Crealo desde el proyecto con clic derecho, Volume.')]));
  ({ c: drawItems, p: drawScreens, a: drawSettings })[tab]();
}
function thumb(it, box) { box.replaceChildren(); renderSlide(it, box, { still: true }); }
function when(it) {
  const p = [], d = it.days.length && it.days.length < 7 ? WEEK.filter(x => it.days.includes(x)).map(x => DAYS[x]).join(', ') : '';
  if (d) p.push(d); if (it.from || it.to) p.push(it.from && it.to ? `${it.from} a ${it.to}` : it.from ? `desde ${it.from}` : `hasta ${it.to}`);
  const f = s => s.split('-').reverse().slice(0, 2).join('/'); if (it.dateFrom) p.push('desde el ' + f(it.dateFrom)); if (it.dateTo) p.push('hasta el ' + f(it.dateTo));
  return p.join(' · ') || 'Todo el día';
}
const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`; return s; };
const on = (it, sid) => !it.screens.length || it.screens.includes(sid);
const nowhere = it => it.screens.includes('none');
let sig = '', flt = '';
function drawItems() {
  if (flt && !S.screens.some(x => x.id === flt)) flt = '';
  const s = JSON.stringify([flt, S.items, S.screens.map(x => [x.id, x.name, x.order]), innerWidth]); if (s === sig) return; sig = s;
  const ul = $('#items'); ul.replaceChildren();
  const fl = $('#flt'); fl.hidden = S.screens.length < 2; fl.replaceChildren();
  if (!fl.hidden) { const se = h('select', { 'aria-label': 'Ver contenido de', onchange: () => { flt = se.value; drawItems(); } }, h('option', { value: '' }, 'Ver todo el contenido'), S.screens.map(x => h('option', { value: x.id }, 'Ver lo de ' + x.name))); se.value = flt; fl.append(se); }
  const L = flt ? listOf(S.screens.find(x => x.id === flt)) : S.items;
  if (S.items.length && !L.length) { ul.append(h('li', { class: 'empty' }, 'Esta pantalla no tiene contenido. Elegilo desde Pantallas, Elegir contenido.')); return; }
  if (!S.items.length) { ul.append(h('li', { class: 'empty' }, 'Todavía no hay nada para mostrar. Tocá Agregar y subí las fotos que hoy tenés en Pixfolio o Bandera.')); return; }
  L.forEach((it, i) => {
    const box = h('div'), where = nowhere(it) ? 'Ninguna pantalla' : it.screens.length ? S.screens.filter(x => it.screens.includes(x.id)).map(x => x.name).join(', ') : 'Todas las pantallas';
    const move = d => { const ids = L.map(x => x.id); ids.splice(i + d, 0, ids.splice(i, 1)[0]); act(flt ? api('POST', '/api/assign', { screen: flt, ids }) : api('POST', '/api/order', { ids })); };
    ul.append(h('li', { class: 'it' + (it.live && !nowhere(it) ? '' : ' off') },
      h('button', { class: 'th', 'aria-label': 'Editar ' + it.name, onclick: () => edit(it) }, box),
      h('div', { class: 'inf' }, h('b', {}, it.name), h('small', { class: 'soft' }, h('span', { class: 'st' + (it.live && !nowhere(it) ? ' on' : '') }, !it.active ? 'En pausa' : nowhere(it) ? 'Sin pantalla' : it.live ? 'Se está mostrando' : 'Fuera de horario'), ' · ' + when(it), h('br'), where)),
      h('div', { class: 'act' },
        h('button', { onclick: () => act(api('POST', '/api/items', { ...it, active: !it.active }), it.active ? 'Quedó en pausa' : 'Vuelve a mostrarse') }, it.active ? 'Pausar' : 'Activar'),
        h('button', { onclick: () => edit(it) }, 'Editar'), h('span', { class: 'sp' }),
        ...(S.screens.length && !flt ? [] : [h('button', { 'aria-label': 'Mostrar antes', disabled: i === 0, onclick: () => move(-1) }, icon('M12 19V5M6 11l6-6 6 6')),
        h('button', { 'aria-label': 'Mostrar después', disabled: i === L.length - 1, onclick: () => move(1) }, icon('M12 5v14M6 13l6 6 6-6'))]))));
    thumb(it, box);
  });
}
function ago(t) { if (!t) return 'Todavía no se conectó'; const m = Math.round((Date.now() - t) / 6e4); return 'Sin conexión, vista ' + (m < 2 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`); }
function drawScreens() {
  const el = $('#t-p');
  el.replaceChildren(h('div', { class: 'top' }, h('h2', {}, 'Pantallas'), h('button', { class: 'btn p', onclick: addScreen }, 'Agregar pantalla')),
    ...(S.screens.length ? [] : [h('div', { class: 'empty' }, h('b', {}, 'Para sumar un televisor o una tablet:'), h('ol', { class: 'steps' }, h('li', {}, 'Abrí el navegador de ese equipo y entrá a ', h('code', {}, location.host + '/tv')), h('li', {}, 'Te va a mostrar un número de 4 cifras.'), h('li', {}, 'Tocá Agregar pantalla acá y escribilo.')))]),
    ...S.screens.map(s => {
      const now = S.items.find(i => i.id === s.now), rot = h('select', { 'aria-label': 'Posición de ' + s.name, onchange: () => act(api('POST', '/api/screens', { ...s, rot: +rot.value }), 'La pantalla gira en unos segundos') },
        [[0, 'Horizontal'], [90, 'Vertical'], [270, 'Vertical, para el otro lado'], [180, 'Dada vuelta']].map(([v, t]) => h('option', { value: v, selected: v === s.rot }, t)));
      rot.value = s.rot;
      return h('div', { class: 'scr' }, h('div', { class: 'top' }, h('b', {}, s.name), h('small', { class: 'soft' }, h('i', { class: 'dot' + (s.online ? ' on' : '') }), s.online ? 'Conectada' : ago(s.seenAt))),
        h('p', { class: 'soft', style: 'margin:0 0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, 'Texto: ' + tickOf(s)),
        s.online && now ? h('p', { class: 'soft', style: 'margin:0 0 10px' }, 'Mostrando: ' + now.name) : null,
        h('div', { style: 'margin:0 0 12px' }, h('button', { class: 'btn p', onclick: () => choose(s) }, 'Elegir contenido'), h('small', { class: 'soft', style: 'margin-left:10px' }, `${S.items.filter(i => on(i, s.id)).length} de ${S.items.length}`)), rot,
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => tickScreen(s) }, 'Texto que corre'), h('a', { class: 'btn', style: 'text-decoration:none;color:inherit', href: `/p/${s.slug}?preview=1`, target: '_blank', rel: 'noopener' }, 'Ver'),
          h('button', { class: 'btn', onclick: () => ask('Nombre de la pantalla', 'Guardar', s.name, name => act(api('POST', '/api/screens', { ...s, name }), 'Nombre guardado')) }, 'Renombrar'),
          h('button', { class: 'btn d', onclick: () => sure(`¿Quitar "${s.name}"?`, 'Ese equipo va a volver a mostrar un número para vincularlo. El contenido no se borra.', 'Quitar', () => act(api('DELETE', '/api/screens/' + s.id), 'Pantalla quitada')) }, 'Quitar')));
    }));
}
// Lo de una pantalla, en el orden en que sale.
function listOf(s) {
  const L = S.items.filter(i => on(i, s.id)); if (!s.order) return L;
  const pos = i => { const n = s.order.indexOf(i.id); return n < 0 ? 1e9 : n; };
  return L.sort((a, b) => pos(a) - pos(b));
}
// Qué muestra una pantalla y en qué orden: arriba lo elegido, abajo el resto.
function choose(s) {
  let yes = listOf(s), no = S.items.filter(i => !on(i, s.id));
  const ul = h('ul', { class: 'pl' }), rows = new Map(), grip = 'M8 6h.01M8 12h.01M8 18h.01M16 6h.01M16 12h.01M16 18h.01';
  const hd = h('li', { class: 'no' }, h('span', { class: 'hd soft' }, 'No se muestran acá'));
  S.items.forEach(it => {
    const c = h('input', { type: 'checkbox', onchange: () => { if (c.checked) { no = no.filter(x => x !== it); yes.push(it); } else { yes = yes.filter(x => x !== it); no.unshift(it); } lay(); } });
    const t = h('div'), n = h('small', { class: 'soft' }), g = h('button', { class: 'gr', type: 'button', onpointerdown: e => drag(e, it), onkeydown: e => {
      const k = { ArrowUp: -1, ArrowDown: 1 }[e.key], a = yes.indexOf(it), b = a + k; if (!k || b < 0 || b >= yes.length) return;
      e.preventDefault(); yes.splice(b, 0, yes.splice(a, 1)[0]); lay(); g.focus(); li.scrollIntoView({ block: 'nearest' });
    } }, icon(grip));
    const li = h('li', {}, h('label', {}, c, h('div', { class: 'th' }, t), h('div', {}, h('b', {}, it.name), n)), g);
    rows.set(it, { li, c, t, n, g });
  });
  function num() { yes.forEach((it, i) => { const r = rows.get(it); r.n.textContent = `${i + 1}.º` + (it.active ? ' · ' + when(it) : ' · En pausa'); r.g.setAttribute('aria-label', `Mover ${it.name}, puesto ${i + 1}. Usá las flechas arriba y abajo`); }); }
  function lay() {
    const top = ul.scrollTop; ul.replaceChildren(...yes.map(i => rows.get(i).li), ...(no.length ? [hd] : []), ...no.map(i => rows.get(i).li)); ul.scrollTop = top;
    rows.forEach((r, it) => { const y = yes.includes(it); r.c.checked = y; r.g.hidden = !y; if (!y) r.n.textContent = it.active ? when(it) : 'En pausa'; }); num();
  }
  // Se mueven los vecinos y no la fila tomada, para no cortar el arrastre en el celular.
  function drag(e, it) {
    if (e.button) return; e.preventDefault();
    const li = rows.get(it).li, off = e.clientY - li.getBoundingClientRect().top; let y = e.clientY, live = true; li.classList.add('drag');
    const place = () => {
      li.style.transform = '';
      for (;;) {
        const i = yes.indexOf(it), up = yes[i - 1], dn = yes[i + 1], top = y - off, r = li.getBoundingClientRect();
        if (up && top < r.top - rows.get(up).li.offsetHeight / 2) { li.after(rows.get(up).li); yes.splice(i - 1, 2, it, up); }
        else if (dn && top > r.top + rows.get(dn).li.offsetHeight / 2) { li.before(rows.get(dn).li); yes.splice(i, 2, dn, it); }
        else { li.style.transform = `translateY(${top - r.top}px)`; break; }
      }
      num();
    };
    const step = () => {
      if (!live) return; const b = ul.getBoundingClientRect(), v = y < b.top + 50 ? y - b.top - 50 : y > b.bottom - 50 ? y - b.bottom + 50 : 0;
      if (v) { const was = ul.scrollTop; ul.scrollTop += Math.max(-12, Math.min(12, v / 4)); if (ul.scrollTop !== was) place(); } requestAnimationFrame(step);
    };
    const mv = ev => { if (ev.pointerId === e.pointerId) { y = ev.clientY; place(); } };
    const end = ev => { if (ev.pointerId !== e.pointerId) return; live = false; li.classList.remove('drag'); li.style.transform = ''; removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); step();
  }
  const d = box(h('h2', {}, 'Qué muestra ' + s.name), h('p', { class: 'soft', style: 'margin:6px 0 0' }, 'Marcá lo que querés que salga y arrastrá desde los puntitos para ordenarlo.'),
    h('div', { class: 'quick' }, h('button', { onclick: () => { yes = yes.concat(no); no = []; lay(); } }, 'Marcar todo'), h('button', { onclick: () => { no = yes.concat(no); yes = []; lay(); } }, 'Desmarcar todo')), ul,
    h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:14px' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn p', onclick: async () => { if (await act(api('POST', '/api/assign', { screen: s.id, ids: yes.map(i => i.id) }), 'Guardado. Se ve en unos segundos.')) d.close(); } }, 'Guardar')));
  d.classList.add('wide'); d.addEventListener('close', () => d.classList.remove('wide'), { once: true });
  lay(); rows.forEach((r, it) => thumb(it, r.t));
}
// Al subir varios archivos juntos, pregunta a qué pantallas van. null = canceló.
function askWhere(n) {
  if (S.screens.length < 2) return Promise.resolve([]);
  return new Promise(ok => {
    const sel = new Set(S.screens.map(s => s.id)); let r = null;
    const d = box(h('h2', { style: 'margin-bottom:12px' }, `¿Dónde van los ${n} archivos?`), h('div', { class: 'chips' }, S.screens.map(s => h('label', {}, h('input', { type: 'checkbox', checked: true, onchange: e => { e.target.checked ? sel.add(s.id) : sel.delete(s.id); } }), h('span', {}, s.name)))),
      h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:18px' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn p', onclick: () => { if (!sel.size) return toast('Marcá al menos una pantalla'); r = sel.size === S.screens.length ? [] : [...sel]; d.close(); } }, 'Subir')));
    d.addEventListener('close', () => ok(r), { once: true });
  });
}
/* ---------- texto que corre ---------- */
const TC = [['crema', 'Crema', '#f3efe6'], ['rojo', 'Rojo', '#b71c2b'], ['amarillo', 'Amarillo', '#f4b321'], ['negro', 'Negro', '#0f0d0c']];
function tickOf(s) {
  const m = s.tick && s.tick.mode, one = x => x.split('\n').join(' • ');
  return m === 'none' ? 'sin texto' : m === 'own' ? one(s.tick.text) : S.settings.ticker ? 'el general' : 'sin texto';
}
// Campos del texto, con muestra en vivo. value se va actualizando.
let tn = 0;
function tickForm(v) {
  const o = { text: v.text || '', color: v.color || 'crema', hi: !!v.hi }, n = ++tn, bar = h('div', { class: 'tk' }), pv = h('div', { class: 'tkp', 'aria-hidden': 'true' }, bar);
  const paint = () => { const W = pv.clientWidth || 300, t = renderTicker({ ...o, text: o.text.trim() || 'Escribí tu promo' }, bar, W * 1.7, W); pv.style.height = t + 'px'; };
  const ta = h('textarea', { maxlength: 600, rows: 3, 'aria-label': 'Texto que corre', placeholder: 'Ej.: Hoy 18 tequeños $ 25.500', oninput: () => { o.text = ta.value; paint(); } }); ta.value = o.text;
  const el = h('div', {}, ta, h('small', { class: 'soft', style: 'display:block;margin:4px 0 14px' }, 'Para pasar varias promos, escribí una por renglón.'), pv,
    h('div', { class: 'chips sw', role: 'group', 'aria-label': 'Color', style: 'margin-bottom:12px' }, TC.map(([k, t, c]) => h('label', {}, h('input', { type: 'radio', name: 'tc' + n, checked: o.color === k, onchange: () => { o.color = k; paint(); } }), h('span', { style: '--c:' + c }, t)))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Cómo se ve' }, [[false, 'Normal'], [true, 'Resaltado']].map(([k, t]) => h('label', {}, h('input', { type: 'radio', name: 'th' + n, checked: o.hi === k, onchange: () => { o.hi = k; paint(); } }), h('span', {}, t)))));
  requestAnimationFrame(paint); return { el, value: o, paint };
}
function tickScreen(s) {
  const g = S.settings, own = s.tick && s.tick.text ? s.tick : { text: '', color: g.tickColor, hi: g.tickHi }, tk = tickForm(own); let mode = s.tick && s.tick.mode || 'general';
  const info = h('p', { class: 'soft', style: 'margin:0' }), see = () => { tk.el.hidden = mode !== 'own'; info.hidden = mode === 'own'; info.textContent = mode === 'none' ? 'Esta pantalla no muestra texto abajo.' : g.ticker ? 'Muestra: ' + g.ticker.split('\n').join(' • ') : 'El general está vacío. Se escribe en Ajustes.'; if (mode === 'own') tk.paint(); };
  const d = box(h('h2', { style: 'margin-bottom:12px' }, 'Texto de ' + s.name),
    h('div', { class: 'chips', style: 'margin-bottom:14px' }, [['own', 'Uno propio'], ['general', 'El general'], ['none', 'Ninguno']].map(([k, t]) => h('label', {}, h('input', { type: 'radio', name: 'tm', checked: mode === k, onchange: () => { mode = k; see(); } }), h('span', {}, t)))), info, tk.el,
    h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:18px' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn p', onclick: async () => { if (mode === 'own' && !tk.value.text.trim()) return toast('Escribí el texto, o elegí Ninguno'); if (await act(api('POST', '/api/screens', { id: s.id, name: s.name, rot: s.rot, tick: { mode, ...tk.value } }), 'Guardado. Se ve en unos segundos.')) d.close(); } }, 'Guardar')));
  see();
}
let logoTmp;
function drawSettings() {
  const st = S.settings; if (logoTmp === undefined) logoTmp = st.logo;
  const name = h('input', { type: 'text', value: st.name, maxlength: 80 }), tk = tickForm({ text: st.ticker, color: st.tickColor, hi: st.tickHi });
  const logo = h('div', {}); const pl = () => logo.replaceChildren(logoTmp ? h('img', { src: '/media/' + logoTmp, alt: 'Logo', style: 'max-width:220px;max-height:110px;background:#0f0d0c;padding:12px;border-radius:8px;display:block;margin-bottom:10px' }) : '',
    h('button', { class: 'btn', type: 'button', onclick: async () => { const f = (await pick('image/*'))[0]; if (!f) return; const m = await send(f); if (m) { logoTmp = m; pl(); } } }, logoTmp ? 'Cambiar logo' : 'Subir logo'),
    logoTmp ? h('button', { class: 'btn', type: 'button', style: 'margin-left:8px', onclick: () => { logoTmp = ''; pl(); } }, 'Sacar') : ''); pl();
  $('#t-a').replaceChildren(h('div', { class: 'top' }, h('h2', {}, 'Ajustes')),
    h('form', { onsubmit: async e => { e.preventDefault(); const l = logoTmp; logoTmp = undefined; if (!await act(api('POST', '/api/settings', { name: name.value, tick: tk.value, logo: l }), 'Ajustes guardados')) logoTmp = l; } },
      h('fieldset', {}, h('legend', {}, 'Texto que corre abajo'), h('p', { class: 'soft', style: 'margin:0 0 10px' }, 'Es el general: sale en las pantallas que no tienen uno propio. El propio se pone desde Pantallas.'), tk.el),
      h('label', { class: 'f' }, h('span', {}, 'Nombre del local'), name),
      h('div', { class: 'f' }, h('span', {}, 'Logo'), logo, h('small', { class: 'soft' }, 'Se muestra cuando no hay contenido para ese horario.')),
      h('button', { class: 'btn p' }, 'Guardar ajustes')),
    h('p', { class: 'soft', style: 'margin-top:28px' }, `Fotos y videos ocupan ${(S.used / 1048576).toFixed(0)} MB. Hora del sistema: ${S.time}.`),
    h('button', { class: 'btn', onclick: async () => { await api('POST', '/api/logout'); login(); } }, 'Cerrar sesión'));
}
// Mantiene al día el estado sin pisar lo que se está escribiendo.
setInterval(async () => { if (document.hidden || !S || $('#app').hidden || document.querySelector('dialog[open]') || tab === 'a') return; if (document.activeElement && document.activeElement.tagName === 'SELECT') return; try { S = await api('GET', '/api/state'); draw(); } catch (e) {} }, 15000);
let rw; addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => S && tab === 'c' && drawItems(), 300); });

/* ---------- cuadros ---------- */
function box(...kids) { const d = $('#box'); d.replaceChildren(...kids); d.showModal(); return d; }
function sure(t, txt, ok, fn) { const d = box(h('h2', {}, t), h('p', {}, txt), h('div', { style: 'display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn d', onclick: () => { d.close(); fn(); } }, ok))); }
function ask(t, ok, val, fn) { const i = h('input', { type: 'text', value: val, maxlength: 40, required: true, 'aria-label': t }); const d = box(h('h2', { style: 'margin-bottom:12px' }, t), h('form', { onsubmit: e => { e.preventDefault(); d.close(); fn(i.value); } }, i, h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:14px' }, h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn p' }, ok)))); }
function addScreen() {
  const c = h('input', { type: 'text', inputmode: 'numeric', maxlength: 4, pattern: '\\d{4}', required: true, autocomplete: 'off' }), n = h('input', { type: 'text', maxlength: 40, placeholder: 'Ej.: TV del mostrador' }), er = h('p', { class: 'err', role: 'alert', hidden: true });
  const d = box(h('h2', {}, 'Agregar pantalla'), h('p', {}, 'En el televisor o la tablet abrí ', h('code', {}, location.host + '/tv'), ' y copiá el número que aparece.'),
    h('form', { onsubmit: async e => { e.preventDefault(); try { S = await api('POST', '/api/screens', { code: c.value, name: n.value }); d.close(); draw(); toast('Listo, la pantalla ya está vinculada'); } catch (x) { er.textContent = x.message; er.hidden = false; } } },
      h('label', { class: 'f code' }, h('span', {}, 'Número'), c), h('label', { class: 'f' }, h('span', {}, 'Nombre'), n), er,
      h('div', { style: 'display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn p' }, 'Vincular'))));
}

/* ---------- archivos ---------- */
function pick(accept, multiple) { return new Promise(ok => { const f = $('#file'); f.accept = accept; f.multiple = !!multiple; f.value = ''; f.onchange = () => ok([...f.files]); f.oncancel = () => ok([]); f.click(); }); }
// Achica las fotos a tamaño de TV antes de subirlas: cargan más rápido y ocupan menos.
async function shrink(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, 1920 / Math.max(im.naturalWidth, im.naturalHeight)), png = file.type === 'image/png';
    if (k === 1 && file.size < 1.2e6 && (png || file.type === 'image/jpeg')) return file;
    const c = h('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    let b = await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.86));
    // Un PNG sin transparencia pesa mucho menos como JPG.
    if (png && b.size > 1.2e6) { const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let op = true; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { op = false; break; } if (op) b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88)); }
    return b;
  } catch (e) { throw new Error('Esa foto no se puede leer. Probá con JPG o PNG.'); } finally { URL.revokeObjectURL(url); }
}
async function send(file, label) {
  const bar = h('i'), x = new XMLHttpRequest(); let stop = false; const d = box(h('b', {}, label || 'Subiendo…'), h('div', { class: 'bar' }, bar), h('div', { style: 'text-align:right;margin-top:14px' }, h('button', { class: 'btn', onclick: () => { cancel(); d.close(); } }, 'Cancelar')));
  function cancel() { stop = true; x.abort(); }
  d.addEventListener('cancel', cancel);
  try {
    const b = await shrink(file); if (stop) return null;
    return await new Promise((ok, no) => {
      x.open('PUT', '/api/upload'); x.setRequestHeader('Content-Type', b.type || (/\.mp4$|\.m4v$/i.test(file.name) ? 'video/mp4' : 'application/octet-stream'));
      x.upload.onprogress = e => { bar.style.width = e.loaded / e.total * 100 + '%'; };
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} x.status === 200 ? ok(j.media) : no(new Error(j.error || 'No se pudo subir.')); };
      x.onerror = () => no(new Error('Se cortó la subida. Probá de nuevo.')); x.onabort = () => ok(null); x.send(b);
    });
  } catch (e) { toast(e.message); return null; } finally { d.removeEventListener('cancel', cancel); if (d.open) d.close(); }
}
function playable(file) { return new Promise(ok => { const v = document.createElement('video'), u = URL.createObjectURL(file); const end = r => { clearTimeout(t); URL.revokeObjectURL(u); v.removeAttribute('src'); ok(r); }; const t = setTimeout(() => end(true), 6000); v.muted = true; v.onloadeddata = () => end(v.videoWidth > 0); v.onerror = () => end(false); v.preload = 'auto'; v.src = u; v.load(); }); }

/* ---------- alta y edición ---------- */
const blank = type => ({ type, name: '', active: true, media: '', theme: 'grupo', title: '', text: '', price: '', oldPrice: '', url: '', fit: 'contain', rows: [{ n: '', p: '' }, { n: '', p: '' }, { n: '', p: '' }], dur: type === 'list' ? 15 : 10, days: [], from: '', to: '', dateFrom: '', dateTo: '', screens: [] });
$('#add').addEventListener('click', () => {
  const d = $('#kinds'), b = (t, sub, fn) => h('button', { onclick: () => { d.close(); fn(); } }, h('b', {}, t), h('span', {}, sub));
  d.replaceChildren(h('h2', {}, 'Agregar contenido'), h('div', { class: 'kinds' },
    b('Fotos', 'Una o varias a la vez, desde tu galería', () => addFiles('image')), b('Video', 'MP4, se reproduce sin sonido', () => addFiles('video')),
    b('Promo con precio', 'Escribís el texto y se arma sola', () => edit(blank('promo'))), b('Lista de precios', 'Menú del día, bebidas, combos', () => edit(blank('list'))), b('Código QR', 'Para pedidos, Instagram o WhatsApp', () => edit(blank('qr')))),
    h('div', { style: 'text-align:right;margin-top:14px' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Cancelar'))); d.showModal();
});
async function addFiles(type) {
  const fs = await pick(type === 'image' ? 'image/*' : 'video/*', true); let ok = 0; if (!fs.length) return;
  const where = fs.length > 1 ? await askWhere(fs.length) : []; if (!where) return;
  for (let i = fs.length - 1; i >= 0; i--) { // al revés, para que queden en el orden elegido
    if (type === 'video' && !await playable(fs[i])) { toast('Ese video no se puede reproducir. Exportalo como MP4 (H.264).'); continue; }
    const m = await send(fs[i], fs.length > 1 ? `Subiendo ${fs.length - i} de ${fs.length}` : 'Subiendo…'); if (!m) break;
    const it = { ...blank(type), rows: [], media: m, screens: where, name: /^(img|image|dsc|vid|pxl|screenshot|whatsapp|\d)/i.test(fs[i].name) ? '' : fs[i].name.replace(/\.\w+$/, '') };
    try { S = await api('POST', '/api/items', it); ok++; } catch (e) { toast(e.message); break; }
  }
  draw(); if (ok === 1) edit(S.items[0]); else if (ok) toast(`Se agregaron ${ok}. Ya se están mostrando.`);
}
function edit(src) {
  const it = structuredClone(src), d = $('#ed'), pv = h('div'), T = it.type; let t0, dirty = false;
  const show = () => { dirty = true; clearTimeout(t0); t0 = setTimeout(paint, 120); }, paint = () => { const x = { ...it }; if (!x.title && T !== 'image' && T !== 'video') x.title = 'Escribí un título'; thumb(x, pv); };
  const F = (label, key, a = {}, tag = 'input') => { const e = h(tag, { type: tag === 'input' ? 'text' : null, ...a, oninput: () => { it[key] = e.value; show(); } }); e.value = it[key] || ''; return h('label', { class: 'f' }, h('span', {}, label), e); };
  const chips = (name, opts, cur, on, type = 'radio', cls = '') => h('div', { class: 'chips ' + cls }, opts.map(([v, t]) => h('label', {}, h('input', { type, name, checked: type === 'radio' ? v === cur : cur.includes(v), onchange: e => { on(v, e.target.checked); show(); } }), h('span', {}, t))));
  const set = (l, ...k) => h('fieldset', {}, h('legend', {}, l), ...k), body = [];
  const mediaBtn = () => { const w = h('div', {}), p = () => w.replaceChildren(h('button', { class: 'btn', type: 'button', onclick: async () => { const f = (await pick(T === 'video' ? 'video/*' : 'image/*'))[0]; if (!f) return; if (T === 'video' && !await playable(f)) return toast('Ese video no se puede reproducir. Exportalo como MP4 (H.264).'); const m = await send(f); if (m) { it.media = m; p(); show(); } } }, it.media ? 'Cambiar' : 'Subir foto'), it.media && T === 'promo' ? h('button', { class: 'btn', type: 'button', style: 'margin-left:8px', onclick: () => { it.media = ''; p(); show(); } }, 'Sacar') : ''); p(); return w; };
  if (T === 'image' || T === 'video') body.push(F('Nombre', 'name', { maxlength: 80 }), set('Archivo', mediaBtn()), set('Cómo se ve', chips('fit', [['contain', 'Entera'], ['cover', 'Llenar la pantalla']], it.fit, v => { it.fit = v; })));
  else {
    body.push(F('Título', 'title', { maxlength: 120, placeholder: { promo: 'Ej.: 12 tequeños', list: 'Ej.: Menú del mediodía', qr: 'Ej.: Pedí online' }[T] }), F('Texto', 'text', { maxlength: 240, placeholder: 'Opcional' }, 'textarea'));
    if (T === 'promo') body.push(h('div', { class: 'two' }, F('Precio', 'price', { maxlength: 24, placeholder: '$ 0' }), F('Precio anterior', 'oldPrice', { maxlength: 24, placeholder: 'Opcional' })), set('Foto', mediaBtn()));
    if (T === 'qr') body.push(F('Enlace al que lleva', 'url', { type: 'url', maxlength: 400, placeholder: 'https://', required: true }));
    if (T === 'list') {
      const w = h('div'), rows = foc => { w.replaceChildren(...it.rows.map((r, i) => { const n = h('input', { type: 'text', value: r.n, maxlength: 70, placeholder: 'Producto', 'aria-label': 'Producto ' + (i + 1), oninput: () => { r.n = n.value; show(); } }), p = h('input', { type: 'text', value: r.p, maxlength: 24, placeholder: 'Precio', 'aria-label': 'Precio ' + (i + 1), oninput: () => { r.p = p.value; show(); } }); return h('div', { class: 'rw' }, n, p, h('button', { type: 'button', 'aria-label': 'Sacar renglón', onclick: () => { it.rows.splice(i, 1); rows(); show(); } }, '×')); }), it.rows.length < 14 ? h('button', { class: 'btn', type: 'button', onclick: () => { it.rows.push({ n: '', p: '' }); rows(true); } }, 'Agregar renglón') : ''); if (foc) w.querySelector('.rw:last-of-type input').focus(); };
      rows(); body.push(set('Productos y precios', w));
    }
    body.push(set('Colores', chips('theme', [['grupo', 'Grupo'], ['chevere', 'Chévere'], ['kchip', 'K-Chip'], ['casero', 'Sabor Casero']], it.theme, v => { it.theme = v; })));
  }
  const tf = h('input', { type: 'time', value: it.from, 'aria-label': 'Desde', oninput: () => { it.from = tf.value; dirty = true; } }), tu = h('input', { type: 'time', value: it.to, 'aria-label': 'Hasta', oninput: () => { it.to = tu.value; dirty = true; } });
  const q = (t, a, b) => h('button', { type: 'button', onclick: () => { it.from = tf.value = a; it.to = tu.value = b; dirty = true; } }, t);
  const date = (l, k) => { const e = h('input', { type: 'date', value: it[k], oninput: () => { it[k] = e.value; dirty = true; } }); return h('label', { class: 'f' }, h('span', {}, l), e); };
  body.push(
    set('Días (sin marcar ninguno, sale todos)', chips('days', WEEK.map(x => [x, DAYS[x]]), it.days, (v, on) => { it.days = on ? [...it.days, v] : it.days.filter(x => x !== v); }, 'checkbox', 'days')),
    set('Horario', h('div', { class: 'two' }, tf, tu), h('div', { class: 'quick' }, q('Mediodía', '12:00', '14:30'), q('Noche', '20:30', '23:00'), q('Todo el día', '', ''))),
    h('div', { class: 'two' }, date('Desde el día', 'dateFrom'), date('Hasta el día', 'dateTo')));
  if (T !== 'video') { const n = h('input', { type: 'number', min: 3, max: 300, inputmode: 'numeric', value: it.dur, oninput: () => { it.dur = +n.value; dirty = true; } }); body.push(h('label', { class: 'f' }, h('span', {}, 'Segundos en pantalla'), n)); }
  if (S.screens.length > 1 || nowhere(it)) {
    const some = chips('scr', S.screens.map(s => [s.id, s.name]), it.screens, (v, c) => { it.screens = it.screens.filter(x => x !== v && x !== 'none'); if (c) it.screens.push(v); if (!it.screens.length) it.screens = ['none']; }, 'checkbox');
    some.style.marginTop = '10px'; some.hidden = !it.screens.length;
    body.push(set('Dónde', chips('dn', [['all', 'Todas las pantallas'], ['some', 'Solo en estas']], it.screens.length ? 'some' : 'all', v => { it.screens = v === 'all' ? [] : ['none']; some.hidden = v === 'all'; some.querySelectorAll('input').forEach(i => { i.checked = false; }); }), some));
  }
  if (it.id) body.push(h('button', { class: 'btn d', type: 'button', onclick: () => sure('¿Borrar este contenido?', 'Se saca de las pantallas y no se puede recuperar.', 'Borrar', async () => { if (await act(api('DELETE', '/api/items/' + it.id), 'Borrado')) d.close(); }) }, 'Borrar'));
  const close = () => dirty ? sure('¿Salir sin guardar?', 'Se pierden los cambios.', 'Salir', () => d.close()) : d.close();
  d.oncancel = e => { if (e.target !== d) return; if (dirty) { e.preventDefault(); close(); } };
  let saving = false;
  d.replaceChildren(h('form', { onsubmit: async e => {
    e.preventDefault(); if (saving) return;
    if (T === 'qr' && !/^https?:\/\//i.test(it.url)) return toast('El enlace tiene que empezar con https://');
    if (nowhere(it) && !nowhere(src)) return toast('Marcá al menos una pantalla');
    if (['promo', 'list', 'qr'].includes(T)) { if (!it.title.trim()) return toast('Falta el título'); it.name = it.title; }
    saving = true; if (await act(api('POST', '/api/items', it), 'Guardado. Se ve en las pantallas en unos segundos.')) d.close(); saving = false;
  } }, h('div', { class: 'dh' }, h('button', { type: 'button', onclick: close }, 'Volver'), h('b', {}, KIND[T]), h('button', { class: 'p' }, 'Guardar')), h('div', { class: 'pv' }, h('div', { class: 'th' }, pv)), h('div', { class: 'db' }, body)));
  d.showModal(); d.scrollTop = 0; paint();
}
load().catch(e => { if ($('#login').hidden) { login(); const x = $('#login .err'); x.hidden = false; x.textContent = e.message; } });
