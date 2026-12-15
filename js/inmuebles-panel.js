/* Panel del equipo · pestaña «Inmuebles»: mapa (Leaflet) con los terrenos, casas, departamentos, cuartos y tiendas
   de la hoja INMUEBLES. Color = tipo · relleno = venta · borde = alquiler · punteado = anticresis.
   Desde la PC se puede: crear (pin + forma en el mapa), editar todo en el cajón lateral, cambiar estado / publicar /
   agente al toque, subir fotos, elegir portada, ocultar o borrar fotos, y dibujar o corregir la forma del terreno. */
(function () {
  'use strict';
  var HOJA = 'INMUEBLES', COL_V = 'Vértices (lat,lng; …)';
  var COLOR = { 'Terreno': '#FF6A00', 'Casa': '#1E5BD8', 'Departamento': '#7B2FBE', 'Cuarto': '#12A5A5', 'Tienda / local': '#E3141C',
                'Oficina': '#555A64', 'Almacén / galpón': '#555A64', 'Otro': '#8A8F99' };
  var CLAVE = { 'Terreno': 'terreno', 'Casa': 'casa', 'Departamento': 'depto', 'Cuarto': 'cuarto', 'Tienda / local': 'tienda',
                'Oficina': 'oficina', 'Almacén / galpón': 'almacen', 'Otro': 'otro' };
  // a qué tipos (claves) / operaciones aplica cada columna — igual que la app (lib/modelos/inmueble.dart)
  var CONS = 'casa depto cuarto tienda oficina almacen otro', RENTA = 'Alquiler Anticresis', VA = 'Venta Anticresis';
  var APLICA = {
    'Tipo (otro)': ['otro'], 'Área construida m²': [CONS], 'Topografía': ['terreno casa otro'], 'Forma del terreno': ['terreno casa'],
    'Lado derecho m': ['terreno casa otro almacen'], 'Lado izquierdo m': ['terreno casa otro almacen'], 'Fondo m': ['terreno casa otro almacen tienda'],
    'Pisos': ['casa tienda almacen otro'], 'Piso (nivel)': ['depto cuarto oficina tienda'], 'Dormitorios': ['casa depto'],
    'Baños': ['casa depto oficina tienda cuarto'], 'Cochera': ['casa depto'], 'Antigüedad años': [CONS], 'Material': ['casa cuarto tienda almacen otro'],
    'Conservación': [CONS], 'Amoblado': [CONS, RENTA], 'Ascensor': ['depto oficina'], 'Mantenimiento S/': ['depto oficina'],
    'Estacionamiento': ['depto oficina'], 'Depósito': ['depto'], 'Áreas comunes': ['depto'], 'Frente comercial m': ['tienda'],
    'Uso permitido': ['tienda almacen'], 'Licencia de funcionamiento': ['tienda almacen'], 'ITSE Defensa Civil': ['tienda almacen'],
    'Luz trifásica': ['tienda almacen'], 'Baño propio': ['tienda cuarto oficina'],
    'Garantía meses': ['', 'Alquiler'], 'Adelanto meses': ['', 'Alquiler'], 'Plazo meses': ['', RENTA], 'Servicios incluidos': ['', RENTA],
    'Mascotas': ['', 'Alquiler'], 'Disponible desde': ['', RENTA],
    'Libre de cargas': ['', VA], 'Predial al día': ['', VA], 'Habilitación urbana': ['terreno casa tienda almacen', 'Venta'],
    'Posesión / COFOPRI': ['terreno casa', 'Venta'], 'Declaratoria de fábrica': ['casa depto tienda oficina almacen', 'Venta'],
    'Licencia / conformidad de obra': ['casa depto tienda oficina almacen', 'Venta'], 'Independizado': ['depto oficina tienda', VA],
    'Reglamento interno': ['depto oficina'], 'Contrato con allanamiento': ['', 'Alquiler'], 'Linderos claros': ['terreno casa']
  };
  var LEGALES = ['Título SUNARP', 'Libre de cargas', 'Predial al día', 'Habilitación urbana', 'Posesión / COFOPRI', 'Declaratoria de fábrica',
                 'Licencia / conformidad de obra', 'Independizado', 'Reglamento interno', 'Contrato con allanamiento', 'Linderos claros'];
  var NUM = /( m|m²|S\/|meses|años|%)$|^(Precio|Precio sugerido|Pisos|Dormitorios|Baños|Latitud|Longitud)$/;
  var AREA = ['Descripción', 'Notas', 'Notas legales', 'Referencia', 'Cerca de', 'Servicios incluidos', 'Líneas de transporte'];
  var PRIVADOS = ['Propietario', 'Cel. propietario', 'DNI propietario', 'Exclusividad', 'Autorización firmada', 'Notas', 'Comisión %', 'N° partida', 'Notas legales'];
  // grupos del cajón de edición (y de la ficha)
  var EDITAR = [
    ['Lo principal', ['Tipo', 'Tipo (otro)', 'Operación', 'Estado', 'Publicar', 'Título', 'Descripción']],
    ['Precio', ['Precio', 'Moneda', 'Negociable', 'Precio sugerido', 'Comisión %']],
    ['Ubicación', ['Dirección', 'Distrito', 'Provincia', 'Referencia', 'Latitud', 'Longitud']],
    ['Medidas', ['Frente m', 'Fondo m', 'Lado derecho m', 'Lado izquierdo m', 'Área m²', 'Área construida m²', 'Topografía', 'Forma del terreno']],
    ['Características', ['Pisos', 'Piso (nivel)', 'Dormitorios', 'Baños', 'Cochera', 'Antigüedad años', 'Material', 'Conservación', 'Amoblado',
      'Ascensor', 'Mantenimiento S/', 'Estacionamiento', 'Depósito', 'Áreas comunes', 'Frente comercial m', 'Uso permitido',
      'Licencia de funcionamiento', 'ITSE Defensa Civil', 'Luz trifásica', 'Baño propio']],
    ['Condiciones', ['Garantía meses', 'Adelanto meses', 'Plazo meses', 'Servicios incluidos', 'Mascotas', 'Disponible desde']],
    ['Entorno y servicios', ['Vía', 'Vereda', 'Alumbrado', 'Agua', 'Luz', 'Desagüe', 'Internet', 'Cerca de', 'Líneas de transporte']],
    ['Legal', ['Semáforo legal', 'Título SUNARP', 'Libre de cargas', 'Predial al día', 'Habilitación urbana', 'Posesión / COFOPRI', 'Declaratoria de fábrica',
      'Licencia / conformidad de obra', 'Independizado', 'Reglamento interno', 'Contrato con allanamiento', 'Linderos claros', 'N° partida', 'Notas legales']],
    ['Propietario (privado)', ['Propietario', 'Cel. propietario', 'DNI propietario', 'Exclusividad', 'Autorización firmada', 'Notas']],
    ['Registro', ['Asesor']]
  ];
  var LISTAS_BASE = { 'Tipo': Object.keys(COLOR), 'Operación': ['Venta', 'Alquiler', 'Anticresis'],
    'Estado': ['Disponible', 'Separado', 'Vendido', 'Alquilado', 'No disponible'], 'Publicar': ['Sí', 'No'], 'Moneda': ['S/', 'US$'],
    'Semáforo legal': ['🟢 En regla', '🟡 Por revisar', '🔴 Con problemas', '⚪ Sin revisar'] };

  var $ = function (id) { return document.getElementById(id); };
  var D = null, mapa = null, capa = null, marcas = {}, sel = '', cargando = false, esperan = [], DB = null;

  function eq() { return window.NP_EQ; }
  function esc(v) { return eq().esc(v); }
  function rol() { var s = eq().ses(); return s ? s.rol : ''; }
  function num(v) { var n = Number(String(v === undefined || v === null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) && String(v) !== '' ? n : null; }
  function precio(o) {
    var p = num(o['Precio']); if (p === null) return '';
    return (o['Moneda'] || 'S/') + ' ' + p.toLocaleString('es-PE', { maximumFractionDigits: 0 }) + (o['Operación'] === 'Alquiler' ? ' / mes' : '');
  }
  function vertices(t) {
    return String(t || '').split(';').map(function (p) {
      var xy = p.split(',').map(function (x) { return Number(String(x).trim()); });
      return xy.length === 2 && isFinite(xy[0]) && isFinite(xy[1]) && String(p).trim() ? xy : null;
    }).filter(Boolean);
  }
  function fotosDe(cod) { return (D && D.fotos && D.fotos[cod]) || []; }
  function portada(cod) { return fotosDe(cod).filter(function (f) { return f.tipo !== 'Video' && f.desc !== 'Croquis' && f.pub !== false; })[0]; }
  function listas() {
    var h = ((D && D.hojas) || []).filter(function (x) { return x.nombre === HOJA; })[0], out = Object.assign({}, LISTAS_BASE);
    if (h) h.campos.forEach(function (c) { if (c.opciones && c.opciones.length) out[c.nombre] = c.opciones; });
    return out;
  }
  function aplica(col, tipo, op) {
    var a = APLICA[col]; if (!a) return true;
    var t = CLAVE[tipo] || 'otro';
    return (!a[0] || (' ' + a[0] + ' ').indexOf(' ' + t + ' ') >= 0) && (!a[1] || (' ' + a[1] + ' ').indexOf(' ' + op + ' ') >= 0);
  }
  function pedir(accion, datos) { return eq().api(accion, datos).then(function (r) { if (!r.ok) throw new Error(r.error || 'No se pudo guardar'); return r; }); }

  // ───────────── datos ─────────────
  var GEN = 0;   // sube al cerrar sesión: lo que llegue de antes se descarta
  function cargar(cb) {
    if (cb) esperan.push(cb);
    if (cargando) return; cargando = true;
    if (!D) $('inmLista').innerHTML = '<p class="inm-vacio">Cargando inmuebles…</p>';
    var g = GEN;
    eq().api('privado', { proyecto: HOJA }).then(function (r) {
      if (g !== GEN) return;
      if (!r.ok) throw new Error(/No existe la hoja/.test(r.error || '') ? 'Todavía no hay inmuebles: crea el primero con «+ Nuevo inmueble».' : r.error);
      D = r; ZONAS = {}; pintarFiltros(); pintar();
      if (sel && D.lotes[sel]) ficha(sel, true);
    }).catch(function (e) { if (g !== GEN) return; $('inmLista').innerHTML = '<p class="inm-vacio">' + esc(e.message) + '</p>'; if (!D) D = { lotes: {}, fotos: {}, hojas: [] }; })
      .then(function () { if (g !== GEN) return; cargando = false; var l = esperan; esperan = []; l.forEach(function (f) { try { f(); } catch (x) {} }); });
  }
  function actualizarLocal(o) {
    if (!o || !o.codigo) return;
    D.lotes[o.codigo] = o; delete ZONAS[o.codigo];   // el servidor manda la fila completa: si cambió de agente, los datos privados ya no vienen
  }

  // ───────────── mapa ─────────────
  // Satélite HD de Mapbox (imágenes Maxar), solo al acercarse más allá de 15: Esri basta para ver la ciudad completa.
  // Token PÚBLICO (pk.…) restringido en Mapbox a 360.casaperuconstructora.com y localhost.
  // Para probar sin publicarlo: ?mbtoken=pk.… en la URL (se recuerda en este navegador).
  var MAPBOX_TOKEN = '';
  function tokenMapbox() {
    var q = new URLSearchParams(location.search).get('mbtoken');
    if (q && /^pk\./.test(q)) localStorage.setItem('inm_mbtoken', q);
    return (q && /^pk\./.test(q) ? q : '') || localStorage.getItem('inm_mbtoken') || MAPBOX_TOKEN;
  }
  /** Capa satelital HD de Mapbox; null si no hay token. */
  function capaHD() {
    var t = tokenMapbox(); if (!t) return null;
    return L.tileLayer('https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}@2x.jpg90?access_token=' + encodeURIComponent(t),
      { minZoom: 16, maxZoom: 22, maxNativeZoom: 20, tileSize: 256,
        attribution: '© <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">Mapbox</a> © Maxar',
        errorTileUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' });
  }

  // ── Mapa vectorial (OpenFreeMap = datos de OpenStreetMap dibujados como vectores): nítido a cualquier zoom, gratis, sin clave ──
  var ESTILO_OFM = 'https://tiles.openfreemap.org/styles/liberty';
  var TXT_ES = ['coalesce', ['get', 'name:es'], ['get', 'name'], ['get', 'name_en']];
  /** Capa vectorial: 'completo' = mapa normal · 'etiquetas' = solo calles y nombres, encima del satélite. null si no cargó MapLibre. */
  function capaVector(modo) {
    if (!L.maplibreGL || !window.maplibregl) return null;
    var c = L.maplibreGL({ style: ESTILO_OFM, pane: modo === 'etiquetas' ? 'etiquetas' : 'tilePane', interactive: false,
                           attribution: '© <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © OpenStreetMap' });
    c.on('add', function () {
      var m = c.getMaplibreMap(); if (!m || m._ajustado) return; m._ajustado = true;
      m.on('error', function (e) { console.warn('Mapa nítido: ' + ((e && e.error && e.error.message) || 'sin conexión')); });   // sin esto MapLibre lo escribe como error
      var ajustar = function () {
        m.getStyle().layers.forEach(function (ly) {
          var lay = ly.layout || {};
          if (ly.type === 'symbol' && lay['text-field']) m.setLayoutProperty(ly.id, 'text-field', TXT_ES);   // nombres en español
          if (modo !== 'etiquetas') return;
          // sobre el satélite: solo nombres de calles y lugares, y el trazo de las vías muy suave
          var via = ly.type === 'line' && /^(highway|road|bridge|tunnel)/.test(ly.id) && !/casing|outline/.test(ly.id);
          var nombre = ly.type === 'symbol' && /highway-name|label_|poi_r1$|water_name/.test(ly.id);
          if (!via && !nombre) m.setLayoutProperty(ly.id, 'visibility', 'none');
          else if (via) m.setPaintProperty(ly.id, 'line-opacity', 0.35);
          else { m.setPaintProperty(ly.id, 'text-halo-color', 'rgba(0,0,0,0.75)'); m.setPaintProperty(ly.id, 'text-color', '#ffffff'); }
        });
      };
      if (m.isStyleLoaded()) ajustar(); else m.once('load', ajustar);
    });
    return c;
  }

  // ───────────── marcadores tipo «pin» (gota a dos tonos con centro blanco) ─────────────
  function oscuro(hex, f) {
    var n = parseInt(String(hex).replace('#', ''), 16), k = f || 0.78;
    return 'rgb(' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { return Math.round(v * k); }).join(',') + ')';
  }
  var GOTA = 'M20 1.5C9.8 1.5 1.5 9.7 1.5 19.8c0 13.2 15.6 27.6 17.4 29.3a1.6 1.6 0 0 0 2.2 0C22.9 47.4 38.5 33 38.5 19.8 38.5 9.7 30.2 1.5 20 1.5z';
  /** Ícono pin. modo: 'lleno' (venta), 'borde' (alquiler) o 'punteado' (anticresis). */
  function pin(color, modo, grande, extra) {
    var w = grande ? 40 : 30, h = Math.round(w * 1.3), id = 'p' + (pin.n = (pin.n || 0) + 1);
    var cuerpo = modo === 'borde' || modo === 'punteado'
      ? '<path d="' + GOTA + '" fill="#fff" stroke="' + color + '" stroke-width="3.2"' + (modo === 'punteado' ? ' stroke-dasharray="5 3.5"' : '') + '/>' +
        '<circle cx="20" cy="19.5" r="7" fill="' + color + '"/><circle cx="20" cy="19.5" r="3.6" fill="#fff"/>'
      : '<clipPath id="' + id + '"><rect x="20" y="0" width="20" height="52"/></clipPath>' +
        '<path d="' + GOTA + '" fill="' + color + '"/><path d="' + GOTA + '" fill="' + oscuro(color) + '" clip-path="url(#' + id + ')"/>' +
        '<circle cx="20" cy="19.5" r="7.6" fill="#fff"/>';
    return L.divIcon({ className: 'pin' + (grande ? ' pin-sel' : '') + (extra ? ' ' + extra : ''), iconSize: [w, h], iconAnchor: [w / 2, h - 1],
      tooltipAnchor: [0, -h + 4], popupAnchor: [0, -h + 4],
      html: '<svg viewBox="0 0 40 52" width="' + w + '" height="' + h + '">' + cuerpo + '</svg>' });
  }

  /** Marcador del PDU: rombo dorado con estrella (forma y color que no usa ningún inmueble). */
  var ESTRELLA = 'M20 9.2l3.1 6.4 7 .9-5.1 4.9 1.3 6.9L20 25l-6.3 3.3 1.3-6.9-5.1-4.9 7-.9z';
  function pinPDU(grande) {
    var w = grande ? 36 : 26;
    return L.divIcon({ className: 'pin pin-pdu' + (grande ? ' pin-pdu-t' : ''), iconSize: [w, w], iconAnchor: [w / 2, w / 2], tooltipAnchor: [0, -w / 2], popupAnchor: [0, -w / 2],
      html: '<svg viewBox="0 0 40 40" width="' + w + '" height="' + w + '"><path d="M20 1.5 38.5 20 20 38.5 1.5 20z" fill="#1B2A41" stroke="#F2C230" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="' + ESTRELLA + '" transform="translate(0 1.3)" fill="' + (grande ? '#FF4D4D' : '#F2C230') + '"/></svg>' });
  }

  // ───────────── capas del PDU Puno 2025-2035 (referenciales) ─────────────
  // Teselas propias en tiles/pdu (herramientas/capas_pdu.py). capas.json trae leyendas, qué teselas existen y los proyectos.
  var PDU = null, pduCapas = {}, pduCanvas = {}, pduProy = null, ZONAS = {}, pduFiltro = '';
  var GRUPOS = ['Normas', 'Crecimiento', 'Mercado', 'Servicios'];
  var PDU_VER = 3;   // subir al regenerar tiles/pdu: el service worker guarda /tiles/ para siempre (caché primero)
  function cargarPDU() {
    if (PDU) return Promise.resolve(PDU);
    if (cargarPDU.p) return cargarPDU.p;
    cargarPDU.p = fetch('tiles/pdu/capas.json?v=' + PDU_VER).then(function (r) { if (!r.ok) throw new Error('sin capas'); return r.json(); })
      .then(function (j) {
        j.capas.forEach(function (c) {
          c.hay = {}; Object.keys(c.teselas || {}).forEach(function (z) { c.teselas[z].forEach(function (t) { c.hay[z + '/' + t] = 1; }); });
          c.porColor = {}; c.clases.forEach(function (q) { c.porColor[q.rgb.join(',')] = q; });
        });
        j.proyectos = j.proyectos || [];
        // capas vectorizadas (vías): líneas reales en GeoJSON en vez de teselas
        return Promise.all(j.capas.filter(function (c) { return c.vector; }).map(function (c) {
          return fetch('tiles/pdu/' + c.vector + '?v=' + PDU_VER).then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (g) { c.geo = g; if (g.clases) c.clases = g.clases; }).catch(function () { c.vector = null; });
        })).then(function () { PDU = j; return j; });
      });
    cargarPDU.p.catch(function () { cargarPDU.p = null; });
    return cargarPDU.p;
  }
  var VACIA = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function anchoVia(k) { var z = mapa ? mapa.getZoom() : 14, base = k < 2 ? 1 : 0.8; return (z <= 13 ? 2.5 : z <= 15 ? 3.5 : z <= 17 ? 5 : 7) * base; }
  function capaVias(c) {
    var rend = L.canvas({ pane: 'pduLineas', tolerance: 6 });
    var estilo = function (casco) {
      return function (f) {
        var k = f.properties.k, q = c.clases[k] || {}, w = anchoVia(k);
        return casco ? { color: '#fff', weight: w + 3, opacity: 0.85, lineCap: 'round', lineJoin: 'round' }
                     : { color: 'rgb(' + (q.rgb || [90, 90, 90]).join(',') + ')', weight: w, opacity: 1, lineCap: 'round', lineJoin: 'round' };
      };
    };
    var casco = L.geoJSON(c.geo, { renderer: rend, style: estilo(true), interactive: false });
    var linea = L.geoJSON(c.geo, { renderer: rend, style: estilo(false), bubblingMouseEvents: false,
      onEachFeature: function (f, ly) {
        var q = c.clases[f.properties.k] || {};
        ly.bindTooltip('<b>' + esc(q.codigo || '') + '</b> ' + esc(corto(q.nombre, 80)), { sticky: true });
        ly.bindPopup('<b>' + esc(q.codigo || 'Vía del PDU') + '</b><br>' + esc(q.nombre || '') + '<br><small class="gris">PDU Puno 2025-2035 · plano PE-08 (referencial)</small>', { maxWidth: 300 });
      } });
    var g = L.layerGroup([casco, linea]);
    var zoom = function () { casco.setStyle(estilo(true)); linea.setStyle(estilo(false)); };
    g.on('add', function () { mapa.on('zoomend', zoom); zoom(); }).on('remove', function () { mapa.off('zoomend', zoom); });
    return g;
  }
  function capaPDU(c) {
    if (c.geo) return capaVias(c);
    var T = L.TileLayer.extend({
      getTileUrl: function (co) {
        var z = co.z, x = co.x, y = co.y;
        return c.hay[z + '/' + x + '/' + y] ? 'tiles/pdu/' + c.id + '/' + z + '/' + x + '/' + y + '.png' : VACIA;
      }
    });
    return new T('', { minZoom: 0, maxZoom: 22, minNativeZoom: PDU.zooms[0], maxNativeZoom: PDU.zooms[1], opacity: c.lineas ? 0.95 : pduOp(),
      bounds: L.latLngBounds(PDU.caja), pane: c.lineas ? 'pduLineas' : 'pdu', attribution: 'PDU Puno 2025-2035 · Municipalidad Provincial de Puno' });
  }
  function corto(t, n) { t = String(t || ''); n = n || 90; return t.length > n ? t.slice(0, n - 2) + '…' : t; }
  function capaProyectos() {
    var g = L.layerGroup();
    PDU.proyectos.forEach(function (p) {
      var t = p.codigo === 'PE-08';
      L.marker([p.lat, p.lng], { pane: 'pduPuntos', icon: pinPDU(t), zIndexOffset: t ? 500 : 0 })
        .bindTooltip('<b>' + esc(p.codigo) + '</b> ' + esc(corto(p.nombre, 70)))
        .bindPopup('<b>' + (t ? 'Proyecto vial del PDU' : 'Proyecto priorizado ' + esc(p.codigo)) + '</b><br>' + esc(p.nombre), { maxWidth: 300 })
        .addTo(g);
    });
    return g;
  }
  function pduOp() { var v = Number(localStorage.getItem('inm_pdu_op')); return v >= 0.2 && v <= 0.9 ? v : 0.6; }
  function activas() { return PDU ? PDU.capas.filter(function (c) { return pduCapas[c.id] && mapa.hasLayer(pduCapas[c.id]); }) : []; }
  function guardarPDU() {
    var ids = activas().map(function (c) { return c.id; });
    if (pduProy && mapa.hasLayer(pduProy)) ids.push('proyectos');
    localStorage.setItem('inm_pdu', ids.join(','));
    leyendaPDU();
  }
  function leyendaPDU() {
    var div = $('inmLeyPDU'); if (!div) return;
    var act = activas();
    div.hidden = !act.length;
    div.innerHTML = act.map(function (c) {
      return '<details' + (localStorage.getItem('inm_pdu_ley') === 'cerrada' ? '' : ' open') + '><summary>' + esc(c.nombre) + '</summary><ul>' + c.clases.map(function (k) {
        return '<li title="' + esc(k.nombre) + '"><i style="background:rgb(' + k.rgb.join(',') + ')"></i>' + esc(corto(k.codigo, 26)) + ' <span>' + esc(k.nombre) + '</span></li>';
      }).join('') + '</ul></details>';
    }).join('') + (act.length ? '<p>Referencial: planos del PDU a escala 1:30 000 (bordes ± 30 m). Confirmar con la Municipalidad.' +
      '<label class="pdu-op">Transparencia <input type="range" id="inmPduOp" min="20" max="90" value="' + Math.round(pduOp() * 100) + '"></label></p>' : '');
  }
  /** Lee una tesela del zoom 16 como píxeles (para saber la zona de un punto). */
  function pixeles(id, k) {
    var clave = id + '/' + k;
    return pduCanvas[clave] || (pduCanvas[clave] = new Promise(function (ok, mal) {
      var im = new Image(); im.onload = function () {
        var cv = document.createElement('canvas'); cv.width = cv.height = 256;
        var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0); ok(cx.getImageData(0, 0, 256, 256).data);
      }; im.onerror = mal; im.src = 'tiles/pdu/' + id + '/' + k + '.png';
    }));
  }
  function claseDe(c, d, i) {
    if (d[i + 3] < 128) return null;
    var q = c.porColor[d[i] + ',' + d[i + 1] + ',' + d[i + 2]]; if (q) return q;
    var mejor = null, dm = 1e9;
    c.clases.forEach(function (x) { var dd = Math.pow(x.rgb[0] - d[i], 2) + Math.pow(x.rgb[1] - d[i + 1], 2) + Math.pow(x.rgb[2] - d[i + 2], 2); if (dd < dm) { dm = dd; mejor = x; } });
    return dm < 400 ? mejor : null;
  }
  function posTesela(lat, lng) {
    var z = PDU.zooms[1], n = Math.pow(2, z), r = lat * Math.PI / 180;
    return { z: z, x: (lng + 180) / 360 * n * 256, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n * 256,
             mpp: 156543.03392 * Math.cos(r) / n };
  }
  /** Zona del PDU en un punto: color de la tesela buscado en la leyenda. */
  function zonaEn(id, lat, lng) {
    return cargarPDU().then(function () {
      var c = PDU.capas.filter(function (x) { return x.id === id; })[0]; if (!c) return null;
      var t = posTesela(lat, lng), tx = Math.floor(t.x / 256), ty = Math.floor(t.y / 256), k = t.z + '/' + tx + '/' + ty;
      if (!c.hay[k]) return null;
      return pixeles(id, k).then(function (d) { return claseDe(c, d, ((Math.floor(t.y) - ty * 256) * 256 + (Math.floor(t.x) - tx * 256)) * 4); });
    }).catch(function () { return null; });
  }
  /** Para capas de líneas (vías): qué hay a menos de «radio» metros y a qué distancia. */
  function cercania(id, lat, lng, radio) {
    return cargarPDU().then(function () {
      var c = PDU.capas.filter(function (x) { return x.id === id; })[0]; if (!c) return [];
      if (c.geo) return cercaniaVector(c, lat, lng, radio);
      var t = posTesela(lat, lng), rp = radio / t.mpp, mejor = {};
      var tareas = [];
      for (var tx = Math.floor((t.x - rp) / 256); tx <= Math.floor((t.x + rp) / 256); tx++) {
        for (var ty = Math.floor((t.y - rp) / 256); ty <= Math.floor((t.y + rp) / 256); ty++) {
          (function (tx, ty) {
            var k = t.z + '/' + tx + '/' + ty; if (!c.hay[k]) return;
            tareas.push(pixeles(id, k).then(function (d) {
              for (var py = 0; py < 256; py += 2) for (var px = 0; px < 256; px += 2) {
                var dx = tx * 256 + px - t.x, dy = ty * 256 + py - t.y, dist = Math.sqrt(dx * dx + dy * dy) * t.mpp;
                if (dist > radio) continue;
                var q = claseDe(c, d, (py * 256 + px) * 4); if (!q) continue;
                if (!mejor[q.codigo] || mejor[q.codigo].dist > dist) mejor[q.codigo] = { clase: q, dist: dist };
              }
            }).catch(function () {}));
          })(tx, ty);
        }
      }
      return Promise.all(tareas).then(function () { return Object.keys(mejor).map(function (k) { return mejor[k]; }).sort(function (a, b) { return a.dist - b.dist; }); });
    }).catch(function () { return []; });
  }
  /** Distancia real del punto a cada línea (proyección local en metros); la más cercana por proyecto. */
  function cercaniaVector(c, lat, lng, radio) {
    var kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540, mejor = {};
    c.geo.features.forEach(function (f) {
      var q = c.clases[f.properties.k]; if (!q) return;
      var co = f.geometry.coordinates, dm = Infinity;
      for (var i = 1; i < co.length; i++) {
        var ax = (co[i - 1][0] - lng) * kx, ay = (co[i - 1][1] - lat) * ky, bx = (co[i][0] - lng) * kx, by = (co[i][1] - lat) * ky;
        var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
        var px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py); if (d < dm) dm = d;
      }
      if (dm <= radio && (!mejor[q.codigo] || mejor[q.codigo].dist > dm)) mejor[q.codigo] = { clase: q, dist: dm };
    });
    return Object.keys(mejor).map(function (k) { return mejor[k]; }).sort(function (a, b) { return a.dist - b.dist; });
  }
  function proyectosCerca(lat, lng, radio) {
    if (!PDU) return [];
    var p0 = L.latLng(lat, lng);
    return PDU.proyectos.map(function (p) { return { p: p, dist: p0.distanceTo([p.lat, p.lng]) }; })
      .filter(function (x) { return x.dist <= radio; }).sort(function (a, b) { return a.dist - b.dist; });
  }
  function metros(d) { return d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'; }
  /** Todo lo que dice el PDU de un punto: { capa: clase } + vías y proyectos cercanos. */
  function datosPDU(lat, lng) {
    return cargarPDU().then(function () {
      var zonas = PDU.capas.filter(function (c) { return !c.lineas; });
      return Promise.all(zonas.map(function (c) { return zonaEn(c.id, lat, lng); })).then(function (rs) {
        var out = { zonas: {}, vias: [], proyectos: proyectosCerca(lat, lng, 3000) };
        zonas.forEach(function (c, i) { out.zonas[c.id] = rs[i]; });
        return cercania('vias', lat, lng, 1500).then(function (v) { out.vias = v; return out; });
      });
    });
  }
  function htmlPDU(d) {
    var fila = function (c) {
      var q = d.zonas[c.id];
      return '<div class="pdu-z"><small>' + esc(c.nombre.replace(/ \(.*\)/, '')) + '</small>' +
        (q ? '<span><i style="background:rgb(' + q.rgb.join(',') + ')"></i><b>' + esc(q.codigo) + '</b> ' + esc(q.nombre) + '</span>' : '<span class="gris">sin dato</span>') + '</div>';
    };
    var h = GRUPOS.map(function (g) {
      var cs = PDU.capas.filter(function (c) { return !c.lineas && c.grupo === g; });
      var extra = '';
      if (g === 'Crecimiento') {
        extra += '<div class="pdu-z"><small>Vías proyectadas a menos de 1,5 km</small><span>' + (d.vias.length ? d.vias.slice(0, 4).map(function (v) {
          return '<em><i style="background:rgb(' + v.clase.rgb.join(',') + ')"></i>' + esc(corto(v.clase.nombre || v.clase.codigo, 70)) + ' · <b>' + metros(v.dist) + '</b></em>';
        }).join('') : '<span class="gris">ninguna</span>') + '</span></div>';
        extra += '<div class="pdu-z"><small>Proyectos del PDU a menos de 3 km</small><span>' + (d.proyectos.length ? d.proyectos.slice(0, 4).map(function (x) {
          return '<em><i style="background:' + (x.p.codigo === 'PE-08' ? '#E3141C' : '#6B3FA0') + ';border-radius:50%"></i>' + esc(corto(x.p.nombre, 80)) + ' · <b>' + metros(x.dist) + '</b></em>';
        }).join('') : '<span class="gris">ninguno</span>') + '</span></div>';
      }
      if (!cs.length && !extra) return '';
      return '<div class="pdu-sec"><h5>' + g + '</h5>' + cs.map(fila).join('') + extra + '</div>';
    }).join('');
    var dentro = Object.keys(d.zonas).some(function (k) { return d.zonas[k]; });
    return (dentro ? '' : '<p class="gris">Este punto está fuera del ámbito del PDU (o sin dato).</p>') + h;
  }
  // ── filtro «Según el PDU» (barra de filtros) ──
  function opcionesFiltroPDU() {
    var s = $('inmPDUFiltro'); if (!s || !PDU) return;
    var v = s.value;
    s.innerHTML = '<option value="">Todo</option>' +
      '<optgroup label="Crecimiento"><option value="proy|1000">A ≤ 1 km de un proyecto del PDU</option><option value="proy|2000">A ≤ 2 km de un proyecto del PDU</option>' +
      '<option value="vias|500">A ≤ 500 m de una vía proyectada</option><option value="vias|1000">A ≤ 1 km de una vía proyectada</option></optgroup>' +
      GRUPOS.map(function (g) {
        return PDU.capas.filter(function (c) { return !c.lineas && c.grupo === g; }).map(function (c) {
          return '<optgroup label="' + esc(c.nombre.replace(/ \(.*\)/, '')) + '">' + c.clases.map(function (q) {
            return '<option value="' + esc(c.id + '|' + q.codigo) + '">' + esc(corto(q.nombre, 60)) + '</option>';
          }).join('') + '</optgroup>';
        }).join('');
      }).join('');
    s.value = v;
  }
  function zonasInmuebles() {
    var lista = Object.keys((D && D.lotes) || {}).map(function (k) { return D.lotes[k]; })
      .filter(function (o) { return num(o['Latitud']) !== null && !ZONAS[o.codigo]; });
    return Promise.all(lista.map(function (o) {
      return datosPDU(num(o['Latitud']), num(o['Longitud'])).then(function (d) { ZONAS[o.codigo] = d; });
    }));
  }
  function pasaFiltroPDU(o) {
    if (!pduFiltro) return true;
    var d = ZONAS[o.codigo]; if (!d) return false;
    var p = pduFiltro.split('|'), id = p[0], val = p.slice(1).join('|');
    if (id === 'proy') return d.proyectos.some(function (x) { return x.dist <= Number(val); });
    if (id === 'vias') return d.vias.some(function (x) { return x.dist <= Number(val); });
    return !!(d.zonas[id] && d.zonas[id].codigo === val);
  }
  // ── panel de capas (botón «PDU» del mapa) ──
  function controlPDU() {
    var C = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
      var d = L.DomUtil.create('div', 'leaflet-bar ctl-pdu');
      d.innerHTML = '<a href="#" role="button" class="ctl-pdu-b" title="Capas del PDU Puno 2025-2035">PDU</a><div class="ctl-pdu-p" hidden></div>';
      L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
      return d;
    } });
    new C().addTo(mapa);
    var caja = document.querySelector('.ctl-pdu'), panel = caja.querySelector('.ctl-pdu-p');
    caja.querySelector('.ctl-pdu-b').addEventListener('click', function (ev) {
      ev.preventDefault(); panel.hidden = !panel.hidden; caja.classList.toggle('abierto', !panel.hidden);
    });
    panel.addEventListener('change', function (ev) {
      var id = ev.target.dataset.capa; if (!id) return;
      var ly = id === 'proyectos' ? pduProy : pduCapas[id];
      if (ev.target.checked) ly.addTo(mapa); else mapa.removeLayer(ly);
      guardarPDU();
    });
    return panel;
  }
  function pintarPanelPDU(panel) {
    var on = function (id) { var ly = id === 'proyectos' ? pduProy : pduCapas[id]; return ly && mapa.hasLayer(ly) ? ' checked' : ''; };
    panel.innerHTML = '<b class="ctl-pdu-t">PDU Puno 2025-2035</b>' + GRUPOS.map(function (g) {
      var cs = PDU.capas.filter(function (c) { return c.grupo === g; });
      if (!cs.length && g !== 'Crecimiento') return '';
      return '<div class="ctl-pdu-g"><small>' + g + '</small>' + cs.map(function (c) {
        return '<label><input type="checkbox" data-capa="' + c.id + '"' + on(c.id) + '> ' + esc(c.nombre.replace(/ \(.*\)/, '')) + '</label>';
      }).join('') + (g === 'Crecimiento' ? '<label><input type="checkbox" data-capa="proyectos"' + on('proyectos') + '> Proyectos priorizados (' + PDU.proyectos.length + ')</label>' : '') + '</div>';
    }).join('') + '<p>Referencial, escala 1:30 000. Confirmar con la Municipalidad.</p>';
  }
  function iniciarPDU() {
    ['pdu', 'pduLineas', 'pduPuntos'].forEach(function (n, i) {
      mapa.createPane(n); mapa.getPane(n).style.zIndex = 330 + i * 5; if (n === 'pdu') mapa.getPane(n).style.pointerEvents = 'none';
    });
    var panel = controlPDU();
    cargarPDU().then(function () {
      var guardadas = (localStorage.getItem('inm_pdu') || '').split(',');
      PDU.capas.forEach(function (c) {
        var ly = pduCapas[c.id] = capaPDU(c);
        if (guardadas.indexOf(c.id) >= 0) ly.addTo(mapa);
      });
      pduProy = capaProyectos(); if (guardadas.indexOf('proyectos') >= 0) pduProy.addTo(mapa);
      pintarPanelPDU(panel); leyendaPDU(); opcionesFiltroPDU();
    }).catch(function (e) { console.warn('Capas del PDU no disponibles: ' + (e && e.message)); document.querySelector('.ctl-pdu').hidden = true; });
    $('inmLeyPDU').addEventListener('toggle', function (ev) { localStorage.setItem('inm_pdu_ley', ev.target.open ? 'abierta' : 'cerrada'); }, true);
    $('inmLeyPDU').addEventListener('input', function (ev) {
      if (ev.target.id !== 'inmPduOp') return;
      var v = Number(ev.target.value) / 100; localStorage.setItem('inm_pdu_op', v);
      activas().forEach(function (c) { if (!c.lineas) pduCapas[c.id].setOpacity(v); });
    });
    // clic en el mapa con una capa del PDU encendida: qué dice el PDU de ese punto
    mapa.on('click', function (e) {
      if (DB || !activas().length) return;
      datosPDU(e.latlng.lat, e.latlng.lng).then(function (d) {
        L.popup({ maxWidth: 360, className: 'pdu-pop' }).setLatLng(e.latlng).setContent('<b>PDU Puno 2025-2035 en este punto</b>' + htmlPDU(d) +
          '<small class="gris">Referencial (escala 1:30 000). Confirmar con la Municipalidad.</small>').openOn(mapa);
      });
    });
  }

  function iniciarMapa() {
    if (mapa || !window.L) return;
    mapa = L.map('inmMapa', { zoomControl: true, maxZoom: 22 }).setView([-15.8402, -70.0219], 13);
    mapa.createPane('etiquetas'); mapa.getPane('etiquetas').style.zIndex = 350; mapa.getPane('etiquetas').style.pointerEvents = 'none';
    // Satélite Esri: imagen real hasta 17 en Puno; más allá se amplía. El mapa vectorial se ve nítido hasta 22.
    var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 22, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
    var nitido = capaVector('completo');
    var esri = function () { return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 22, maxNativeZoom: 17, attribution: '© Esri' }); };
    var hd1 = capaHD(), hd2 = capaHD();                       // Mapbox HD encima de Esri desde el zoom 16 (si hay token)
    var sat = L.layerGroup([esri()].concat(hd1 ? [hd1] : []));
    var etq = capaVector('etiquetas') || L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 22, maxNativeZoom: 17, opacity: 0.8 });
    var satCalles = L.layerGroup([esri()].concat(hd2 ? [hd2] : []).concat([etq]));
    var bases = {};
    if (nitido) bases['Mapa nítido'] = nitido;
    bases['Mapa OSM'] = osm; bases['Satélite'] = sat; bases['Satélite + calles'] = satCalles;
    var guardada = localStorage.getItem('inm_capa') || 'Satélite + calles';
    if (guardada === 'Mapa') guardada = nitido ? 'Mapa nítido' : 'Mapa OSM';
    (bases[guardada] || satCalles).addTo(mapa);
    L.control.layers(bases).addTo(mapa);
    L.control.scale({ imperial: false }).addTo(mapa);
    controlAmpliar();
    iniciarPDU();
    mapa.on('baselayerchange', function (e) { localStorage.setItem('inm_capa', e.name); });
    mapa.on('click', function (e) { if (DB && DB.clic) DB.clic(e.latlng); });
    capa = L.layerGroup().addTo(mapa);
  }

  function pintarFiltros() {
    var tipos = Object.keys(COLOR), s = $('inmTipo'), v = s.value;
    s.innerHTML = '<option value="">Todos</option>' + tipos.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join(''); s.value = v;
    $('inmLeyenda').innerHTML = tipos.filter(function (t) { return t !== 'Almacén / galpón'; }).map(function (t) {
      return '<span><i style="background:' + COLOR[t] + '"></i>' + esc(t === 'Oficina' ? 'Oficina / almacén' : t) + '</span>';
    }).join('') + '<span><i style="background:#555"></i>Venta</span><span><i class="borde"></i>Alquiler</span><span><i class="punteado"></i>Anticresis</span>' +
      '<span><i class="pdu-rombo"></i>Proyecto del PDU</span>';
  }

  function filtrados() {
    var op = $('inmOp').value, ti = $('inmTipo').value, es = $('inmEstado').value, le = $('inmLegal').value, q = $('inmTxt').value.trim().toLowerCase();
    return Object.keys((D && D.lotes) || {}).map(function (k) { return D.lotes[k]; }).filter(function (o) {
      if (op && o['Operación'] !== op) return false;
      if (ti && o['Tipo'] !== ti) return false;
      if (es && o['Estado'] !== es) return false;
      if (le && o['Semáforo legal'] !== le) return false;
      if (!pasaFiltroPDU(o)) return false;
      if (q && [o.codigo, o['Título'], o['Dirección'], o['Distrito'], o['Captado por'], o['Asesor'], eq().nombreDe(o['Asesor'])].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return String(b['Actualizado'] || '').localeCompare(String(a['Actualizado'] || '')); });
  }

  function pintar(sinEncuadre) {
    iniciarMapa();
    var l = filtrados();
    $('inmCuenta').textContent = '· ' + l.length;
    if (capa) capa.clearLayers();
    marcas = {};
    var pts = [];
    l.forEach(function (o) {
      var la = num(o['Latitud']), lo = num(o['Longitud']); if (la === null || lo === null || !capa) return;
      var c = COLOR[o['Tipo']] || '#8A8F99', op = o['Operación'];
      var vs = vertices(o[COL_V]);
      if (vs.length >= 3) {
        L.polygon(vs, { color: c, weight: o.codigo === sel ? 4 : 2, fillColor: c, fillOpacity: op === 'Venta' ? 0.35 : 0.12, dashArray: op === 'Anticresis' ? '4 4' : null })
          .addTo(capa).on('click', function () { if (!DB) ficha(o.codigo); });
      }
      var m = L.marker([la, lo], { icon: pin(c, op === 'Alquiler' ? 'borde' : op === 'Anticresis' ? 'punteado' : 'lleno', o.codigo === sel),
        zIndexOffset: o.codigo === sel ? 1000 : 0, riseOnHover: true }).addTo(capa);
      m.bindTooltip('<b>' + esc(o.codigo) + '</b> · ' + esc(o['Tipo']) + ' en ' + esc(String(op || '').toLowerCase()) + '<br>' + esc(precio(o)));
      m.on('click', function () { if (!DB) ficha(o.codigo); });
      marcas[o.codigo] = m; pts.push([la, lo]);
    });
    if (pts.length && mapa && !sel && !sinEncuadre && !DB) mapa.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
    $('inmLista').innerHTML = l.length ? l.map(function (o) {
      var f = portada(o.codigo), c = COLOR[o['Tipo']] || '#888';
      return '<div class="inm-item' + (o.codigo === sel ? ' sel' : '') + '" data-cod="' + esc(o.codigo) + '">' +
        (f ? '<img loading="lazy" src="' + esc(f.mini) + '" alt="">' : '<div class="sinfoto" title="Foto pendiente"><img src="img/isotipo.png" alt=""></div>') +
        '<div><span class="inm-chip" style="background:' + c + '">' + esc(o.codigo) + '</span><span class="inm-chip" style="background:#444">' + esc(o['Operación'] || '') + '</span>' +
        (o['Estado'] && o['Estado'] !== 'Disponible' ? '<span class="inm-chip claro">' + esc(o['Estado']) + '</span>' : '') +
        (o['Publicar'] === 'Sí' ? '<span class="inm-chip" style="background:#1a9e55">web</span>' : '') +
        '<b>' + esc(o['Título'] || o['Tipo']) + '</b><small class="precio-l">' + esc(precio(o)) + (num(o['Área m²']) ? ' · ' + esc(o['Área m²']) + ' m²' : '') + '</small>' +
        '<small>' + esc([o['Dirección'], o['Distrito']].filter(Boolean).join(', ')) + '</small>' +
        '<small>' + esc(o['Semáforo legal'] || '') + (o['Asesor'] ? ' · ' + esc(eq().nombreDe(o['Asesor'])) : '') + '</small></div></div>';
    }).join('') : '<p class="inm-vacio">No hay inmuebles con esos filtros.</p>';
    if (sel && !(D.lotes || {})[sel]) cerrarFicha();
  }

  // ───────────── ficha ─────────────
  function ficha(cod, sinMover) {
    if (!D) return cargar(function () { ficha(cod); });
    var o = D.lotes[cod]; if (!o) return;
    var cambio = sel !== cod; sel = cod;
    if (cambio) { terminarDibujo(); quitarPin(); }
    var r = rol(), puedeEditar = r === 'admin' || r === 'asesor', privado = 'Propietario' in o || r === 'admin';
    var L_ = listas(), fs = fotosDe(cod), croq = fs.filter(function (f) { return f.desc === 'Croquis'; })[0], c = COLOR[o['Tipo']] || '#888';
    var opts = function (lista, v) { return lista.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); };
    var asesores = (eq().equipo() || []).filter(function (m) { return m.activo !== false && m.rol !== 'campo'; });
    var asel = String(o['Asesor'] || '').toLowerCase();
    var h = '<div class="inm-ficha-cab"><button class="btn" id="inmVolver">← Lista</button>' +
      '<button class="btn" id="inmForma">' + (vertices(o[COL_V]).length >= 3 ? '✏️ Corregir forma' : '✏️ Dibujar forma') + '</button>' +
      (puedeEditar ? '<button class="btn primario" id="inmEditar">Editar todo</button>' : '') + '</div>' +
      '<div><span class="inm-chip" style="background:' + c + '">' + esc(o.codigo) + '</span>' +
      '<span class="inm-chip" style="background:#444">' + esc(o['Tipo'] === 'Otro' && o['Tipo (otro)'] ? o['Tipo (otro)'] : o['Tipo']) + ' · ' + esc(o['Operación']) + '</span>' +
      '<span class="inm-chip claro">' + esc(o['Semáforo legal'] || '⚪ Sin revisar') + '</span></div>' +
      '<h3>' + esc(o['Título'] || o['Tipo'] || '') + '</h3><div class="precio">' + esc(precio(o) || 'Sin precio') + '</div>' +
      (puedeEditar ? '<div class="inm-rapido">' +
        '<label>Estado<select data-rapido="Estado">' + opts(L_['Estado'], o['Estado'] || 'Disponible') + '</select></label>' +
        '<label>En la web<select data-rapido="Publicar">' + opts(['Sí', 'No'], o['Publicar'] || 'No') + '</select></label>' +
        (r === 'admin' ? '<label style="grid-column:1/-1">Agente a cargo<select data-rapido="Asesor"><option value="">— sin asignar —</option>' + asesores.map(function (m) {
          return '<option value="' + esc(m.usuario) + '"' + (m.usuario === asel ? ' selected' : '') + '>' + esc((m.apodo ? m.apodo + ' — ' : '') + m.nombre) + '</option>';
        }).join('') + '</select></label>' : '<p class="gris" style="grid-column:1/-1;margin:0">Agente a cargo: <b>' + esc(o['Asesor'] ? eq().nombreDe(o['Asesor']) : 'sin asignar') + '</b></p>') + '</div>' : '') +
      (o['Descripción'] ? '<p>' + esc(o['Descripción']) + '</p>' : '') +
      '<div class="inm-grupo"><h4 class="inm-h-fotos">Fotos y videos <span class="gris" style="text-transform:none;letter-spacing:0">· clic para ver en grande</span>' +
        (fs.some(function (f) { return f.desc !== 'Croquis'; }) ? '<button type="button" class="btn mini" id="inmGaleria">⛶ Galería</button>' : '') + '</h4>' +
      (fs.some(function (f) { return f.desc !== 'Croquis'; }) ? '' :
        '<div class="foto-pend"><img src="img/isotipo.png" alt=""><b>Foto pendiente</b><small>' + (puedeEditar ? 'Sube la primera foto con «+ Subir fotos»' : 'Este inmueble aún no tiene fotos') + '</small></div>') +
      '<div class="inm-fotos" id="inmFotos">' + fs.filter(function (f) { return f.desc !== 'Croquis'; }).map(function (f, i) {
        var esVideo = f.tipo === 'Video';
        return '<div class="inm-foto" data-id="' + esc(f.id) + '">' +
          (esVideo ? '<button type="button" class="ver video" data-ver="' + i + '">▶ Video</button>'
                   : '<button type="button" class="ver" data-ver="' + i + '"><img loading="lazy" src="' + esc(f.mini) + '" alt=""></button>') +
          '<span class="desc">' + (f.n === 1 && !esVideo ? '★ ' : '') + (f.pub === false ? '🔒 ' : '') + esc(f.desc) + '</span>' +
          '<span class="acc-f">' + (f.n !== 1 && !esVideo ? '<button type="button" data-f="portada" title="Usar como portada">★</button>' : '') +
          '<button type="button" data-f="publico" title="' + (f.pub === false ? 'Mostrar en la web' : 'Ocultar de la web (privada)') + '">' + (f.pub === false ? '🌐' : '🔒') + '</button>' +
          (r !== 'campo' ? '<button type="button" data-f="borrar" title="Borrar (va a la papelera de Drive)">🗑</button>' : '') + '</span></div>';
      }).join('') +
      '<label class="inm-foto subir" title="Subir fotos">＋ Subir fotos<input type="file" id="inmSubir" accept="image/*" multiple hidden></label></div>' +
      '<p id="inmSubiendo" class="msg"></p></div>' +
      (croq ? '<div class="inm-grupo"><h4>Croquis</h4><div class="inm-croquis"><a href="' + esc(croq.enlace) + '" target="_blank" rel="noopener"><img src="' + esc(croq.url) + '" alt="Croquis"></a></div></div>' : '');
    EDITAR.forEach(function (g) {
      if (g[0] === 'Lo principal') return;
      var filas = g[1].filter(function (k) { return o[k] !== undefined && o[k] !== null && String(o[k]) !== ''; });
      if (g[0] === 'Medidas' && o['Lados m']) filas.unshift('Lados m');
      if (g[0] === 'Registro') filas = ['Captado por', 'Asesor', 'Actualizado', 'Por'].filter(function (k) { return o[k]; });
      if (!filas.length) return;
      h += '<div class="inm-grupo"><h4>' + esc(g[0]) + '</h4><dl>' + filas.map(function (k) {
        var v = k === 'Captado por' || k === 'Asesor' ? eq().nombreDe(o[k]) : o[k];
        return '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>';
      }).join('') + '</dl></div>';
    });
    if (!privado) h += '<p class="gris" style="font-size:12px;margin-top:12px">Los datos del propietario solo los ven el agente a cargo y el administrador.</p>';
    if (num(o['Latitud']) !== null) h += '<div class="inm-grupo"><h4>Según el PDU Puno 2025-2035 <span class="gris" style="text-transform:none;letter-spacing:0">· referencial</span></h4><div id="inmPDU" class="inm-pdu gris">Consultando…</div></div>';
    if (num(o['Latitud']) !== null) h += '<p style="margin-top:12px"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' +
      encodeURIComponent(o['Latitud'] + ',' + o['Longitud']) + '">📍 Abrir en Google Maps</a></p>';
    $('inmFicha').innerHTML = h; $('inmFicha').hidden = false; $('inmLista').hidden = true;
    if (cambio) $('inmFicha').parentNode.scrollTop = 0;
    $('inmVolver').onclick = cerrarFicha;
    $('inmForma').onclick = function () { corregirForma(cod); };
    if ($('inmEditar')) $('inmEditar').onclick = function () { editar(cod); };
    if ($('inmGaleria')) $('inmGaleria').onclick = function () { galeria(cod, 0); };
    if ($('inmPDU')) datosPDU(num(o['Latitud']), num(o['Longitud'])).then(function (d) { if (sel === cod && $('inmPDU')) { $('inmPDU').innerHTML = htmlPDU(d); $('inmPDU').classList.remove('gris'); } })
      .catch(function () { if ($('inmPDU')) $('inmPDU').textContent = 'No se pudieron leer las capas del PDU.'; });
    pintar(true);
    var m = marcas[cod], vs = vertices(o[COL_V]);
    if (m && mapa && !sinMover) {
      if (vs.length >= 3) mapa.fitBounds(vs, { padding: [60, 60], maxZoom: 20 });   // se ve la forma real del terreno
      else mapa.setView(m.getLatLng(), Math.max(mapa.getZoom(), 18));
      m.openTooltip();
    }
  }
  /** Repinta la ficha solo si sigue abierta la misma (una respuesta lenta no te saca de otro inmueble). */
  function refichar(cod, sinMover) { if (sel === cod) ficha(cod, sinMover !== false); else if (D) pintar(true); }
  function cerrarFicha() { terminarDibujo(); quitarPin(); sel = ''; $('inmFicha').hidden = true; $('inmLista').hidden = false; if (D) pintar(true); }

  // cambio rápido (estado / publicar / agente): se guarda al elegir
  $('inmFicha').addEventListener('change', function (ev) {
    var s = ev.target.closest('[data-rapido]'); if (!s || !sel) return;
    var cod = sel, k = s.dataset.rapido, cambios = {}; cambios[k] = s.value;
    s.disabled = true;
    pedir('guardar', { proyecto: HOJA, codigo: cod, cambios: cambios }).then(function (r) {
      actualizarLocal(r.lote); refichar(cod);
      eq().aviso(cod + ': ' + (k === 'Publicar' ? (s.value === 'Sí' ? 'se muestra en la web' : 'ya no se muestra en la web') : k.toLowerCase() + ' → ' + (k === 'Asesor' ? eq().nombreDe(s.value) || 'sin asignar' : s.value)), 'ok');
    }).catch(function (e) { s.disabled = false; eq().aviso(e.message, 'error'); });
  });

  // ───────────── fotos ─────────────
  $('inmFicha').addEventListener('click', function (ev) {
    var v = ev.target.closest('button[data-ver]'); if (v && sel) { galeria(sel, Number(v.dataset.ver)); return; }
    var b = ev.target.closest('button[data-f]'); if (!b || !sel) return;
    ev.preventDefault();
    var cod = sel, id = b.closest('.inm-foto').dataset.id, f = fotosDe(cod).filter(function (x) { return x.id === id; })[0]; if (!f) return;
    var accion, datos = { proyecto: HOJA, id: id };
    if (b.dataset.f === 'borrar') {
      if (!b.classList.contains('confirmar')) { b.classList.add('confirmar'); b.textContent = '¿Sí?'; b.title = 'Clic otra vez para borrar'; setTimeout(function () { b.classList.remove('confirmar'); b.textContent = '🗑'; }, 3000); return; }
      accion = 'borrarMedia';
    } else { accion = 'editarMedia'; datos.cambios = b.dataset.f === 'portada' ? { portada: true } : { publico: f.pub === false }; }
    b.disabled = true;
    pedir(accion, datos).then(function (r) {
      D.fotos[cod] = r.galeria || []; refichar(cod);
      eq().aviso(accion === 'borrarMedia' ? 'Foto borrada (queda 30 días en la papelera de Drive)' : b.dataset.f === 'portada' ? 'Nueva portada' : f.pub === false ? 'La foto se muestra en la web' : 'La foto quedó privada', 'ok');
    }).catch(function (e) { b.disabled = false; eq().aviso(e.message, 'error'); });
  });
  $('inmFicha').addEventListener('change', function (ev) {
    if (ev.target.id !== 'inmSubir' || !sel) return;
    var cod = sel, files = Array.prototype.slice.call(ev.target.files || []), msg = $('inmSubiendo'), hechas = 0, fallas = [];
    if (!files.length) return;
    var siguiente = function () {
      if (!files.length) {
        refichar(cod);
        if (fallas.length) { msg.textContent = 'No se pudieron subir: ' + fallas.join(' · '); msg.className = 'msg error'; }
        else msg.textContent = '';
        eq().aviso(hechas + ' foto(s) subida(s) a ' + cod + (fallas.length ? ' · ' + fallas.length + ' con error' : ''), fallas.length ? 'error' : 'ok');
        return;
      }
      var f = files.shift();
      msg.textContent = 'Subiendo ' + (hechas + 1) + '… (' + f.name + ')'; msg.className = 'msg';
      reducir(f, 1600).then(function (b64) {
        return pedir('subir', { proyecto: HOJA, codigo: cod, mime: 'image/jpeg', base64: b64, nombre: f.name.replace(/\.[^.]+$/, '') + '.jpg',
                                descripcion: '', publico: true, idem: eq().uuid() });
      }).then(function (r) {
        if (r.media) { D.fotos[cod] = (D.fotos[cod] || []).concat([r.media]); }
        hechas++; siguiente();
      }).catch(function (e) { fallas.push(f.name + ' (' + e.message + ')'); siguiente(); });
    };
    siguiente();
  });
  /** Achica la foto en el navegador (lado mayor ≤ max px, JPEG 85 %) antes de subirla. */
  function reducir(file, max) {
    return new Promise(function (ok, mal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.85).split(',')[1]);
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('No es una imagen que el navegador pueda leer')); };
      img.src = url;
    });
  }

  // ───────────── editar todo (cajón) ─────────────
  function tipoCampo(k, L_) {
    if (k === 'Asesor') return 'asesor';
    if (L_[k]) return L_[k].length <= 4 && k !== 'Estado' && k !== 'Semáforo legal' ? 'segmentos' : 'select';
    if (k === 'Disponible desde') return 'fecha';
    if (k === 'Cel. propietario') return 'tel';
    if (AREA.indexOf(k) >= 0) return 'area';
    if (NUM.test(k)) return 'numero';
    return 'texto';
  }
  function gruposEdicion(o, nuevo) {
    var L_ = listas(), r = rol(), privado = nuevo || 'Propietario' in o || r === 'admin';
    var asesores = (eq().equipo() || []).filter(function (m) { return m.activo !== false && m.rol !== 'campo'; })
      .map(function (m) { return [m.usuario, (m.apodo ? m.apodo + ' — ' : '') + m.nombre]; });
    return EDITAR.filter(function (g) { return privado || g[0] !== 'Propietario (privado)'; }).map(function (g) {
      return { titulo: g[0], campos: g[1].filter(function (k) { return privado || PRIVADOS.indexOf(k) < 0; }).map(function (k) {
        var t = tipoCampo(k, L_), v = o[k] === undefined || o[k] === null ? '' : o[k];
        if (k === 'Asesor') v = String(v).toLowerCase();
        if (t === 'fecha') v = String(v).slice(0, 10);
        return { k: k, etq: k === 'Asesor' ? 'Agente a cargo' : k, tipo: t === 'asesor' ? 'select' : t, valor: v,
                 opciones: t === 'asesor' ? asesores : L_[k], req: k === 'Tipo' || k === 'Operación',
                 ancho: k === 'Título' || k === 'Dirección' || k === 'Semáforo legal' ? 1 : 0, max: k === 'Título' ? 90 : 200,
                 min: k === 'Latitud' || k === 'Longitud' ? -180 : undefined };
      }) };
    });
  }
  function valorK(cuerpo, k) {
    var el = cuerpo.querySelector('[data-k="' + k + '"]'); if (!el) return '';
    return el.classList.contains('segmentos') ? ((el.querySelector('button.si') || {}).dataset || {}).v || '' : el.value;
  }
  function visibilidad(cuerpo) {
    var tipo = valorK(cuerpo, 'Tipo'), op = valorK(cuerpo, 'Operación');
    cuerpo.querySelectorAll('[data-k]').forEach(function (el) {
      var lleno = String(el.dataset.ini || '') !== '';
      el.closest('.campo').hidden = !lleno && !aplica(el.dataset.k, tipo, op);
    });
    cuerpo.querySelectorAll('.cajon-grupo').forEach(function (g) { g.hidden = !g.querySelector('.campo:not([hidden])'); });
  }
  function semaforo(todo) {
    var vals = LEGALES.filter(function (k) { return aplica(k, todo['Tipo'], todo['Operación']); }).map(function (k) { return todo[k] || ''; }).filter(Boolean);
    if (!vals.length) return '⚪ Sin revisar';
    if (vals.indexOf('No') >= 0) return '🔴 Con problemas';
    if (vals.indexOf('No sé') >= 0) return '🟡 Por revisar';
    return '🟢 En regla';
  }
  function editar(cod, extra) {
    var nuevo = !cod, idem = eq().uuid(), o = nuevo ? Object.assign({ 'Estado': 'Disponible', 'Publicar': 'No', 'Moneda': 'S/' }, extra || {}) : D.lotes[cod];
    if (!o) return;
    eq().cajon({
      titulo: nuevo ? 'Nuevo inmueble' : o.codigo + ' · ' + (o['Título'] || o['Tipo']),
      sub: nuevo ? (o['Dirección'] ? o['Dirección'] + (o['Distrito'] ? ', ' + o['Distrito'] : '') : 'Elige tipo y operación; lo demás es opcional') +
                   (extra && extra[COL_V] ? ' · forma dibujada de ' + extra['Área m²'] + ' m²' : '')
                 : 'Solo se guardan los campos que cambies · Esc para cerrar',
      nuevo: nuevo, textoGuardar: nuevo ? 'Crear inmueble' : 'Guardar',
      grupos: gruposEdicion(o, nuevo),
      alAbrir: visibilidad,
      alCambiar: function (k, v, cuerpo) { if (k === 'Tipo' || k === 'Operación') visibilidad(cuerpo); },
      guardar: function (cambios, todo) {
        var legalCambio = LEGALES.some(function (k) { return k in cambios; });
        if (legalCambio && !('Semáforo legal' in cambios)) {
          var s = semaforo(Object.assign({}, o, todo)); if (s !== o['Semáforo legal']) cambios['Semáforo legal'] = s;
        }
        if (nuevo) {
          var datos = {};
          Object.keys(todo).forEach(function (k) { if (todo[k] !== '') datos[k] = todo[k]; });
          [COL_V, 'Lados m'].forEach(function (k) { if (o[k]) datos[k] = o[k]; });
          if (!datos['Semáforo legal']) datos['Semáforo legal'] = semaforo(datos);
          if (!datos['Título']) datos['Título'] = datos['Tipo'] + ' en ' + String(datos['Operación'] || '').toLowerCase() + (datos['Distrito'] ? ' · ' + datos['Distrito'] : '');
          return pedir('crear', { hoja: HOJA, datos: datos, idem: idem }).then(function (r) {
            actualizarLocal(r.lote || Object.assign({ codigo: r.codigo }, datos));
            ficha(r.codigo);
            return 'Inmueble ' + r.codigo + ' creado' + (datos['Publicar'] === 'Sí' ? ' y publicado en la web' : ' (todavía no se publica en la web)');
          });
        }
        return pedir('guardar', { proyecto: HOJA, codigo: cod, cambios: cambios }).then(function (r) {
          actualizarLocal(r.lote); refichar(cod);
          return cod + ' guardado (' + (r.cambios || 0) + ' cambio' + (r.cambios === 1 ? '' : 's') + ')';
        });
      }
    });
  }

  // ───────────── dibujar la forma / marcar un inmueble nuevo ─────────────
  function areaYLados(pts) {
    var n = pts.length; if (n < 2) return { area: 0, lados: [] };
    var la0 = pts[0].lat * Math.PI / 180, kx = 111320 * Math.cos(la0), ky = 110540, a = 0;
    var xy = pts.map(function (p) { return [(p.lng - pts[0].lng) * kx, (p.lat - pts[0].lat) * ky]; });
    for (var i = 0; i < n; i++) { var j = (i + 1) % n; a += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1]; }
    var lados = n === 2 ? [mapa.distance(pts[0], pts[1])] : pts.map(function (p, i) { return mapa.distance(p, pts[(i + 1) % n]); });
    return { area: n >= 3 ? Math.abs(a) / 2 : 0, lados: lados };
  }
  var PIN = null;   // marcador del inmueble nuevo mientras se dibuja su forma
  function quitarPin() { if (PIN) { PIN.remove(); PIN = null; } }
  function barra(html) { var b = $('inmDibujo'); b.innerHTML = html; b.hidden = !html; }
  function terminarDibujo() {
    if (!DB) return;
    DB.capa.remove(); DB = null; barra('');
    $('inmMapa').classList.remove('dibujando');
    if (mapa && capa && !mapa.hasLayer(capa)) capa.addTo(mapa);
    mapa.doubleClickZoom.enable();
  }
  /** Modo dibujo: clic agrega esquina · arrastrar la mueve · clic derecho en una esquina la quita. */
  function dibujar(inicial, textos, alListo) {
    terminarDibujo();
    var g = L.layerGroup().addTo(mapa);
    DB = { pts: (inicial || []).map(function (p) { return L.latLng(p[0], p[1]); }), capa: g, marcas: [] };
    mapa.removeLayer(capa); mapa.doubleClickZoom.disable();
    $('inmMapa').classList.add('dibujando');
    var poli = L.polygon([], { color: '#E3141C', weight: 3, fillColor: '#E3141C', fillOpacity: 0.18, interactive: false }).addTo(g);
    var etqs = L.layerGroup().addTo(g);
    function redibujar() {
      poli.setLatLngs(DB.pts);
      DB.marcas.forEach(function (m) { g.removeLayer(m); });
      DB.marcas = DB.pts.map(function (p, i) {
        var m = L.marker(p, { draggable: true, icon: L.divIcon({ className: 'marca-num', html: String(i + 1), iconSize: [22, 22] }) }).addTo(g);
        m.on('drag', function (e) { DB.pts[i] = e.target.getLatLng(); poli.setLatLngs(DB.pts); lados(); });
        m.on('dragend', redibujar);
        m.on('contextmenu', function () { DB.pts.splice(i, 1); redibujar(); });
        // en celular no hay clic derecho: al tocar una esquina sale «Quitar esta esquina»
        m.on('click', function () {
          var b = L.DomUtil.create('button', 'btn mini'); b.type = 'button'; b.textContent = 'Quitar esquina ' + (i + 1);
          L.DomEvent.on(b, 'click', function (ev) { L.DomEvent.stop(ev); mapa.closePopup(); DB.pts.splice(i, 1); redibujar(); });
          L.popup({ offset: [0, -8], closeButton: false }).setLatLng(m.getLatLng()).setContent(b).openOn(mapa);
        });
        return m;
      });
      lados();
    }
    function lados() {
      etqs.clearLayers();
      var r = areaYLados(DB.pts), n = DB.pts.length;
      if (n >= 2) DB.pts.forEach(function (p, i) {
        if (n === 2 && i === 1) return;
        var q = DB.pts[(i + 1) % n];
        L.tooltip({ permanent: true, direction: 'center', className: 'etq-lado-tt', interactive: false }).setLatLng([(p.lat + q.lat) / 2, (p.lng + q.lng) / 2])
          .setContent(r.lados[i].toFixed(2) + ' m').addTo(etqs);
      });
      var info = n < 3 ? (textos.paso || '') + 'Haz clic en cada esquina del terreno (' + n + ' de mín. 3)'
        : (textos.paso || '') + n + ' esquinas · <b>' + r.area.toFixed(1) + ' m²</b> · perímetro ' + r.lados.reduce(function (a, x) { return a + x; }, 0).toFixed(1) + ' m';
      barra('<span>' + info + '</span><button type="button" class="btn mini" data-d="deshacer"' + (n ? '' : ' disabled') + '>Deshacer</button>' +
        '<button type="button" class="btn mini" data-d="cancelar">Cancelar</button>' +
        (textos.saltar ? '<button type="button" class="btn mini" data-d="saltar">' + textos.saltar + '</button>' : '') +
        '<button type="button" class="btn mini primario" data-d="listo"' + (n >= 3 ? '' : ' disabled') + '>' + textos.listo + '</button>' +
        '<small class="gris">Arrastra una esquina para moverla · clic derecho la quita</small>');
    }
    DB.clic = function (ll) { DB.pts.push(ll); redibujar(); };
    DB.boton = function (d) {
      if (d === 'deshacer') { DB.pts.pop(); redibujar(); }
      else if (d === 'cancelar') { terminarDibujo(); if (textos.alCancelar) textos.alCancelar(); }
      else if (d === 'saltar') { terminarDibujo(); alListo(null); }
      else if (d === 'listo' && DB.pts.length >= 3) { var pts = DB.pts.slice(); terminarDibujo(); alListo(pts); }
    };
    redibujar();
    if (DB.pts.length >= 3) mapa.fitBounds(DB.pts, { padding: [80, 80], maxZoom: 20 });
  }
  $('inmDibujo').addEventListener('click', function (ev) { var b = ev.target.closest('button[data-d]'); if (b && DB && DB.boton) DB.boton(b.dataset.d); });
  function datosForma(pts) {
    var r = areaYLados(pts), c = pts.reduce(function (a, p) { return [a[0] + p.lat / pts.length, a[1] + p.lng / pts.length]; }, [0, 0]);
    var d = {}; d[COL_V] = pts.map(function (p) { return p.lat.toFixed(7) + ',' + p.lng.toFixed(7); }).join('; ');
    d['Lados m'] = r.lados.map(function (x) { return x.toFixed(2); }).join('; ');
    d['Área m²'] = r.area.toFixed(1);
    return { datos: d, centro: c };
  }
  function corregirForma(cod) {
    var o = D.lotes[cod]; if (!o) return;
    var vs = vertices(o[COL_V]);
    if (!vs.length && num(o['Latitud']) !== null) mapa.setView([num(o['Latitud']), num(o['Longitud'])], 19);
    dibujar(vs, { listo: 'Guardar forma', alCancelar: function () { ficha(cod, true); } }, function (pts) {
      var f = datosForma(pts), cambios = f.datos;
      if (num(o['Área m²']) !== null) delete cambios['Área m²'];   // el área escrita (de la partida) manda sobre la dibujada
      if (rol() === 'campo') { var v = {}; v[COL_V] = cambios[COL_V]; cambios = v; }   // campo solo corrige la ubicación
      if (num(o['Latitud']) === null) { cambios['Latitud'] = f.centro[0].toFixed(7); cambios['Longitud'] = f.centro[1].toFixed(7); }
      pedir('guardar', { proyecto: HOJA, codigo: cod, cambios: cambios }).then(function (r) {
        actualizarLocal(r.lote); refichar(cod, false);
        eq().aviso('Forma de ' + cod + ' guardada · ' + f.datos['Área m²'] + ' m²', 'ok');
      }).catch(function (e) { eq().aviso(e.message, 'error'); refichar(cod); });
    });
  }
  /** Nuevo inmueble: 1) clic donde está · 2) forma (opcional) · 3) dirección automática · 4) cajón con los datos. */
  function nuevo() {
    if (!D) return cargar(nuevo);
    iniciarMapa(); cerrarFicha(); terminarDibujo(); quitarPin();
    setTimeout(function () { mapa.invalidateSize(); }, 50);
    DB = { capa: L.layerGroup().addTo(mapa) };
    $('inmMapa').classList.add('dibujando'); mapa.doubleClickZoom.disable();
    barra('<span><b>1.</b> Acércate y haz clic donde está el inmueble</span><button type="button" class="btn mini" data-d="cancelar">Cancelar</button>');
    DB.boton = function () { terminarDibujo(); };
    DB.clic = function (ll) {
      terminarDibujo();
      if (mapa.getZoom() < 18) mapa.setView(ll, 19);
      PIN = L.marker(ll, { icon: pin('#E3141C', 'lleno', true), zIndexOffset: 2000 }).addTo(mapa);
      dibujar([], { paso: '<b>2.</b> (opcional) ', listo: 'Listo →', saltar: 'Sin forma →', alCancelar: quitarPin }, function (pts) {
        quitarPin();
        var extra = {}, centro = [ll.lat, ll.lng];
        if (pts) { var f = datosForma(pts); extra = f.datos; centro = f.centro; }
        extra['Latitud'] = centro[0].toFixed(7); extra['Longitud'] = centro[1].toFixed(7);
        barra('<span>Buscando la dirección…</span>');
        direccion(centro[0], centro[1]).then(function (dir) {
          barra(''); Object.keys(dir).forEach(function (k) { if (dir[k]) extra[k] = dir[k]; });
          editar(null, extra);
        });
      });
    };
  }
  /** Dirección aproximada con OpenStreetMap (Nominatim): calle, distrito y provincia. Si falla, sigue sin ellos. */
  function direccion(lat, lng) {
    var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 5000);
    return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=es&lat=' + lat.toFixed(6) + '&lon=' + lng.toFixed(6), ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var a = (j && j.address) || {};
        var calle = [a.road || a.pedestrian || a.footway || '', a.house_number || ''].join(' ').trim();
        return { 'Dirección': [calle, a.neighbourhood || a.suburb || a.quarter || ''].filter(Boolean).join(', '),
                 'Distrito': (a.city_district || a.town || a.city || a.village || '').replace(/^Distrito de /, ''),
                 'Provincia': (a.county || a.state_district || '').replace(/^Provincia de /, '') };
      }).catch(function () { return {}; }).then(function (d) { clearTimeout(t); return d; });
  }

  ['inmOp', 'inmTipo', 'inmEstado', 'inmLegal'].forEach(function (id) { $(id).addEventListener('input', function () { sel = ''; cerrarFicha(); }); });
  var tBusca = 0;   // el buscador espera a que termines de escribir (no redibuja el mapa en cada letra)
  $('inmTxt').addEventListener('input', function () { clearTimeout(tBusca); tBusca = setTimeout(function () { sel = ''; cerrarFicha(); }, 250); });
  // filtro «Según el PDU»: calcula una vez la zona de cada inmueble (lee las teselas) y luego filtra
  var pduPedido = 0;   // solo vale la última elección del filtro
  $('inmPDUFiltro').addEventListener('change', function () {
    var v = this.value, n = ++pduPedido; sel = '';
    if (!v) { pduFiltro = ''; cerrarFicha(); return; }
    $('inmLista').innerHTML = '<p class="inm-vacio">Revisando cada inmueble en los planos del PDU…</p>';
    cargarPDU().then(zonasInmuebles).then(function () { if (n !== pduPedido) return; pduFiltro = v; cerrarFicha(); })
      .catch(function () { if (n !== pduPedido) return; eq().aviso('No se pudieron leer las capas del PDU', 'error'); pduFiltro = ''; $('inmPDUFiltro').value = ''; cerrarFicha(); });
  });
  $('inmLista').addEventListener('click', function (ev) { var it = ev.target.closest('.inm-item'); if (it) ficha(it.dataset.cod); });
  $('inmNuevo').addEventListener('click', nuevo);
  document.getElementById('btnRefrescar').addEventListener('click', function () { if (!$('vista-inmuebles').hidden) cargar(); });

  // ───────────── galería grande (visor oscuro con marca de agua) ─────────────
  var ICO = {
    area: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    casa: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    cama: '<path d="M3 18V7M21 18v-5H3"/><path d="M7 13v-2a2 2 0 0 1 2-2h3v4"/><path d="M12 9h6a3 3 0 0 1 3 3"/>',
    bano: '<path d="M4 12h16v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M6 12V6a2 2 0 0 1 4 0"/>',
    piso: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    frente: '<path d="M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3"/>'
  };
  function datoGal(o) {
    var d = [], a = num(o['Área m²']), ac = num(o['Área construida m²']);
    if (a !== null) d.push(['area', a + ' m²', 'Área']);
    if (ac !== null && ac !== a) d.push(['casa', ac + ' m²', 'Construida']);
    if (num(o['Dormitorios']) !== null) d.push(['cama', o['Dormitorios'], 'Dorms.']);
    if (num(o['Baños']) !== null) d.push(['bano', o['Baños'], 'Baños']);
    if (o['Piso (nivel)']) d.push(['piso', /^\d+$/.test(String(o['Piso (nivel)'])) ? o['Piso (nivel)'] + '°' : o['Piso (nivel)'], 'Piso']);
    else if (num(o['Pisos']) !== null) d.push(['piso', o['Pisos'], o['Pisos'] == 1 ? 'Piso' : 'Pisos']);
    if (d.length < 4 && num(o['Frente m']) !== null) d.push(['frente', o['Frente m'] + ' m', 'Frente']);
    return d.slice(0, 4);
  }
  var G = null;   // { cod, fotos, i, zoom, x, y }
  function galeriaDom() {
    if ($('galeria')) return $('galeria');
    var g = document.createElement('div');
    g.id = 'galeria'; g.className = 'gal'; g.hidden = true; g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', 'Galería de fotos');
    g.innerHTML = '<div class="gal-arriba"><button type="button" class="gal-b" data-g="cerrar" title="Cerrar (Esc)">✕</button><span class="gal-cuenta" id="galCuenta"></span>' +
      '<span class="gal-der"><button type="button" class="gal-b" data-g="mas" title="Acercar (+)">＋</button><button type="button" class="gal-b" data-g="menos" title="Alejar (−)">−</button>' +
      '<button type="button" class="gal-b" data-g="pantalla" title="Pantalla completa">⛶</button></span></div>' +
      '<aside class="gal-lado" id="galLado"></aside>' +
      '<div class="gal-escena" id="galEscena"><div class="gal-marco" id="galMarco"></div></div>' +
      '<button type="button" class="gal-flecha izq" data-g="ant" title="Anterior (←)">‹</button><button type="button" class="gal-flecha der" data-g="sig" title="Siguiente (→)">›</button>' +
      '<div class="gal-tiras" id="galTiras"></div>';
    document.body.appendChild(g);
    g.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-g]'); if (!b) { if (ev.target === $('galEscena')) cerrarGaleria(); return; }
      var a = b.dataset.g;
      if (a === 'cerrar') cerrarGaleria();
      else if (a === 'ant') verFoto(G.i - 1);
      else if (a === 'sig') verFoto(G.i + 1);
      else if (a === 'mas') zoomGal(G.zoom * 1.5);
      else if (a === 'menos') zoomGal(G.zoom / 1.5);
      else if (a === 'pantalla') { if (document.fullscreenElement) document.exitFullscreen(); else if (g.requestFullscreen) g.requestFullscreen(); }
      else if (a === 'tira') verFoto(Number(b.dataset.i));
    });
    // arrastrar cuando hay zoom; rueda para acercar; doble clic alterna
    var esc_ = $('galEscena'), arr = null;
    esc_.addEventListener('wheel', function (ev) { ev.preventDefault(); zoomGal(G.zoom * (ev.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });
    esc_.addEventListener('dblclick', function () { zoomGal(G.zoom > 1 ? 1 : 2.2); });
    esc_.addEventListener('pointerdown', function (ev) { if (G.zoom <= 1) return; arr = { x: ev.clientX - G.x, y: ev.clientY - G.y }; esc_.setPointerCapture(ev.pointerId); esc_.classList.add('arrastra'); });
    esc_.addEventListener('pointermove', function (ev) { if (!arr) return; G.x = ev.clientX - arr.x; G.y = ev.clientY - arr.y; aplicarZoom(); });
    esc_.addEventListener('pointerup', function () { arr = null; esc_.classList.remove('arrastra'); });
    // deslizar con el dedo
    var tx = null;
    esc_.addEventListener('touchstart', function (ev) { tx = G.zoom <= 1 && ev.touches.length === 1 ? ev.touches[0].clientX : null; }, { passive: true });
    esc_.addEventListener('touchend', function (ev) { if (tx === null) return; var d = ev.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) verFoto(G.i + (d < 0 ? 1 : -1)); tx = null; });
    return g;
  }
  function galeria(cod, i) {
    var o = D && D.lotes[cod]; if (!o) return;
    var fs = fotosDe(cod).filter(function (f) { return f.desc !== 'Croquis'; }); if (!fs.length) return;
    var g = galeriaDom();
    G = { cod: cod, fotos: fs, i: 0, zoom: 1, x: 0, y: 0 };
    var c = COLOR[o['Tipo']] || '#888';
    $('galLado').innerHTML = '<img class="gal-logo" src="img/logo-casaperu-blanco.png" alt="CASAPERU">' +
      '<div class="gal-datos">' + datoGal(o).map(function (d) {
        return '<div class="gal-dato"><svg viewBox="0 0 24 24">' + ICO[d[0]] + '</svg><div><b>' + esc(d[1]) + '</b><span>' + esc(d[2]) + '</span></div></div>';
      }).join('') + '</div>' +
      '<div class="gal-pie"><span class="inm-chip" style="background:' + c + '">' + esc(o.codigo) + '</span><span class="inm-chip" style="background:#3a3b40">' + esc(o['Operación'] || '') + '</span>' +
      '<h3>' + esc(o['Título'] || o['Tipo'] || '') + '</h3><div class="gal-precio">' + esc(precio(o) || '') + '</div>' +
      '<small>' + esc([o['Dirección'], o['Distrito']].filter(Boolean).join(', ')) + '</small></div>';
    $('galTiras').innerHTML = fs.length > 1 ? fs.map(function (f, k) {
      return '<button type="button" data-g="tira" data-i="' + k + '" class="' + (f.tipo === 'Video' ? 'v' : '') + '">' +
        (f.tipo === 'Video' ? '▶' : '<img loading="lazy" src="' + esc(f.mini) + '" alt="">') + '</button>';
    }).join('') : '';
    g.classList.toggle('una', fs.length < 2);
    g.hidden = false; document.body.classList.add('sin-scroll');
    verFoto(i || 0);
  }
  function verFoto(i) {
    var n = G.fotos.length; G.i = (i + n) % n; G.zoom = 1; G.x = 0; G.y = 0;
    var f = G.fotos[G.i], m = $('galMarco');
    m.innerHTML = f.tipo === 'Video'
      ? '<iframe src="' + esc(f.url) + '" allow="autoplay; fullscreen" allowfullscreen></iframe>'
      : '<img src="' + esc(f.url || f.mini) + '" alt="' + esc(f.desc || '') + '" draggable="false"><img class="gal-marca" src="img/logo-casaperu-blanco.png" alt="" aria-hidden="true">';
    var im = m.querySelector('img'); if (im) { m.classList.add('cargando'); im.onload = im.onerror = function () { m.classList.remove('cargando'); }; }
    $('galCuenta').textContent = (G.i + 1) + ' / ' + n + (f.desc ? ' · ' + f.desc : '') + (f.pub === false ? ' · 🔒 privada' : '');
    $('galTiras').querySelectorAll('button').forEach(function (b, k) { b.classList.toggle('activa', k === G.i); if (k === G.i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    aplicarZoom();
    // precarga la siguiente
    var s = G.fotos[(G.i + 1) % n]; if (s && s.tipo !== 'Video') { var p = new Image(); p.src = s.url || s.mini; }
  }
  function zoomGal(z) { if (!G) return; G.zoom = Math.min(5, Math.max(1, z)); if (G.zoom === 1) { G.x = 0; G.y = 0; } aplicarZoom(); }
  function aplicarZoom() {
    var m = $('galMarco'); if (!m) return;
    m.style.transform = 'translate(' + G.x + 'px,' + G.y + 'px) scale(' + G.zoom + ')';
    $('galEscena').classList.toggle('zoom', G.zoom > 1);
  }
  function cerrarGaleria() {
    var g = $('galeria'); if (!g || g.hidden) return;
    if (document.fullscreenElement) document.exitFullscreen();
    g.hidden = true; $('galMarco').innerHTML = ''; document.body.classList.remove('sin-scroll'); G = null;
  }

  // ───────────── mapa ampliado (pantalla completa con la ficha al costado) ─────────────
  function ampliar(si) {
    var g = document.querySelector('.inm-grid'); if (!g) return;
    si = si === undefined ? !g.classList.contains('amplio') : si;
    g.classList.toggle('amplio', si); document.body.classList.toggle('sin-scroll', si);
    var b = document.querySelector('.ctl-ampliar'); if (b) { b.innerHTML = si ? '✕' : '⤢'; b.title = si ? 'Salir de pantalla grande (Esc)' : 'Ampliar mapa'; }
    setTimeout(function () { if (mapa) mapa.invalidateSize({ pan: false }); }, 60);
  }
  function controlAmpliar() {
    var C = L.Control.extend({ options: { position: 'topleft' }, onAdd: function () {
      var d = L.DomUtil.create('div', 'leaflet-bar');
      var a = L.DomUtil.create('a', 'ctl-ampliar', d); a.href = '#'; a.role = 'button'; a.innerHTML = '⤢'; a.title = 'Ampliar mapa';
      L.DomEvent.on(a, 'click', function (e) { L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); ampliar(); });
      return d;
    } });
    new C().addTo(mapa);
  }
  document.addEventListener('keydown', function (ev) {
    var g = $('galeria');
    if (g && !g.hidden) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrarGaleria(); }
      else if (ev.key === 'ArrowLeft') verFoto(G.i - 1);
      else if (ev.key === 'ArrowRight') verFoto(G.i + 1);
      else if (ev.key === '+' || ev.key === '=') zoomGal(G.zoom * 1.5);
      else if (ev.key === '-') zoomGal(G.zoom / 1.5);
      return;
    }
    if (ev.key === 'Escape' && $('cajon').hidden && document.querySelector('.inm-grid.amplio')) { ev.preventDefault(); ampliar(false); }
  }, true);

  window.NP_INM = {
    abrir: function () {
      iniciarMapa();
      setTimeout(function () { if (mapa) mapa.invalidateSize(); }, 50);
      if (!D) cargar(); else pintar(!!sel);
    },
    nuevo: nuevo,
    pdu: datosPDU,
    reset: function () {   // al cerrar sesión: nada de la sesión anterior queda en memoria ni en pantalla
      cerrarGaleria(); ampliar(false); terminarDibujo(); quitarPin();
      GEN++; cargando = false; pduPedido++;
      D = null; sel = ''; esperan = []; marcas = {}; ZONAS = {}; pduFiltro = ''; if ($('inmPDUFiltro')) $('inmPDUFiltro').value = '';
      if (capa) capa.clearLayers();
      $('inmFicha').innerHTML = ''; $('inmFicha').hidden = true; $('inmLista').hidden = false; $('inmLista').innerHTML = ''; $('inmCuenta').textContent = '';
    },
    ficha: function (cod) { if (!D) cargar(function () { ficha(cod); }); else ficha(cod); },
    precargar: function (cb) { if (D) { if (cb) cb(); } else cargar(cb); },
    ultimos: function (n) {
      if (!D) return null;
      return Object.keys(D.lotes).map(function (k) { return D.lotes[k]; })
        .sort(function (a, b) { return String(b['Actualizado'] || '').localeCompare(String(a['Actualizado'] || '')); }).slice(0, n || 6)
        .map(function (o) {
          return { codigo: o.codigo, titulo: o['Título'] || (o['Tipo'] + ' en ' + String(o['Operación'] || '').toLowerCase()),
                   detalle: [o.codigo, o['Tipo'], o['Operación'], o['Distrito']].filter(Boolean).join(' · '), precio: precio(o) };
        });
    }
  };
  // si la sesión ya estaba abierta (recarga), equipo.js pintó Inicio antes de que existiera este archivo
  if (eq() && eq().ses()) window.NP_INM.precargar(eq().pintarInicio);
})();
