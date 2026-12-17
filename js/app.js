/* Residencial Nuevo Puno · recorrido 360 de lotes
   Visor Marzipano con 3 tomas de dron. El plano oficial (vector + base HD) va pegado al suelo de cada toma.
   Datos en vivo desde Apps Script (estados, precios, fotos); el equipo entra con usuario y contraseña. */
(function () {
  'use strict';
  var CFG = window.NP_CONFIG, PLANO = window.NP_PLANO, GAL = window.NP_GALERIAS || {};
  // otras lotizaciones (p. ej. Ventilla, js/datos-ventilla.js): sus manzanas se suman al índice, pero se dibujan en
  // un SVG propio y chico junto a su terreno (no agrandan el lienzo del plano principal)
  (window.NP_PLANOS_EXTRA || []).forEach(function (X) {
    Object.keys(X.manzanas).forEach(function (mz) { PLANO.manzanas[mz] = Object.assign({ proy: X.proyecto }, X.manzanas[mz]); });
  });
  // capa de edición (js/edicion.js, la escriben el editor y el MCP plano-360): elementos nuevos y cosas ocultas
  var ED = window.NP_EDICION || { elementos: [], ocultos: [] }, OCULTO = {};
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), QS = new URLSearchParams(location.search);
  if (LOCAL && QS.has('borrador')) {        // vista previa en vivo del editor: usa lo que se está editando, sin guardar
    try { var bz = JSON.parse(localStorage.getItem('np_borrador_edicion') || 'null'); if (bz) ED = bz; } catch (e) {}
  }
  (ED.ocultos || []).forEach(function (k) { OCULTO[k] = 1; });
  var PUNTOS = (window.NP_PUNTOS || []).filter(function (p) { return !OCULTO['poi:' + p.id]; })
    .concat((ED.elementos || []).filter(function (e) { return e.tipo === 'marcador' && e.visible !== false; })
      .map(function (e) { return { id: e.id, nombre: e.texto, icono: e.icono || 'ubicacion', x: e.x, y: e.y }; }));
  var PORTAL_ED = (ED.elementos || []).filter(function (e) { return e.tipo === 'portal'; })[0];   // portal movido/escalado en el editor
  var PORTAL = OCULTO.portal || !window.NP_PORTAL ? null : Object.assign({}, window.NP_PORTAL,
    PORTAL_ED ? { x: +PORTAL_ED.x, y: +PORTAL_ED.y, ancho: +PORTAL_ED.ancho, alto: +PORTAL_ED.alto } : {});
  // líneas largas fuera del plano (prolongación de calles): van en SVG propios y chicos, así no agrandan el
  // lienzo del plano (que bajaría su nitidez en celulares)
  function aparte(e) { return e.visible !== false && ((e.tipo === 'pista' && e.estilo === 'lineas' && e.puntos && e.puntos.length > 1) || (e.tipo === 'imagen' && e.aparte)); }   // piezas sueltas: no agrandan el lienzo del plano
  // px CSS por metro del plano. En PC 6; en celulares (pantallas densas, dpr 2–4) el plano 3D medía
  // 7145 px × dpr y superaba la textura máxima de la GPU del móvil: se cortaba, parpadeaba o no cargaba.
  // Se limita a ~7 px de pantalla reales por metro (lo mismo que se ve en «modo escritorio»).
  var K = Math.max(2.5, Math.min(6, 7.5 / (window.devicePixelRatio || 1)));
  var NS = 'http://www.w3.org/2000/svg';
  var params = new URLSearchParams(location.search);
  var AJUSTAR = params.has('ajustar');
  var API = params.get('api') || CFG.api || '';
  var ASESOR_SLUG = (params.get('asesor') || '').toLowerCase();

  var ESTADOS = { disponible: 'Disponible', separado: 'Separado', vendido: 'Vendido', cuotas: 'A cuotas', nodisponible: 'No disponible' };
  var COLORES = { disponible: '#22b46a', separado: '#f5b80f', vendido: '#E3141C', cuotas: '#2D7FF9', nodisponible: '#8f8f96' };

  // ── estado de la app ──
  var R = { estados: Object.assign({}, CFG.estados), precios: Object.assign({}, CFG.precios), iniciales: {}, promo: CFG.promo,
            fotos: {}, wa: CFG.whatsapp.numero, waMsg: CFG.whatsapp.mensaje, asesor: null };
  var EQ = { token: sessionStorage.getItem('np_token') || '', usuario: null, lotes: {}, fotos: {} };
  var local = CFG.asesores[ASESOR_SLUG];
  if (local) R.asesor = { nombre: local.nombre, numero: local.numero };
  function estadoDe(id) { return ESTADOS[R.estados[id]] ? R.estados[id] : (POR_ID[id] && POR_ID[id].pdf) || 'disponible'; }   // lotización extra: estado del PDF hasta que la hoja diga otro
  function fotosDe(cod) { return (EQ.usuario ? EQ.fotos : R.fotos)[cod] || []; }

  // ── índice de lotes ──
  var LOTES = [], POR_ID = {};
  Object.keys(PLANO.manzanas).sort().forEach(function (mz) {
    var lotes = PLANO.manzanas[mz].lotes;
    Object.keys(lotes).sort().forEach(function (n) {
      if (OCULTO['lote:' + mz + '-' + n]) return;
      var L = lotes[n], cx = 0, cy = 0;
      L.p.forEach(function (q) { cx += q[0]; cy += q[1]; });
      var o = { id: mz + '-' + n, mz: mz, n: n, p: L.p, a: L.a, l: L.l, cx: cx / L.p.length, cy: cy / L.p.length, proy: PLANO.manzanas[mz].proy || '', precio: L.precio, pdf: L.pdf === 'vendido' ? 'vendido' : '' };
      var mejor = 0; for (var i = 1; i < L.l.length; i++) if (L.l[i] > L.l[mejor]) mejor = i;
      var a = L.p[mejor], b = L.p[(mejor + 1) % L.p.length];
      o.ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;   // el número va a lo largo del lote
      o.ancho = Math.min.apply(0, L.l);
      LOTES.push(o); POR_ID[o.id] = o;
    });
  });

  // ═══════════ API (Apps Script) ═══════════
  function apiGet() {
    var u = API + (API.indexOf('?') >= 0 ? '&' : '?') + 'accion=config' + (ASESOR_SLUG ? '&asesor=' + encodeURIComponent(ASESOR_SLUG) : '');
    return fetch(u).then(function (r) { return r.json(); });
  }
  function apiPost(o) {
    return fetch(API, { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Error'); return j; });
  }
  // Caché de la hoja: los estados cambian cada tanto (una venta no es cada segundo), así que se guardan
  // en el navegador y solo se vuelve a consultar la hoja cuando pasó CACHE_MS. La página abre al instante.
  var CACHE_MS = 15 * 60 * 1000, CACHE_KEY = 'np_cfg_' + (ASESOR_SLUG || '_');
  function aplicarConfig(c) {
    R.estados = c.estados || {}; R.precios = c.precios || {}; R.iniciales = c.iniciales || {};
    R.promo = c.promo || ''; R.fotos = c.fotos || {};
    if (c.whatsapp && c.whatsapp.numero) { R.wa = String(c.whatsapp.numero).replace(/\D/g, ''); R.waMsg = c.whatsapp.mensaje || R.waMsg; }
    if (c.asesor) R.asesor = c.asesor;
    repintarTodo();
  }
  function leerCache() {
    try { var x = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return x && x.c && x.c.ok ? x : null; } catch (e) { return null; }
  }
  function cargarRemoto(forzar) {
    if (!API) return Promise.resolve();
    var x = leerCache();
    if (x && !forzar && Date.now() - x.t < CACHE_MS) return Promise.resolve();
    return apiGet().then(function (c) {
      if (!c || !c.ok) return;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), c: c })); } catch (e) {}
      aplicarConfig(c);
    }).catch(function () { if (!x) aviso('Sin conexión con la hoja · se muestran los datos guardados'); });
  }
  function registrarConsulta(codigo, origen) {
    if (!API) return;
    try {
      fetch(API, { method: 'POST', keepalive: true, mode: 'no-cors',
        body: JSON.stringify({ accion: 'consulta', codigo: codigo || '', asesor: ASESOR_SLUG, origen: origen,
          dispositivo: /Mobi/i.test(navigator.userAgent) ? 'celular' : 'computadora' }) });
    } catch (e) {}
  }

  // ── WhatsApp ──
  function numeroWA() { return R.asesor ? R.asesor.numero : R.wa; }
  function enlaceWA(texto) { return 'https://wa.me/' + numeroWA() + '?text=' + encodeURIComponent(texto); }
  function mensajeLote(L) {
    return 'Hola' + (R.asesor ? ' ' + R.asesor.nombre : '') + ', vi en el recorrido 360 el lote ' + L.n + ' de la manzana ' + L.mz +
      ' (' + L.a.toFixed(1) + ' m²) de ' + CFG.proyecto + '. ¿Está disponible? Quisiera separarlo / agendar una visita.';
  }
  var waFlot = document.getElementById('wa-flotante');
  function pintarWA() { waFlot.href = enlaceWA(R.waMsg); }
  waFlot.addEventListener('click', function () { registrarConsulta('', 'flotante'); });

  // ═══════════ VISOR ═══════════
  var viewer = new Marzipano.Viewer(document.getElementById('pano'), { stage: { progressive: true } });
  var geometria = new Marzipano.CubeGeometry([
    { tileSize: 512, size: 512, fallbackOnly: true },
    { tileSize: 512, size: 1024 }, { tileSize: 512, size: 2048 }, { tileSize: 512, size: 4096 }
  ]);
  var limitador = Marzipano.RectilinearView.limit.traditional(4096, 110 * Math.PI / 180, 120 * Math.PI / 180);
  var autorotar = Marzipano.autorotate({ yawSpeed: 0.035, targetPitch: 0.42, targetFov: 100 * Math.PI / 180 });
  var girando = true;
  var B = PLANO.base;
  // lienzo del SVG = plano + lo agregado con el editor (pistas prolongadas, imágenes…): lo que queda fuera del
  // SVG no se dibuja. Si crece, K baja para no pasar el presupuesto de memoria gráfica (celulares sobre todo).
  var VB = (function () {
    var x0 = B.x, y0 = B.y, x1 = B.x + B.w, y1 = B.y + B.h;
    function ver(x, y, m) { m = m || 0; x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); y0 = Math.min(y0, -y - m); y1 = Math.max(y1, -y + m); }
    (ED.elementos || []).forEach(function (e) {
      if (aparte(e) || e.tipo === 'brocha' || e.tipo === 'portal') return;
      if (e.puntos) e.puntos.forEach(function (q) { ver(+q[0], +q[1], (+e.ancho || +e.grosor || 1) / 2 + 1); });
      else if (e.tipo === 'imagen' && e.modo !== 'parado') ver(e.x, e.y, Math.hypot(e.ancho, e.alto) / 2);
      else if (e.tipo === 'texto') ver(e.x, e.y, (String(e.texto).length * (+e.tam || 6)) / 2);
    });
    var LIM = 1500;   // no más de 1,5 km por lado alrededor del plano
    x0 = Math.max(x0, B.x - LIM); y0 = Math.max(y0, B.y - LIM); x1 = Math.min(x1, B.x + B.w + LIM); y1 = Math.min(y1, B.y + B.h + LIM);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  })();
  (function () {
    var dpr = window.devicePixelRatio || 1, presup = (dpr > 1.5 ? 56 : 58) * B.w * B.h;   // px² que ya funcionaban
    K = Math.max(1.5, Math.min(K, Math.sqrt(presup / (VB.w * VB.h)) / dpr));
  })();

  var escenas = {};
  PLANO.escenasDron.forEach(function (e) {
    var aj = Object.assign({ rumbo: 0, escala: 1, dx: 0, dy: 0, giro: 0, espejo: false }, CFG.escenas[e.id] || {});
    var vista = new Marzipano.RectilinearView({ yaw: 0, pitch: 0.45, fov: 100 * Math.PI / 180 }, limitador);
    var esc = viewer.createScene({
      source: Marzipano.ImageUrlSource.fromString('tiles/' + e.id + '/{z}/{f}/{y}/{x}.jpg?v=5'),
      geometry: geometria, view: vista, pinFirstLevel: true
    });
    var o = { id: e.id, nombre: e.nombre, dron: e, aj: aj, escena: esc, vista: vista, extras: [] };
    o.svg = crearPlanoSVG();
    var ancla = document.createElement('div'); ancla.className = 'plano-ancla';
    var proy = crearProyeccion(); proy.forEach(function (pz) { ancla.appendChild(pz.svg); });   // debajo del plano
    ancla.appendChild(o.svg);
    var ed = crearPiezas(); ed.forEach(function (pz) { ancla.appendChild(pz.svg); });
    var ex = crearPlanosExtra(); ex.forEach(function (pz) { ancla.appendChild(pz.svg); });   // encima de su plano PDF
    o.piezas = proy.concat(ed, ex); o.raiz = ancla;
    o.hotspot = esc.hotspotContainer().createHotspot(ancla, { yaw: 0, pitch: Math.PI / 2 }, { perspective: { radius: 100 } });
    escenas[e.id] = o;
    crearExtras(o);
    ubicarPlano(o);
    vista.addEventListener('change', function () { orientarTextos(o); });
    orientarTextos(o, true);
  });

  function centro(o) { return [o.dron.x + o.aj.dx, o.dron.y + o.aj.dy]; }
  // calles y bulevar proyectados AFUERA del encuadre del plano (herramientas/plano_proyeccion.py): una imagen
  // chica por tramo, así el lienzo del plano no crece y no baja la resolución en el celular
  function crearProyeccion() {
    return ((window.NP_PROYECCION || {}).piezas || []).map(function (p) {
      var s = el('svg', { width: p.w * K, height: p.h * K, viewBox: p.x + ' ' + p.y + ' ' + p.w + ' ' + p.h });
      s.style.pointerEvents = 'none';
      el('image', { href: p.src, x: p.x, y: p.y, width: p.w, height: p.h, preserveAspectRatio: 'none' }, s);
      return { svg: s, x: p.x, y: p.y };
    });
  }
  function crearPiezas() {
    var br = (ED.elementos || []).filter(function (e) { return e.tipo === 'brocha' && e.visible !== false; });
    return (ED.elementos || []).filter(aparte).map(function (e) {
      var c = window.NP_CAJA_EDICION(e), w = c[2] - c[0], h = c[3] - c[1];
      var s = el('svg', { width: w * K, height: h * K, viewBox: c[0] + ' ' + c[1] + ' ' + w + ' ' + h });
      s.style.pointerEvents = 'none';
      window.NP_DIBUJAR_EDICION(s, { elementos: [e].concat(br) });
      return { svg: s, x: c[0], y: c[1] };
    });
  }

  function ubicarPlano(o) {
    var c = centro(o);
    o.svg.style.left = ((VB.x - c[0]) * K) + 'px';      // el SVG cubre el plano (+ lo editado); se ubica respecto al punto bajo el dron
    o.svg.style.top = ((VB.y + c[1]) * K) + 'px';
    (o.piezas || []).forEach(function (pz) { pz.svg.style.left = ((pz.x - c[0]) * K) + 'px'; pz.svg.style.top = ((pz.y + c[1]) * K) + 'px'; });
    o.hotspot.setPosition({ yaw: -o.aj.rumbo * Math.PI / 180, pitch: Math.PI / 2 });
    o.hotspot.setPerspective({
      radius: K * o.dron.altura * o.aj.escala,
      extraTransforms: 'rotateZ(' + o.aj.giro + 'deg)' + (o.aj.espejo ? ' scaleX(-1)' : '')
    });
    o.extras.forEach(function (x) { x.ubicar(); });
  }

  // los números y manzanas giran para leerse derechos hacia donde mira la cámara
  function orientarTextos(o, forzar) {
    var rumbo = (o.vista.yaw() + o.aj.rumbo * Math.PI / 180) - o.aj.giro * Math.PI / 180; // hacia dónde mira, en el plano (0 = norte)
    if (o.aj.espejo) rumbo = -rumbo;
    if (!forzar && o._rumboTxt != null && Math.abs(Math.atan2(Math.sin(rumbo - o._rumboTxt), Math.cos(rumbo - o._rumboTxt))) < 0.26) return;
    o._rumboTxt = rumbo;
    var fx = Math.sin(rumbo), fy = Math.cos(rumbo), grados = rumbo * 180 / Math.PI;
    o.svg._textos.forEach(function (T) {
      var a;
      if (T.lote) {
        var r = T.ang * Math.PI / 180;
        a = (Math.sin(r) * fx + Math.cos(r) * fy < 0) ? T.ang + 180 : T.ang;
      } else a = grados;
      T.t.setAttribute('transform', 'rotate(' + a.toFixed(1) + ' ' + T.x.toFixed(2) + ' ' + T.y.toFixed(2) + ')');
    });
  }

  // dirección (yaw/pitch) con la que se ve desde el dron un punto del plano a cierta altura sobre el suelo
  function mirarA(o, x, y, alto) {
    var c = centro(o), vx = x - c[0], vy = y - c[1];
    if (o.aj.espejo) vx = -vx;
    var g = o.aj.giro * Math.PI / 180;
    var rx = vx * Math.cos(g) + vy * Math.sin(g), ry = -vx * Math.sin(g) + vy * Math.cos(g);
    var dist = Math.hypot(rx, ry), h = o.dron.altura * o.aj.escala - (alto || 0);
    return { yaw: Math.atan2(rx, ry) - o.aj.rumbo * Math.PI / 180, pitch: Math.atan2(h, dist), d3: Math.hypot(dist, h) };
  }

  // ── SVG del plano ──
  function el(tag, at, padre) {
    var n = document.createElementNS(NS, tag);
    for (var k in at) n.setAttribute(k, at[k]);
    if (padre) padre.appendChild(n);
    return n;
  }
  function curva(P) {   // trazo suave (Catmull-Rom) que pasa por todos los puntos
    var d = 'M' + P[0][0] + ',' + P[0][1];
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0] + ',' + p2[1];
    }
    return d;
  }
  function puntos(p) { return p.map(function (q) { return q[0].toFixed(2) + ',' + (-q[1]).toFixed(2); }).join(' '); }

    function crearPlanoSVG() {
    var textos = [];
    var svg = el('svg', { width: VB.w * K, height: VB.h * K, viewBox: VB.x + ' ' + VB.y + ' ' + VB.w + ' ' + VB.h, 'text-rendering': 'geometricPrecision' });
    var g0 = el('g', { class: 'capa-plano' }, svg);
    el('image', { href: 'img/plano_base.webp?v=5', x: B.x, y: B.y, width: B.w, height: B.h, preserveAspectRatio: 'none' }, g0);
    var gl = el('g', { class: 'capa-lotes' }, g0), gt = el('g', { class: 'capa-textos' }, g0);
    LOTES.forEach(function (L) {
      if (L.proy) return;
      el('polygon', { points: puntos(L.p), class: 'lote st-' + estadoDe(L.id), 'data-id': L.id }, gl);
      var ang = -L.ang; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      var fs = Math.max(2.6, Math.min(4, L.ancho * 0.44));
      var t = el('text', { x: L.cx.toFixed(2), y: (-L.cy).toFixed(2), class: 'num', 'font-size': fs.toFixed(2),
        transform: 'rotate(' + ang.toFixed(1) + ' ' + L.cx.toFixed(2) + ' ' + (-L.cy).toFixed(2) + ')' }, gt);
      t.textContent = L.n; textos.push({ t: t, x: L.cx, y: -L.cy, ang: ang, lote: true });
    });
    Object.keys(PLANO.manzanas).forEach(function (mz) {
      if (OCULTO['mz:' + mz] || PLANO.manzanas[mz].proy) return;
      var c = PLANO.manzanas[mz].c, g = el('g', { class: 'mz', 'data-mz': mz }, gt);
      el('circle', { cx: c[0], cy: -c[1], r: 5.8 }, g);
      var t = el('text', { x: c[0], y: -c[1] + 0.2 }, g); t.textContent = mz;
      textos.push({ t: t, x: c[0], y: -c[1], ang: 0, lote: false });
    });
    g0.setAttribute('opacity', CFG.opacidadPlano);
    dibujarEdicion(svg);
    svg._textos = textos;
    return svg;
  }

  function crearPlanosExtra() {
    return (window.NP_PLANOS_EXTRA || []).map(function (X) {
      var ls = LOTES.filter(function (L) { return L.proy === X.proyecto; }), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      ls.forEach(function (L) { L.p.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, -q[1]); y1 = Math.max(y1, -q[1]); }); });
      x0 -= 2; y0 -= 2; x1 += 2; y1 += 2;
      var s = el('svg', { width: (x1 - x0) * K, height: (y1 - y0) * K, viewBox: x0 + ' ' + y0 + ' ' + (x1 - x0) + ' ' + (y1 - y0), class: 'plano-extra' });
      var g = el('g', { class: 'capa-plano' }, s), gl = el('g', { class: 'capa-lotes' }, g);
      ls.forEach(function (L) { el('polygon', { points: puntos(L.p), class: 'lote st-' + estadoDe(L.id), 'data-id': L.id }, gl); });
      g.setAttribute('opacity', CFG.opacidadPlano);
      return { svg: s, x: x0, y: y0 };
    });
  }

  // elementos agregados con el editor / MCP: líneas, áreas y textos pintados sobre el suelo
  function dibujarEdicion(svg) { if (window.NP_DIBUJAR_EDICION) window.NP_DIBUJAR_EDICION(svg, ED, { filtro: function (e) { return !aparte(e); } }); }

  // ── galería del espacio público: vuelo de dron (Drive) + fotos del render + el plano. Todo fiel al plano, sin personas ──
  var gv = null, gl = { lista: [], i: 0 };
  function verGaleria(p) {
    gl.lista = GAL[p.id] || []; if (!gl.lista.length) return; gl.i = 0;
    if (!gv) {
      gv = document.createElement('div'); gv.className = 'visor-video'; gv.hidden = true;
      gv.innerHTML = '<div class="vv-caja"><header><b></b><button type="button" data-a="cerrar" aria-label="Cerrar">✕</button></header>' +
        '<div class="vv-marco"><iframe allow="autoplay; fullscreen" allowfullscreen></iframe><img alt="">' +
        '<button type="button" class="vv-flecha vv-ant" data-a="ant" aria-label="Anterior">‹</button><button type="button" class="vv-flecha vv-sig" data-a="sig" aria-label="Siguiente">›</button></div>' +
        '<footer></footer><nav class="vv-tiras"></nav></div>';
      document.body.appendChild(gv);
      gv.addEventListener('click', function (e) {
        var a = e.target.closest('[data-a]'), t = e.target.closest('[data-i]');
        if (e.target === gv || (a && a.dataset.a === 'cerrar')) cerrarGaleria();
        else if (a && a.dataset.a === 'ant') mostrarGaleria(gl.i - 1);
        else if (a && a.dataset.a === 'sig') mostrarGaleria(gl.i + 1);
        else if (t) mostrarGaleria(+t.dataset.i);
      });
      document.addEventListener('keydown', function (e) {
        if (gv.hidden) return;
        if (e.key === 'Escape') cerrarGaleria(); else if (e.key === 'ArrowLeft') mostrarGaleria(gl.i - 1); else if (e.key === 'ArrowRight') mostrarGaleria(gl.i + 1);
      });
    }
    gv.querySelector('header b').textContent = p.nombre;
    gv.querySelector('.vv-tiras').innerHTML = gl.lista.map(function (x, k) {
      return '<button type="button" data-i="' + k + '" title="' + x.txt + '"><img src="' + x.mini + '" alt="" loading="lazy">' + (x.video ? '<em>▶</em>' : '') + '</button>';
    }).join('');
    gv.querySelector('.vv-tiras').hidden = gl.lista.length < 2;
    gv.querySelectorAll('.vv-flecha').forEach(function (b) { b.hidden = gl.lista.length < 2; });
    mostrarGaleria(0); gv.hidden = false;
  }
  function mostrarGaleria(k) {
    var n = gl.lista.length; gl.i = (k + n) % n; var x = gl.lista[gl.i], fr = gv.querySelector('iframe'), im = gv.querySelector('.vv-marco > img');
    if (x.video) { im.hidden = true; fr.hidden = false; fr.src = 'https://drive.google.com/file/d/' + x.video + '/preview'; }
    else { fr.hidden = true; fr.src = 'about:blank'; im.hidden = false; im.src = x.img; im.alt = x.txt; }
    gv.querySelector('footer').textContent = x.txt + (n > 1 ? '  ·  ' + (gl.i + 1) + ' / ' + n : '');
    gv.querySelectorAll('.vv-tiras button').forEach(function (b, j) { b.classList.toggle('activo', j === gl.i); });
  }
  function cerrarGaleria() { gv.hidden = true; gv.querySelector('iframe').src = 'about:blank'; }

  // ── íconos de puntos de interés y portal sobre la foto ──
  function crearExtras(o) {
    PUNTOS.forEach(function (p) {
      var d = document.createElement('button');
      d.className = 'poi'; d.innerHTML = '<img src="img/ia/ico-' + p.icono + '.webp" alt=""><span>' + p.nombre + '</span>';
      var gal = GAL[p.id] || [], conVideo = gal.some(function (x) { return x.video; });
      if (gal.length) { d.classList.add('poi-video'); d.innerHTML += '<em class="poi-play" aria-label="Ver galería">' + (conVideo ? '▶' : '🖼') + '</em>'; }
      d.onclick = function () { pausar(); var m = mirarA(o, p.x, p.y); m.fov = 60 * Math.PI / 180; o.escena.lookTo(m, { transitionDuration: 900 });
        if (gal.length) setTimeout(function () { verGaleria(p); }, 700); };
      var w = document.createElement('div'); w.className = 'poi-ancla';
      w.innerHTML = '<i class="poi-pin"></i>'; w.insertBefore(d, w.firstChild);
      if (p.tallo) w.style.setProperty('--tallo', p.tallo + 'px');
      var h = o.escena.hotspotContainer().createHotspot(w, { yaw: 0, pitch: 0 });
      o.extras.push({ ubicar: function () { var m = mirarA(o, p.x, p.y); h.setPosition({ yaw: m.yaw, pitch: m.pitch }); } });
    });
    // lugares lejanos del horizonte (Alto Puno, mirador…): tarjeta + pin rojo sobre un palito que baja al punto exacto.
    // Si las tarjetas no entran lado a lado se abren en abanico y el palito va en diagonal.
    var ICONOS_REF = {
      ciudad: '<path d="M3 21V10l5-3v14M8 21V4l7 3v14M15 21v-9l6 2v7M2 21h20M11 9v1M11 13v1M11 17v1M18 15v1"/>',
      mirador: '<path d="M12 3v9M8.5 6.5h7M2 21c3-6 7-8.5 10-8.5S19 15 22 21Z"/>',
      barrio: '<path d="M2 21h20M4 21v-8l5-4 5 4v8M14 21v-6l3.5-3 3.5 3v6M8 21v-4h2v4"/>'
    };
    var refs = [];
    (window.NP_REFERENCIAS || []).forEach(function (R) {
      var w = document.createElement('div'); w.className = 'ref-ancla';
      w.innerHTML = '<i class="ref-palo"></i><i class="ref-punto"></i>' +
        '<button class="ref" type="button"><span class="ref-card"><i class="ref-ico"><svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONOS_REF[R.tipo] || ICONOS_REF.ciudad) + '</svg></i>' +
        '<span class="ref-txt"><b>' + R.nombre + '</b><small>Se ve desde aquí</small></span></span>' +
        '<svg class="ref-gota" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 31C12 31 2 18.5 2 11.5a10 10 0 0 1 20 0C22 18.5 12 31 12 31Z"/><circle cx="12" cy="11.5" r="4.2"/></svg></button>';
      var h = o.escena.hotspotContainer().createHotspot(w, { yaw: 0, pitch: 0 });
      function dir() {   // dirección del lugar desde esta toma (lejano: mismo rumbo; la inclinación crece con la altura del dron)
        return { yaw: (R.rumbo - o.aj.giro - o.aj.rumbo) * Math.PI / 180, pitch: R.elev * (o.dron.altura * o.aj.escala) / 78.8 };
      }
      w.querySelector('.ref').onclick = function () { pausar(); var d = dir(); d.pitch += 0.02; d.fov = 22 * Math.PI / 180; o.escena.lookTo(d, { transitionDuration: 1100 }); };
      refs.push({ w: w, dir: dir, palo: w.querySelector('.ref-palo'), btn: w.querySelector('.ref') });
      o.extras.push({ ubicar: function () { h.setPosition(dir()); acomodarRefs(); } });
    });
    function acomodarRefs() {   // reparte las tarjetas en horizontal para que no se pisen
      if (!refs.length) return;
      var TALLO = 92, GAP = 10, lista = [];
      refs.forEach(function (r) {
        var s = o.vista.coordinatesToScreen(r.dir());
        if (s) lista.push({ r: r, x: s.x, y: s.y, c: s.x, w: (r.btn.offsetWidth || 170) });
      });
      lista.sort(function (a, b) { return a.x - b.x; });
      for (var it = 0; it < 40; it++) {   // separar vecinos que se tocan, empujando a ambos por igual
        var movio = false;
        for (var i = 0; i < lista.length - 1; i++) {
          var A = lista[i], B = lista[i + 1], min = (A.w + B.w) / 2 + GAP, d = B.c - A.c;
          if (d < min) { var m = (min - d) / 2; A.c -= m; B.c += m; movio = true; }
        }
        if (!movio) break;
      }
      var minY = Math.min.apply(0, lista.map(function (L) { return L.y; }));
      lista.forEach(function (L, i) {
        var dx = L.c - L.x, alto = TALLO + (L.y - minY);   // todas las tarjetas a la misma altura en pantalla
        L.r.btn.style.left = dx.toFixed(1) + 'px'; L.r.btn.style.bottom = alto + 'px';
        var largo = Math.hypot(dx, alto), ang = Math.atan2(dx, alto) * 180 / Math.PI;
        L.r.palo.style.height = largo.toFixed(1) + 'px'; L.r.palo.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
      });
    }
    if (refs.length) o.vista.addEventListener('change', acomodarRefs);
    // vía lejana marcada sobre la foto (yaw/pitch de la escena): texto plano que sigue la línea de la vía en pantalla
    (window.NP_VIAS_VISTA || []).forEach(function (V) {
      if (V.escena !== o.id) return;
      var c = document.createElement('div'); c.className = 'via-ancla';
      c.innerHTML = '<div class="via-cartel via-lejos">' + V.lineas.map(function (t, j) { return '<span' + (j ? ' class="l2"' : '') + '>' + t + '</span>'; }).join('') + '</div>';
      var cartel = c.firstChild, h = o.escena.hotspotContainer().createHotspot(c, { yaw: V.ancla[0], pitch: V.ancla[1] });
      function girar() {
        var a = o.vista.coordinatesToScreen({ yaw: V.guia[0][0], pitch: V.guia[0][1] }), b = o.vista.coordinatesToScreen({ yaw: V.guia[1][0], pitch: V.guia[1][1] });
        if (!a || !b) return;
        var g = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, ancho = Math.hypot(b.x - a.x, b.y - a.y);
        cartel.style.fontSize = Math.max(10, Math.min(30, ancho / V.largo)).toFixed(1) + 'px';
        cartel.style.transform = 'translate(-50%, -100%) rotate(' + g.toFixed(2) + 'deg)';
      }
      o.vista.addEventListener('change', girar); o.extras.push({ ubicar: girar });
    });
    // nombre de la vía: cartel recostado sobre el terreno, anclado a la vía y girado según cómo se ve la vía en pantalla
    (window.NP_VIAS || []).forEach(function (V, iv) {
      if (!V.ancla || OCULTO['via:' + iv]) return;
      var KV = 3, c = document.createElement('div'); c.className = 'via-ancla';
      c.innerHTML = '<div class="via-cartel" style="font-size:' + (V.alto * KV) + 'px">' +
        (V.lineas || [V.nombre]).map(function (t, j) { return '<span' + (j ? ' class="l2"' : '') + '>' + t + '</span>'; }).join('') + '</div>';
      var hv = o.escena.hotspotContainer().createHotspot(c, { yaw: 0, pitch: 0 }, { perspective: { radius: 100 } });
      o.extras.push({ ubicar: function () {
        var m = mirarA(o, V.ancla[0], V.ancla[1]), g = V.guia || V.puntos;
        var a = mirarA(o, g[0][0], g[0][1]), b = mirarA(o, g[g.length - 1][0], g[g.length - 1][1]);
        var dyaw = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)), giro = Math.atan2(b.pitch - a.pitch, dyaw * Math.cos(m.pitch)) * 180 / Math.PI;
        if (dyaw < 0) giro += 180;   // que no quede de cabeza
        hv.setPosition({ yaw: m.yaw, pitch: m.pitch });
        hv.setPerspective({ radius: m.d3 * KV, extraTransforms: 'rotateZ(' + giro.toFixed(2) + 'deg) rotateX(' + (V.inclinacion || 60) + 'deg)' });
      } });
    });
    // imágenes «paradas» de la capa de edición: de pie sobre el suelo, mirando a la cámara (como el portal)
    function dePie(E, X, Y) {
      var KI = 24, wi = E.ancho * KI, hi = E.alto * KI, ci = document.createElement('div'); ci.className = 'portal-ancla';
      ci.innerHTML = '<div class="portal img-edicion" style="width:' + wi + 'px;height:' + hi + 'px;left:' + (-wi / 2) + 'px;top:' + (-hi / 2) + 'px;opacity:' + (E.opacidad == null ? 1 : E.opacidad) + '">' +
        '<img src="' + E.src + '" alt=""></div>';
      var hi2 = o.escena.hotspotContainer().createHotspot(ci, { yaw: 0, pitch: 0 }, { perspective: { radius: 100 } });
      o.extras.push({ ubicar: function () {
        var m = mirarA(o, X, Y, E.alto / 2);
        hi2.setPosition({ yaw: m.yaw, pitch: m.pitch });
        hi2.setPerspective({ radius: m.d3 * KI });
      } });
    }
    (ED.elementos || []).forEach(function (E) {
      if (E.visible === false || E.modo !== 'parado') return;
      if (E.tipo === 'imagen') dePie(E, E.x, E.y);
      else if (E.tipo === 'hilera' && window.NP_POS_HILERA) window.NP_POS_HILERA(E).slice(0, 80).forEach(function (q) { dePie(E, q[0], q[1]); });
    });
    if (PORTAL) {
      var KP = 24, w = PORTAL.ancho * KP, hgt = PORTAL.alto * KP;
      var cont = document.createElement('div'); cont.className = 'portal-ancla';
      cont.innerHTML = '<div class="portal" style="width:' + w + 'px;height:' + hgt + 'px;left:' + (-w / 2) + 'px;top:' + (-hgt / 2) + 'px">' +
        '<img src="' + PORTAL.img + '" alt="Portal de ingreso"><span class="sello">' + PORTAL.etiqueta + '</span></div>';
      var hp = o.escena.hotspotContainer().createHotspot(cont, { yaw: 0, pitch: 0 }, { perspective: { radius: 100 } });
      o.extras.push({ ubicar: function () {
        var m = mirarA(o, PORTAL.x, PORTAL.y, PORTAL.alto / 2);
        hp.setPosition({ yaw: m.yaw, pitch: m.pitch });
        hp.setPerspective({ radius: m.d3 * KP });
      } });
    }
  }

  // clic (sin arrastre) sobre lote o manzana
  var abajo = null, pano = document.getElementById('pano');
  pano.addEventListener('pointerdown', function (e) { abajo = [e.clientX, e.clientY]; }, true);
  pano.addEventListener('pointerup', function (e) {
    if (!abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 7) return;
    var t = e.target, mz = t.closest && t.closest('[data-mz]');
    if (mz) return abrirManzana(mz.getAttribute('data-mz'));
    if (t.getAttribute && t.getAttribute('data-id')) abrirLote(t.getAttribute('data-id'), false);
  }, true);

  // ── escenas ──
  var actual = null, nav = document.getElementById('escenas'), caja = null;
  Object.keys(escenas).forEach(function (id) {
    var b = document.createElement('button'), nm = escenas[id].nombre, m = nm.match(/^(Vista\s+)(.*)$/i); b.dataset.id = id;
    if (m) b.innerHTML = '<span class="v-pre">' + m[1] + '</span><span class="v-nom">' + m[2] + '</span>'; else b.textContent = nm;
    b.onclick = function () { cambiarEscena(id); }; nav.appendChild(b);
  });
  function cambiarEscena(id, mirar) {
    var o = escenas[id];
    if (actual === o) { if (mirar) o.escena.lookTo(mirar, { transitionDuration: 900 }); return; }
    actual = o;
    if (mirar) o.vista.setParameters(mirar);
    o.escena.switchTo({ transitionDuration: 700 });
    [].forEach.call(nav.children, function (b) { b.setAttribute('aria-pressed', b.dataset.id === id); });
    if (AJUSTAR && caja) cargarAjuste();
  }
  cambiarEscena(CFG.escenaInicial in escenas ? CFG.escenaInicial : Object.keys(escenas)[0]);

  var btnGiro = document.getElementById('btn-giro');
  function ponerGiro(v) {
    girando = v;
    if (v) { viewer.setIdleMovement(4000, autorotar); viewer.startMovement(autorotar); }
    else { viewer.setIdleMovement(Infinity); viewer.stopMovement(); }
    btnGiro.textContent = v ? '⏸' : '▶';
  }
  btnGiro.onclick = function () { ponerGiro(!girando); };
  ponerGiro(!AJUSTAR);
  function pausar() { if (girando) ponerGiro(false); }

  function escenaPara(L) {
    var mejor = null, dmin = Infinity;
    Object.keys(escenas).forEach(function (id) {
      var o = escenas[id], d = Math.hypot(L.cx - o.dron.x, L.cy - o.dron.y);
      if (d < dmin) { dmin = d; mejor = o; }
    });
    return mejor;
  }

  // ── pintar estados ──
  function marcar(id) {
    Object.keys(escenas).forEach(function (k) {
      var s = escenas[k].raiz;
      [].forEach.call(s.querySelectorAll('.lote.sel'), function (p) { p.classList.remove('sel'); });
      if (id) { var p = s.querySelector('[data-id="' + id + '"]'); if (p) { p.classList.add('sel'); p.parentNode.appendChild(p); } }
    });
  }
  function repintarTodo() {
    Object.keys(escenas).forEach(function (k) {
      [].forEach.call(escenas[k].raiz.querySelectorAll('.lote'), function (p) {
        var id = p.getAttribute('data-id');
        p.setAttribute('class', 'lote st-' + estadoDe(id) + (p.classList.contains('sel') ? ' sel' : ''));
      });
    });
    pintarLeyenda(); pintarWA(); pintarPromo();
    if (!panel.hidden && panelActual) panelActual();
  }

  // ═══════════ PANEL ═══════════
  var panel = document.getElementById('panel'), cuerpo = document.getElementById('panel-cuerpo'), panelActual = null;
  function abrirPanel(sub, titulo, html, rehacer) {
    document.getElementById('panel-sub').textContent = sub;
    document.getElementById('panel-titulo').textContent = titulo;
    var mismo = panelActual && rehacer && panelActual.clave === rehacer.clave, y = cuerpo.scrollTop;
    cuerpo.innerHTML = html; cuerpo.scrollTop = mismo ? y : 0;
    panel.hidden = false; panelActual = rehacer || null;
    document.body.classList.add('con-panel');
  }
  function rehacer(clave, fn) { fn.clave = clave; return fn; }
  document.getElementById('panel-cerrar').onclick = function () {
    panel.hidden = true; panelActual = null; marcar(null); document.body.classList.remove('con-panel');
  };

  function croquis(L) {
    var p = L.p, n = p.length, mejor = 0;
    for (var i = 0; i < n; i++) if (L.l[i] > L.l[mejor]) mejor = i;
    var a = p[mejor], b = p[(mejor + 1) % n];
    var ang = Math.PI / 2 - Math.atan2(b[1] - a[1], b[0] - a[0]);
    var r = p.map(function (q) { return [q[0] * Math.cos(ang) - q[1] * Math.sin(ang), -(q[0] * Math.sin(ang) + q[1] * Math.cos(ang))]; });
    var xs = r.map(function (q) { return q[0]; }), ys = r.map(function (q) { return q[1]; });
    var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
    var W = 300, H = 230, padX = 66, padY = 30, s = Math.min((W - 2 * padX) / (x1 - x0), (H - 2 * padY) / (y1 - y0));
    var ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
    var P = r.map(function (q) { return [ox + (q[0] - x0) * s, oy + (q[1] - y0) * s]; });
    var cx = P.reduce(function (m, q) { return m + q[0]; }, 0) / n, cy = P.reduce(function (m, q) { return m + q[1]; }, 0) / n;
    var svg = '<svg class="croquis" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<polygon points="' + P.map(function (q) { return q.join(','); }).join(' ') + '" fill="' + COLORES[estadoDe(L.id)] +
      '" fill-opacity=".92" stroke="#1d1d1f" stroke-width="2" stroke-linejoin="round"/>';
    var cotas = [];
    for (var j = 0; j < n; j++) {
      var u = P[j], v = P[(j + 1) % n], mx = (u[0] + v[0]) / 2, my = (u[1] + v[1]) / 2;
      // normal hacia afuera del lado; la distancia depende del tamaño del texto (no se pisa con el lote)
      var ex = v[0] - u[0], ey = v[1] - u[1], el_ = Math.hypot(ex, ey) || 1, nx = ey / el_, ny = -ex / el_;
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
      var t = L.l[j].toFixed(2) + ' m', mw = t.length * 3.3, gap = 7 + Math.abs(nx) * mw + Math.abs(ny) * 6;
      cotas.push({ x: mx + nx * gap, y: my + ny * gap, w: t.length * 6.4 + 4, h: 13, t: t });
    }
    // separar etiquetas que se tocan (lados cortos vecinos, chaflanes)
    for (var it = 0; it < 30; it++) {
      var movio = false;
      for (var i1 = 0; i1 < cotas.length; i1++) for (var i2 = i1 + 1; i2 < cotas.length; i2++) {
        var A = cotas[i1], C = cotas[i2], ox = (A.w + C.w) / 2 - Math.abs(A.x - C.x), oy = (A.h + C.h) / 2 - Math.abs(A.y - C.y);
        if (ox <= 0 || oy <= 0) continue;
        movio = true;
        if (ox < oy) { var sx = (A.x <= C.x ? -1 : 1) * (ox / 2 + .5); A.x += sx; C.x -= sx; }
        else { var sy = (A.y <= C.y ? -1 : 1) * (oy / 2 + .5); A.y += sy; C.y -= sy; }
      }
      cotas.forEach(function (c) { c.x = Math.max(c.w / 2 + 2, Math.min(W - c.w / 2 - 2, c.x)); c.y = Math.max(8, Math.min(H - 8, c.y)); });
      if (!movio) break;
    }
    cotas.forEach(function (c) { svg += '<text class="cota" x="' + c.x + '" y="' + c.y + '">' + c.t + '</text>'; });
    // área: se achica para entrar en el lote; si es angosto y alto, va en vertical
    var bx = Math.max.apply(0, P.map(function (q) { return q[0]; })) - Math.min.apply(0, P.map(function (q) { return q[0]; }));
    var by = Math.max.apply(0, P.map(function (q) { return q[1]; })) - Math.min.apply(0, P.map(function (q) { return q[1]; }));
    var ta = L.a.toFixed(1) + ' m²', ancho = ta.length * 0.68, vert = bx < ancho * 13 && by > bx * 1.3;
    var lado = vert ? by : bx, fs = Math.max(9, Math.min(15, (lado - 12) / ancho));
    svg += '<text class="area-croquis" style="font-size:' + fs.toFixed(1) + 'px" x="' + cx + '" y="' + cy + '"' +
      (vert ? ' transform="rotate(-90 ' + cx + ' ' + cy + ')"' : '') + '>' + ta + '</text>';
    svg += '<g transform="translate(' + (W - 24) + ',30) rotate(' + (-ang * 180 / Math.PI) + ')"><path d="M0,-13 L6,7 L0,3 L-6,7Z" fill="#8E0A0F"/>' +
      '<text class="norte" y="-16">N</text></g></svg>';
    return svg;
  }

  function galeria(cod, editable) {
    var f = fotosDe(cod), h = '';
    if (f.length) {
      h += '<div class="galeria">' + f.map(function (x, i) {
        return '<button class="foto" data-foto="' + cod + '|' + i + '"><img loading="lazy" src="' + x.mini + '" alt="' + (x.desc || 'Foto del lote') + '">' +
          (editable ? '<span class="borrar" data-borrar="' + x.id + '" title="Eliminar">✕</span>' : '') + '</button>';
      }).join('') + '</div>';
    } else if (!editable && cod !== 'PROYECTO') {
      h += '<figure class="referencial"><img src="img/ia/casa-referencial.webp" loading="lazy" alt="Casa de ejemplo en un lote de 9 m de frente">' +
        '<figcaption>Así podría verse tu casa · <b>imagen referencial</b></figcaption></figure>';
    }
    if (editable) h += '<label class="subir"><input type="file" accept="image/*" multiple data-subir="' + cod + '"> ＋ Agregar fotos</label>';
    return h;
  }

  function abrirLote(id, volar) {
    var L = POR_ID[id]; if (!L) return;
    pausar(); marcar(id);
    if (volar) { var o = escenaPara(L), m = mirarA(o, L.cx, L.cy); m.fov = 62 * Math.PI / 180; cambiarEscena(o.id, m); }
    var st = estadoDe(id), precio = R.precios[id] || (POR_ID[id] && POR_ID[id].precio ? 'S/ ' + POR_ID[id].precio.toLocaleString('es-PE') : ''), inicial = R.iniciales[id], libre = st === 'disponible';
    var html = '<div class="chips"><span class="chip st-' + st + '">' + ESTADOS[st] + '</span>' +
      '<span class="area-grande">' + L.a.toFixed(1) + ' <small>m²</small></span></div>' + croquis(L) +
      (libre && (inicial || R.promo) ? '<div class="pill-precio"><small>' + (inicial ? 'Inicial' : 'Promoción') + '</small><b>' +
        (inicial || R.promo) + '</b></div>' : '') +
      '<table class="tabla"><tr><td>Manzana</td><td>' + L.mz + '</td></tr><tr><td>Lote</td><td>' + L.n + '</td></tr>' +
      '<tr><td>Medidas</td><td>' + L.l.map(function (x) { return x.toFixed(2); }).join(' × ') + ' m</td></tr>' +
      '<tr><td>Precio</td><td>' + (precio || 'Consultar') + '</td></tr></table>' +
      (libre || st === 'separado' || st === 'cuotas'
        ? '<a class="btn-wa" data-wa="' + id + '" target="_blank" rel="noopener" href="' + enlaceWA(mensajeLote(L)) + '">' +
          (libre ? 'Separar este lote por WhatsApp' : 'Consultar por WhatsApp') + '</a>'
        : '<a class="btn-wa" data-wa="' + id + '" target="_blank" rel="noopener" href="' + enlaceWA('Hola, vi que el lote ' + id + ' ya no está disponible. ¿Qué lotes parecidos tienen?') + '">Ver lotes parecidos por WhatsApp</a>') +
      '<h3 class="sec">Fotos del lote</h3>' + galeria(id, !!EQ.usuario) +
      '<div class="dos"><button class="btn-sec" data-ir-mz="' + L.mz + '">Manzana ' + L.mz + '</button>' +
      '<button class="btn-sec" data-ver-360="' + id + '">Ubicar en 360</button></div>';
    if (EQ.usuario) html += editorLote(id);
    abrirPanel('Manzana ' + L.mz, 'Lote ' + L.n, html, rehacer('lote' + id, function () { abrirLote(id, false); }));
  }

  function editorLote(id) {
    var d = EQ.lotes[id] || {}, st = estadoDe(id);
    function campo(et, nombre, valor, tipo) {
      return '<label>' + et + '<input name="' + nombre + '" type="' + (tipo || 'text') + '" value="' + String(valor == null ? '' : valor).replace(/"/g, '&quot;') + '"></label>';
    }
    return '<form class="editor" data-editar="' + id + '"><h3>Equipo · editar lote ' + id + '</h3>' +
      '<label>Estado<select name="estado">' + Object.keys(ESTADOS).map(function (k) {
        return '<option value="' + k + '"' + (k === st ? ' selected' : '') + '>' + ESTADOS[k] + '</option>'; }).join('') + '</select></label>' +
      '<div class="dos">' + campo('Precio S/', 'precio', d.precio, 'number') + campo('Inicial S/', 'inicial', d.inicial, 'number') + '</div>' +
      '<div class="dos">' + campo('Cliente', 'cliente', d.cliente) + campo('Celular', 'celular', d.celular, 'tel') + '</div>' +
      '<div class="dos">' + campo('Asesor', 'asesor', d.asesor || EQ.usuario.usuario) + campo('Separado hasta', 'separadoHasta', d.separadoHasta, 'date') + '</div>' +
      '<label>Notas<textarea name="notas" rows="2">' + (d.notas || '') + '</textarea></label>' +
      '<button type="submit">Guardar cambios</button>' +
      (d.actualizado ? '<p class="nota">Última edición: ' + d.actualizado + ' · ' + (d.por || '') + '</p>' : '') + '</form>';
  }

  function abrirManzana(mz) {
    pausar(); marcar(null);
    var M = PLANO.manzanas[mz], ids = LOTES.filter(function (L) { return L.mz === mz; });
    var xs = [], ys = [];
    ids.forEach(function (L) { L.p.forEach(function (q) { xs.push(q[0]); ys.push(-q[1]); }); });
    var x0 = Math.min.apply(0, xs) - 3, y0 = Math.min.apply(0, ys) - 3, w = Math.max.apply(0, xs) + 3 - x0, h = Math.max.apply(0, ys) + 3 - y0;
    var mini = '<svg class="mini" viewBox="' + x0 + ' ' + y0 + ' ' + w + ' ' + h + '">' + ids.map(function (L) {
      return '<polygon class="lote" data-lote="' + L.id + '" points="' + puntos(L.p) + '" fill="' + COLORES[estadoDe(L.id)] + '"/>' +
        '<text class="num" x="' + L.cx + '" y="' + (-L.cy) + '">' + L.n + '</text>';
    }).join('') + '<circle cx="' + M.c[0] + '" cy="' + (-M.c[1]) + '" r="4.6" fill="#8E0A0F" stroke="#fff" stroke-width=".7"/>' +
      '<text class="num" style="font-size:4.2px;font-weight:900" x="' + M.c[0] + '" y="' + (-M.c[1]) + '">' + mz + '</text></svg>';
    var cuenta = {};
    ids.forEach(function (L) { var s = estadoDe(L.id); cuenta[s] = (cuenta[s] || 0) + 1; });
    var area = ids.reduce(function (m, L) { return m + L.a; }, 0);
    abrirPanel(CFG.proyecto, 'Manzana ' + mz, mini +
      '<div class="conteo">' + Object.keys(ESTADOS).filter(function (k) { return cuenta[k]; }).map(function (k) {
        return '<div style="border-left:4px solid ' + COLORES[k] + '"><b>' + cuenta[k] + '</b>' + ESTADOS[k] + '</div>';
      }).join('') + '</div>' +
      '<table class="tabla"><tr><td>Lotes</td><td>' + ids.length + '</td></tr><tr><td>Área de lotes</td><td>' + area.toFixed(1) + ' m²</td></tr></table>' +
      '<p class="total">Toca un lote para ver su ficha.</p>', rehacer('mz' + mz, function () { abrirManzana(mz); }));
    var o = escenaPara({ cx: M.c[0], cy: M.c[1] }), m = mirarA(o, M.c[0], M.c[1]);
    m.fov = 70 * Math.PI / 180; cambiarEscena(o.id, m);
  }

  // ── lista ──
  var filtro = { estado: 'disponible', mz: '', q: '' };
  function abrirLista() {
    pausar(); marcar(null);
    var mzs = Object.keys(PLANO.manzanas).sort(), extra = EQ.usuario ? ['vencidos'] : [];
    abrirPanel(CFG.proyecto, 'Lista de lotes',
      '<div class="filtros">' + ['todos'].concat(Object.keys(ESTADOS), extra).map(function (k) {
        return '<button data-f="' + k + '" aria-pressed="' + (filtro.estado === k) + '">' +
          (k === 'todos' ? 'Todos' : k === 'vencidos' ? '⚠ Separación vencida' : ESTADOS[k]) + '</button>';
      }).join('') + '</div>' +
      '<div class="buscar"><select id="f-mz"><option value="">Todas las manzanas</option>' +
      mzs.map(function (m) { return '<option' + (filtro.mz === m ? ' selected' : '') + '>' + m + '</option>'; }).join('') +
      '</select><input id="f-q" type="search" placeholder="' + (EQ.usuario ? 'Lote o cliente' : 'Ej. E2-05') + '" value="' + filtro.q + '"></div>' +
      '<p class="total" id="f-total"></p><ul class="filas" id="f-filas"></ul>', rehacer('lista', abrirLista));
    filtrarLista();
  }
  function vencido(id) {
    var d = EQ.lotes[id]; return d && estadoDe(id) === 'separado' && d.separadoHasta && new Date(d.separadoHasta + 'T23:59:59') < new Date();
  }
  function filtrarLista() {
    var q = filtro.q.trim().toUpperCase();
    var res = LOTES.filter(function (L) {
      var d = EQ.lotes[L.id] || {};
      var okEstado = filtro.estado === 'todos' || (filtro.estado === 'vencidos' ? vencido(L.id) : estadoDe(L.id) === filtro.estado);
      var okQ = !q || L.id.indexOf(q.replace(/\s+/g, '')) >= 0 || String(d.cliente || '').toUpperCase().indexOf(q) >= 0;
      return okEstado && (!filtro.mz || L.mz === filtro.mz) && okQ;
    });
    var tot = document.getElementById('f-total'); if (!tot) return;
    tot.textContent = res.length + ' lotes';
    document.getElementById('f-filas').innerHTML = res.map(function (L) {
      var s = estadoDe(L.id), d = EQ.lotes[L.id] || {}, nf = fotosDe(L.id).length;
      return '<li><button data-lote="' + L.id + '"><i style="background:' + COLORES[s] + '"></i><b>' + L.mz + ' · Lote ' + L.n + '</b>' +
        (nf ? '<em>📷 ' + nf + '</em>' : '') +
        '<span>' + (EQ.usuario && d.cliente ? d.cliente + ' · ' : '') + L.a.toFixed(1) + ' m² · ' + ESTADOS[s] + (vencido(L.id) ? ' ⚠' : '') + '</span></button></li>';
    }).join('');
  }

  // ── eventos del panel ──
  cuerpo.addEventListener('click', function (e) {
    var bor = e.target.closest('[data-borrar]');
    if (bor) { e.preventDefault(); e.stopPropagation(); return borrarFoto(bor.dataset.borrar); }
    var t = e.target.closest('[data-lote],[data-f],[data-ir-mz],[data-ver-360],[data-foto],[data-wa]'); if (!t) return;
    if (t.dataset.wa) return registrarConsulta(t.dataset.wa, 'ficha');
    if (t.dataset.lote) abrirLote(t.dataset.lote, true);
    else if (t.dataset.f) { filtro.estado = t.dataset.f; abrirLista(); }
    else if (t.dataset.irMz) abrirManzana(t.dataset.irMz);
    else if (t.dataset.ver360) abrirLote(t.dataset.ver360, true);
    else if (t.dataset.foto) { var p = t.dataset.foto.split('|'); verFoto(p[0], +p[1]); }
  });
  cuerpo.addEventListener('input', function (e) {
    if (e.target.id === 'f-q') { filtro.q = e.target.value; filtrarLista(); }
    if (e.target.id === 'f-mz') { filtro.mz = e.target.value; filtrarLista(); }
  });
  cuerpo.addEventListener('change', function (e) {
    if (e.target.dataset && e.target.dataset.subir) subirFotos(e.target.dataset.subir, e.target.files);
  });
  cuerpo.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-editar]'); if (!f) return;
    e.preventDefault();
    var id = f.dataset.editar, cambios = {};
    [].forEach.call(f.elements, function (i) { if (i.name) cambios[i.name] = i.value; });
    var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Guardando…';
    apiPost({ accion: 'guardar', token: EQ.token, codigo: id, cambios: cambios })
      .then(function (r) { aviso(r.cambios ? 'Guardado en la hoja ✔' : 'Sin cambios'); return refrescarEquipo(); })
      .catch(errorEquipo);
  });

  // ═══════════ FOTOS ═══════════
  var visor = document.getElementById('visor-foto'), vf = { lista: [], i: 0 };
  function verFoto(cod, i) { vf.lista = fotosDe(cod); vf.i = i; mostrarFoto(); visor.hidden = false; }
  function mostrarFoto() {
    var x = vf.lista[vf.i]; if (!x) return;
    visor.querySelector('img').src = x.url;
    visor.querySelector('figcaption').textContent = (x.desc ? x.desc + ' · ' : '') + (x.fecha || '') + '  (' + (vf.i + 1) + '/' + vf.lista.length + ')';
  }
  function moverFoto(d) { vf.i = (vf.i + d + vf.lista.length) % vf.lista.length; mostrarFoto(); }
  visor.addEventListener('click', function (e) {
    var a = e.target.dataset.v;
    if (a === 'prev') moverFoto(-1); else if (a === 'next') moverFoto(1);
    else if (a === 'cerrar' || e.target === visor) visor.hidden = true;
  });
  document.addEventListener('keydown', function (e) {
    if (visor.hidden) return;
    if (e.key === 'Escape') visor.hidden = true;
    if (e.key === 'ArrowRight') moverFoto(1);
    if (e.key === 'ArrowLeft') moverFoto(-1);
  });

  function reducir(file) {   // foto → JPEG de máx. 1600 px en base64
    return new Promise(function (ok, mal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = mal; img.src = url;
    });
  }
  function subirFotos(cod, files) {
    var lista = [].slice.call(files || []); if (!lista.length) return;
    var hechas = 0;
    aviso('Subiendo ' + lista.length + ' foto(s)…', 60000);
    lista.reduce(function (p, f) {
      return p.then(function () { return reducir(f); }).then(function (b64) {
        return apiPost({ accion: 'subirFoto', token: EQ.token, codigo: cod, mime: 'image/jpeg', base64: b64, descripcion: '' });
      }).then(function () { hechas++; aviso('Subidas ' + hechas + ' de ' + lista.length + '…', 60000); });
    }, Promise.resolve()).then(function () { aviso('Fotos guardadas ✔'); return refrescarEquipo(); }).catch(errorEquipo);
  }
  function borrarFoto(id) {
    if (!window.confirm('¿Eliminar esta foto del álbum?')) return;
    apiPost({ accion: 'borrarFoto', token: EQ.token, id: id }).then(function () { aviso('Foto eliminada'); return refrescarEquipo(); }).catch(errorEquipo);
  }

  // ═══════════ EQUIPO (login) ═══════════
  var modal = document.getElementById('login');
  function abrirLogin() {
    if (!API) return aviso('El acceso del equipo estará disponible muy pronto');
    modal.hidden = false; modal.querySelector('input').focus();
  }
  modal.addEventListener('click', function (e) { if (e.target === modal || e.target.dataset.cerrar !== undefined) modal.hidden = true; });
  modal.querySelector('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, msg = f.querySelector('.error'); msg.textContent = '';
    apiPost({ accion: 'login', usuario: f.usuario.value, clave: f.clave.value }).then(function (r) {
      EQ.token = r.token; sessionStorage.setItem('np_token', r.token);
      f.clave.value = ''; modal.hidden = true; return refrescarEquipo();
    }).then(function () { if (EQ.usuario) aviso('Bienvenido, ' + EQ.usuario.nombre); })
      .catch(function (err) { msg.textContent = err.message; });
  });
  function refrescarEquipo() {
    if (!EQ.token) return Promise.resolve();
    return apiPost({ accion: 'privado', token: EQ.token }).then(function (r) {
      EQ.usuario = r.usuario; EQ.lotes = r.lotes || {}; EQ.fotos = r.fotos || {};
      R.estados = {}; Object.keys(EQ.lotes).forEach(function (k) { if (EQ.lotes[k].estado !== 'disponible') R.estados[k] = EQ.lotes[k].estado; });
      R.fotos = EQ.fotos;
      document.body.classList.add('equipo');
      document.getElementById('quien').textContent = EQ.usuario.nombre;
      repintarTodo();
    }).catch(errorEquipo);
  }
  function errorEquipo(err) {
    aviso(err.message || 'Error');
    if (/Sesión/.test(err.message || '')) salir();
  }
  function salir() {
    if (EQ.token && API) apiPost({ accion: 'salir', token: EQ.token }).catch(function () {});
    EQ = { token: '', usuario: null, lotes: {}, fotos: {} }; sessionStorage.removeItem('np_token');
    document.body.classList.remove('equipo'); var xc = leerCache(); if (xc) aplicarConfig(xc.c); else cargarRemoto(true);
  }

  // ── leyenda, promo y beneficios ──
  var leyenda = document.getElementById('leyenda');
  function pintarLeyenda() {
    var c = {};
    LOTES.forEach(function (L) { var s = estadoDe(L.id); c[s] = (c[s] || 0) + 1; });
    leyenda.innerHTML = Object.keys(ESTADOS).filter(function (k) { return c[k]; }).map(function (k) {
      return '<button data-f="' + k + '"><i style="background:' + COLORES[k] + '"></i>' + ESTADOS[k] + ' <b>' + c[k] + '</b></button>';
    }).join('');
  }
  leyenda.onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) { filtro.estado = b.dataset.f; abrirLista(); } };

  var promo = document.getElementById('promo');
  function pintarPromo() {
    var libres = LOTES.filter(function (L) { return estadoDe(L.id) === 'disponible'; }).length;
    promo.innerHTML = (R.promo ? '<span class="pp-txt">' + R.promo.replace(/(S\/\s?[\d,.]+)/, '<b>$1</b>') + '</span><i></i>' : '') +
      '<span class="pp-cta">' + libres + ' lotes disponibles · Ver ›</span>';
  }
  promo.onclick = function () { filtro.estado = 'disponible'; abrirLista(); };

  var BEN = CFG.beneficios || [], bi = 0, ben = document.getElementById('beneficios');
  function pintarBeneficio() {
    if (!BEN.length) return;
    var x = BEN[bi % BEN.length], y = BEN[(bi + 1) % BEN.length];
    ben.innerHTML = [x, y].map(function (b) { return '<div><img src="img/ia/ico-' + b.icono + '.webp" alt=""><span>' + b.texto + '</span></div>'; }).join('<hr>');
    ben.classList.remove('entra'); void ben.offsetWidth; ben.classList.add('entra');
    bi += 2;
  }
  pintarBeneficio(); setInterval(pintarBeneficio, 5000);

  // ── menú ──
  var menu = document.getElementById('menu'), btnMenu = document.getElementById('btn-menu');
  btnMenu.onclick = function () { menu.hidden = !menu.hidden; btnMenu.setAttribute('aria-expanded', !menu.hidden); };
  var opac = document.getElementById('opacidad'); opac.value = CFG.opacidadPlano;
  opac.oninput = function () { Object.keys(escenas).forEach(function (k) { [].forEach.call(escenas[k].raiz.querySelectorAll('.capa-plano'), function (g) { g.setAttribute('opacity', opac.value); }); }); };
  menu.onclick = function (e) {
    var b = e.target.closest('[data-accion]'); if (!b) return;
    var a = b.dataset.accion; menu.hidden = true;
    if (a === 'lista') abrirLista();
    if (a === 'album') abrirAlbum();
    if (a === 'plano') document.body.classList.toggle('plano-oculto');
    if (a === 'cenital') { pausar(); actual.escena.lookTo({ yaw: actual.vista.yaw(), pitch: 1.2, fov: 110 * Math.PI / 180 }, { transitionDuration: 900 }); }
    if (a === 'pantalla') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }
    if (a === 'ayuda') bienvenida.hidden = false;
    if (a === 'login') abrirLogin();
    if (a === 'salir') salir();
  };
  function abrirAlbum() {
    pausar();
    var vacio = !fotosDe('PROYECTO').length && !EQ.usuario;
    abrirPanel(CFG.proyecto, 'Fotos del proyecto', '<p class="total">Avance de obra, visitas guiadas y entregas.</p>' +
      galeria('PROYECTO', !!EQ.usuario) + (vacio ? '<p class="total">Muy pronto subiremos las fotos del avance.</p>' : ''),
      rehacer('album', abrirAlbum));
  }

  function descargar(nombre, texto, tipo) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
    a.download = nombre; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // ── bienvenida ──
  var bienvenida = document.getElementById('bienvenida');
  if (!localStorage.getItem('np_bienvenida') && !AJUSTAR) bienvenida.hidden = false;
  bienvenida.addEventListener('click', function (e) {
    if (e.target.closest('[data-empezar]') || e.target === bienvenida) { bienvenida.hidden = true; localStorage.setItem('np_bienvenida', '1'); }
  });

  // ── modo ajuste ──
  caja = document.getElementById('ajuste');
  function cargarAjuste() {
    caja.hidden = false;
    document.getElementById('ajuste-escena').textContent = actual.nombre;
    [].forEach.call(caja.querySelectorAll('[data-k]'), function (i) {
      var v = actual.aj[i.dataset.k];
      if (i.type === 'checkbox') i.checked = !!v; else { i.value = v; i.nextElementSibling.textContent = v; }
    });
  }
  if (AJUSTAR) {
    caja.addEventListener('input', function (e) {
      var i = e.target; if (!i.dataset.k) return;
      actual.aj[i.dataset.k] = i.type === 'checkbox' ? i.checked : parseFloat(i.value);
      if (i.nextElementSibling) i.nextElementSibling.textContent = i.value;
      ubicarPlano(actual);
    });
    document.getElementById('ajuste-copiar').onclick = function () {
      var t = '  escenas: {\n' + Object.keys(escenas).map(function (k) {
        var a = escenas[k].aj;
        return '    ' + k + ': { rumbo: ' + a.rumbo + ', escala: ' + a.escala + ', dx: ' + a.dx + ', dy: ' + a.dy + ', giro: ' + a.giro + (a.espejo ? ', espejo: true' : '') + ' }';
      }).join(',\n') + '\n  },';
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { aviso('Configuración copiada'); },
        function () { descargar('escenas.txt', t, 'text/plain'); });
    };
    cargarAjuste();
  }

  var tAviso;
  function aviso(txt, ms) {
    var a = document.getElementById('aviso'); a.textContent = txt; a.classList.add('ver');
    clearTimeout(tAviso); tAviso = setTimeout(function () { a.classList.remove('ver'); }, ms || 2800);
  }

  // ── arranque ──
  pintarLeyenda(); pintarWA(); pintarPromo();
  var cache0 = leerCache(); if (cache0) aplicarConfig(cache0.c);       // pinta al instante con lo guardado
  if (EQ.token) refrescarEquipo(); else cargarRemoto();
  if (API) {
    // público: la hoja se vuelve a leer como máximo cada 15 min (se revisa el vencimiento cada minuto, sin red); equipo (con sesión): cada 5 min
    var ultEq = Date.now();
    var tic = function () {
      if (document.hidden) return;
      if (EQ.usuario) { if (Date.now() - ultEq > 5 * 60000) { ultEq = Date.now(); refrescarEquipo(); } }
      else cargarRemoto();
    };
    setInterval(tic, 60000);
    document.addEventListener('visibilitychange', tic);
  } else {
    document.body.classList.add('sin-api');
  }

  window.NP = { escenas: escenas, mirarA: mirarA, abrirLote: abrirLote, ubicarPlano: ubicarPlano, LOTES: LOTES,
    // usado por el editor local (vista previa en vivo): leer y fijar la cámara, mirar un punto del plano
    camara: function () { var v = actual.vista; return { escena: actual.id, yaw: v.yaw(), pitch: v.pitch(), fov: v.fov() }; },
    ponerCamara: function (c) { if (!c || !escenas[c.escena]) return; pausar(); cambiarEscena(c.escena); escenas[c.escena].vista.setParameters({ yaw: c.yaw, pitch: c.pitch, fov: c.fov }); },
    mirar: function (x, y) { pausar(); var m = mirarA(actual, x, y); m.fov = 60 * Math.PI / 180; actual.escena.lookTo(m, { transitionDuration: 700 }); } };
  if (LOCAL && QS.has('cam')) { try { window.NP.ponerCamara(JSON.parse(QS.get('cam'))); } catch (e) {} }
  if (LOCAL && QS.has('borrador')) { var bv = document.getElementById('bienvenida'); if (bv) bv.hidden = true; }
})();
