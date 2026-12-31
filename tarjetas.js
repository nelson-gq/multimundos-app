/* Multimundos - tarjeta de cumpleaños: la imagen tal cual, sin nada encima (compartido por Windows y el celular).
   Usa: cargarImagen (recibo-dibujo.js) y window.TARJETA_DATOS (tarjeta-datos.js). */
'use strict';

async function tarjetaCanvas() {
  const img = await cargarImagen(window.TARJETA_DATOS);
  const lienzo = document.createElement('canvas');
  lienzo.width = img.width; lienzo.height = img.height;
  lienzo.getContext('2d').drawImage(img, 0, 0);
  return lienzo;
}
