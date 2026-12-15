// Dibuja la capa de edición (js/edicion.js) dentro de un <svg> del plano. Lo usan el visor 360 (app.js)
// y el editor local, para que lo que se ve al editar sea exactamente lo que se publica.
// Coordenadas del SVG: x = este, y = -norte (metros).
(function () {
  var NS = 'http://www.w3.org/2000/svg', cuenta = 0;
  function el(t, at, padre) { var n = document.createElementNS(NS, t); for (var k in at) n.setAttribute(k, at[k]); if (padre) padre.appendChild(n); return n; }
  function pts(p) { return p.map(function (q) { return (+q[0]).toFixed(2) + ',' + (-q[1]).toFixed(2); }).join(' '); }

  // pista: asfalto con bordes blancos y línea central discontinua; puede desvanecerse en la punta
  function pista(e, g, defs, opc) {
    var w = +e.ancho || 12, p = e.puntos, grupo = el('g', {}, g), dv = e.desvanecer;
    if (dv === true || dv == null) dv = 'fin'; else if (dv === false) dv = 'no';
    if (dv !== 'no' && p.length >= 2) {
      var id = 'npf' + (++cuenta), a = dv === 'inicio' ? p[1] : p[p.length - 2], b = dv === 'inicio' ? p[0] : p[p.length - 1];
      var largo = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(0.9, Math.max(0.35, 60 / (largo || 1)));
      var ini = [b[0] - (b[0] - a[0]) * f, b[1] - (b[1] - a[1]) * f];
      var gr = el('linearGradient', { id: id + 'g', gradientUnits: 'userSpaceOnUse', x1: ini[0], y1: -ini[1], x2: b[0], y2: -b[1] }, defs);
      el('stop', { offset: 0, 'stop-color': '#fff' }, gr); el('stop', { offset: 1, 'stop-color': '#000' }, gr);
      // la máscara cubre solo la pista (+ su ancho): una máscara enorme agota la memoria gráfica
      var xs = p.map(function (q) { return +q[0]; }), ys = p.map(function (q) { return -q[1]; });
      var bx = Math.min.apply(0, xs) - w, by = Math.min.apply(0, ys) - w, bw = Math.max.apply(0, xs) - bx + w, bh = Math.max.apply(0, ys) - by + w;
      var m = el('mask', { id: id, maskUnits: 'userSpaceOnUse', x: bx, y: by, width: bw, height: bh }, defs);
      el('rect', { x: bx, y: by, width: bw, height: bh, fill: 'url(#' + id + 'g)' }, m);
      grupo.setAttribute('mask', 'url(#' + id + ')');
    }
    if (e.textura && e.textura.src) {         // aspecto copiado de un tramo del plano oficial, repetido a lo largo
      var T = e.textura, pid = 'npt' + (++cuenta), lt = T.largo * w / T.ancho;
      var pat = el('pattern', { id: pid, patternUnits: 'userSpaceOnUse', x: 0, y: -w / 2, width: lt, height: w }, defs);
      el('image', { href: (opc.prefijo || '') + T.src, x: 0, y: 0, width: lt, height: w, preserveAspectRatio: 'none' }, pat);
      for (var i = 0; i + 1 < p.length; i++) {
        var u = p[i], v = p[i + 1], L = Math.hypot(v[0] - u[0], v[1] - u[1]), ang = Math.atan2(-(v[1] - u[1]), v[0] - u[0]) * 180 / Math.PI;
        var e0 = i > 0 ? w / 2 : 0, e1 = i + 2 < p.length ? w / 2 : 0;     // solapa en los quiebres para no dejar huecos
        var gs = el('g', { transform: 'translate(' + (+u[0]).toFixed(2) + ' ' + (-u[1]).toFixed(2) + ') rotate(' + ang.toFixed(3) + ')' }, grupo);
        el('rect', { x: -e0, y: -w / 2, width: L + e0 + e1, height: w, fill: 'url(#' + pid + ')' }, gs);
      }
      return grupo;
    }
    var base = { points: pts(p), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'butt' };
    if (e.bordes !== false) el('polyline', Object.assign({}, base, { stroke: '#f2f2f2', 'stroke-width': w }), grupo);
    el('polyline', Object.assign({}, base, { stroke: e.color || '#4a4a4f', 'stroke-width': e.bordes !== false ? w - 0.7 : w }), grupo);
    if (e.central !== false) el('polyline', Object.assign({}, base, { stroke: '#ffffff', 'stroke-width': Math.max(0.15, w * 0.025), 'stroke-dasharray': '3 3', opacity: 0.9 }), grupo);
    return grupo;
  }

  // posiciones a lo largo de un trazo cada «espaciado» metros (hileras de árboles, postes…)
  function posHilera(e) {
    var p = e.puntos || [], esp = Math.max(1, +e.espaciado || 10), out = [], falta = 0;
    for (var i = 0; i + 1 < p.length && out.length < 300; i++) {
      var a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = falta;
      while (d <= L + 1e-6 && out.length < 300) { var t = L ? d / L : 0; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); d += esp; }
      falta = d - L;
    }
    return out;
  }
  window.NP_POS_HILERA = posHilera;
  function imagenEn(e, x, y, g, opc) {
    var W = +e.ancho, H = +e.alto, n = el('g', { transform: 'rotate(' + (-(+e.rot || 0)) + ' ' + x + ' ' + (-y) + ')' }, g);
    el('image', { href: (opc.prefijo || '') + e.src, x: x - W / 2, y: -y - H / 2, width: W, height: H, preserveAspectRatio: 'none', opacity: e.opacidad == null ? 1 : e.opacidad }, n);
    if (e.modo === 'parado') el('rect', { x: x - W / 2, y: -y - H / 2, width: W, height: H, fill: 'none', stroke: '#FFD21F', 'stroke-width': 0.5, 'stroke-dasharray': '2 1.5' }, n);
    return n;
  }

  window.NP_DIBUJAR_EDICION = function (svg, ED, opc) {
    opc = opc || {};
    var g = el('g', { class: 'capa-edicion' }, svg), defs = el('defs', {}, g);
    // primero las pistas (van debajo), luego áreas e imágenes de suelo, líneas y textos encima
    var orden = { pista: 0, area: 1, imagen: 2, hilera: 2, linea: 3, texto: 4, marcador: 5 };
    (ED.elementos || []).filter(function (e) { return e.visible !== false || opc.editor; }).slice().sort(function (a, b) { return orden[a.tipo] - orden[b.tipo]; }).forEach(function (e) {
      var c = e.color || '#E3141C', n = null;
      if (e.tipo === 'pista') n = pista(e, g, defs, opc);
      else if (e.tipo === 'linea') {
        var w = +e.grosor || 1.2, at = { points: pts(e.puntos), fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        if (e.discontinua) at['stroke-dasharray'] = (w * 3) + ' ' + (w * 2.2);
        n = el('polyline', at, g);
      } else if (e.tipo === 'area') {
        n = el('polygon', { points: pts(e.puntos), fill: c, 'fill-opacity': e.opacidad == null ? 0.45 : e.opacidad, stroke: e.borde || c, 'stroke-width': 0.5, 'stroke-linejoin': 'round' }, g);
      } else if (e.tipo === 'texto') {
        var tam = +e.tam || 6;
        n = el('text', { x: e.x, y: -e.y, 'font-size': tam, fill: c, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-weight': 800, 'font-family': 'Montserrat, Arial, sans-serif', stroke: 'rgba(0,0,0,.55)', 'stroke-width': tam * 0.07, 'paint-order': 'stroke',
          transform: 'rotate(' + (-(+e.rot || 0)) + ' ' + e.x + ' ' + (-e.y) + ')' }, g);
        n.textContent = e.texto;
      } else if (e.tipo === 'imagen' && (e.modo !== 'parado' || opc.editor)) {
        n = imagenEn(e, e.x, e.y, g, opc);
      } else if (e.tipo === 'hilera' && (e.modo !== 'parado' || opc.editor)) {
        n = el('g', {}, g);
        if (opc.editor) el('polyline', { points: pts(e.puntos), fill: 'none', stroke: '#FFD21F', 'stroke-width': 0.4, 'stroke-dasharray': '2 2' }, n);
        posHilera(e).forEach(function (q) { imagenEn(e, q[0], q[1], n, opc); });
      }
      if (n && opc.editor && e.visible === false) n.setAttribute('opacity', 0.25);
      if (n && opc.editor) n.setAttribute('data-id', e.id);
      if (n && opc.editor) n.setAttribute('class', 'ed' + (opc.sel === e ? ' sel' : ''));
    });
    return g;
  };
})();
