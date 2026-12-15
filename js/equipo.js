/* CASAPERU · Panel del equipo (PC: administrador y agentes; cada rol ve lo suyo)
 * Habla con el mismo backend de Apps Script que la app (acciones: login, equipo, resumen, actividades, asignarTarea,
 * actualizarTarea, guardarMiembro, clientes, privado, salir). Contrato: app/API.md.
 * Pruebas locales: equipo.html?api=http://localhost:8361 (simulador herramientas/simular_appscript.py).
 * El token vive solo en sessionStorage (se borra al cerrar la pestaña). Sin sesión no se pide ni se dibuja ningún dato.
 */
(function () {
  'use strict';
  var API_PROD = 'https://script.google.com/macros/s/AKfycbyHvnMwj1FkK6VVL5CaveDeOQh58pw8RivU3ea387KQQ0_vl5hRPaXA2Rha5ZwqUjofAw/exec';
  var params = new URLSearchParams(location.search);
  // ?api= solo en una copia local (simulador). Publicado SIEMPRE va a producción: un enlace con ?api=<otro servidor>
  // no puede robar contraseñas.
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var API = (LOCAL && params.get('api')) || API_PROD;
  var CLAVE_SES = 'casaperu_equipo_ses';
  var CADA = 60 * 1000;            // tareas, equipo y KPIs (respeta los límites del backend: 60 llamadas / 10 min por acción)
  var CADA_LENTO = 5 * 60 * 1000;  // clientes y lotes (límite 20 / 10 min)
  var ESTADOS = ['Pendiente', 'En curso', 'Reprogramado', 'Hecho', 'Cancelado'];
  var TITULOS = { inicio: 'Inicio', tablero: 'Tareas', inmuebles: 'Inmuebles', lotes: 'Lotes', clientes: 'Clientes', equipo: 'Equipo' };
  var ETQ_LOTE = { disponible: 'Disponible', separado: 'Separado', vendido: 'Vendido', cuotas: 'A cuotas', nodisponible: 'No disponible' };

  var S = { ses: null, equipo: [], acts: [], opciones: {}, resumen: null, clientes: null, lotes: null, vista: 'inicio',
            tLento: 0, timer: 0, idemAsignar: '', editando: null, gen: 0 };
  var $ = function (id) { return document.getElementById(id); };

  // ───────────── utilidades ─────────────
  function esc(v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function hoy() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function soles(n) { return 'S/ ' + Number(n || 0).toLocaleString('es-PE', { maximumFractionDigits: 0 }); }
  function fechaCorta(f) { if (!f) return ''; var p = String(f).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : String(f); }
  function nombreDe(usuario) {
    var m = S.equipo.filter(function (x) { return x.usuario === String(usuario || '').toLowerCase(); })[0];
    return m ? (m.apodo || m.nombre) : String(usuario || '');
  }

  /** POST text/plain (sin preflight CORS); fetch sigue solo la redirección 302 de Apps Script. */
  function api(accion, datos) {
    var cuerpo = Object.assign({ accion: accion, desde: 'panel' }, datos || {});
    if (S.ses && accion !== 'login') cuerpo.token = S.ses.token;
    var gen = S.gen;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('El servidor respondió ' + r.status); return r.json(); })
      .then(function (j) {
        if (gen !== S.gen) return new Promise(function () {});        // respuesta de una sesión ya cerrada: se descarta
        if (j && j.ok === false && /Sesión vencida|se cerró tu sesión/.test(j.error || '')) { cerrarSesion(j.error); throw new Error(j.error); }
        return j;
      });
  }
  function aviso(txt, tipo) {
    var a = $('aviso'); if (!txt) { a.hidden = true; return; }
    a.textContent = txt; a.className = 'aviso ' + (tipo || ''); a.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { a.hidden = true; }, tipo === 'error' ? 8000 : 4000);
  }

  // ───────────── sesión ─────────────
  function guardarSesion(s) { S.ses = s; if (s) sessionStorage.setItem(CLAVE_SES, JSON.stringify(s)); else sessionStorage.removeItem(CLAVE_SES); }
  function cerrarSesion(motivo) {
    S.gen++;                                                          // invalida las respuestas que aún estén en camino
    clearInterval(S.timer); S.timer = 0;
    if ($('dlgTarea').open) $('dlgTarea').close();
    S.editando = null;
    cerrarCajon(true);
    if (window.NP_INM && window.NP_INM.reset) window.NP_INM.reset();
    guardarSesion(null);
    S.equipo = []; S.acts = []; S.resumen = null; S.clientes = null; S.lotes = null;
    ['kpis', 'tablero', 'tablaEquipo', 'tablaClientes', 'tablaLotes', 'etapas', 'barraLotes'].forEach(function (id) { $(id).innerHTML = ''; });
    $('panel').hidden = true; $('ingreso').hidden = false;
    var e = $('errIngreso'); if (motivo) { e.textContent = motivo; e.hidden = false; } else e.hidden = true;
    $('inClave').value = ''; $('inClave').type = 'password'; $('verClave').classList.remove('visible'); $('inUsuario').focus();
  }
  function entrar(s) {
    guardarSesion(s);
    $('ingreso').hidden = true; $('panel').hidden = false;
    $('quien').textContent = (s.apodo || s.nombre) + ' · ' + s.rol;
    $('yoAvatar').textContent = String(s.apodo || s.nombre || '?').charAt(0).toUpperCase();
    // agentes (asesor / campo): Tareas propias, Lotes e Inmuebles. Equipo y Clientes son del administrador.
    // (el servidor igual filtra: cada agente solo recibe sus tareas y los datos privados de lo suyo)
    var admin = s.rol === 'admin';
    document.body.classList.toggle('rol-admin', admin);
    document.body.classList.toggle('rol-campo', s.rol === 'campo');   // campo no asigna tareas (el servidor lo rechaza)
    document.querySelectorAll('.pestana').forEach(function (b) { b.hidden = !admin && (b.dataset.vista === 'equipo' || b.dataset.vista === 'clientes'); });
    document.querySelectorAll('[data-atajo="cliente"]').forEach(function (b) { b.hidden = !admin && s.rol !== 'asesor'; });
    cambiarVista(!admin && (S.vista === 'equipo' || S.vista === 'clientes') ? 'inicio' : S.vista);
    $('asFecha').value = hoy();
    S.idemAsignar = uuid();
    refrescar(true);
    clearInterval(S.timer);
    S.timer = setInterval(function () { if (!document.hidden) refrescar(false); }, CADA);
  }

  $('formIngreso').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var b = $('btnIngresar'), e = $('errIngreso');
    b.disabled = true; b.textContent = 'Ingresando…'; e.hidden = true;
    api('login', { usuario: $('inUsuario').value.trim(), clave: $('inClave').value })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error || 'No se pudo ingresar');
        entrar({ token: r.token, usuario: r.usuario, nombre: r.nombre, apodo: r.apodo || '', rol: r.rol });
      })
      .catch(function (err) { e.textContent = err.message === 'Failed to fetch' ? 'Sin conexión con el servidor' : err.message; e.hidden = false; })
      .then(function () { b.disabled = false; b.textContent = 'Ingresar'; });
  });
  $('verClave').addEventListener('click', function () {   // ojito: mostrar / ocultar la contraseña
    var c = $('inClave'), ver = c.type === 'password';
    c.type = ver ? 'text' : 'password';
    this.classList.toggle('visible', ver);
    this.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña'); this.title = this.getAttribute('aria-label');
    c.focus();
  });
  $('btnSalir').addEventListener('click', function () {
    var t = S.ses && S.ses.token;
    if (t) api('salir').catch(function () {});
    cerrarSesion('');
  });
  $('btnRefrescar').addEventListener('click', function () { refrescar(true); });

  // ───────────── carga ─────────────
  function refrescar(todo) {
    if (!S.ses) return Promise.resolve();
    var lento = todo || Date.now() - S.tLento > CADA_LENTO;
    var p = [
      api('equipo').then(function (r) { if (!r.ok) throw new Error(r.error); S.equipo = r.equipo || []; }),
      api('resumen').then(function (r) { if (!r.ok) throw new Error(r.error); S.resumen = r; }),
      api('actividades', { filtro: { desde: haceDias(60) } }).then(function (r) { if (!r.ok) throw new Error(r.error); S.acts = r.actividades || []; S.opciones = r.opciones || {}; })
    ];
    if (lento && (S.vista === 'clientes' || S.clientes)) p.push(cargarClientes());
    if (lento && (S.vista === 'lotes' || S.lotes)) p.push(cargarLotes());
    if (lento) S.tLento = Date.now();
    return Promise.all(p).then(function () {
      if (!S.ses) return;
      pintarTodo(); if (S.vista === 'inicio') pintarInicio();
      $('actualizado').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
    }).catch(function (err) { if (S.ses) aviso('No se pudo actualizar: ' + err.message, 'error'); });
  }
  function haceDias(n) { var d = new Date(Date.now() - n * 864e5); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function cargarClientes() {
    return api('clientes', { filtro: {} }).then(function (r) { if (!r.ok) throw new Error(r.error); S.clientes = r; if (S.ses) pintarClientes(); });
  }
  function cargarLotes() {
    return api('privado').then(function (r) { if (!r.ok) throw new Error(r.error); S.lotes = r; if (S.ses) { pintarLotes(); if (S.vista === 'inicio') pintarInicio(); } });
  }
  function pintarTodo() { pintarKpis(); pintarSelects(); pintarTablero(); pintarEquipo(); if (S.clientes) pintarClientes(); if (S.lotes) pintarLotes(); }

  // ───────────── KPIs ─────────────
  function pintarKpis() {
    var r = S.resumen; if (!r) return;
    var t = r.tareas, c = r.clientes || {}, l = r.lotes.porEstado, hechasMes = r.porAgente.reduce(function (a, x) { return a + x.hechasMes; }, 0);
    var k = [['Pendientes', t.pendientes, (t['En curso'] || 0) + ' en curso · ' + t.Reprogramado + ' reprogramadas', ''], ['Atrasadas', t.atrasadas, 'fecha vencida', t.atrasadas ? 'alerta' : ''],
             ['Para hoy', t.hoy, r.hoy ? fechaCorta(r.hoy) : '', ''], ['Hechas este mes', hechasMes, t.Hecho + ' en total', 'ok'],
             ['Clientes nuevos', c.nuevosMes || 0, (c.nuevos7d || 0) + ' en 7 días', ''], ['Clientes activos', c.activos || 0, (c.total || 0) + ' en total', ''],
             ['Lotes disponibles', l.disponible, r.lotes.total + ' lotes', 'disp'], ['Separados', l.separado, r.lotes.separacionesVencidas + ' vencidas', r.lotes.separacionesVencidas ? 'alerta' : 'sep'],
             ['Vendidos / cuotas', l.vendido + l.cuotas, l.cuotas + ' a cuotas', 'vend'], ['Cobrado del mes', soles(r.cobradoMes), 'pagos registrados', 'ok']];
    if (!S.ses || S.ses.rol !== 'admin') k = k.filter(function (x) { return !/^(Cobrado|Clientes)/.test(x[0]); });
    $('kpis').innerHTML = k.map(function (x) {
      return '<div class="kpi ' + x[3] + '"><span class="kpi-t">' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></div>';
    }).join('');
  }

  // ───────────── selects que dependen del equipo ─────────────
  function opcionesEquipo(soloActivos) {
    var yo = S.ses || {};
    return S.equipo.filter(function (m) {
      if (soloActivos && m.activo === false) return false;   // la lista reducida de un agente ya viene solo con activos (sin el campo)
      if (!soloActivos || yo.rol === 'admin') return true;
      return m.usuario === yo.usuario || (yo.rol === 'asesor' && m.rol === 'campo');   // a quién puede asignar (igual que el servidor)
    }).map(function (m) {
      return '<option value="' + esc(m.usuario) + '">' + esc((m.apodo ? m.apodo + ' — ' : '') + m.nombre + ' (' + m.rol + ')') + '</option>';
    }).join('');
  }
  function rellenar(sel, html, conservar) { var v = sel.value; sel.innerHTML = html; if (conservar && v) sel.value = v; if (sel.selectedIndex < 0) sel.selectedIndex = 0; }
  function pintarSelects() {
    rellenar($('asResponsable'), opcionesEquipo(true), true);
    rellenar($('filtroAgente'), '<option value="">Todos</option>' + opcionesEquipo(false), true);
    rellenar($('filtroCliAgente'), '<option value="">Todos</option>' + opcionesEquipo(false), true);
    var tipos = S.opciones['Qué'] || ['Otro'];
    if ($('asTipo').options.length !== tipos.length) rellenar($('asTipo'), tipos.map(function (q) { return '<option>' + esc(q) + '</option>'; }).join(''), true);
    if (!$('asTipo').dataset.listo) { $('asTipo').value = 'Otro'; if ($('asTipo').value) $('asTipo').dataset.listo = '1'; }
  }

  // ───────────── tablero de tareas ─────────────
  function tareasFiltradas() {
    var ag = $('filtroAgente').value, txt = $('filtroTexto').value.trim().toLowerCase(), asig = $('filtroAsignadas').checked, lim = haceDias(14);
    return S.acts.filter(function (a) {
      if (ag && String(a.Responsable).toLowerCase() !== ag) return false;
      if (!a.pendiente && String(a.Fecha) < lim) return false;   // lo cerrado: solo las últimas 2 semanas
      if (asig && !(a['Asignado por'] && a['Asignado por'] !== a.nombreResponsable)) return false;
      if (txt && (a['Título'] + ' ' + a['Qué'] + ' ' + a['Código'] + ' ' + a.Cliente + ' ' + a['Resultado / notas'] + ' ' + a.apodoResponsable + ' ' + a.nombreResponsable)
        .toLowerCase().indexOf(txt) < 0) return false;
      return true;
    });
  }
  function pintarTablero() {
    var ts = tareasFiltradas(), prio = { Alta: 0, Media: 1, Baja: 2, '': 1 };
    $('tablero').innerHTML = ESTADOS.map(function (e) {
      var col = ts.filter(function (a) { return a.Estado === e; });
      col.sort(function (a, b) {
        if (a.pendiente) return (prio[a.Prioridad] - prio[b.Prioridad]) || String(a.Fecha + a.Hora).localeCompare(String(b.Fecha + b.Hora));
        return String(b.Fecha + b.Hora).localeCompare(String(a.Fecha + a.Hora));
      });
      return '<div class="columna" data-estado="' + esc(e) + '"><h3>' + esc(e) + ' <span class="cuenta">' + col.length + '</span></h3>' +
        (col.length ? col.slice(0, 150).map(tarjeta).join('') : '<p class="vacio">Nada por aquí</p>') + '</div>';
    }).join('');
  }
  function tarjeta(a) {
    var quien = a.apodoResponsable || a.nombreResponsable || a.Responsable, titulo = a['Título'] || a['Qué'];
    var meta = [esc(a['Qué'])];
    if (a['Código']) meta.push('Lote ' + esc(a['Código']));
    if (a.Cliente) meta.push(esc(a.Cliente));
    if (a['Monto S/']) meta.push(esc(soles(a['Monto S/'])));
    return '<article class="tarjeta' + (a.atrasada ? ' atrasada' : a.Estado === 'En curso' ? ' en-curso' : '') + '" data-id="' + esc(a.ID) + '">' +
      '<div class="t-cab">' + (a.Prioridad ? '<span class="prio p-' + esc(a.Prioridad) + '">' + esc(a.Prioridad) + '</span>' : '<span></span>') +
      '<span class="t-fecha">' + esc(fechaCorta(a.Fecha)) + (a.Hora ? ' ' + esc(a.Hora) : '') + (a.atrasada ? ' · atrasada' : '') + '</span></div>' +
      '<h4>' + esc(titulo) + '</h4><p class="t-meta">' + meta.join(' · ') + '</p>' +
      '<p class="t-quien"><span class="avatar">' + esc(String(quien).charAt(0).toUpperCase()) + '</span>' + esc(quien) +
      (a['Asignado por'] && a['Asignado por'] !== a.nombreResponsable ? '<small> · de ' + esc(a.apodoAsignador || a['Asignado por']) + '</small>' : '') + '</p>' +
      '<div class="t-acc">' + (a.pendiente && a.Estado !== 'En curso' ? '<button class="btn mini curso" data-acc="encurso">▶ En curso</button>' : '') +
      (a.pendiente ? '<button class="btn mini ok" data-acc="hecha">✓ Hecha</button>' : '') +
      '<button class="btn mini" data-acc="editar">Editar</button></div></article>';
  }
  ['filtroAgente', 'filtroTexto', 'filtroAsignadas'].forEach(function (id) { $(id).addEventListener('input', pintarTablero); });
  $('tablero').addEventListener('click', function (ev) {
    var t = ev.target.closest('.tarjeta'); if (!t) return;
    var b = ev.target.closest('button[data-acc]');
    var id = t.dataset.id, a = S.acts.filter(function (x) { return String(x.ID) === id; })[0]; if (!a) return;
    if (!b) return abrirTarea(a);
    if (b.dataset.acc === 'editar') return abrirTarea(a);
    var hecha = b.dataset.acc === 'hecha';
    b.disabled = true;
    api('actualizarTarea', hecha ? { id: a.ID, estado: 'Hecho', nota: 'Cerrada desde el panel' } : { id: a.ID, estado: 'En curso' }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      reemplazar(r.tarea); pintarTablero(); aviso(hecha ? 'Tarea marcada como hecha' : 'Tarea en curso', 'ok'); refrescar(false);
    }).catch(function (err) { b.disabled = false; aviso(err.message, 'error'); });
  });
  function reemplazar(t) { if (!t) return; var i = S.acts.findIndex(function (x) { return x.ID === t.ID; }); if (i >= 0) S.acts[i] = t; else S.acts.push(t); }

  // ───────────── asignar ─────────────
  function abrirAsignar(abrir) {
    var f = $('formAsignar'); f.hidden = !abrir;
    $('btnNuevaTarea').hidden = abrir;
    if (abrir) { $('msgAsignar').textContent = ''; setTimeout(function () { $('asTitulo').focus(); }, 30); }
  }
  $('btnNuevaTarea').addEventListener('click', function () { abrirAsignar(true); });
  $('btnCerrarAsignar').addEventListener('click', function () { abrirAsignar(false); });
  $('formAsignar').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var m = $('msgAsignar'), b = $('btnAsignar');
    b.disabled = true; m.textContent = 'Asignando…'; m.className = 'msg';
    var d = { responsable: $('asResponsable').value, tipo: $('asTipo').value || 'Otro', titulo: $('asTitulo').value.trim(),
              descripcion: $('asDescripcion').value.trim(), fecha: $('asFecha').value, hora: $('asHora').value, prioridad: $('asPrioridad').value,
              lote: $('asLote').value.trim().toUpperCase(), cliente: $('asCliente').value.trim(), idem: S.idemAsignar };
    api('asignarTarea', d).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      S.idemAsignar = uuid();   // la próxima es otra tarea; si falló la red, el reintento usa la misma clave y no duplica
      reemplazar(r.tarea); pintarTablero();
      m.textContent = 'Tarea ' + r.tarea.ID + ' asignada a ' + nombreDe(r.tarea.Responsable); m.className = 'msg ok';
      ['asTitulo', 'asDescripcion', 'asHora', 'asLote', 'asCliente'].forEach(function (id) { $(id).value = ''; });
      refrescar(false);
    }).catch(function (err) { m.textContent = err.message; m.className = 'msg error'; })
      .then(function () { b.disabled = false; });
  });

  // ───────────── editar / reasignar / cerrar ─────────────
  function abrirTarea(a) {
    S.editando = a;
    $('dlgTitulo').textContent = (a['Título'] || a['Qué']) + ' · ' + a.ID;
    $('dlgInfo').textContent = a['Qué'] + (a['Código'] ? ' · Lote ' + a['Código'] : '') + (a.Cliente ? ' · ' + a.Cliente : '') +
      (a['Asignado por'] ? ' · Asignada por ' + (a.apodoAsignador || a['Asignado por']) : '') + (a['Hecho el'] ? ' · Hecha el ' + a['Hecho el'] : '');
    $('tTitulo').value = a['Título'] || '';
    rellenar($('tResponsable'), opcionesEquipo(true), false);
    $('tResponsable').value = String(a.Responsable).toLowerCase();
    rellenar($('tEstado'), ESTADOS.map(function (e) { return '<option>' + e + '</option>'; }).join(''), false);
    $('tEstado').value = a.Estado;
    $('tFecha').value = a.Fecha || ''; $('tHora').value = a.Hora || ''; $('tPrioridad').value = a.Prioridad || 'Media';
    $('tNotas').value = a['Resultado / notas'] || ''; $('tNota').value = ''; $('msgTarea').textContent = '';
    $('dlgTarea').showModal();
  }
  $('btnCancelarDlg').addEventListener('click', function () { $('dlgTarea').close(); });
  $('formTarea').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var a = S.editando; if (!a) return;
    var d = { id: a.ID }, cambios = 0, campo = function (k, v, antes) { if (String(v) !== String(antes || '')) { d[k] = v; cambios++; } };
    campo('titulo', $('tTitulo').value.trim(), a['Título']);
    campo('responsable', $('tResponsable').value, String(a.Responsable).toLowerCase());
    campo('estado', $('tEstado').value, a.Estado);
    campo('fecha', $('tFecha').value, a.Fecha);
    campo('hora', $('tHora').value, a.Hora);
    campo('prioridad', $('tPrioridad').value, a.Prioridad || 'Media');
    if ($('tNota').value.trim()) { d.nota = $('tNota').value.trim(); cambios++; }
    if (!cambios) { $('dlgTarea').close(); return; }
    var m = $('msgTarea'); m.textContent = 'Guardando…'; m.className = 'msg';
    api('actualizarTarea', d).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      reemplazar(r.tarea); pintarTablero(); $('dlgTarea').close(); aviso('Tarea ' + a.ID + ' actualizada', 'ok'); refrescar(false);
    }).catch(function (err) { m.textContent = err.message; m.className = 'msg error'; });
  });

  // ───────────── equipo ─────────────
  function pintarEquipo() {
    var max = Math.max(1, Math.max.apply(null, S.equipo.map(function (m) { return m.pendientes || 0; })));
    $('tablaEquipo').innerHTML = '<thead><tr><th>Apodo</th><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Carga</th>' +
      '<th>Pend.</th><th>Atras.</th><th>Hechas mes</th><th>Clientes</th><th>Último ingreso</th><th>Última tarea hecha</th><th></th></tr></thead><tbody>' +
      S.equipo.map(function (m) {
        var w = Math.round(100 * (m.pendientes || 0) / max);
        return '<tr class="clic ' + (m.activo ? '' : 'inactivo') + '" data-u="' + esc(m.usuario) + '">' +
          '<td>' + (m.apodo ? '<b>' + esc(m.apodo) + '</b>' : '<span class="gris">sin apodo</span>') + '</td><td>' + esc(m.nombre) + '</td>' +
          '<td><code>' + esc(m.usuario) + '</code></td><td>' + esc(m.rol) + '</td><td>' + (m.activo ? 'Activo' : 'De baja') + '</td>' +
          '<td><div class="carga"><i style="width:' + w + '%"></i></div></td><td>' + (m.pendientes || 0) + '</td>' +
          '<td class="' + (m.atrasadas ? 'rojo' : '') + '">' + (m.atrasadas || 0) + '</td><td>' + (m.hechasMes || 0) + '</td><td>' + (m.clientesActivos || 0) + '</td>' +
          '<td class="mini">' + esc(m.ultimoIngreso || '—') + '</td><td class="mini">' + esc(m.ultimaActividad || '—') + '</td>' +
          '<td class="acc">' + (m.usuario === S.ses.usuario ? '' : '<button class="btn mini" data-acc="activo">' + (m.activo ? 'Dar de baja' : 'Reactivar') + '</button>' +
          '<button class="btn mini" data-acc="clave">Nueva contraseña</button>') + '<button class="btn mini" data-acc="tareas">Ver tareas</button></td></tr>';
      }).join('') + '</tbody>';
  }
  $('tablaEquipo').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-u]'); if (!tr) return;
    var b = ev.target.closest('button[data-acc]');
    var u = tr.dataset.u, m = S.equipo.filter(function (x) { return x.usuario === u; })[0]; if (!m) return;
    if (!b) return abrirMiembro(m);
    if (b.dataset.acc === 'tareas') { $('filtroAgente').value = u; cambiarVista('tablero'); pintarTablero(); return; }
    var d = { usuario: u }, clave = '';
    if (b.dataset.acc === 'activo') {
      if (!confirm((m.activo ? '¿Dar de baja a ' : '¿Reactivar a ') + m.nombre + '?' + (m.activo ? ' Se cierran sus sesiones abiertas.' : ''))) return;
      d.activo = !m.activo;
    } else {
      if (!confirm('¿Generar una contraseña nueva para ' + m.nombre + '? La anterior deja de funcionar.')) return;
      clave = claveNueva(); d.clave = clave;
    }
    b.disabled = true;
    api('guardarMiembro', d).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      if (clave) alert('Contraseña nueva de ' + u + ':\n\n' + clave + '\n\nCópiala ahora y entrégala en privado: no se vuelve a mostrar.');
      aviso('Cuenta de ' + u + ' actualizada', 'ok'); refrescar(false);
    }).catch(function (err) { aviso(err.message, 'error'); b.disabled = false; });
  });
  function claveNueva() {
    var abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint32Array(10), s = '';
    crypto.getRandomValues(a); for (var i = 0; i < 10; i++) s += abc.charAt(a[i] % abc.length);
    return s;
  }
  $('formMiembro').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var m = $('msgMiembro');
    api('guardarMiembro', { nuevo: true, usuario: $('mUsuario').value.trim().toLowerCase(), nombre: $('mNombre').value.trim(),
                            whatsapp: $('mWhatsapp').value.trim(), rol: $('mRol').value })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error);
        m.innerHTML = 'Cuenta <b>' + esc(r.miembro.usuario) + '</b> creada. Contraseña: <code class="clave">' + esc(r.clave || '') +
          '</code> — cópiala ahora y entrégala en privado (no se vuelve a mostrar).';
        m.className = 'msg ok';
        ['mUsuario', 'mNombre', 'mWhatsapp'].forEach(function (id) { $(id).value = ''; });
        refrescar(false);
      }).catch(function (err) { m.textContent = err.message; m.className = 'msg error'; });
  });

  // ───────────── clientes ─────────────
  function pintarClientes() {
    var r = S.clientes; if (!r) return;
    var et = $('filtroEtapa'), etapas = (r.opciones && r.opciones.Etapa) || [];
    if (et.options.length !== etapas.length + 1) rellenar(et, '<option value="">Todas</option>' + etapas.map(function (e) { return '<option>' + esc(e) + '</option>'; }).join(''), true);
    var cuenta = {}; r.clientes.forEach(function (c) { cuenta[c.Etapa] = (cuenta[c.Etapa] || 0) + 1; });
    $('etapas').innerHTML = etapas.map(function (e) { return '<span class="chip">' + esc(e) + ' <b>' + (cuenta[e] || 0) + '</b></span>'; }).join('');
    var fe = et.value, fa = $('filtroCliAgente').value, txt = $('filtroCli').value.trim().toLowerCase(), hoyT = hoy();
    var lista = r.clientes.filter(function (c) {
      if (fe && c.Etapa !== fe) return false;
      if (fa && String(c.Asesor).toLowerCase() !== fa) return false;
      if (txt && (c.Nombre + ' ' + c.DNI + ' ' + c.Celular + ' ' + c['Interés código']).toLowerCase().indexOf(txt) < 0) return false;
      return true;
    }).sort(function (a, b) { return String(b.Creado).localeCompare(String(a.Creado)); });
    $('tablaClientes').innerHTML = '<thead><tr><th>ID</th><th>Nombre</th><th>Celular</th><th>Etapa</th><th>Interés</th><th>Agente</th><th>Origen</th>' +
      '<th>Próximo paso</th><th>Fecha</th><th>Creado</th></tr></thead><tbody>' +
      lista.slice(0, 500).map(function (c) {
        var vencido = c['Fecha próximo paso'] && c['Fecha próximo paso'] < hoyT && c.Etapa !== 'Compró' && c.Etapa !== 'Perdido';
        return '<tr class="clic" data-id="' + esc(c.ID) + '"><td><code>' + esc(c.ID) + '</code></td><td><b>' + esc(c.Nombre) + '</b></td><td>' + esc(c.Celular) + '</td>' +
          '<td><span class="etapa e-' + esc(c.Etapa) + '">' + esc(c.Etapa) + '</span></td><td>' + esc(c['Interés código']) + '</td>' +
          '<td>' + esc(c.Asesor ? nombreDe(c.Asesor) : 'sin asignar') + '</td><td>' + esc(c.Origen) + '</td><td>' + esc(c['Próximo paso']) + '</td>' +
          '<td class="' + (vencido ? 'rojo' : '') + '">' + esc(fechaCorta(c['Fecha próximo paso'])) + '</td><td class="mini">' + esc(String(c.Creado).slice(0, 10)) + '</td></tr>';
      }).join('') + '</tbody>' + (lista.length ? '' : '<tbody><tr><td colspan="10" class="vacio">Sin clientes con ese filtro</td></tr></tbody>');
  }
  ['filtroEtapa', 'filtroCliAgente', 'filtroCli'].forEach(function (id) { $(id).addEventListener('input', pintarClientes); });

  // ───────────── lotes ─────────────
  function pintarLotes() {
    var r = S.lotes; if (!r) return;
    var cods = Object.keys(r.lotes).filter(function (k) { return k !== 'PROYECTO'; }), cuenta = {};
    cods.forEach(function (k) { var e = r.lotes[k].estado; cuenta[e] = (cuenta[e] || 0) + 1; });
    $('barraLotes').innerHTML = Object.keys(ETQ_LOTE).map(function (e) {
      var n = cuenta[e] || 0, ancho = n / Math.max(1, cods.length) > 0.08;   // los tramos angostos solo llevan el título (al pasar el mouse)
      return n ? '<span class="seg s-' + e + '" style="flex:' + n + '" title="' + esc(ETQ_LOTE[e] + ': ' + n) + '">' + (ancho ? esc(ETQ_LOTE[e]) + ' ' + n : '') + '</span>' : '';
    }).join('');
    var f = $('filtroLote').value, txt = $('filtroLoteTxt').value.trim().toLowerCase();
    var lista = cods.map(function (k) { return r.lotes[k]; }).filter(function (l) {
      if (f === 'ocupados' && ['separado', 'vendido', 'cuotas'].indexOf(l.estado) < 0) return false;
      if (f && f !== 'ocupados' && l.estado !== f) return false;
      if (txt && (l.codigo + ' ' + (l.cliente || '') + ' ' + (l.asesor || '') + ' ' + nombreDe(l.asesor)).toLowerCase().indexOf(txt) < 0) return false;
      return true;
    }).sort(function (a, b) { return a.codigo.localeCompare(b.codigo, 'es', { numeric: true }); });
    var hoyT = hoy();
    $('tablaLotes').innerHTML = '<thead><tr><th>Lote</th><th>Estado</th><th>Cliente</th><th>Agente</th><th>Precio</th><th>Pagado</th><th>Saldo</th>' +
      '<th>Cuotas atrasadas</th><th>Separado hasta</th><th>Próxima actividad</th><th>Área m²</th></tr></thead><tbody>' +
      lista.map(function (l) {
        var venc = l.estado === 'separado' && l.separadoHasta && l.separadoHasta < hoyT;
        return '<tr class="clic" data-cod="' + esc(l.codigo) + '"><td><b>' + esc(l.codigo) + '</b></td><td><span class="est s-' + esc(l.estado) + '">' + esc(ETQ_LOTE[l.estado] || l.estado) + '</span></td>' +
          '<td>' + esc(l.cliente || '') + '</td><td>' + esc(l.asesor ? nombreDe(l.asesor) : '') + '</td><td>' + (l.precio ? esc(soles(l.precio)) : '') + '</td>' +
          '<td>' + (l.pagado ? esc(soles(l.pagado)) : '') + '</td><td>' + (l.saldo !== '' && l.saldo !== undefined ? esc(soles(l.saldo)) : '') + '</td>' +
          '<td class="' + (Number(l.atrasadas) > 0 ? 'rojo' : '') + '">' + esc(l.atrasadas === '' ? '' : l.atrasadas) + '</td>' +
          '<td class="' + (venc ? 'rojo' : '') + '">' + esc(fechaCorta(l.separadoHasta)) + (venc ? ' (vencida)' : '') + '</td>' +
          '<td>' + esc(fechaCorta(l.proximaActividad)) + '</td><td>' + esc(l.area) + '</td></tr>';
      }).join('') + '</tbody>';
  }
  ['filtroLote', 'filtroLoteTxt'].forEach(function (id) { $(id).addEventListener('input', pintarLotes); });

  // ───────────── cajón lateral: editar / crear cualquier cosa ─────────────
  // def = { titulo, sub, grupos: [{ titulo, campos: [{ k, etq, tipo, valor, opciones, req, ancho, ayuda, min, max, paso }] }],
  //         soloLectura, antes (nodo o html arriba), textoGuardar, guardar: function (cambios, todo) → Promise<string|void> }
  var CJ = { def: null, sucio: false, avisoDescartar: false };
  function opcionesHtml(ops, valor) {
    var v = String(valor === undefined || valor === null ? '' : valor), hay = false;
    var h = (ops || []).map(function (o) {
      var val = Array.isArray(o) ? o[0] : o, etq = Array.isArray(o) ? o[1] : o;
      if (String(val) === v) hay = true;
      return '<option value="' + esc(val) + '"' + (String(val) === v ? ' selected' : '') + '>' + esc(etq) + '</option>';
    }).join('');
    return (!hay && v ? '<option value="' + esc(v) + '" selected>' + esc(v) + '</option>' : '') + h;
  }
  function campoHtml(c, soloLectura) {
    var ini = c.valor === undefined || c.valor === null ? '' : String(c.valor), dis = soloLectura || c.solo ? ' disabled' : '';
    var atr = ' data-k="' + esc(c.k) + '" data-ini="' + esc(ini) + '"' + (c.req ? ' required' : '') + dis;
    var ctrl;
    if (c.tipo === 'select') ctrl = '<select' + atr + '>' + (c.req && ini ? '' : '<option value="">' + (c.req ? 'Elige…' : '—') + '</option>') + opcionesHtml(c.opciones, ini) + '</select>';
    else if (c.tipo === 'area') ctrl = '<textarea rows="3"' + atr + ' maxlength="1000">' + esc(ini) + '</textarea>';
    else if (c.tipo === 'segmentos') {
      var enLista = c.opciones.some(function (o) { return String(Array.isArray(o) ? o[0] : o) === ini; });
      ctrl = '<div class="segmentos"' + atr + '>' + c.opciones.map(function (o) {
        var val = Array.isArray(o) ? o[0] : o, etq = Array.isArray(o) ? o[1] : o;
        return '<button type="button" data-v="' + esc(val) + '" class="' + (String(val) === ini ? 'si' : '') + '"' + dis + '>' + esc(etq) + '</button>';
      }).join('') + (ini && !enLista ? '<button type="button" data-v="' + esc(ini) + '" class="si"' + dis + '>' + esc(ini) + '</button>' : '') + '</div>';
    } else {
      var t = c.tipo === 'numero' ? 'number' : c.tipo === 'fecha' ? 'date' : c.tipo === 'tel' ? 'tel' : 'text';
      // un valor viejo que no encaja («2do», «15/03/2026») se muestra tal cual en texto, no se borra
      if (t === 'number' && ini !== '' && !isFinite(Number(ini))) t = 'text';
      if (t === 'date' && ini !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(ini)) t = 'text';
      ctrl = '<input type="' + t + '"' + atr + ' value="' + esc(ini) + '"' + (t === 'number' ? ' step="' + (c.paso || 'any') + '" min="' + (c.min === undefined ? (c.paso === 1 ? 1 : 0.01) : c.min) + '"' : ' maxlength="' + (c.max || 200) + '"') +
        (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '') + (t === 'tel' ? ' inputmode="tel"' : '') + '>';
    }
    var et = c.tipo === 'segmentos' ? 'div' : 'label';   // en un div: un clic en el título no activa el primer botón
    return '<' + et + ' class="campo' + (c.ancho || c.tipo === 'area' || c.tipo === 'segmentos' ? ' ancho' : '') + '">' + esc(c.etq) + (c.req ? ' *' : '') + ctrl +
      (c.ayuda ? '<small class="gris">' + esc(c.ayuda) + '</small>' : '') + '</' + et + '>';
  }
  function valorDe(el) { return el.classList.contains('segmentos') ? ((el.querySelector('button.si') || {}).dataset || {}).v || '' : el.value; }
  function controles() { return Array.prototype.slice.call($('cajonCuerpo').querySelectorAll('[data-k]')); }
  function marcarCambios() {
    var n = 0;
    controles().forEach(function (el) {
      var cam = String(valorDe(el)).trim() !== String(el.dataset.ini).trim();
      el.closest('.campo').classList.toggle('cambiado', cam); if (cam) n++;
    });
    CJ.sucio = n > 0; CJ.avisoDescartar = false;
    var g = $('cajonGuardar'); if (!CJ.def || !CJ.def.soloLectura) g.textContent = (CJ.def && CJ.def.textoGuardar || 'Guardar') + (n && !CJ.def.nuevo ? ' (' + n + ')' : '');
    $('cajonMsg').textContent = ''; $('cajonMsg').className = 'msg';
    return n;
  }
  function abrirCajon(def) {
    CJ.def = def; CJ.sucio = false; CJ.avisoDescartar = false;
    $('cajonTitulo').textContent = def.titulo || ''; $('cajonSub').textContent = def.sub || '';
    var cuerpo = $('cajonCuerpo');
    cuerpo.innerHTML = (typeof def.antes === 'string' ? def.antes : '') + (def.grupos || []).map(function (g) {
      return '<section class="cajon-grupo">' + (g.titulo ? '<h3>' + esc(g.titulo) + '</h3>' : '') +
        '<div class="campos">' + g.campos.map(function (c) { return campoHtml(c, def.soloLectura); }).join('') + '</div></section>';
    }).join('');
    if (def.antes && typeof def.antes !== 'string') cuerpo.insertBefore(def.antes, cuerpo.firstChild);
    $('cajonGuardar').hidden = !!def.soloLectura; $('cajonGuardar').disabled = false;
    $('cajonCancelar').textContent = def.soloLectura ? 'Cerrar' : 'Cancelar';
    marcarCambios();
    $('velo').hidden = false; $('cajon').hidden = false;
    cuerpo.scrollTop = 0;
    var primero = cuerpo.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])');
    if (primero && def.nuevo) setTimeout(function () { primero.focus(); }, 60);
    if (def.alAbrir) def.alAbrir(cuerpo);
  }
  function cerrarCajon(forzar) {
    if (!forzar && CJ.sucio && !CJ.avisoDescartar) {
      CJ.avisoDescartar = true;
      $('cajonMsg').textContent = 'Tienes cambios sin guardar. Pulsa otra vez para descartarlos.'; $('cajonMsg').className = 'msg error';
      return false;
    }
    $('velo').hidden = true; $('cajon').hidden = true; CJ.def = null; CJ.sucio = false;
    return true;
  }
  $('cajonCuerpo').addEventListener('input', marcarCambios);
  $('cajonCuerpo').addEventListener('change', function (ev) {
    marcarCambios();
    var el = ev.target.closest('[data-k]');
    if (el && el.tagName === 'SELECT' && CJ.def && CJ.def.alCambiar) CJ.def.alCambiar(el.dataset.k, el.value, $('cajonCuerpo'));
  });
  $('cajonCuerpo').addEventListener('click', function (ev) {
    var b = ev.target.closest('.segmentos button'); if (!b || b.disabled) return;
    var g = b.parentNode, ya = b.classList.contains('si');
    g.querySelectorAll('button').forEach(function (x) { x.classList.remove('si'); });
    if (!ya || g.hasAttribute('required')) b.classList.add('si');
    marcarCambios();
    if (CJ.def && CJ.def.alCambiar) CJ.def.alCambiar(g.dataset.k, valorDe(g), $('cajonCuerpo'));
  });
  $('cajonCerrar').addEventListener('click', function () { cerrarCajon(false); });
  $('cajonCancelar').addEventListener('click', function () { cerrarCajon(false); });
  $('velo').addEventListener('click', function () { cerrarCajon(false); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('cajon').hidden) { ev.preventDefault(); cerrarCajon(false); } });
  $('formCajon').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var def = CJ.def; if (!def || def.soloLectura) return;
    var m = $('cajonMsg'), faltan = [], cambios = {}, todo = {};
    controles().forEach(function (el) {
      var v = String(valorDe(el)).trim(), k = el.dataset.k; todo[k] = v;
      if (el.hasAttribute('required') && !v) faltan.push(el.closest('.campo').firstChild.textContent.replace(' *', ''));
      if (v !== String(el.dataset.ini).trim()) cambios[k] = v;
    });
    if (faltan.length) { m.textContent = 'Falta: ' + faltan.join(', '); m.className = 'msg error'; return; }
    if (!Object.keys(cambios).length && !def.nuevo && !def.siempre) { cerrarCajon(true); return; }
    var g = $('cajonGuardar'); g.disabled = true; m.textContent = 'Guardando…'; m.className = 'msg';
    Promise.resolve().then(function () { return def.guardar(cambios, todo); }).then(function (txt) {
      if (CJ.def !== def) return;
      cerrarCajon(true); aviso(txt || 'Cambios guardados', 'ok');
    }).catch(function (err) { g.disabled = false; m.textContent = err.message === 'Failed to fetch' ? 'Sin conexión con el servidor' : err.message; m.className = 'msg error'; });
  });
  function pedir(accion, datos) { return api(accion, datos).then(function (r) { if (!r.ok) throw new Error(r.error || 'No se pudo guardar'); return r; }); }
  function asesores(incluirCampo) {
    return S.equipo.filter(function (m) { return m.activo !== false && (incluirCampo || m.rol !== 'campo'); })
      .map(function (m) { return [m.usuario, (m.apodo ? m.apodo + ' — ' : '') + m.nombre]; });
  }

  // ───────────── editar un lote ─────────────
  function abrirLote(l) {
    var rol = S.ses.rol, solo = rol === 'campo';
    var privado = 'cliente' in l || rol === 'admin';   // el servidor quita cliente/pagos si no es suyo
    var info = '<div class="cajon-resumen">' +
      '<span class="est s-' + esc(l.estado) + '">' + esc(ETQ_LOTE[l.estado] || l.estado) + '</span>' +
      (l.area ? '<span>' + esc(l.area) + ' m²</span>' : '') + (l.pagado ? '<span>Pagado ' + esc(soles(l.pagado)) + '</span>' : '') +
      (l.saldo !== '' && l.saldo !== undefined && l.saldo !== null ? '<span>Saldo ' + esc(soles(l.saldo)) + '</span>' : '') +
      (Number(l.atrasadas) > 0 ? '<span class="rojo">' + esc(l.atrasadas) + ' cuota(s) atrasada(s)</span>' : '') +
      (l.actualizado ? '<span class="gris">Editado ' + esc(String(l.actualizado).slice(0, 16)) + (l.por ? ' por ' + esc(l.por) : '') + '</span>' : '') + '</div>';
    var grupos = [
      { titulo: 'Estado y precio', campos: [
        { k: 'estado', etq: 'Estado', tipo: 'segmentos', req: true, valor: l.estado, opciones: Object.keys(ETQ_LOTE).map(function (e) { return [e, ETQ_LOTE[e]]; }) },
        { k: 'precio', etq: 'Precio S/', tipo: 'numero', valor: l.precio },
        { k: 'separadoHasta', etq: 'Separado hasta', tipo: 'fecha', valor: l.separadoHasta, ayuda: 'Si lo separas sin fecha, se ponen los días de separación de AJUSTES' },
        { k: 'asesor', etq: 'Agente a cargo', tipo: 'select', valor: l.asesor ? String(l.asesor).toLowerCase() : '', opciones: asesores(false), ancho: 1 }] }];
    if (privado) grupos.push(
      { titulo: 'Cliente', campos: [
        { k: 'cliente', etq: 'Cliente', valor: l.cliente, max: 120 },
        { k: 'celular', etq: 'Celular', tipo: 'tel', valor: l.celular, max: 15 }] },
      { titulo: 'Pago', campos: [
        { k: 'inicial', etq: 'Inicial S/', tipo: 'numero', valor: l.inicial },
        { k: 'cuotas', etq: 'N° de cuotas', tipo: 'numero', valor: l.cuotas, paso: 1 },
        { k: 'cuota', etq: 'Cuota S/', tipo: 'numero', valor: l.cuota },
        { k: 'primeraCuota', etq: '1ra cuota', tipo: 'fecha', valor: l.primeraCuota }] },
      { titulo: 'Notas', campos: [{ k: 'notas', etq: 'Notas internas', tipo: 'area', valor: l.notas }] });
    else grupos.push({ titulo: '', campos: [{ k: '_', etq: 'Cliente y pagos', solo: true, valor: 'Solo los ve el agente a cargo o el administrador', ancho: 1 }] });
    abrirCajon({
      titulo: 'Lote ' + l.codigo, sub: (l.manzana ? 'Manzana ' + l.manzana + ' · ' : '') + 'Residencial Nuevo Puno' + (solo ? ' · solo lectura para tu usuario' : ''),
      antes: info, grupos: grupos, soloLectura: solo,
      guardar: function (cambios) {
        delete cambios._;
        return pedir('guardar', { proyecto: S.lotes.proyecto, codigo: l.codigo, cambios: cambios }).then(function (r) {
          if (r.lote) { var prev = S.lotes.lotes[l.codigo] || {}; S.lotes.lotes[l.codigo] = Object.assign({}, prev, r.lote); }
          pintarLotes(); if (S.vista === 'inicio') pintarInicio(); refrescar(false);
          return 'Lote ' + l.codigo + ' guardado (' + (r.cambios || 0) + ' cambio' + (r.cambios === 1 ? '' : 's') + ')';
        });
      }
    });
  }
  $('tablaLotes').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-cod]'); if (!tr || !S.lotes) return;
    var l = S.lotes.lotes[tr.dataset.cod]; if (l) abrirLote(l);
  });

  // ───────────── crear / editar un cliente ─────────────
  function abrirCliente(c) {
    var nuevo = !c, idemCliente = uuid(); c = c || {};   // una clave por apertura: reintentar no duplica, abrir otra vez crea otro
    var op = (S.clientes && S.clientes.opciones) || {};
    var etapas = op.Etapa || ['Nuevo', 'Contactado', 'Visitó', 'Separó', 'Compró', 'Perdido'];
    var origenes = op.Origen || ['WhatsApp del 360', 'Facebook', 'TikTok', 'Instagram', 'Referido', 'Feria / evento', 'Visita a oficina', 'Llamada', 'Otro'];
    var hojas = op['Interés hoja'] || [];
    var admin = S.ses.rol === 'admin';
    var mostrarMotivo = function (cuerpo, etapa) { var m = cuerpo.querySelector('[data-k="Motivo (si se perdió)"]'); if (m) m.closest('.campo').hidden = etapa !== 'Perdido'; };
    abrirCajon({
      titulo: nuevo ? 'Nuevo cliente' : c.Nombre, sub: nuevo ? 'Se asigna a ti si no eliges agente' : c.ID + ' · creado ' + String(c.Creado || '').slice(0, 10),
      nuevo: nuevo, textoGuardar: nuevo ? 'Crear cliente' : 'Guardar',
      grupos: [
        { titulo: 'Contacto', campos: [
          { k: 'Nombre', etq: 'Nombre', valor: c.Nombre, req: true, ancho: 1, max: 120 },
          { k: 'Celular', etq: 'Celular', tipo: 'tel', valor: c.Celular, max: 15, ph: '9…' },
          { k: 'DNI', etq: 'DNI', valor: c.DNI, max: 12 },
          { k: 'Origen', etq: '¿Cómo llegó?', tipo: 'select', valor: c.Origen || (nuevo ? '' : ''), opciones: origenes },
          { k: 'Asesor', etq: 'Agente', tipo: 'select', valor: c.Asesor ? String(c.Asesor).toLowerCase() : '', opciones: asesores(false), solo: !admin && !nuevo }] },
        { titulo: 'Seguimiento', campos: [
          { k: 'Etapa', etq: 'Etapa', tipo: 'segmentos', valor: c.Etapa || 'Nuevo', opciones: etapas, req: true },
          { k: 'Motivo (si se perdió)', etq: 'Motivo (si se perdió)', valor: c['Motivo (si se perdió)'], ancho: 1, max: 200 },
          { k: 'Próximo paso', etq: 'Próximo paso', valor: c['Próximo paso'], max: 200, ph: 'Ej. Llamar para visita' },
          { k: 'Fecha próximo paso', etq: 'Fecha', tipo: 'fecha', valor: c['Fecha próximo paso'] }] },
        { titulo: 'Interés', campos: [
          { k: 'Interés hoja', etq: 'Proyecto / hoja', tipo: 'select', valor: c['Interés hoja'], opciones: hojas },
          { k: 'Interés código', etq: 'Código', valor: c['Interés código'], max: 12, ph: 'A1-05 / T-003' },
          { k: 'Notas', etq: 'Notas', tipo: 'area', valor: c.Notas }] }],
      alAbrir: function (cuerpo) { mostrarMotivo(cuerpo, c.Etapa || 'Nuevo'); },
      alCambiar: function (k, v, cuerpo) { if (k === 'Etapa') mostrarMotivo(cuerpo, v); },
      guardar: function (cambios) {
        if (cambios['Interés código']) cambios['Interés código'] = cambios['Interés código'].toUpperCase();
        var idem = nuevo ? idemCliente : '';
        return pedir('guardarCliente', { id: nuevo ? '' : c.ID, datos: cambios, idem: idem }).then(function (r) {
          if (S.clientes && r.cliente) {
            var i = S.clientes.clientes.findIndex(function (x) { return x.ID === r.cliente.ID; });
            if (i >= 0) S.clientes.clientes[i] = r.cliente; else S.clientes.clientes.unshift(r.cliente);
            pintarClientes();
          } else cargarClientes().catch(function () {});
          refrescar(false);
          return (nuevo ? 'Cliente creado: ' : 'Cliente guardado: ') + (r.cliente ? r.cliente.Nombre + ' (' + r.cliente.ID + ')' : '');
        });
      }
    });
  }
  $('tablaClientes').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-id]'); if (!tr || !S.clientes) return;
    var c = S.clientes.clientes.filter(function (x) { return String(x.ID) === tr.dataset.id; })[0]; if (c) abrirCliente(c);
  });
  $('btnNuevoCliente').addEventListener('click', function () {
    if (!S.clientes) cargarClientes().catch(function () {});
    abrirCliente(null);
  });

  // ───────────── editar una cuenta del equipo ─────────────
  function abrirMiembro(m) {
    var yo = m.usuario === S.ses.usuario;
    abrirCajon({
      titulo: m.apodo || m.nombre, sub: '@' + m.usuario + ' · ' + (m.activo ? 'activo' : 'de baja') + (m.ultimoIngreso ? ' · último ingreso ' + m.ultimoIngreso : ''),
      antes: '<div class="cajon-resumen"><span>' + (m.pendientes || 0) + ' pendientes</span><span class="' + (m.atrasadas ? 'rojo' : '') + '">' + (m.atrasadas || 0) + ' atrasadas</span>' +
        '<span>' + (m.hechasMes || 0) + ' hechas este mes</span><span>' + (m.clientesActivos || 0) + ' clientes activos</span></div>',
      grupos: [{ titulo: 'Datos', campos: [
        { k: 'nombre', etq: 'Nombre', valor: m.nombre, req: true, max: 60 },
        { k: 'apodo', etq: 'Apodo', valor: m.apodo, max: 20, ayuda: 'Así aparece en tareas y en la app' },
        { k: 'whatsapp', etq: 'WhatsApp', tipo: 'tel', valor: m.whatsapp, max: 15, ph: '519…' },
        { k: 'rol', etq: 'Rol', tipo: 'segmentos', req: true, valor: m.rol, opciones: [['asesor', 'Asesor'], ['campo', 'Campo'], ['admin', 'Admin']], solo: yo }] }],
      guardar: function (cambios) {
        var d = Object.assign({ usuario: m.usuario }, cambios);
        return pedir('guardarMiembro', d).then(function () { refrescar(false); return 'Cuenta de ' + m.usuario + ' actualizada'; });
      }
    });
  }

  // ───────────── inicio ─────────────
  function pintarInicio() {
    if (!S.ses) return;
    var hoyT = hoy(), yo = S.ses;
    // 1) tareas de hoy y atrasadas (las mías primero)
    var ts = S.acts.filter(function (a) { return a.pendiente && (a.atrasada || String(a.Fecha) <= hoyT); })
      .sort(function (a, b) {
        var ma = String(a.Responsable).toLowerCase() === yo.usuario ? 0 : 1, mb = String(b.Responsable).toLowerCase() === yo.usuario ? 0 : 1;
        return (ma - mb) || String(a.Fecha + a.Hora).localeCompare(String(b.Fecha + b.Hora));
      });
    $('inicioTareas').innerHTML = ts.length ? ts.slice(0, 8).map(function (a) {
      return '<div class="fila" data-tarea="' + esc(a.ID) + '"><b>' + esc(a['Título'] || a['Qué']) + '</b>' +
        '<small>' + esc(a.apodoResponsable || a.nombreResponsable || a.Responsable) + (a['Código'] ? ' · Lote ' + esc(a['Código']) : '') + (a.Cliente ? ' · ' + esc(a.Cliente) : '') + '</small>' +
        '<span class="der' + (a.atrasada ? ' rojo' : '') + '">' + (a.atrasada ? 'atrasada · ' : '') + esc(fechaCorta(a.Fecha)) + (a.Hora ? ' ' + esc(a.Hora) : '') + '</span></div>';
    }).join('') + (ts.length > 8 ? '<div class="fila mas" data-ir="tablero"><small>Ver las ' + ts.length + ' en Tareas →</small></div>' : '')
      : '<p class="vacio">Nada pendiente para hoy 🎉</p>';
    // 2) separaciones por vencer (o vencidas)
    if (!S.lotes) $('inicioSep').innerHTML = '<p class="vacio">Cargando lotes…</p>';
    else {
      var sep = Object.keys(S.lotes.lotes).map(function (k) { return S.lotes.lotes[k]; })
        .filter(function (l) { return l && l.estado === 'separado'; })
        .sort(function (a, b) { return String(a.separadoHasta || '9999').localeCompare(String(b.separadoHasta || '9999')); });
      $('inicioSep').innerHTML = sep.length ? sep.slice(0, 8).map(function (l) {
        var venc = l.separadoHasta && l.separadoHasta < hoyT;
        return '<div class="fila" data-lote="' + esc(l.codigo) + '"><b>Lote ' + esc(l.codigo) + '</b><small>' + esc(l.cliente || 'cliente reservado') +
          (l.asesor ? ' · ' + esc(nombreDe(l.asesor)) : '') + '</small><span class="der' + (venc ? ' rojo' : '') + '">' +
          (l.separadoHasta ? (venc ? 'venció ' : 'hasta ') + esc(fechaCorta(l.separadoHasta)) : 'sin fecha') + '</span></div>';
      }).join('') : '<p class="vacio">No hay lotes separados</p>';
    }
    // 3) últimos inmuebles (los da inmuebles-panel.js)
    var inm = window.NP_INM && window.NP_INM.ultimos ? window.NP_INM.ultimos(6) : null;
    $('inicioInm').innerHTML = !inm ? '<p class="vacio">Cargando inmuebles…</p>' : inm.length ? inm.map(function (x) {
      return '<div class="fila" data-inm="' + esc(x.codigo) + '"><b>' + esc(x.titulo) + '</b><small>' + esc(x.detalle) + '</small><span class="der">' + esc(x.precio || '') + '</span></div>';
    }).join('') : '<p class="vacio">Aún no hay inmuebles. Crea el primero con «+ Nuevo inmueble».</p>';
  }
  $('vista-inicio').addEventListener('click', function (ev) {
    var f = ev.target.closest('[data-tarea],[data-lote],[data-inm],[data-ir],[data-atajo]'); if (!f) return;
    if (f.dataset.atajo === 'tarea') { cambiarVista('tablero'); abrirAsignar(true); return; }
    if (f.dataset.atajo === 'inmueble') { cambiarVista('inmuebles'); if (window.NP_INM) window.NP_INM.nuevo(); return; }
    if (f.dataset.atajo === 'cliente') { if (!S.clientes && S.ses.rol !== 'campo') cargarClientes().catch(function () {}); abrirCliente(null); return; }
    if (f.dataset.ir) return cambiarVista(f.dataset.ir);
    if (f.dataset.tarea) { var a = S.acts.filter(function (x) { return String(x.ID) === f.dataset.tarea; })[0]; if (a) abrirTarea(a); return; }
    if (f.dataset.lote && S.lotes) { var l = S.lotes.lotes[f.dataset.lote]; if (l) abrirLote(l); return; }
    if (f.dataset.inm) { cambiarVista('inmuebles'); if (window.NP_INM) window.NP_INM.ficha(f.dataset.inm); }
  });
  // los KPI llevan a su vista
  $('kpis').addEventListener('click', function (ev) {
    var k = ev.target.closest('.kpi'); if (!k) return;
    var t = k.querySelector('.kpi-t').textContent;
    if (/Pendientes|Atrasadas|hoy|Hechas/.test(t)) cambiarVista('tablero');
    else if (/Clientes/.test(t) && S.ses.rol === 'admin') cambiarVista('clientes');
    else if (/Lotes|Separados|Vendidos/.test(t)) {
      $('filtroLote').value = /Separados/.test(t) ? 'separado' : /Vendidos/.test(t) ? 'ocupados' : /disponibles/.test(t) ? 'disponible' : '';
      cambiarVista('lotes'); pintarLotes();
    }
  });
  // ───────────── pestañas ─────────────
  function cambiarVista(v) {
    S.vista = v;
    $('tituloVista').textContent = TITULOS[v] || '';
    if (v === 'inicio') { pintarInicio(); if (!S.lotes) cargarLotes().catch(function () {}); if (window.NP_INM) window.NP_INM.precargar(pintarInicio); }
    document.querySelectorAll('.pestana').forEach(function (b) { b.classList.toggle('activa', b.dataset.vista === v); });
    document.querySelectorAll('.vista').forEach(function (s) { s.hidden = s.id !== 'vista-' + v; });
    if (v === 'clientes' && !S.clientes) cargarClientes().catch(function (e) { aviso(e.message, 'error'); });
    if (v === 'lotes' && !S.lotes) cargarLotes().catch(function (e) { aviso(e.message, 'error'); });
    if (v === 'inmuebles' && window.NP_INM) window.NP_INM.abrir();
  }
  // para js/inmuebles-panel.js (mapa de inmuebles)
  window.NP_EQ = { api: api, aviso: aviso, esc: esc, nombreDe: function (u) { return nombreDe(u); }, uuid: uuid,
                   cajon: abrirCajon, cerrarCajon: cerrarCajon, equipo: function () { return S.equipo; }, ses: function () { return S.ses; },
                   vista: function (v) { cambiarVista(v); }, pintarInicio: function () { if (S.vista === 'inicio') pintarInicio(); } };
  document.querySelectorAll('.pestana').forEach(function (b) { b.addEventListener('click', function () { cambiarVista(b.dataset.vista); }); });

  // ───────────── arranque ─────────────
  if (API !== API_PROD) { var av = $('apiAviso'); av.textContent = 'Servidor de pruebas: ' + API; av.hidden = false; }
  try { var previa = JSON.parse(sessionStorage.getItem(CLAVE_SES) || 'null'); if (previa && previa.token && previa.rol) entrar(previa); } catch (x) { guardarSesion(null); }
  if (!S.ses) $('inUsuario').focus();
})();
