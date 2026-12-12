// Puntos de interés y elementos que se agregan sobre las tomas 360.
// tallo = largo opcional (px) del palito del pin, para que dos etiquetas vecinas no se tapen.
// x / y = metros en el plano (este / norte), origen UTM 387000 E · 8246600 N (mismo sistema que datos-lotes.js).
// Las posiciones salen de los textos del PLANO DE LOTIZACION VENTILLA (GENERAL).
window.NP_PUNTOS = [
  { id: 'laguna',     nombre: 'Laguna y recreación pública', icono: 'laguna',    x: -282, y: 205 },
  { id: 'megacentro', nombre: 'Megacentro Comercial del Sur', icono: 'comercial', x: -54,  y: 72 },
  { id: 'deporte',    nombre: 'Área recreacional · canchas',  icono: 'deporte',   x: 231,  y: 57 },
  { id: 'educacion',  nombre: 'Educación',                     icono: 'educacion', x: 159,  y: -69 },
  { id: 'salud',      nombre: 'Salud',                         icono: 'salud',     x: 114,  y: -69, tallo: 78 },
  { id: 'parque-e',   nombre: 'Recreación pública',            icono: 'parque',    x: 693,  y: 75 }
];

// Portal de ingreso (imagen generada con Codex, es una propuesta: se muestra con la etiqueta "Proyección").
// x / y = punto del suelo donde se para el portal; ancho y alto en metros.
window.NP_PORTAL = { img: 'img/ia/portal.png', x: 359, y: -140, ancho: 32, alto: 16.4, etiqueta: 'Portal de ingreso · proyección' };
