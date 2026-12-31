/* Multimundos móvil - tutorial de primer uso y novedades de cada versión (carrusel).
   Al publicar una versión nueva, agregá una entrada ARRIBA de NOVEDADES. */
'use strict';
const Guia = (() => {
  const NOVEDADES = [
    {
      version: '1.9.1',
      resumen: 'Nuevo saludo de cumpleaños',
      items: [
        { icono: '🎂', titulo: 'Tarjeta y mensaje', texto: 'Al tocar Saludar ves la tarjeta y abajo el mensaje ya escrito, que podés cambiar.' },
        { icono: '📲', titulo: 'Envío', texto: 'Al mandar, elegí WhatsApp en la lista y después el chat del cliente.' },
      ],
    },
    {
      version: '1.9.0',
      resumen: 'Cumpleaños con tarjeta y descuento',
      items: [
        { icono: '🎂', titulo: 'Fecha de nacimiento', texto: 'Se carga en la ficha del cliente, al crearlo o al editarlo.' },
        { icono: '🎉', titulo: 'Cumpleaños', texto: 'En Avisos, en Cumples, ves quién cumple hoy y en los próximos 30 días.' },
        { icono: '🎁', titulo: 'Tarjeta con descuento', texto: 'Tocá Saludar, elegí o escribí el porcentaje y mandá la tarjeta con el nombre del cliente por WhatsApp.' },
      ],
    },
    {
      version: '1.8.0',
      resumen: 'Atrasados, edición de cuotas y saludos',
      items: [
        { icono: '🕒', titulo: 'Vence hoy, atrasado y moroso', texto: 'La cuota de la semana figura "vence hoy" hasta el cierre. Después queda "atrasado" 14 días y recién ahí "moroso". Hay una pestaña para los atrasados.' },
        { icono: '✏️', titulo: 'Editar cuotas y montos', texto: 'El vendedor puede cambiarlos aunque ya haya cobros. Lo pagado queda así y el cambio vale para las cuotas que faltan.' },
        { icono: '📣', titulo: 'Carteles al abrir la app', texto: 'El Admin puede mandar avisos y saludos con imagen. Cada uno lo ve una vez al entrar.' },
      ],
    },
    {
      version: '1.7.0',
      resumen: 'Gastos y textos prolijos',
      items: [
        { icono: '🧾', titulo: 'Pestaña Gastos', texto: 'Anotá en qué gastás y cuánto. Se agrupa por semana, con el mismo cierre que los cobros. Tocá una semana anterior para ver el detalle.' },
        { icono: '🔠', titulo: 'Mayúsculas solas', texto: 'Nombres, direcciones, artículos y gastos se guardan con mayúsculas prolijas aunque los escribas en minúscula.' },
      ],
    },
    {
      version: '1.6.4',
      resumen: 'Mi semana más completa',
      items: [
        { icono: '🕖', titulo: 'Desde el cierre del lunes', texto: 'La semana muestra también lo cobrado el lunes después de la hora de cierre.' },
        { icono: '🔽', titulo: 'Lo último primero', texto: 'Los cobros se ordenan del más nuevo al más viejo.' },
        { icono: '🧾', titulo: 'Recibo a mano', texto: 'Cada cobro tiene su botón Recibo, por si no lo mandaste en el momento.' },
      ],
    },
    {
      version: '1.6.3',
      resumen: 'Créditos y saldo total por cobrar',
      items: [
        { icono: '💰', titulo: 'Saldo total por cobrar', texto: 'Arriba de la lista de clientes ves cuánto falta cobrar en total.' },
        { icono: '💵', titulo: 'Productos o Créditos', texto: 'Al agregar una venta elegí Producto o Crédito. En los créditos se anota además la plata que se presta.' },
        { icono: '📒', titulo: 'Pestaña Créditos', texto: 'Muestra el total prestado y a quién.' },
      ],
    },
    {
      version: '1.6.2',
      resumen: 'Más libertad para corregir y limpiar tu cartera',
      items: [
        { icono: '✏️', titulo: 'Editá más cosas de una venta', texto: 'Ahora podés cambiar la fecha y el adelanto de tus ventas, y pasarlas a otro cliente de tu cartera si las cargaste a la persona equivocada. Las cuotas y el monto se cambian solo si la venta todavía no tiene cobros.' },
        { icono: '🗑️', titulo: 'Eliminar ventas y clientes', texto: 'Podés eliminar tus ventas y los clientes que cargaste vos. Al eliminar, también se borran sus cobros. Pensalo bien antes de confirmar.' },
      ],
    },
    {
      version: '1.6.1',
      resumen: 'Pantalla más limpia: ventas canceladas ocultas',
      items: [
        { icono: '👁️', titulo: 'Ocultar lo cancelado', texto: 'Las ventas que quedan canceladas ya no se muestran, pero no se borran. Con el botón del ojito al lado de los filtros las volvés a ver cuando quieras.' },
        { icono: '🔢', titulo: 'Cliente sin ventas en curso', texto: 'Si todas sus ventas están canceladas, el cliente sigue en la lista como «Sin ventas» y sin número de tarjeta. Cuando le cargues una venta nueva, se le asigna un NT nuevo.' },
      ],
    },
    {
      version: '1.6.0',
      resumen: 'Cobrá a los que vencen hoy',
      items: [
        { icono: '📅', titulo: 'Vencen hoy', texto: 'En tu cartera el filtro «Vencen hoy» muestra solo las cuotas que vencen hoy. En Avisos, la pestaña «Vencen hoy» tiene el botón Recordar con un mensaje de WhatsApp listo (lo podés editar).' },
      ],
    },
    {
      version: '1.5.3',
      resumen: 'Corregí las ventas de tu cartera',
      items: [
        { icono: '✏️', titulo: 'Editar ventas', texto: 'Podés editar el artículo y el plan de tus ventas. Las cuotas y el monto, solo si todavía no tiene cobros.' },
      ],
    },
    {
      version: '1.5.2',
      resumen: 'Mis semanas, cierre configurable, borrar cobros y WhatsApp confirmado',
      items: [
        { icono: '📊', titulo: 'Historial de semanas', texto: 'En "Mi semana" tocá "Historial": totales, promedio, mejor semana y gráfico de barras de todas tus semanas de cobro.' },
        { icono: '⏰', titulo: 'Cierre de semana a elección', texto: 'El Admin elige el día y la hora del cierre desde "Más". Por defecto, lunes 23:59.' },
        { icono: '🗑️', titulo: 'Borrar un cobro mal cargado', texto: 'Podés borrar tus cobros mientras la semana siga abierta; de semanas cerradas, no.' },
        { icono: '✏️', titulo: 'Editar tus clientes', texto: 'Podés modificar los datos de los clientes que cargaste vos.' },
        { icono: '✅', titulo: 'WhatsApp confirmado', texto: 'Marcá si el número del cliente tiene WhatsApp y probalo con un toque.' },
      ],
    },
    {
      version: '1.5.1',
      resumen: 'Recibo con sello PAGADO, tema oscuro, adelanto y más',
      items: [
        { icono: '🧾', titulo: 'Recibo del cobro', texto: 'Cada cobro genera un recibo tipo ticket con el sello PAGADO, el detalle, el total y las cuotas pendientes. Lo mandás por WhatsApp con "Compartir".' },
        { icono: '💵', titulo: 'Campo Adelanto', texto: 'Al cargar una venta podés anotar el adelanto: se suma a lo cobrado ese día, sin descontar cuotas.' },
        { icono: '🔍', titulo: 'Buscador mejorado', texto: 'Escribí 12, NT 12 o #12 y ese cliente aparece primero; después los NT parecidos, el nombre, la dirección, el teléfono y el artículo.' },
        { icono: '🌙', titulo: 'Tema oscuro', texto: 'En "Más → Apariencia": automático (como el celular), claro u oscuro.' },
        { icono: '⚠️', titulo: 'Morosos al día siguiente', texto: 'Una cuota pasa a moroso al día siguiente de su vencimiento si no se pagó.' },
        { icono: '🗑️', titulo: 'Eliminar usuarios (Admin)', texto: 'El Admin puede eliminar usuarios en "Equipo", pasando sus clientes a otro vendedor o borrando lo que cargó.' },
      ],
    },
  ];
  const TUTORIAL = [
    { icono: '👋', titulo: 'Bienvenido a Multimundos', texto: 'Tu cartera de clientes, cuotas y cobros en el celular, con o sin señal. Te mostramos lo principal en un minuto.' },
    { icono: '👥', titulo: 'Clientes y ventas', texto: 'Cada cliente tiene su NT (número de tarjeta). Entrá a su ficha para cargar ventas: artículo, plan (semanal, quincenal o mensual), cuotas y monto. Si dejó algo al comprar, anotalo en "Adelanto".' },
    { icono: '💵', titulo: 'Cobrar y mandar el recibo', texto: 'En la venta tocá "Cobrar", elegí cuántas cuotas pagó y listo. Se arma un recibo con el detalle y las cuotas pendientes, y lo mandás por WhatsApp.' },
    { icono: '⚠️', titulo: 'Morosos', texto: 'La cuota de la semana figura "vence hoy" hasta el cierre; después queda atrasada 14 días y recién ahí pasa a moroso. En la pestaña de morosos ves quién debe y le avisás por WhatsApp.' },
    { icono: '📅', titulo: 'Tu semana', texto: 'La semana de cobro cierra el día y la hora que decide el Admin (por defecto, lunes 23:59). Si cargaste un cobro mal, podés borrarlo mientras la semana siga abierta.' },
    { icono: '📶', titulo: 'Sin señal también', texto: 'Si no hay internet, todo queda guardado en el celular y se sube solo cuando vuelve la señal.' },
    { icono: '🔒', titulo: 'Seguridad y comodidad', texto: 'En "Más" podés entrar con huella y elegir el tema claro u oscuro. Si prestás el celular, tocá "Salir".' },
    { icono: '🚀', titulo: '¡Listo!', texto: 'Podés volver a ver esta guía desde Más → Ayuda. ¡Éxitos con las cobranzas!' },
  ];
  const clave = (id) => `mm-guia-${id}`;
  const leer = (id) => { try { return JSON.parse(localStorage.getItem(clave(id)) || 'null') || {}; } catch (_) { return {}; } };
  const guardarG = (id, v) => { try { localStorage.setItem(clave(id), JSON.stringify(v)); } catch (_) { /* sin almacenamiento */ } };
  const partes = (v) => String(v || '0').split('.').map((n) => parseInt(n, 10) || 0);
  const cmp = (a, b) => { const x = partes(a), y = partes(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

  function carrusel({ titulo, sub, paginas, final, alCerrar }) {
    let i = 0, cerrado = false;
    const hoja = abrirHoja({
      titulo, sub,
      cuerpo: '<div class="guia-cuerpo"></div><div class="guia-puntos"></div>',
      pie: `<div class="guia-botones"><button class="btn btn-sec" type="button" id="guia-atras">Anterior</button>
            <button class="btn btn-primario" type="button" id="guia-sigue">Siguiente</button></div>
            <button class="btn btn-texto btn-ancho" type="button" id="guia-saltar">Saltar</button>`,
    });
    const cuerpo = $('.guia-cuerpo', hoja), puntos = $('.guia-puntos', hoja);
    const bAtras = $('#guia-atras', hoja), bSigue = $('#guia-sigue', hoja), bSaltar = $('#guia-saltar', hoja);
    const salir = () => { if (cerrado) return; cerrado = true; cerrarHoja(); alCerrar?.(); };
    const pintarP = () => {
      const p = paginas[i];
      cuerpo.innerHTML = `<div class="guia-pagina"><div class="guia-icono">${p.icono}</div><h3>${esc(p.titulo)}</h3><p>${esc(p.texto)}</p></div>`;
      puntos.innerHTML = paginas.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      bAtras.style.visibility = i === 0 ? 'hidden' : 'visible';
      bSigue.textContent = i === paginas.length - 1 ? final : 'Siguiente';
      bSaltar.style.visibility = i === paginas.length - 1 ? 'hidden' : 'visible';
    };
    bAtras.addEventListener('click', () => { if (i > 0) { i--; pintarP(); } });
    bSigue.addEventListener('click', () => { if (i < paginas.length - 1) { i++; pintarP(); } else salir(); });
    bSaltar.addEventListener('click', salir);
    pintarP();
  }
  const verTutorial = (alCerrar) => carrusel({ titulo: 'Cómo funciona', sub: 'Deslizá con los botones', paginas: TUTORIAL, final: '¡A trabajar!', alCerrar });
  function verNovedades(desde, actual, alCerrar) {
    const nuevas = NOVEDADES.filter((n) => cmp(n.version, desde) > 0 && cmp(n.version, actual) <= 0);
    if (!nuevas.length) { alCerrar?.(); return false; }
    carrusel({ titulo: `Novedades de la versión ${nuevas[0].version}`, sub: nuevas[0].resumen, paginas: nuevas.flatMap((n) => n.items), final: 'Entendido', alCerrar });
    return true;
  }
  const verTodasLasNovedades = () => carrusel({ titulo: 'Novedades', sub: `Versión ${NOVEDADES[0].version}`, paginas: NOVEDADES.flatMap((n) => n.items), final: 'Cerrar' });

  function alIngresar() {
    if (!sesion || hojaAbierta()) return;
    const id = sesion.id, version = VERSION_MOVIL.startsWith('__') ? NOVEDADES[0].version : VERSION_MOVIL;
    const g = leer(id);
    const marcar = () => guardarG(id, { tutorial: true, version });
    if (!g.tutorial) return verTutorial(marcar);
    if (cmp(version, g.version || '0.0.0') > 0 && !verNovedades(g.version || '0.0.0', version, marcar)) marcar();
  }
  return { alIngresar, verTutorial, verTodasLasNovedades, cmp, NOVEDADES };
})();
