/* Panel del equipo · pestaña «Inmuebles»: mapa OpenStreetMap (Leaflet) con los terrenos, casas, departamentos,
   cuartos y tiendas registrados desde la app (hoja INMUEBLES). Color = tipo · relleno = venta · borde = alquiler ·
   punteado = anticresis. Clic → ficha con fotos, croquis, medidas, entorno y estado legal. */
(function () {
  'use strict';
  var COLOR = { 'Terreno': '#FF6A00', 'Casa': '#1E5BD8', 'Departamento': '#7B2FBE', 'Cuarto': '#12A5A5', 'Tienda / local': '#E3141C',
                'Oficina': '#555A64', 'Almacén / galpón': '#555A64', 'Otro': '#8A8F99' };
  var GRUPOS = [
    ['Ubicación', ['Dirección', 'Distrito', 'Provincia', 'Referencia', 'Latitud', 'Longitud', 'Precisión GPS m']],
    ['Medidas', ['Lados m', 'Frente m', 'Fondo m', 'Lado derecho m', 'Lado izquierdo m', 'Área m²', 'Área construida m²', 'Topografía', 'Forma del terreno']],
    ['Características', ['Pisos', 'Piso (nivel)', 'Dormitorios', 'Baños', 'Cochera', 'Antigüedad años', 'Material', 'Conservación', 'Amoblado',
      'Ascensor', 'Mantenimiento S/', 'Estacionamiento', 'Depósito', 'Áreas comunes', 'Frente comercial m', 'Uso permitido',
      'Licencia de funcionamiento', 'ITSE Defensa Civil', 'Luz trifásica', 'Baño propio']],
    ['Condiciones', ['Garantía meses', 'Adelanto meses', 'Plazo meses', 'Servicios incluidos', 'Mascotas', 'Disponible desde', 'Negociable', 'Comisión %']],
    ['Entorno y servicios', ['Vía', 'Vereda', 'Alumbrado', 'Agua', 'Luz', 'Desagüe', 'Internet', 'Cerca de', 'Líneas de transporte']],
    ['Legal', ['Semáforo legal', 'Título SUNARP', 'N° partida', 'Libre de cargas', 'Predial al día', 'Habilitación urbana', 'Posesión / COFOPRI',
      'Declaratoria de fábrica', 'Licencia / conformidad de obra', 'Independizado', 'Reglamento interno', 'Contrato con allanamiento', 'Linderos claros', 'Notas legales']],
    ['Propietario (privado)', ['Propietario', 'Cel. propietario', 'DNI propietario', 'Exclusividad', 'Autorización firmada', 'Notas']],
    ['Registro', ['Captado por', 'Asesor', 'Actualizado', 'Por']]
  ];
  var $ = function (id) { return document.getElementById(id); };
  var D = null, mapa = null, capa = null, marcas = {}, sel = '', cargando = false;

  function eq() { return window.NP_EQ; }
  function esc(v) { return eq().esc(v); }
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
  function portada(cod) { return fotosDe(cod).filter(function (f) { return f.desc !== 'Croquis' && f.pub !== false; })[0]; }

  function cargar() {
    if (cargando) return; cargando = true;
    $('inmLista').innerHTML = '<p class="inm-vacio">Cargando inmuebles…</p>';
    eq().api('privado', { proyecto: 'INMUEBLES' }).then(function (r) {
      if (!r.ok) throw new Error(/No existe la hoja/.test(r.error || '') ? 'Todavía no hay inmuebles: se registran desde la app (＋ Nuevo → Registrar inmueble).' : r.error);
      D = r; pintarFiltros(); pintar();
    }).catch(function (e) { $('inmLista').innerHTML = '<p class="inm-vacio">' + esc(e.message) + '</p>'; })
      .then(function () { cargando = false; });
  }

  function iniciarMapa() {
    if (mapa || !window.L) return;
    mapa = L.map('inmMapa', { zoomControl: true }).setView([-15.8402, -70.0219], 13);
    var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
    var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 17, attribution: '© Esri' });
    L.control.layers({ 'Mapa': osm, 'Satélite': sat }).addTo(mapa);
    capa = L.layerGroup().addTo(mapa);
  }

  function pintarFiltros() {
    var tipos = Object.keys(COLOR), s = $('inmTipo'), v = s.value;
    s.innerHTML = '<option value="">Todos</option>' + tipos.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join(''); s.value = v;
    $('inmLeyenda').innerHTML = tipos.filter(function (t) { return t !== 'Almacén / galpón'; }).map(function (t) {
      return '<span><i style="background:' + COLOR[t] + '"></i>' + esc(t === 'Oficina' ? 'Oficina / almacén' : t) + '</span>';
    }).join('') + '<span><i style="background:#555"></i>Venta</span><span><i class="borde"></i>Alquiler</span><span><i class="punteado"></i>Anticresis</span>';
  }

  function filtrados() {
    var op = $('inmOp').value, ti = $('inmTipo').value, es = $('inmEstado').value, le = $('inmLegal').value, q = $('inmTxt').value.trim().toLowerCase();
    return Object.keys((D && D.lotes) || {}).map(function (k) { return D.lotes[k]; }).filter(function (o) {
      if (op && o['Operación'] !== op) return false;
      if (ti && o['Tipo'] !== ti) return false;
      if (es && o['Estado'] !== es) return false;
      if (le && o['Semáforo legal'] !== le) return false;
      if (q && [o.codigo, o['Título'], o['Dirección'], o['Distrito'], o['Captado por'], o['Asesor']].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return String(b['Actualizado'] || '').localeCompare(String(a['Actualizado'] || '')); });
  }

  function pintar() {
    iniciarMapa();
    var l = filtrados();
    $('inmCuenta').textContent = '· ' + l.length;
    if (capa) capa.clearLayers();
    marcas = {};
    var pts = [];
    l.forEach(function (o) {
      var la = num(o['Latitud']), lo = num(o['Longitud']); if (la === null || lo === null || !capa) return;
      var c = COLOR[o['Tipo']] || '#8A8F99', op = o['Operación'];
      var m = L.circleMarker([la, lo], {
        radius: 10, color: c, weight: op === 'Venta' ? 2 : 4, fillColor: op === 'Venta' ? c : '#fff', fillOpacity: op === 'Venta' ? 0.9 : 1,
        dashArray: op === 'Anticresis' ? '4 4' : null
      }).addTo(capa);
      m.bindTooltip('<b>' + esc(o.codigo) + '</b> · ' + esc(o['Tipo']) + ' en ' + esc(String(op || '').toLowerCase()) + '<br>' + esc(precio(o)));
      m.on('click', function () { ficha(o.codigo); });
      // forma dibujada en el celular: el polígono real del terreno (se ve al acercar)
      var vs = vertices(o['Vértices (lat,lng; …)']);
      if (vs.length >= 3) {
        L.polygon(vs, { color: c, weight: 2, fillColor: c, fillOpacity: op === 'Venta' ? 0.35 : 0.12, dashArray: op === 'Anticresis' ? '4 4' : null })
          .addTo(capa).on('click', function () { ficha(o.codigo); });
        m.bringToFront();
      }
      marcas[o.codigo] = m; pts.push([la, lo]);
    });
    if (pts.length && mapa && !sel) mapa.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
    $('inmLista').innerHTML = l.length ? l.map(function (o) {
      var f = portada(o.codigo), c = COLOR[o['Tipo']] || '#888';
      return '<div class="inm-item' + (o.codigo === sel ? ' sel' : '') + '" data-cod="' + esc(o.codigo) + '">' +
        (f ? '<img loading="lazy" src="' + esc(f.mini) + '" alt="">' : '<div class="sinfoto"></div>') +
        '<div><span class="inm-chip" style="background:' + c + '">' + esc(o.codigo) + '</span><span class="inm-chip" style="background:#444">' + esc(o['Operación'] || '') + '</span>' +
        '<b>' + esc(o['Título'] || o['Tipo']) + '</b><small>' + esc(precio(o)) + (num(o['Área m²']) ? ' · ' + esc(o['Área m²']) + ' m²' : '') + '</small>' +
        '<small>' + esc([o['Dirección'], o['Distrito']].filter(Boolean).join(', ')) + '</small>' +
        '<small>' + esc(o['Semáforo legal'] || '') + ' · captó ' + esc(eq().nombreDe(o['Captado por'])) + '</small></div></div>';
    }).join('') : '<p class="inm-vacio">No hay inmuebles con esos filtros.</p>';
    if (sel && !(D.lotes || {})[sel]) cerrarFicha();
  }

  function ficha(cod) {
    var o = D.lotes[cod]; if (!o) return;
    sel = cod;
    var fs = fotosDe(cod), croq = fs.filter(function (f) { return f.desc === 'Croquis'; })[0], c = COLOR[o['Tipo']] || '#888';
    var h = '<button class="btn" id="inmVolver">← Lista</button>' +
      '<div style="margin-top:10px"><span class="inm-chip" style="background:' + c + '">' + esc(o.codigo) + '</span>' +
      '<span class="inm-chip" style="background:#444">' + esc(o['Tipo'] === 'Otro' && o['Tipo (otro)'] ? o['Tipo (otro)'] : o['Tipo']) + ' · ' + esc(o['Operación']) + '</span>' +
      '<span class="inm-chip" style="background:#6b6b70">' + esc(o['Estado'] || '') + '</span></div>' +
      '<h3>' + esc(o['Título'] || '') + '</h3><div class="precio">' + esc(precio(o)) + '</div>' +
      (o['Descripción'] ? '<p>' + esc(o['Descripción']) + '</p>' : '') +
      (croq ? '<div class="inm-croquis"><a href="' + esc(croq.enlace) + '" target="_blank" rel="noopener"><img src="' + esc(croq.url) + '" alt="Croquis"></a></div>' : '') +
      '<div class="inm-fotos">' + fs.filter(function (f) { return f.desc !== 'Croquis'; }).map(function (f) {
        return '<a href="' + esc(f.enlace) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(f.mini) + '" alt=""><span>' + (f.pub === false ? '🔒 ' : '') + esc(f.desc) + '</span></a>';
      }).join('') + '</div>';
    GRUPOS.forEach(function (g) {
      var filas = g[1].filter(function (k) { return o[k] !== undefined && o[k] !== null && String(o[k]) !== ''; });
      if (!filas.length) return;
      h += '<div class="inm-grupo"><h4>' + esc(g[0]) + '</h4><dl>' + filas.map(function (k) {
        var v = k === 'Captado por' || k === 'Asesor' ? eq().nombreDe(o[k]) : o[k];
        return '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>';
      }).join('') + '</dl></div>';
    });
    if (num(o['Latitud']) !== null) h += '<p style="margin-top:12px"><a class="btn" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=' +
      encodeURIComponent(o['Latitud']) + '&mlon=' + encodeURIComponent(o['Longitud']) + '#map=18/' + encodeURIComponent(o['Latitud']) + '/' + encodeURIComponent(o['Longitud']) + '">📍 Abrir en el mapa</a></p>';
    $('inmFicha').innerHTML = h; $('inmFicha').hidden = false; $('inmLista').hidden = true;
    $('inmVolver').onclick = cerrarFicha;
    var m = marcas[cod], vs = vertices(o['Vértices (lat,lng; …)']);
    if (m && mapa) {
      if (vs.length >= 3) mapa.fitBounds(vs, { padding: [60, 60], maxZoom: 19 }); // se ve la forma real del terreno
      else mapa.setView(m.getLatLng(), Math.max(mapa.getZoom(), 16));
      m.openTooltip();
    }
  }
  function cerrarFicha() { sel = ''; $('inmFicha').hidden = true; $('inmLista').hidden = false; pintar(); }

  ['inmOp', 'inmTipo', 'inmEstado', 'inmLegal', 'inmTxt'].forEach(function (id) { $(id).addEventListener('input', function () { sel = ''; cerrarFicha(); }); });
  $('inmLista').addEventListener('click', function (ev) { var it = ev.target.closest('.inm-item'); if (it) ficha(it.dataset.cod); });
  document.getElementById('btnRefrescar').addEventListener('click', function () { if (!$('vista-inmuebles').hidden) cargar(); });

  window.NP_INM = {
    abrir: function () {
      iniciarMapa();
      setTimeout(function () { if (mapa) mapa.invalidateSize(); }, 50);
      if (!D) cargar(); else pintar();
    }
  };
})();
