// Puntos de interés y elementos que se agregan sobre las tomas 360.
// tallo = largo opcional (px) del palito del pin, para que dos etiquetas vecinas no se tapen.
// x / y = metros en el plano (este / norte), origen UTM 387000 E · 8246600 N (mismo sistema que datos-lotes.js).
// Las posiciones salen de los textos del PLANO DE LOTIZACION VENTILLA (GENERAL).
window.NP_PUNTOS = [
  { id: 'laguna',     nombre: 'Laguna y recreación pública', icono: 'laguna',    x: -282, y: 205, video: '1QIwKabszLGon8H96P7ZYokueBhjGVVYf' },
  { id: 'megacentro', nombre: 'Megacentro Comercial del Sur', icono: 'comercial', x: -54,  y: 72 },
  { id: 'deporte',    nombre: 'Área recreacional · canchas',  icono: 'deporte',   x: 231,  y: 57, video: '1ZkQ7QdJQR4dm-IpCbcoh-xqC-AdpDXCm' },
  { id: 'educacion',  nombre: 'Educación',                     icono: 'educacion', x: 159,  y: -69 },
  { id: 'salud',      nombre: 'Salud',                         icono: 'salud',     x: 114,  y: -69, tallo: 78 },
  { id: 'parque-e',   nombre: 'Recreación pública',            icono: 'parque',    x: 693,  y: 75, video: '1xOgtr_lsoMpjvlHcDROk7dkfyDBAqwji' }
];

// Portal de ingreso (imagen generada con Codex, es una propuesta: se muestra con la etiqueta "Proyección").
// x / y = punto del suelo donde se para el portal; ancho y alto en metros.
window.NP_PORTAL = { img: 'img/ia/portal.png', x: 359, y: -140, ancho: 32, alto: 16.4, etiqueta: 'Portal de ingreso · proyección' };

// Vías con nombre pintado sobre el suelo (como en los planos de lotización en perspectiva).
// puntos = trazo de la vía en el plano (x, y en metros; se calcularon marcando la vía en la toma del dron central).
// Van de ESTE a OESTE para que el texto se lea derecho mirando desde el residencial hacia la carretera.
window.NP_VIAS = [
  { lineas: ['Carretera Interoceánica', 'Autopista Puno – Moquegua'], alto: 22,
    // cartel: punto del suelo donde va el centro del texto, guía recta (ESTE→OESTE) para su giro, e inclinación (90 = pegado al suelo)
    ancla: [215, -466], guia: [[275, -471], [155, -468]], inclinacion: 62,
    puntos: [[1650, -420], [1252, -478], [1071, -533], [826, -539], [587, -501], [450, -482], [326, -473], [186, -466], [62, -465], [-22, -465], [-91, -476], [-450, -520]] }
];

// Lugares lejanos que se ven en el horizonte (hacia Puno). No están en el plano: se ubican por dirección.
// rumbo = grados desde el norte vistos desde el residencial; elev = inclinación (rad) bajo el horizonte vista desde la toma central.
// Se midieron sobre la toma central (dron 06/11/2026). tipo = ícono (ciudad | mirador | barrio).
// Si las etiquetas no entran lado a lado, se abren en abanico solas.
window.NP_REFERENCIAS = [
  { nombre: 'Alto Puno',           tipo: 'ciudad',  rumbo: 26.86, elev: 0.0172 },
  { nombre: 'Mirador de Ventilla', tipo: 'mirador', rumbo: 30.16, elev: 0.0225 },
  { nombre: 'Barrio Mañazo',       tipo: 'barrio',  rumbo: 33.98, elev: 0.0190 }
];

// Tramo lejano de la Interoceánica visto desde la toma central (marcado por el cliente sobre la foto, 12/12/2026).
// ancla = centro del texto, guia = dos puntos de la vía a los lados (yaw, pitch en radianes de la escena);
// largo = ancho de la guía en pantalla dividido entre el tamaño de letra.
window.NP_VIAS_VISTA = [
  { escena: 'centro', lineas: ['Carretera Interoceánica', 'Autopista Puno – Moquegua'],
    ancla: [-0.5709, 0.0523], guia: [[-0.8843, 0.0405], [-0.2387, 0.0676]], largo: 22 }
];
