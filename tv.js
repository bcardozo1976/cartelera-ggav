/* Reproductor. ES5 a propósito: tiene que andar en navegadores de TV de hace años. */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var m = /^\/p\/(\w+)/.exec(location.pathname), slug = m && m[1], preview = /preview/.test(location.search);
  var stage = $('stage'), area = $('area'), tick = $('tick');
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  function req(method, url, cb) {
    var x = new XMLHttpRequest(), done = false; function fin(s, d) { if (!done) { done = true; cb(s, d); } }
    x.open(method, url, true); x.timeout = 15000;
    x.onload = function () { var d = null; try { d = JSON.parse(x.responseText); } catch (e) {} fin(x.status, d); };
    x.onerror = x.ontimeout = function () { fin(0, null); }; x.send();
  }

  /* pantalla completa y que no se apague */
  function full() {
    var d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen || d.webkitRequestFullScreen || d.mozRequestFullScreen;
    if (f && !(document.fullscreenElement || document.webkitFullscreenElement)) try { var r = f.call(d); if (r && r['catch']) r['catch'](function () {}); } catch (e) {}
    $('hint').style.display = 'none'; awake();
  }
  var lock = null;
  function awake() {
    if (!navigator.wakeLock || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
    navigator.wakeLock.request('screen').then(function (l) { lock = l; }, function () {});
  }
  if (!preview) {
    document.addEventListener('click', full);
    document.addEventListener('keydown', function (e) { if (e.keyCode === 13 || e.keyCode === 32) full(); });
    document.addEventListener('visibilitychange', awake); awake();
  }

  /* ---------- vinculación ---------- */
  if (!slug) {
    var saved = get('pantalla');
    if (saved) { location.replace('/p/' + saved); return; }
    $('pair').style.display = 'block';
    var token = null;
    var ask = function () {
      req('POST', '/api/pair', function (s, d) {
        if (s !== 200) { $('ptxt').innerHTML = 'Sin conexión. Reintentando…'; return setTimeout(ask, 5000); }
        token = d.token; $('ptxt').innerHTML = 'Código de esta pantalla'; $('code').innerHTML = d.code;
        $('phelp').innerHTML = 'Desde el celular entrá al panel, tocá Pantallas, después Agregar pantalla, y escribí este número.'; wait();
      });
    };
    var wait = function () {
      setTimeout(function () {
        req('GET', '/api/pair/' + token, function (s, d) {
          if (s === 404) return ask();
          if (d && d.slug) { set('pantalla', d.slug); location.replace('/p/' + d.slug); } else wait();
        });
      }, 2500);
    };
    ask(); return;
  }

  /* ---------- reproducción ---------- */
  var data = null, list = [], cur = null, pos = -1, layer = null, timer = null, build = null, turn = 0, key = 'lista-' + slug, raw = '';
  function layout() {
    var W = window.innerWidth, H = window.innerHeight, r = (data && data.rot) || 0, side = r === 90 || r === 270, st = stage.style, t = '';
    st.width = (side ? H : W) + 'px'; st.height = (side ? W : H) + 'px';
    if (r === 90) t = 'translate(' + W + 'px,0) rotate(90deg)';
    if (r === 180) t = 'translate(' + W + 'px,' + H + 'px) rotate(180deg)';
    if (r === 270) t = 'translate(0,' + H + 'px) rotate(-90deg)';
    st.webkitTransform = t; st.transform = t;
    var sw = side ? H : W, sh = side ? W : H, th = data && data.ticker ? Math.round(Math.min(sw, sh) * 0.085) : 0;
    area.style.height = (sh - th) + 'px';
    tick.style.display = th ? 'block' : 'none';
    if (th) {
      tick.style.height = tick.style.lineHeight = th + 'px'; tick.style.fontSize = th * 0.5 + 'px'; tick.innerHTML = '';
      var sp = document.createElement('span'), one = data.ticker + ' \u00a0\u00a0\u2022\u00a0\u00a0 ', txt = one;
      sp.appendChild(document.createTextNode(txt)); tick.appendChild(sp);
      for (var i = 0; i < 60 && sp.offsetWidth < sw * 1.1; i++) { txt += one; sp.firstChild.nodeValue = txt; }
      var d = sp.offsetWidth / (sw * 0.09) + 's'; sp.firstChild.nodeValue = txt + txt;
      sp.style.webkitAnimationDuration = d; sp.style.animationDuration = d;
    }
  }
  function kill(l) {
    if (!l) return; var v = l.getElementsByTagName('video')[0];
    if (v) { v.onended = v.onerror = v.onplaying = null; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
    if (l.parentNode) l.parentNode.removeChild(l);
  }
  // Prepara la pieza por detrás y recién la muestra cuando está cargada.
  function show(it, fails) {
    clearTimeout(timer); var my = ++turn, l = document.createElement('div'); l.className = 'lay';
    // Quedan capas a medio cargar de un turno anterior: se descartan.
    var kids = [].slice.call(area.childNodes); for (var i = 0; i < kids.length; i++) if (kids[i] !== layer) kill(kids[i]);
    area.appendChild(l); var r = window.renderSlide(it, l), up = false;
    function reveal() {
      if (up || my !== turn) return; up = true; clearTimeout(timer);
      var old = layer; layer = l; cur = it; l.offsetWidth; l.className = 'lay on';
      setTimeout(function () { kill(old); }, 900);
      if (!r.video) timer = setTimeout(next, it.type === 'idle' ? 15000 : it.dur * 1000);
    }
    function skip() {
      if (my !== turn) return; turn++; clearTimeout(timer); if (!up) kill(l);
      // Si ninguna pieza carga, espera un poco antes de volver a intentar.
      timer = setTimeout(function () { next((fails || 0) + 1); }, (fails || 0) >= list.length ? 10000 : 50);
    }
    if (r.video) {
      var v = r.video, last = -1, still = 0;
      v.onplaying = reveal; v.onerror = skip; v.onended = function () { if (my === turn) next(); };
      var p = v.play(); if (p && p['catch']) p['catch'](function () {});
      // Vigila que el video avance; si se traba 15 segundos, pasa al siguiente.
      (function watch() {
        if (my !== turn) return;
        if (v.currentTime === last) { if (++still >= 5) return skip(); if (v.paused) { p = v.play(); if (p && p['catch']) p['catch'](function () {}); } } else { still = 0; last = v.currentTime; if (last > 0.1) reveal(); }
        setTimeout(watch, 3000);
      })();
    } else if (r.img) {
      var im = new Image(); im.onload = reveal; im.onerror = skip; im.src = r.img; timer = setTimeout(skip, 20000);
    } else reveal();
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function next(fails) {
    fails = typeof fails === 'number' ? fails : 0;
    if (!list.length) return idle();
    pos = (pos + 1) % list.length; var it = list[pos];
    // Una sola pieza fija: se queda quieta en vez de parpadear.
    if (!fails && list.length === 1 && it.type !== 'video' && cur && same(cur, it)) { clearTimeout(timer); timer = setTimeout(next, it.dur * 1000); return; }
    show(it, fails);
  }
  function idle() {
    var it = { type: 'idle', theme: 'grupo', title: (data && data.name) || '', logo: data && data.logo };
    if (cur && same(cur, it)) { clearTimeout(timer); timer = setTimeout(next, 15000); return; }
    show(it);
  }
  function apply(d) {
    var j = JSON.stringify(d); if (j === raw) return; raw = j;
    var old = data; data = d; list = d.items; set(key, j);
    if (!old || old.rot !== d.rot || old.ticker !== d.ticker) { layout(); if (old) { cur = null; pos = Math.max(-1, pos - 1); return next(); } }
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      var keep = []; for (var k = 0; k < list.length; k++) if (list[k].media) keep.push('/media/' + list[k].media);
      if (d.logo) keep.push('/media/' + d.logo); navigator.serviceWorker.controller.postMessage({ keep: keep });
    }
    if (!old || !cur) return next();
    for (var i = 0; i < list.length; i++) if (same(list[i], cur)) { pos = i; return; }
    // La pieza que se veía cambió o se sacó: se actualiza al instante.
    for (i = 0; i < list.length; i++) if (list[i].id === cur.id) { pos = i - 1; return next(); }
    pos = Math.min(pos, list.length) - 1; next();
  }
  function poll() {
    req('GET', '/api/play/' + slug + (preview ? '?preview=1' : '?now=' + ((cur && cur.id) || '')), function (s, d) {
      if (s === 404) { if (preview) return; set('pantalla', null); set(key, null); return location.replace('/tv'); }
      if (s === 200 && d) {
        if (build && d.build !== build) return location.reload();
        build = d.build; delete d.build; if (!preview) set('pantalla', slug); apply(d);
      } else if (!data) {
        var c = get(key); if (c) try { apply(JSON.parse(c)); } catch (e) {}
      }
      setTimeout(poll, s === 200 ? 15000 : 8000);
    });
  }
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (data) { layout(); cur = null; pos = Math.max(-1, pos - 1); next(); } }, 400); });
  if (!preview) {
    if (navigator.serviceWorker) navigator.serviceWorker.register('/sw.js')['catch'](function () {});
    if (!(document.fullscreenElement || document.webkitFullscreenElement) && window.innerHeight < screen.height - 4) { $('hint').style.display = 'block'; setTimeout(function () { $('hint').style.display = 'none'; }, 8000); }
  }
  poll();
})();
