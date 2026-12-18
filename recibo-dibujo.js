/* Multimundos - recibo de cobro como imagen: datos y dibujo (compartido por el programa de Windows y la app del celular).
   Modelo elegido: Ticket con sello PAGADO. Nunca muestra el saldo en pesos, solo las cuotas pendientes.
   Usa: pesos, fecha, hora, diaLocal, buscarCliente, nombreUsuario, MM y window.LOGO_DATOS (logo-datos.js). */
'use strict';

const FRASES_RECIBO = [
  '¡Gracias por cumplir con tu cuota!',
  'Cada cuota paga te acerca más a tu objetivo',
  'Tu compromiso nos hace crecer juntos',
  'Pagar a tiempo es la mejor forma de comprar',
  '¡Un paso más para que sea todo tuyo!',
  'Cuota al día, tranquilidad todo el mes',
];
const fraseDe = (id) => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return FRASES_RECIBO[h % FRASES_RECIBO.length]; };

/* ---------- Datos del recibo ---------- */
// Cuenta cómo estaba la venta justo después de ESE cobro (no hoy), así un recibo viejo no cambia.
function datosRecibo(v, pago) {
  const c = buscarCliente(v.clienteId);
  const clave = (p) => (p.creado || '') + '|' + p.id;
  const hasta = (v.pagos || []).filter((p) => clave(p) <= clave(pago));
  const e = MM.estadoVenta({ ...v, pagos: hasta });
  const cuota = Number(v.monto) || 0;
  const n = cuota > 0 ? pago.monto / cuota : 0;
  const entero = n >= 1 && Math.abs(n - Math.round(n)) < 0.01;
  const pendientes = e.saldo > 0 && cuota > 0 ? Math.ceil(e.saldo / cuota - 1e-9) : 0;
  return {
    id: pago.id, cliente: c?.nombre || '', nt: c?.nt ?? '', articulo: v.articulo, fecha: pago.fecha,
    hora: pago.creado && diaLocal(pago.creado) === pago.fecha ? hora(pago.creado) : '',
    monto: Number(pago.monto) || 0, cuota, cantidad: entero ? Math.round(n) : 0, cuotas: v.cuotas,
    saldo: e.saldo, pendientes, cancelada: e.saldo <= 0, cobrador: nombreUsuario(pago.cobradoPor),
  };
}

/* ---------- Dibujo ---------- */
const cargarImagen = (src) => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('imagen')); i.src = src; });
function recortarTexto(g, texto, ancho) {
  if (g.measureText(texto).width <= ancho) return texto;
  while (texto.length > 1 && g.measureText(texto + '…').width > ancho) texto = texto.slice(0, -1);
  return texto + '…';
}
function partirTexto(g, texto, ancho) {
  const lineas = []; let actual = '';
  for (const p of String(texto).split(' ')) {
    const prueba = actual ? actual + ' ' + p : p;
    if (g.measureText(prueba).width > ancho && actual) { lineas.push(actual); actual = p; } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/* ---------- Modelos de recibo (nunca muestran el saldo en pesos, solo las cuotas pendientes) ---------- */
const FUENTE = '"Segoe UI", Roboto, Arial, sans-serif';
const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
const textoDetalle = (d) => (d.cantidad ? `Cobró ${plural(d.cantidad, 'cuota')} de ${pesos(d.cuota)}` : `Pago a cuenta de la cuota de ${pesos(d.cuota)}`);
const textoPendientes = (d) => (d.cancelada ? '¡Cuenta cancelada!' : `Pendientes: ${plural(d.pendientes, 'cuota')}`);
const fechaHora = (d) => `${fecha(d.fecha)}${d.hora ? '  ·  ' + d.hora : ''}`;
const sub1 = (d) => [d.nt !== '' && d.nt != null ? `NT ${d.nt}` : '', d.articulo].filter(Boolean).join('  ·  ');

function herramientas(g, W) {
  return {
    f: (peso, px) => { g.font = `${peso} ${px}px ${FUENTE}`; },
    centro: (t, y, x = W / 2) => { g.textAlign = 'center'; g.fillText(t, x, y); g.textAlign = 'left'; },
    izq: (t, x, y) => { g.textAlign = 'left'; g.fillText(t, x, y); },
    der: (t, x, y) => { g.textAlign = 'right'; g.fillText(t, x, y); g.textAlign = 'left'; },
    caja: (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); },
    linea: (y, x0, x1, color, ancho = 3, guiones) => { g.strokeStyle = color; g.lineWidth = ancho; g.setLineDash(guiones || []); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]); },
  };
}
const logoAlto = (logo, w) => (logo ? Math.round(w * logo.height / logo.width) : 0);

/* Modelo de recibo elegido: Ticket con sello PAGADO */
const MODELOS = {};

/* ---------- Variantes del modelo Ticket ---------- */
function ticketVariante(o) {
  return { nombre: o.nombre, ancho: 760, dibujar(g, d, logo, alto) {
    const W = 760, M = 56, t = herramientas(g, W);
    const mono = (peso, px) => { g.font = `${peso} ${px}px "Consolas", "Courier New", monospace`; };
    const C = o.c;
    if (alto) {
      t.caja(0, 0, W, alto, 0, C.fondo);
      if (o.dentado) { // papel con bordes en sierra arriba y abajo
        g.fillStyle = C.papel; g.beginPath(); g.moveTo(24, 40);
        for (let x = 24; x < W - 24; x += 24) { g.lineTo(x + 12, 24); g.lineTo(x + 24, 40); }
        g.lineTo(W - 24, alto - 40);
        for (let x = W - 24; x > 24; x -= 24) { g.lineTo(x - 12, alto - 24); g.lineTo(x - 24, alto - 40); }
        g.closePath(); g.fill();
      } else t.caja(24, 24, W - 48, alto - 48, 6, C.papel);
      if (o.franja) t.caja(24, 24, W - 48, 22, [6, 6, 0, 0], o.franja);
    }
    let y = o.dentado ? 100 : 84;
    if (logo) { const lw = 300, lh = logoAlto(logo, lw); if (alto) { if (o.logoBlanco) t.caja((W - lw) / 2 - 28, y - 18, lw + 56, lh + 36, 24, '#ffffff'); g.drawImage(logo, (W - lw) / 2, y, lw, lh); } y += lh + 44 + (o.logoBlanco ? 14 : 0); }
    mono(700, 28); g.fillStyle = C.titulo; if (alto) t.centro('RECIBO DE PAGO', y); y += 40;
    mono(400, 24); g.fillStyle = C.suave;
    for (const l of partirTexto(g, d.frase, W - 2 * M)) { if (alto) t.centro(l, y); y += 32; }
    y += 14; if (alto) t.linea(y, M, W - M, C.linea, 2, [10, 8]); y += 46;
    const fila = (a, b, grande) => {
      mono(400, 26); g.fillStyle = C.suave; if (alto) t.izq(a, M, y);
      mono(grande ? 800 : 700, grande ? 40 : 26); g.fillStyle = C.texto; if (alto) t.der(recortarTexto(g, b, grande ? 400 : 330), W - M, y); y += grande ? 58 : 42;
    };
    fila('Fecha', fechaHora(d)); fila('Cliente', d.cliente); if (d.nt !== '' && d.nt != null) fila('NT', String(d.nt)); fila('Artículo', d.articulo);
    y += 6; if (alto) t.linea(y, M, W - M, C.linea, 2, [10, 8]); y += 46;
    fila('Detalle', d.cantidad ? `${plural(d.cantidad, 'cuota')} x ${pesos(d.cuota)}` : 'Pago a cuenta');
    y += 10; let yTotal = y;
    if (o.totalCaja) { // total en una caja de color
      if (alto) t.caja(M - 16, y - 20, W - 2 * M + 32, 96, 14, C.cajaTotal);
      mono(400, 26); g.fillStyle = C.cajaSuave; if (alto) t.izq('TOTAL', M, y + 40);
      mono(800, 44); g.fillStyle = C.cajaTexto; if (alto) t.der(pesos(d.monto), W - M, y + 44); y += 130;
    } else {
      if (alto) t.linea(y, M, W - M, C.texto, 4); y += 58;
      yTotal = y; fila('TOTAL', pesos(d.monto), true);
      y += 2; if (alto) t.linea(y, M, W - M, C.texto, 4); y += 50;
    }
    mono(800, 30); g.fillStyle = d.cancelada ? C.ok : C.pend; if (alto) t.centro(d.cancelada ? 'CUENTA CANCELADA' : `PENDIENTES: ${plural(d.pendientes, 'cuota').toUpperCase()}`, y); y += 56;
    if (o.sello) { // sello "PAGADO" inclinado sobre el total
      if (alto) {
        g.save(); g.translate(300, yTotal + 8); g.rotate(-0.22);
        g.strokeStyle = o.sello; g.lineWidth = 8; g.beginPath(); g.roundRect(-120, -42, 240, 84, 12); g.stroke();
        g.fillStyle = o.sello; g.globalAlpha = .9; mono(800, 52); g.textAlign = 'center'; g.fillText('PAGADO', 0, 18);
        g.restore();
      }
    }
    if (alto) t.linea(y - 18, M, W - M, C.linea, 2, [10, 8]); y += 14;
    mono(700, 30); g.fillStyle = C.titulo; if (alto) t.centro('* GRACIAS *', y); y += 70 + (o.dentado ? 30 : 0);
    return y;
  } };
}
const CLARO = { fondo: '#e9e9ee', papel: '#fffffe', titulo: '#222', suave: '#666', texto: '#111', linea: '#999', ok: '#15803d', pend: '#111' };
MODELOS.sello = ticketVariante({ nombre: 'Ticket con sello PAGADO', sello: '#15803d', c: CLARO });

async function reciboCanvas(d) {
  d = { ...d, frase: d.frase || fraseDe(d.id) };
  const m = MODELOS.sello;
  const logo = window.LOGO_DATOS ? await cargarImagen(window.LOGO_DATOS).catch(() => null) : null;
  const medida = document.createElement('canvas'); medida.width = m.ancho; medida.height = 10;
  const alto = Math.ceil(m.dibujar(medida.getContext('2d'), d, logo, 0)) + 10;
  const lienzo = document.createElement('canvas'); lienzo.width = m.ancho; lienzo.height = alto;
  m.dibujar(lienzo.getContext('2d'), d, logo, alto);
  return lienzo;
}

