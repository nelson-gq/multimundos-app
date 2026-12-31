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

  // Cierre de la semana de cobro: lo define el Admin (por defecto, lunes a las 23:59).
  // La semana empieza el día siguiente al cierre y termina el día del cierre.
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const CIERRE = { dia: 1, hora: '23:59', min: 1439 };
  function configurarCierre(c) {
    const dia = c ? Number(c.dia) : NaN;
    const m = /^(\d{1,2}):(\d{2})$/.exec(String((c && c.hora) || ''));
    const okHora = !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59;
    CIERRE.dia = Number.isInteger(dia) && dia >= 0 && dia <= 6 ? dia : 1;
    CIERRE.hora = okHora ? String(Number(m[1])).padStart(2, '0') + ':' + m[2] : '23:59';
    CIERRE.min = okHora ? Number(m[1]) * 60 + Number(m[2]) : 1439;
    return { dia: CIERRE.dia, hora: CIERRE.hora };
  }
  const textoCierre = () => DIAS[CIERRE.dia] + ' a las ' + CIERRE.hora;
  // Hora de cierre solo si corta el día (con 23:59 el día del cierre entra entero en su semana)
  const horaCierre = () => (CIERRE.min < 1439 ? CIERRE.hora : null);
  const nombreDia = (fecha) => DIAS[aFecha(fecha).getDay()];

  // Semana de cobro que contiene una fecha: empieza el día después del cierre y termina el día del cierre
  function semana(fecha) {
    const f = fecha || hoy();
    const dow = aFecha(f).getDay();
    const fin = sumarDias(f, (CIERRE.dia - dow + 7) % 7);
    return { inicio: sumarDias(fin, -6), fin };
  }

  // Fecha con la que un cobro entra en una semana. Si se cargó el mismo día del cierre pero después
  // de la hora de cierre, cuenta para la semana siguiente (se toma el día siguiente).
  function fechaEfectiva(fecha, creado) {
    if (!creado || !fecha) return fecha;
    const d = new Date(creado);
    if (isNaN(d) || aTexto(d) !== fecha) return fecha;
    if (aFecha(fecha).getDay() === CIERRE.dia && d.getHours() * 60 + d.getMinutes() > CIERRE.min) return sumarDias(fecha, 1);
    return fecha;
  }
  // La semana que está abierta ahora (si hoy es el día de cierre y ya pasó la hora, ya es la siguiente)
  function semanaActual(ahora) {
    const d = ahora || new Date();
    return semana(fechaEfectiva(aTexto(d), d.toISOString()));
  }
  // ¿El cobro (fecha + momento en que se cargó) pertenece a la semana abierta? Solo esos se pueden modificar.
  function cobroEnSemanaAbierta(fecha, creado, ahora) {
    return semana(fechaEfectiva(fecha, creado)).fin === semanaActual(ahora).fin;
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

  const SEMANAS_ATRASADO = 2; // 14 días como "atrasado" antes de pasar a moroso

  // Calcula el estado completo de una venta
  function estadoVenta(venta, opciones) {
    const fechaHoy = (opciones && opciones.hoy) || hoy();
    // Reglas: la cuota de la semana de cobro abierta figura "vence hoy" hasta el cierre (día y hora).
    // Desde el cierre queda "atrasado" 14 días (2 cierres) y después "moroso".
    const abierta = opciones && opciones.hoy ? semana(opciones.hoy) : semanaActual();
    const cierre = (opciones && opciones.cierre) || sumarDias(abierta.inicio, -1); // lo de semanas cerradas ya es deuda
    const monto = Number(venta.monto) || 0;
    const cuotas = Number(venta.cuotas) || 0;
    const total = redondear(monto * cuotas);
    const saldoInicial = venta.saldoInicial != null ? Number(venta.saldoInicial) : total;
    const pagadoAntes = redondear(total - saldoInicial); // pagado antes de cargar la venta (o ajuste por cambio de cuota: puede ser negativo)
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
    const diasAtraso = deuda > 0 && proximoVenc ? Math.max(1, diasEntre(proximoVenc, fechaHoy)) : 0;
    const ultimoPago = pagos.length ? pagos.map(p => p.fecha).sort().slice(-1)[0] : null;

    let estado = 'aldia';
    if (saldo <= 0) estado = 'cancelada';
    else if (proximoVenc) {
      const cerradas = diasEntre(semana(proximoVenc).fin, abierta.fin) / 7; // cierres que pasaron desde que venció
      if (cerradas >= SEMANAS_ATRASADO + 1) estado = 'moroso';
      else if (cerradas >= 1) estado = 'atrasado';
      else if (cerradas === 0) estado = 'hoy';
      else if (diasEntre(fechaHoy, proximoVenc) <= 7) estado = 'proxima';
    } else if (deuda > 0) estado = 'moroso';

    return {
      total, saldoInicial, saldo, pagadoTotal, cuotasPagadas, proximaCuota, proximoVenc,
      vencidas, esperado, deuda, cuotasAtrasadas, diasAtraso, ultimoPago, estado, cierre,
      ultimoVenc: cuotas > 0 ? vencimiento(venta, cuotas) : null,
    };
  }

  // Cambiar cantidad o monto de cuotas "de ahí en adelante": las cuotas ya pagadas quedan pagadas (y lo que
  // se entregó a cuenta de la siguiente también), y las que faltan pasan al monto nuevo. Así la próxima cuota
  // conserva su fecha y el cambio no genera atrasos que no existían.
  function cambiarCuotas(venta, cuotas, monto) {
    const antes = Number(venta.monto) || 0;
    const total = redondear(antes * (Number(venta.cuotas) || 0));
    const saldoInicial = venta.saldoInicial != null ? Number(venta.saldoInicial) : total;
    const enPagos = redondear((venta.pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0));
    const cobrado = redondear(total - saldoInicial + enPagos);
    const pagas = antes > 0 ? Math.max(0, Math.floor(cobrado / antes + 1e-9)) : 0;
    const aCuenta = Math.max(0, redondear(cobrado - pagas * antes));
    const saldo = Math.max(0, redondear((cuotas - pagas) * monto - aCuenta));
    return { pagas, aCuenta, saldo, saldoInicial: Math.max(0, redondear(saldo + enPagos)) };
  }

  // Historial de semanas de cobro (martes a lunes) a partir de una lista de cobros [{ fecha, monto }].
  // Devuelve las semanas desde la primera con cobros hasta la actual (las vacías cuentan como 0),
  // de la más nueva a la más vieja, y los totales. "cantidad" limita a las últimas N semanas (0 = todas).
  function resumenSemanas(cobros, fechaHoy, cantidad) {
    const hoyF = fechaHoy || hoy();
    const actual = (fechaHoy ? semana(hoyF) : semanaActual()).inicio;
    const porSemana = new Map();
    let primera = actual;
    for (const c of cobros || []) {
      const monto = Number(c.monto) || 0;
      if (!c.fecha || !(monto > 0)) continue;
      const ini = semana(fechaEfectiva(c.fecha, c.creado)).inicio;
      if (ini > actual) continue; // cobros con fecha futura no cuentan todavía
      if (ini < primera) primera = ini;
      const s = porSemana.get(ini) || { total: 0, cobros: 0 };
      s.total = redondear(s.total + monto); s.cobros++;
      porSemana.set(ini, s);
    }
    const todas = [];
    for (let ini = primera; ini <= actual; ini = sumarDias(ini, 7)) {
      const s = porSemana.get(ini) || { total: 0, cobros: 0 };
      todas.push({ inicio: ini, fin: sumarDias(ini, 6), total: s.total, cobros: s.cobros, enCurso: ini === actual });
    }
    todas.forEach((s, i) => {
      const ant = i > 0 ? todas[i - 1].total : 0;
      s.vsAnterior = ant > 0 ? Math.round(((s.total - ant) / ant) * 100) : null;
    });
    const n = cantidad > 0 ? Math.min(cantidad, todas.length) : todas.length;
    const elegidas = todas.slice(todas.length - n);
    const total = redondear(elegidas.reduce((a, s) => a + s.total, 0));
    let mejor = null;
    for (const s of elegidas) if (s.total > 0 && (!mejor || s.total > mejor.total)) mejor = s;
    const actualS = todas[todas.length - 1];
    const anteriorS = todas.length > 1 ? todas[todas.length - 2] : null;
    return {
      semanas: elegidas.slice().reverse(), // de la más nueva a la más vieja
      total, promedio: n ? redondear(total / n) : 0, mejor,
      actual: actualS, anterior: anteriorS,
      vsAnterior: actualS && anteriorS && anteriorS.total > 0 ? Math.round(((actualS.total - anteriorS.total) / anteriorS.total) * 100) : null,
      cantidadTotal: todas.length,
    };
  }

  // Texto presentable: "ana isabella quiroga" -> "Ana Isabella Quiroga", "bicicleta rodado 29" -> "Bicicleta Rodado 29"
  const EN_MINUSCULA = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'o', 'u', 'para', 'con', 'sin', 'en', 'por', 'a', 'al', 'un', 'una', 'cm', 'mm', 'kg', 'mts', 'lts']);
  const ESCRITAS_ASI = { tv: 'TV', led: 'LED', lcd: 'LCD', hd: 'HD', dni: 'DNI', gb: 'GB', usb: 'USB', jbl: 'JBL', lg: 'LG', ps4: 'PS4', ps5: 'PS5', iphone: 'iPhone', 's/n': 'S/N' };
  function presentable(texto) {
    const palabras = String(texto || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR').split(' ');
    return palabras.map((p, i) => {
      if (ESCRITAS_ASI[p]) return ESCRITAS_ASI[p];
      if (/^\d/.test(p)) return /^\d+(gb|tb|k)$/.test(p) ? p.toUpperCase() : p;
      // "de", "para"... quedan en minúscula salvo al principio; una letra final es parte de la dirección ("dpto A")
      if (i > 0 && EN_MINUSCULA.has(p) && !(p.length === 1 && i === palabras.length - 1)) return p;
      return p.replace(/(^|[-/(.'"¿¡])(\p{L})/gu, (_, antes, letra) => antes + letra.toLocaleUpperCase('es-AR'));
    }).join(' ');
  }

  // Próximo cumpleaños desde "desde" (hoy): fecha, días que faltan y edad que cumple. El 29/2 se festeja el 28 los años comunes.
  function cumple(nacimiento, desde) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nacimiento || '');
    if (!m) return null;
    const base = desde || hoy();
    const [, anio, mes, dia] = m.map(Number);
    for (let a = Number(base.slice(0, 4)); ; a++) {
      const d = Math.min(dia, new Date(a, mes, 0).getDate());
      const f = `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (f >= base) return { fecha: f, dias: diasEntre(base, f), edad: a - anio };
    }
  }

  const MM = { cumple, presentable, DIAS, configurarCierre, textoCierre, horaCierre, nombreDia, fechaEfectiva, semanaActual, cobroEnSemanaAbierta, PLANES, hoy, sumarDias, sumarMeses, diasEntre, vencimiento, ultimoCierre, semana, resumenSemanas, cambiarCuotas, estadoVenta, leerNumero, aFecha, aTexto };
  if (typeof module !== 'undefined' && module.exports) module.exports = MM;
  else global.MM = MM;
})(typeof window !== 'undefined' ? window : globalThis);
