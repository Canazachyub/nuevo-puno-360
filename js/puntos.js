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
window.NP_PORTAL = { img: 'img/ia/portal.webp', x: 359, y: -140, ancho: 32, alto: 16.4, etiqueta: 'Portal de ingreso · proyección' };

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

// Galería de cada espacio público (render fiel al plano, sin personas). video = ID de Drive (compartido «cualquiera con el enlace»).
window.NP_GALERIAS = {
 "deporte": [
  {
   "video": "1ErtJrGVphz-pM7WX2eqaWlBOoxoKMZnr",
   "mini": "img/areas/deporte/pro_revelado_m.webp",
   "txt": "Render fotorrealista · vista aérea"
  },
  {
   "video": "1VBS6I8BdeKSJNmb58NqhXJENAtI5U3Sg",
   "mini": "img/areas/deporte/pro_revelado_m.webp",
   "txt": "Render fotorrealista · juegos infantiles"
  },
  {
   "img": "img/areas/deporte/pro_revelado.webp",
   "mini": "img/areas/deporte/pro_revelado_m.webp",
   "txt": "Render fotorrealista · Vista aérea general"
  },
  {
   "img": "img/areas/deporte/pro_canchas.webp",
   "mini": "img/areas/deporte/pro_canchas_m.webp",
   "txt": "Render fotorrealista · 3 canchas de grass"
  },
  {
   "img": "img/areas/deporte/pro_piletas.webp",
   "mini": "img/areas/deporte/pro_piletas_m.webp",
   "txt": "Render fotorrealista · Pileta, pista de trote y losas deportivas"
  },
  {
   "img": "img/areas/deporte/pro_juegos.webp",
   "mini": "img/areas/deporte/pro_juegos_m.webp",
   "txt": "Render fotorrealista · Juegos infantiles"
  },
  {
   "video": "1ZkQ7QdJQR4dm-IpCbcoh-xqC-AdpDXCm",
   "mini": "img/areas/deporte/revelado_m.webp",
   "txt": "Vuelo de dron · modelo 3D fiel al plano"
  },
  {
   "img": "img/areas/deporte/revelado.webp",
   "mini": "img/areas/deporte/revelado_m.webp",
   "txt": "Modelo 3D · Vista general"
  },
  {
   "img": "img/areas/deporte/canchas.webp",
   "mini": "img/areas/deporte/canchas_m.webp",
   "txt": "Modelo 3D · 3 canchas de grass"
  },
  {
   "img": "img/areas/deporte/piletas.webp",
   "mini": "img/areas/deporte/piletas_m.webp",
   "txt": "Modelo 3D · Piletas, pista y losas deportivas"
  },
  {
   "img": "img/areas/deporte/juegos.webp",
   "mini": "img/areas/deporte/juegos_m.webp",
   "txt": "Modelo 3D · Juegos infantiles"
  },
  {
   "img": "img/areas/deporte/cenital.webp",
   "mini": "img/areas/deporte/cenital_m.webp",
   "txt": "Modelo 3D · Vista desde arriba"
  },
  {
   "img": "img/areas/deporte/orbita.webp",
   "mini": "img/areas/deporte/orbita_m.webp",
   "txt": "Modelo 3D · Vuelo alrededor"
  },
  {
   "img": "img/areas/deporte/plano.webp",
   "mini": "img/areas/deporte/plano_m.webp",
   "txt": "Así está en el plano aprobado"
  }
 ],
 "laguna": [
  {
   "img": "img/areas/laguna/pro_revelado.webp",
   "mini": "img/areas/laguna/pro_revelado_m.webp",
   "txt": "Render fotorrealista · Vista aérea general"
  },
  {
   "img": "img/areas/laguna/pro_rasante.webp",
   "mini": "img/areas/laguna/pro_rasante_m.webp",
   "txt": "Render fotorrealista · Vuelo bajo"
  },
  {
   "img": "img/areas/laguna/pro_plaza.webp",
   "mini": "img/areas/laguna/pro_plaza_m.webp",
   "txt": "Render fotorrealista · Plaza circular"
  },
  {
   "video": "1QIwKabszLGon8H96P7ZYokueBhjGVVYf",
   "mini": "img/areas/laguna/revelado_m.webp",
   "txt": "Vuelo de dron · modelo 3D fiel al plano"
  },
  {
   "img": "img/areas/laguna/revelado.webp",
   "mini": "img/areas/laguna/revelado_m.webp",
   "txt": "Modelo 3D · Vista general"
  },
  {
   "img": "img/areas/laguna/rasante.webp",
   "mini": "img/areas/laguna/rasante_m.webp",
   "txt": "Modelo 3D · Vuelo rasante"
  },
  {
   "img": "img/areas/laguna/plaza.webp",
   "mini": "img/areas/laguna/plaza_m.webp",
   "txt": "Modelo 3D · Plaza circular"
  },
  {
   "img": "img/areas/laguna/cenital.webp",
   "mini": "img/areas/laguna/cenital_m.webp",
   "txt": "Modelo 3D · Vista desde arriba"
  },
  {
   "img": "img/areas/laguna/orbita.webp",
   "mini": "img/areas/laguna/orbita_m.webp",
   "txt": "Modelo 3D · Vuelo alrededor"
  },
  {
   "img": "img/areas/laguna/plano.webp",
   "mini": "img/areas/laguna/plano_m.webp",
   "txt": "Así está en el plano aprobado"
  }
 ],
 "parque-e": [
  {
   "video": "1jjJPwGoVBUTbD5jWg8JN4n6KN0uXdMzS",
   "mini": "img/areas/parque-e/pro_revelado_m.webp",
   "txt": "Render fotorrealista · paseo arbolado"
  },
  {
   "img": "img/areas/parque-e/pro_revelado.webp",
   "mini": "img/areas/parque-e/pro_revelado_m.webp",
   "txt": "Render fotorrealista · Vista aérea general"
  },
  {
   "img": "img/areas/parque-e/pro_rasante.webp",
   "mini": "img/areas/parque-e/pro_rasante_m.webp",
   "txt": "Render fotorrealista · Vuelo bajo"
  },
  {
   "video": "1xOgtr_lsoMpjvlHcDROk7dkfyDBAqwji",
   "mini": "img/areas/parque-e/revelado_m.webp",
   "txt": "Vuelo de dron · modelo 3D fiel al plano"
  },
  {
   "img": "img/areas/parque-e/revelado.webp",
   "mini": "img/areas/parque-e/revelado_m.webp",
   "txt": "Modelo 3D · Vista general"
  },
  {
   "img": "img/areas/parque-e/rasante.webp",
   "mini": "img/areas/parque-e/rasante_m.webp",
   "txt": "Modelo 3D · Vuelo rasante"
  },
  {
   "img": "img/areas/parque-e/cenital.webp",
   "mini": "img/areas/parque-e/cenital_m.webp",
   "txt": "Modelo 3D · Vista desde arriba"
  },
  {
   "img": "img/areas/parque-e/orbita.webp",
   "mini": "img/areas/parque-e/orbita_m.webp",
   "txt": "Modelo 3D · Vuelo alrededor"
  },
  {
   "img": "img/areas/parque-e/plano.webp",
   "mini": "img/areas/parque-e/plano_m.webp",
   "txt": "Así está en el plano aprobado"
  }
 ],
 "megacentro": [
  {
   "img": "img/areas/megacentro/plano.webp",
   "mini": "img/areas/megacentro/plano_m.webp",
   "txt": "Megacentro Comercial del Sur · 27,263.98 m² · así está en el plano aprobado"
  }
 ],
 "salud": [
  {
   "img": "img/areas/salud/plano.webp",
   "mini": "img/areas/salud/plano_m.webp",
   "txt": "Área reservada para Salud · 900 m² · así está en el plano aprobado"
  }
 ],
 "educacion": [
  {
   "img": "img/areas/educacion/plano.webp",
   "mini": "img/areas/educacion/plano_m.webp",
   "txt": "Área reservada para Educación · 1,800 m² · así está en el plano aprobado"
  }
 ]
};
