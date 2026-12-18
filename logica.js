// Multimundos - lógica de cuotas, vencimientos y morosos.
// Las fechas se manejan como texto 'AAAA-MM-DD' para evitar problemas de zona horaria.
(function (global) {
  const PLANES = {
    S: { nombre: 'Semanal', corto: 'S', dias: 7 },
    Q: { nombre: 'Quincenal', corto: 'Q', dias: 15 },
    M: { nombre: 'Mensual', corto: 'M', meses: 1 },
  };

  function aFecha(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function aTexto(dt) {
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }
  function hoy() { return aTexto(new Date()); }
  function sumarDias(s, n) { const d = aFecha(s); d.setDate(d.getDate() + n); return aTexto(d); }
  // Suma meses manteniendo el día; si el mes no tiene ese día, usa el último (31/1 -> 28/2)
  function sumarMeses(s, n) {
    const d = aFecha(s);
    const dia = d.getDate();
    const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const ultimo = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(dia, ultimo));
    return aTexto(t);
  }
  function diasEntre(a, b) { return Math.round((aFecha(b) - aFecha(a)) / 864e5); }

  function avanzar(fecha, plan, n) {
    return plan === 'M' ? sumarMeses(fecha, n) : sumarDias(fecha, (PLANES[plan] || PLANES.S).dias * n);
  }

  // Fecha de vencimiento de la cuota número k (1, 2, 3...)
  function vencimiento(venta, k) {
    if (venta.primerVenc) return avanzar(venta.primerVenc, venta.plan, k - 1);
    return avanzar(venta.fecha, venta.plan, k);
  }

  // Último lunes de cierre: el lunes anterior a hoy (si hoy es lunes, el cierre vigente es el de la semana pasada,
  // porque los cobros del día todavía están abiertos).
  function ultimoCierre(fechaHoy) {
    const h = fechaHoy || hoy();
    const dow = aFecha(h).getDay(); // 0 domingo, 1 lunes
    let atras = (dow + 6) % 7;
    if (atras === 0) atras = 7;
    return sumarDias(h, -atras);
  }

  // Semana de cobro que contiene una fecha: de martes 00:00 a lunes 23:59 (el lunes es el cierre)
  function semana(fecha) {
    const f = fecha || hoy();
    const dow = aFecha(f).getDay();
    const fin = sumarDias(f, (1 - dow + 7) % 7);
    return { inicio: sumarDias(fin, -6), fin };
  }

  const redondear = (n) => Math.round(n * 100) / 100;

  // Lee un monto escrito a mano: "7.500" = 7500 · "7500,50" = 7500.5 · "7500.50" = 7500.5 · "7.500,50" = 7500.5
  function leerNumero(v) {
    let s = String(v ?? '').replace(/[\s$]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // puntos de miles
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    return parseFloat(s);
  }

  // Calcula el estado completo de una venta
  function estadoVenta(venta, opciones) {
    const fechaHoy = (opciones && opciones.hoy) || hoy();
    // Moroso = la cuota venció ayer o antes y no se pagó (desde el día siguiente al vencimiento).
    // El cierre semanal (martes a lunes) solo sirve para los totales de cobranza, no para los morosos.
    const cierre = (opciones && opciones.cierre) || sumarDias(fechaHoy, -1);
    const monto = Number(venta.monto) || 0;
    const cuotas = Number(venta.cuotas) || 0;
    const total = redondear(monto * cuotas);
    const saldoInicial = venta.saldoInicial != null ? Number(venta.saldoInicial) : total;
    const pagadoAntes = Math.max(0, redondear(total - saldoInicial)); // lo que ya había pagado al cargar la venta
    const pagos = venta.pagos || [];
    const pagadoEnPagos = redondear(pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0));
    const pagadoTotal = redondear(pagadoAntes + pagadoEnPagos);
    const saldo = Math.max(0, redondear(saldoInicial - pagadoEnPagos));

    let vencidas = 0;
    for (let k = 1; k <= cuotas; k++) { if (vencimiento(venta, k) <= cierre) vencidas++; else break; }
    const esperado = Math.min(total, redondear(vencidas * monto));
    const deuda = saldo <= 0 ? 0 : Math.max(0, redondear(esperado - pagadoTotal));

    const cuotasPagadas = monto > 0 ? Math.min(cuotas, Math.floor(pagadoTotal / monto + 1e-9)) : 0;
    const proximaCuota = cuotasPagadas + 1;
    const proximoVenc = saldo > 0 && proximaCuota <= cuotas ? vencimiento(venta, proximaCuota) : null;
    const cuotasAtrasadas = monto > 0 && deuda > 0 ? Math.ceil(deuda / monto - 1e-9) : 0;
    const diasAtraso = deuda > 0 && proximoVenc ? Math.max(0, diasEntre(proximoVenc, fechaHoy)) : 0;
    const ultimoPago = pagos.length ? pagos.map(p => p.fecha).sort().slice(-1)[0] : null;

    let estado = 'aldia';
    if (saldo <= 0) estado = 'cancelada';
    else if (deuda > 0) estado = 'moroso';
    // (Con la regla de "moroso al día siguiente" este estado ya no aparece; queda por si se pide un cierre distinto)
    else if (proximoVenc && proximoVenc < fechaHoy) estado = 'vencida';
    else if (proximoVenc && diasEntre(fechaHoy, proximoVenc) <= 7) estado = 'proxima';

    return {
      total, saldoInicial, saldo, pagadoTotal, cuotasPagadas, proximaCuota, proximoVenc,
      vencidas, esperado, deuda, cuotasAtrasadas, diasAtraso, ultimoPago, estado, cierre,
      ultimoVenc: cuotas > 0 ? vencimiento(venta, cuotas) : null,
    };
  }

  const MM = { PLANES, hoy, sumarDias, sumarMeses, diasEntre, vencimiento, ultimoCierre, semana, estadoVenta, leerNumero, aFecha, aTexto };
  if (typeof module !== 'undefined' && module.exports) module.exports = MM;
  else global.MM = MM;
})(typeof window !== 'undefined' ? window : globalThis);
