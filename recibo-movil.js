/* Multimundos móvil - recibo de cobro (Ticket con sello PAGADO). El dibujo está en recibo-dibujo.js (compartido con Windows).
   Se manda con "Compartir": el celular abre la lista de apps y se elige WhatsApp y el contacto. */
'use strict';

const dataUrlDe = (canvas) => canvas.toDataURL('image/png');
const nombreRecibo = (d) => `Recibo-${String(d.cliente).replace(/[^\w]+/g, '_')}-${d.fecha}.png`;

// Comparte la imagen. true = se abrió el menú de compartir (o se bajó el archivo)
async function compartirRecibo(canvas, nombre) {
  const url = dataUrlDe(canvas);
  const base64 = url.split(',')[1];
  // APK: se escribe el archivo en la caché y se comparte con el plugin nativo
  if (NATIVO && PLUGIN('Share') && PLUGIN('Filesystem')) {
    try {
      const w = await PLUGIN('Filesystem').writeFile({ path: nombre, data: base64, directory: 'CACHE' });
      await PLUGIN('Share').share({ title: 'Recibo de pago', files: [w.uri], dialogTitle: 'Mandar el recibo' });
      return true;
    } catch (e) { if (/cancel/i.test(String(e?.message || e))) return true; }
  }
  // Navegador: compartir archivos si el celular lo permite
  try {
    const blob = await (await fetch(url)).blob();
    const archivo = new File([blob], nombre, { type: 'image/png' });
    if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo], title: 'Recibo de pago' }); return true; }
  } catch (e) { if (e?.name === 'AbortError') return true; }
  // Último recurso: bajar la imagen
  const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  return false;
}

async function abrirRecibo({ ventaId, pagoId } = {}) {
  const v = buscarVenta(ventaId);
  const pago = v && ((v.pagos || []).find((p) => p.id === pagoId) || (v.pagos || []).slice().sort((a, b) => (a.creado || '').localeCompare(b.creado || '')).at(-1));
  if (!v || !pago) return toast('No se encontró el cobro', 'error');
  const c = buscarCliente(v.clienteId);
  if (!puedeVerCliente(c)) return;
  const d = datosRecibo(v, pago);
  const hoja = abrirHoja({
    titulo: 'Recibo del cobro',
    sub: `${esc(d.cliente)} · NT ${esc(d.nt)} · ${pesos(d.monto)}`,
    cuerpo: `<div class="recibo-vista"><div class="sub">Armando el recibo…</div></div>
      <p class="sub">Tocá <b>Mandar por WhatsApp</b>, elegí WhatsApp en la lista y después el chat del cliente.</p>`,
    pie: `<button class="btn btn-wa btn-grande btn-ancho" type="button" id="rec-wa">${ICONOS.whatsapp} Mandar por WhatsApp</button>`,
  });
  const lienzo = await reciboCanvas(d);
  const vista = $('.recibo-vista', hoja);
  if (!vista) return;
  vista.innerHTML = `<img src="${dataUrlDe(lienzo)}" alt="Recibo de pago" class="recibo-img">`;
  $('#rec-wa', hoja).addEventListener('click', async () => {
    const ok = await compartirRecibo(lienzo, nombreRecibo(d));
    if (!ok) toast('No se pudo abrir el menú de compartir: la imagen quedó guardada en el celular', 'error');
    if (puedeCargar()) {
      datos.avisos.push({ id: uid(), clienteId: c.id, ventaId: v.id, tipo: 'cobro', vence: null, texto: 'Recibo (imagen)', creado: new Date().toISOString(), enviadoPor: sesion.id });
      guardar();
    }
  });
}
