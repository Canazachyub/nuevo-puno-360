// ═══════════════════════════════════════════════════════════════
//  RESIDENCIAL NUEVO PUNO · RECORRIDO 360 — CONFIGURACIÓN EDITABLE
//  Este es el único archivo que hay que tocar a mano.
//  (Los lotes y sus medidas salen del plano oficial: js/datos-lotes.js)
// ═══════════════════════════════════════════════════════════════
window.NP_CONFIG = {
  proyecto: 'Residencial Nuevo Puno',
  empresa: 'CONSTRUCTORA CASAPERU',

  // URL de la App web de Apps Script (ver appscript/INSTALAR-APPSCRIPT.md).
  // Con la URL puesta, estados, precios, fotos y el WhatsApp salen de la hoja de Google en vivo.
  // Vacío = usa lo que está escrito en este archivo. Para probar en local: index.html?api=http://localhost:8361
  api: 'https://script.google.com/macros/s/AKfycbyHvnMwj1FkK6VVL5CaveDeOQh58pw8RivU3ea387KQQ0_vl5hRPaXA2Rha5ZwqUjofAw/exec',

  // Tarjetas que rotan arriba. Solo datos comprobables (áreas oficiales del DWG: 183 lotes de 150 m², 143 de 200 m², 13 de 300 m²;
  // los volantes dicen 150/200/300 m²: confirmar con gerencia antes de cambiarlo).
  beneficios: [
    { icono: 'medidas',   texto: '495 lotes · la mayoría de 150 y 200 m²' },
    { icono: 'distancia', texto: 'A 15 min del centro de Puno' },
    { icono: 'agua',      texto: 'Con agua' },
    { icono: 'luz',       texto: 'Con luz' }
  ],

  // WhatsApp general (con código de país, sin + ni espacios)
  whatsapp: {
    numero: '51980404142',
    mensaje: 'Hola, quiero información de Residencial Nuevo Puno.'
  },

  // Links por asesor:  index.html?asesor=juan  → usa su número.
  // Ejemplo (borrar las barras // para activarlo):
  asesores: {
    // juan: { nombre: 'Juan', numero: '519XXXXXXXX' },
  },

  // Texto de promoción que aparece en el panel del lote.
  // ⚠ Confirmar con gerencia si aplica a todos los lotes antes de publicar.
  promo: 'Inicial desde S/ 5,000',

  // Precio por lote (opcional). Vacío = se muestra "Consultar".
  // Formato: 'MANZANA-LOTE': 'S/ 00,000'   ej. 'E2-05': 'S/ 45,000'
  precios: {},

  // Estado de cada lote. Lo que no esté aquí = Disponible.
  // Valores: 'disponible' | 'separado' | 'vendido' | 'cuotas' | 'nodisponible'
  // Ej.: 'E2-05': 'vendido'
  // (También se pueden cambiar desde la app con ?admin=1 y luego "Exportar estados")
  estados: {},

  // Escenas 360 (tomas del dron del 06/11/2026). Posición GPS ya calculada.
  // rumbo = hacia dónde mira el centro de la foto (grados desde el norte).
  // Valores calculados con herramientas/registrar.py (calles del plano vs. calles reales de la foto).
  // Ajuste fino con  index.html?ajustar=1  → botón "Copiar configuración" → pegar aquí.
  escenas: {
    oeste:  { rumbo: 93.7, escala: 0.975, dx: -4, dy: 0, giro: 0 },
    centro: { rumbo: 93.9, escala: 0.975, dx: -2.5, dy: 6, giro: 0 },
    este:   { rumbo: -91.7, escala: 0.975, dx: 1, dy: 1, giro: 0 },
    // tomas del 15/12/2026 (rumbo calculado con el sol y calce con las calles)
    sur200:  { rumbo: 175.7, escala: 0.975, dx: 1.8, dy: 2.2, giro: 0 },
    alto500: { rumbo: 13.1, escala: 0.97, dx: -1.1, dy: 1.9, giro: 0 },
    // lotización Ventilla (plano PDF como imagen-1 de js/edicion.js)
    henry_a: { rumbo: 95.7, escala: 1, dx: -0.2, dy: -0.2, giro: 0 },
    henry_b: { rumbo: 82, escala: 1, dx: 9, dy: -20.2, giro: 0 }
  },
  escenaInicial: 'centro',

  opacidadPlano: 0.78
};
