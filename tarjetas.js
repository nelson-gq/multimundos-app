/* Multimundos - tarjetas de cumpleaños como imagen (compartido por el programa de Windows y la app del celular).
   El vendedor elige la tarjeta al saludar. Usa: cargarImagen y FUENTE (recibo-dibujo.js) y window.TARJETA_DATOS (tarjeta-datos.js). */
'use strict';

const DESCUENTOS_BASE = [10, 15, 20, 25];
// "10, 15%, 20" -> [10, 15, 20]. Si no queda ninguno válido, se usan los de siempre.
function leerDescuentos(valor) {
  const lista = [...new Set(String(valor ?? '').split(/[^0-9]+/).map(Number).filter((n) => n >= 1 && n <= 90))].slice(0, 8);
  return lista.length ? lista : DESCUENTOS_BASE;
}

// Un solo modelo: cambia el nombre (del cliente) y el descuento (lo pone el vendedor)
// 1 a 90; fuera de rango o vacío = sin tarjeta
const descuentoEscrito = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= 90 ? n : null; };

// La letra se carga una sola vez, desde los datos que trae la app
let letraLista = null;
function cargarLetra() {
  letraLista = letraLista || (async () => {
    const bytes = Uint8Array.from(atob(window.LETRA_TARJETA), (ch) => ch.charCodeAt(0));
    document.fonts.add(await new FontFace('Great Vibes', bytes).load());
  })().catch(() => { letraLista = null; });
  return letraLista;
}

// Nombre como el título de la tarjeta: degradado violeta a celeste con relieve dorado
function nombreDorado(g, texto, x, y, ancho) {
  let t = 128;
  do { g.font = `400 ${t}px "Great Vibes", cursive`; t -= 2; } while (g.measureText(texto).width > ancho && t > 40);
  const w = g.measureText(texto).width;
  const color = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  color.addColorStop(0, '#7b1fa2'); color.addColorStop(.55, '#4a3f9f'); color.addColorStop(1, '#1789b0');
  g.save();
  g.textAlign = 'center'; g.lineJoin = 'round';
  g.shadowColor = 'rgba(60,30,90,.28)'; g.shadowBlur = 8; g.shadowOffsetY = 6;
  g.lineWidth = 14; g.strokeStyle = '#ffffff'; g.strokeText(texto, x, y);
  g.shadowColor = 'transparent';
  g.lineWidth = 7; g.strokeStyle = '#d9ae52'; g.strokeText(texto, x + 2, y + 3);
  g.lineWidth = 3; g.strokeStyle = color; g.strokeText(texto, x, y);
  g.fillStyle = color; g.fillText(texto, x, y);
  g.restore();
}

async function tarjetaCanvas({ nombre, descuento, validez }) {
  const W = 1080, H = 1440, lienzo = document.createElement('canvas');
  lienzo.width = W; lienzo.height = H;
  const g = lienzo.getContext('2d');
  g.drawImage(await cargarImagen(window.TARJETA_DATOS), 0, 0, W, H);
  // Texto centrado que se achica hasta entrar en el ancho
  const centro = (texto, y, peso, px, color, ancho, fuente = FUENTE) => {
    let t = px;
    do { g.font = `${peso} ${t}px ${fuente}`; t -= 2; } while (g.measureText(texto).width > ancho && t > 18);
    g.textAlign = 'center';
    g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = 'rgba(255,255,255,.85)';
    if (color !== '#ffffff' && color !== '#fde9b0') g.strokeText(texto, W / 2, y);
    g.fillStyle = color; g.fillText(texto, W / 2, y);
  };
  await cargarLetra();
  nombreDorado(g, nombre, W / 2, 272, 700);
  if (descuento) {
    g.fillStyle = '#4c1d95';
    g.beginPath(); g.roundRect(150, 1322, W - 300, validez ? 108 : 90, 45); g.fill();
    g.lineWidth = 4; g.strokeStyle = '#d4a53c'; g.stroke();
    centro(`${descuento}% de descuento en tu próxima compra`, validez ? 1371 : 1381, 700, 40, '#ffffff', W - 360);
    if (validez) centro(validez, 1412, 400, 28, '#fde9b0', W - 360);
  }
  return lienzo;
}
