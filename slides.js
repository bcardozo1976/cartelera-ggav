/* Dibuja cada contenido. Lo usan la pantalla y el panel. Escrito en ES5 para televisores viejos. */
(function (w) {
  function el(cls, text, tag) { var e = document.createElement(tag || 'div'); if (cls) e.className = cls; if (text != null) e.appendChild(document.createTextNode(text)); return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function murl(m) { return /^(blob:|\/)/.test(m) ? m : '/media/' + m; }
  function mid(inner) { return add(el('sl-mid'), inner); }
  function qr(url) {
    var d = el('sl-qr');
    try {
      var q = w.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(url)), 'Byte'); q.make();
      d.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch (e) {}
    return d;
  }
  // Achica el texto hasta que entre en su caja.
  function fit(box, inner) {
    var s = 1; inner.style.fontSize = '1em';
    var cs = w.getComputedStyle(box), hh = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
      ww = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    while (s > 0.3 && (inner.offsetHeight > hh + 1 || inner.scrollWidth > ww + 1)) { s -= 0.04; inner.style.fontSize = s + 'em'; }
  }
  /* host: elemento ya medido. Devuelve { el, video, img } */
  w.renderSlide = function (it, host, opt) {
    opt = opt || {};
    var W = host.clientWidth, H = host.clientHeight, out = {}, land = W >= H;
    var s = el('sl ' + (it.theme || 'grupo') + (land ? '' : ' port')); s.style.fontSize = Math.min(W, H) * 0.05 + 'px';
    var box, inner, wrap;
    if (it.type === 'image' || it.type === 'video') {
      s.className = 'sl media' + (it.fit === 'cover' ? ' cover' : '');
      if (it.type === 'image') { var im = el('sl-img'); if (it.media) { out.img = murl(it.media); im.style.backgroundImage = 'url("' + out.img + '")'; } add(s, im); }
      else if (it.media) {
        var v = document.createElement('video'); v.className = 'sl-vid'; v.muted = true; v.defaultMuted = true;
        v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
        v.preload = opt.still ? 'metadata' : 'auto'; v.src = murl(it.media) + (opt.still ? '#t=0.5' : ''); out.video = v; add(s, v);
      }
    } else if (it.type === 'list') {
      box = el('sl-list'); inner = el(''); add(inner, el('sl-t', it.title || ''), it.text ? el('sl-d', it.text) : null);
      var tb = el('', null, 'table'), rows = it.rows || [];
      for (var i = 0; i < rows.length; i++) { var tr = tb.insertRow(-1); tr.insertCell(-1).appendChild(document.createTextNode(rows[i].n)); tr.insertCell(-1).appendChild(document.createTextNode(rows[i].p)); }
      add(inner, tb); add(s, add(box, inner));
    } else if (it.type === 'idle') {
      inner = el(''); if (it.logo) { var l = document.createElement('img'); l.src = murl(it.logo); add(inner, l); } else add(inner, el('sl-t', it.title));
      wrap = el('sl-idle'); add(s, add(wrap, mid(add(el(''), inner))));
    } else {
      var isQr = it.type === 'qr';
      if (isQr) s.className += ' qr'; else if (!it.media) s.className += ' nophoto';
      if (it.media && !isQr) { var ph = el('sl-photo'); out.img = murl(it.media); ph.style.backgroundImage = 'url("' + out.img + '")'; add(s, ph); }
      box = el('sl-box'); inner = el('');
      add(inner, el('sl-t', it.title || ''), it.text ? el('sl-d', it.text) : null);
      if (it.price) { var pr = el('sl-pr'); add(pr, it.oldPrice ? el('sl-o', it.oldPrice) : null, el('sl-p', it.price)); add(inner, pr); }
      if (isQr && it.url) { add(inner, el('sl-u', it.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))); }
      add(s, add(box, mid(add(el(''), inner)))); if (isQr && it.url) add(s, qr(it.url));
    }
    add(host, s); out.el = s;
    if (box) {
      fit(box, inner);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (s.parentNode) fit(box, inner); });
    }
    return out;
  };
  // Dibuja el texto que corre en box, para una pantalla de sw x sh. Devuelve el alto.
  w.renderTicker = function (t, box, sw, sh) {
    box.innerHTML = ''; if (typeof t === 'string') t = { text: t };
    if (!t || !t.text) { box.style.display = 'none'; return 0; }
    var th = Math.round(Math.min(sw, sh) * (t.hi ? 0.12 : 0.085));
    box.className = 'tk ' + (t.color || 'crema') + (t.hi ? ' hi' : ''); box.style.display = 'block';
    box.style.height = box.style.lineHeight = th + 'px'; box.style.fontSize = th * (t.hi ? 0.58 : 0.5) + 'px';
    var sp = el('', '', 'span'), sep = ' \u00a0\u00a0\u2022\u00a0\u00a0 ', one = t.text.split('\n').join(sep) + sep, txt = one;
    add(box, el('', null, 'i'), sp); sp.appendChild(document.createTextNode(txt)); var n = sp.lastChild;
    for (var i = 0; i < 60 && sp.offsetWidth < sw * 1.1; i++) { txt += one; n.nodeValue = txt; }
    var d = sp.offsetWidth / (sw * 0.09) + 's'; n.nodeValue = txt + txt;
    sp.style.webkitAnimationDuration = d; sp.style.animationDuration = d; return th;
  };
})(window);
