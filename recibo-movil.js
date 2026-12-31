/* Multimundos móvil - recibo de cobro (Ticket con sello PAGADO). El dibujo está en recibo-dibujo.js (compartido con Windows).
   Se manda con "Compartir": el celular abre la lista de apps y se elige WhatsApp y el contacto. */
'use strict';

const dataUrlDe = (canvas) => canvas.toDataURL('image/png');
const nombreRecibo = (d) => `Recibo-${String(d.cliente).replace(/[^\w]+/g, '_')}-${d.fecha}.png`;

// Comparte la imagen. true = se abrió el menú de compartir (o se bajó el archivo)
async function compartirRecibo(canvas, nombre, titulo = 'Recibo de pago', texto = '') {
  const url = dataUrlDe(canvas);
  const base64 = url.split(',')[1];
  // APK: se escribe el archivo en la caché y se comparte con el plugin nativo
  if (NATIVO && PLUGIN('Share') && PLUGIN('Filesystem')) {
    try {
      const w = await PLUGIN('Filesystem').writeFile({ path: nombre, data: base64, directory: 'CACHE' });
      await PLUGIN('Share').share({ title: titulo, text: texto || undefined, files: [w.uri], dialogTitle: titulo });
      return true;
    } catch (e) { if (/cancel/i.test(String(e?.message || e))) return true; }
  }
  // Navegador: compartir archivos si el celular lo permite
  try {
    const blob = await (await fetch(url)).blob();
    const archivo = new File([blob], nombre, { type: 'image/png' });
    if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo], title: titulo, text: texto || undefined }); return true; }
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

/* ---------- Tarjeta de cumpleaños: se elige y se manda con "Compartir" ---------- */
async function abrirSaludo(clienteId) {
  if (!puedeCargar()) return;
  const c = buscarCliente(clienteId);
  if (!puedeVerCliente(c)) return;
  const cfg = configWA();
  const opciones = [...leerDescuentos(cfg.descuentos), 0];
  const hoja = abrirHoja({
    titulo: '🎂 Tarjeta de cumpleaños',
    sub: `${esc(c.nombre)} · NT ${esc(c.nt)}`,
    cuerpo: `<div class="tarjeta-opciones">${opciones.map((d, i) => `<button type="button" class="chip" data-tarjeta="${i}">${d ? d + '%' : 'Sin descuento'}</button>`).join('')}</div>
      <label class="campo tarjeta-otro"><span>Otro porcentaje</span><input type="number" id="tarjeta-pct" min="1" max="90" inputmode="numeric" placeholder="Ej: 30"></label>
      <div class="recibo-vista"><div class="sub">Elegí el descuento o escribilo.</div></div>
      <p class="sub">Tocá <b>Mandar por WhatsApp</b>, elegí WhatsApp en la lista y después el chat del cliente.</p>`,
    pie: `<button class="btn btn-wa btn-grande btn-ancho" type="button" id="tarjeta-wa" disabled>${ICONOS.whatsapp} Mandar por WhatsApp</button>`,
  });
  let elegida = null, pedida = 0;
  const armar = async (descuento) => {
    const turno = ++pedida;
    elegida = null;
    $('#tarjeta-wa', hoja).disabled = true;
    if (descuento === null) return;
    const lienzo = await tarjetaCanvas({ nombre: c.nombre, descuento, validez: cfg.validez });
    if (turno !== pedida) return;
    elegida = { lienzo, descuento };
    $('.recibo-vista', hoja).innerHTML = `<img src="${dataUrlDe(lienzo)}" alt="Tarjeta de cumpleaños" class="recibo-img">`;
    $('#tarjeta-wa', hoja).disabled = false;
  };
  const marcar = (boton) => $$('[data-tarjeta]', hoja).forEach((x) => x.classList.toggle('activo', x === boton));
  $$('[data-tarjeta]', hoja).forEach((b) => b.addEventListener('click', () => {
    marcar(b);
    $('#tarjeta-pct', hoja).value = '';
    armar(opciones[Number(b.dataset.tarjeta)]);
  }));
  $('#tarjeta-pct', hoja).addEventListener('input', (ev) => { marcar(null); armar(descuentoEscrito(ev.target.value)); });
  $('#tarjeta-wa', hoja).addEventListener('click', async () => {
    const { lienzo, descuento } = elegida;
    const texto = WA.completar(cfg.plantillas.cumple, WA.variables(c, null, { empresa: cfg.empresa, descuento }));
    const nombre = `Cumple-${String(c.nombre).replace(/[^\w]+/g, '_')}.png`;
    const ok = await compartirRecibo(lienzo, nombre, 'Tarjeta de cumpleaños', texto);
    if (!ok) toast('No se pudo abrir el menú de compartir: la imagen quedó guardada en el celular', 'error');
    datos.avisos.push({ id: uid(), clienteId: c.id, ventaId: null, tipo: 'cumple', vence: null, texto: descuento ? `Tarjeta ${descuento}% de descuento` : 'Tarjeta de saludo', creado: new Date().toISOString(), enviadoPor: sesion.id });
    guardar();
  });
}
