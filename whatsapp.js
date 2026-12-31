// Multimundos - mensajes de WhatsApp: plantillas, variables y números de teléfono.
// El programa NO envía mensajes solo: arma el texto y abre WhatsApp con el chat del cliente;
// el vendedor revisa y toca "Enviar".
(function (global) {
  const MM = typeof module !== 'undefined' && module.exports ? require('./logica.js') : global.MM;

  const TIPOS = {
    bienvenida: { titulo: 'Bienvenida', descripcion: 'Al cargar un cliente nuevo' },
    venta: { titulo: 'Venta nueva', descripcion: 'Al cargar una venta: producto y plan' },
    hoy: { titulo: 'Vence hoy', descripcion: 'Recordar el pago en la semana del vencimiento' },
    atraso: { titulo: 'Cuota atrasada', descripcion: 'Para atrasados y morosos' },
    cobro: { titulo: 'Comprobante de cobro', descripcion: 'Al registrar un cobro' },
    cumple: { titulo: 'Cumpleaños', descripcion: 'Saludo y descuento en su día' },
  };

  const PLANTILLAS = {
    bienvenida:
      '¡Hola {nombre}! 👋 Te damos la bienvenida a *{empresa}*.\n' +
      'Tu número de tarjeta es *{nt}*. Ante cualquier consulta, escribinos por acá. ¡Gracias por elegirnos!',
    venta:
      '¡Hola {nombre}! Gracias por tu compra en *{empresa}* 🛍️\n\n' +
      'Producto: *{articulo}*\n' +
      'Plan: *{plan}* · {cuotas} cuotas de *{monto}*\n' +
      'Total: {total}\n' +
      'Primer vencimiento: *{proximo_vencimiento}*\n' +
      'Tarjeta N° {nt}',
    hoy:
      '¡Hola {nombre}! Te recordamos que vence la cuota {cuota_numero}/{cuotas} de *{articulo}* por *{monto}* (fecha: {proximo_vencimiento}).\n' +
      'Por favor, acordate de realizar el pago. Si ya abonaste, desestimá este aviso. ¡Gracias! — *{empresa}*',
    atraso:
      'Hola {nombre}, ¿cómo estás? Te escribimos de *{empresa}* porque registramos *{cuotas_atrasadas} cuota(s) atrasada(s)* de *{articulo}* por un total de *{deuda}*.\n' +
      'Podés acercarte o responder este mensaje para regularizar. Si ya abonaste, desestimá este aviso. ¡Gracias!',
    cobro:
      '¡Hola {nombre}! Recibimos tu pago de *{monto_cobrado}* el {fecha_cobro} ✅\n' +
      'Producto: {articulo} · Cuotas pagas: {cuotas_pagadas}/{cuotas}\n' +
      'Saldo pendiente: *{saldo}*{proximo_texto}\n' +
      '¡Gracias! — *{empresa}*',
    cumple:
      '¡Feliz cumpleaños, {nombre}! 🎂🎉\n' +
      'Desde *{empresa}* te deseamos un gran día.{regalo}',
  };

  const VARIABLES = [
    ['nombre', 'Nombre (solo el primero)'],
    ['nombre_completo', 'Nombre y apellido'],
    ['nt', 'Número de tarjeta'],
    ['regalo', 'Frase del descuento (cumpleaños)'],
    ['empresa', 'Nombre del negocio'],
    ['articulo', 'Artículo o producto'],
    ['plan', 'Plan (semanal, quincenal, mensual)'],
    ['cuotas', 'Cantidad de cuotas'],
    ['monto', 'Monto de la cuota'],
    ['total', 'Total de la venta'],
    ['saldo', 'Saldo pendiente'],
    ['fecha_venta', 'Fecha de la venta'],
    ['proximo_vencimiento', 'Próximo vencimiento'],
    ['cuota_numero', 'Número de la próxima cuota'],
    ['deuda', 'Deuda atrasada'],
    ['cuotas_atrasadas', 'Cuotas atrasadas'],
    ['dias_atraso', 'Días de atraso'],
    ['monto_cobrado', 'Monto cobrado (comprobante)'],
    ['fecha_cobro', 'Fecha del cobro (comprobante)'],
    ['cuotas_pagadas', 'Cuotas pagadas'],
  ];

  const fmtPesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const pesos = (n) => fmtPesos.format(Number(n) || 0).replace(/ /g, ' ');
  const fecha = (s) => (s ? s.split('-').reverse().join('/') : '—');

  // Convierte un teléfono argentino al formato de WhatsApp (549 + área + número, sin 0 ni 15).
  // Devuelve null si no se puede (por ejemplo, si falta el código de área).
  function telefonoWhatsApp(tel) {
    let d = String(tel || '').replace(/\D/g, '');
    if (!d) return null;
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('54')) { d = d.slice(2); if (d.startsWith('9')) d = d.slice(1); }
    if (d.startsWith('0')) d = d.slice(1);
    if (d.length === 12) {
      for (const i of [2, 3, 4]) {
        if (d.substr(i, 2) === '15') { d = d.slice(0, i) + d.slice(i + 2); break; }
      }
    }
    if (d.length !== 10) return null;
    return '549' + d;
  }

  // Número usable para WhatsApp de un cliente: null si está mal escrito o si se marcó que no tiene WhatsApp
  function numeroDe(cliente) {
    if (!cliente || cliente.wa === 'no') return null;
    return telefonoWhatsApp(cliente.telefono);
  }

  function telefonoLegible(numero) {
    if (!numero) return '';
    const local = numero.slice(3);
    return `+54 9 ${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6)}`;
  }

  function variables(cliente, venta, opciones) {
    const o = opciones || {};
    const nombreCompleto = String(cliente?.nombre || '').trim();
    const v = {
      nombre: nombreCompleto.split(/\s+/)[0] || '',
      nombre_completo: nombreCompleto,
      nt: cliente?.nt ?? '',
      empresa: o.empresa || 'Multimundos',
      regalo: o.descuento ? `\nPara festejarlo, tenés un *${o.descuento}% de descuento* en tu próxima compra. 🎁` : '',
    };
    if (venta) {
      const hoy = o.hoy || MM.hoy();
      const e = MM.estadoVenta(venta, o);
      Object.assign(v, {
        articulo: venta.articulo,
        plan: (MM.PLANES[venta.plan]?.nombre || '').toLowerCase(),
        cuotas: venta.cuotas,
        monto: pesos(venta.monto),
        total: pesos(e.total),
        saldo: pesos(e.saldo),
        fecha_venta: fecha(venta.fecha),
        proximo_vencimiento: fecha(e.proximoVenc),
        cuota_numero: e.proximaCuota,
        deuda: pesos(e.deuda),
        cuotas_atrasadas: e.cuotasAtrasadas,
        dias_atraso: e.diasAtraso,
        cuotas_pagadas: e.cuotasPagadas,
        proximo_texto: e.proximoVenc ? ` · Próxima cuota: ${fecha(e.proximoVenc)}` : ' · ¡Plan cancelado! 🎉',
      });
    }
    if (o.pago) Object.assign(v, { monto_cobrado: pesos(o.pago.monto), fecha_cobro: fecha(o.pago.fecha) });
    return v;
  }

  function completar(texto, vars) {
    return String(texto || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
  }

  // modo 'escritorio' abre la aplicación de WhatsApp instalada; 'web' abre WhatsApp en el navegador
  function enlace(numero, texto, modo) {
    const t = texto ? `&text=${encodeURIComponent(texto)}` : ''; // sin texto: solo se abre el chat
    if (modo === 'escritorio') return `whatsapp://send?phone=${numero}${t}`;
    return `https://api.whatsapp.com/send?phone=${numero}${t}`;
  }

  const WA = { TIPOS, PLANTILLAS, VARIABLES, telefonoWhatsApp, numeroDe, telefonoLegible, variables, completar, enlace };
  if (typeof module !== 'undefined' && module.exports) module.exports = WA;
  else global.WA = WA;
})(typeof window !== 'undefined' ? window : globalThis);
