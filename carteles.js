// Multimundos - carteles de aviso y saludos (compartido por Windows y celular).
// El Admin los envía; a cada usuario le aparecen una vez al abrir la app. Usa Nube.carteles, sesion, datos, esc y toast.
(function (global) {
  const DIAS_VIGENTE = 15; // un saludo viejo ya no se muestra (ej. a un vendedor nuevo)
  const PLANTILLAS = {
    aviso: { nombre: 'Aviso', icono: '📣', titulo: '', texto: '', boton: 'Entendido' },
    navidad: { nombre: 'Navidad', icono: '🎄', titulo: '¡Feliz Navidad!', texto: 'Que pases una hermosa Nochebuena junto a los tuyos. Gracias por todo el trabajo de este año.', boton: '¡Felices fiestas!' },
    finanio: { nombre: 'Fin de año', icono: '🎆', titulo: '¡Feliz Año Nuevo!', texto: 'Gracias por acompañarnos este año. ¡Que el que empieza venga lleno de ventas y salud!', boton: '¡Salud!' },
    trabajador: { nombre: 'Día del trabajador', icono: '🛠️', titulo: '¡Feliz Día del Trabajador!', texto: 'Gracias por el esfuerzo de todos los días. ¡Que lo disfrutes!', boton: '¡Gracias!' },
    cumple: { nombre: 'Cumpleaños', icono: '🎂', titulo: '¡Feliz cumpleaños!', texto: 'Que tengas un día genial. ¡Te deseamos lo mejor!', boton: '¡Gracias!' },
  };
  let capa = null, cola = [], revisando = false, conHistorial = false;

  function abrir(html, alCerrar) {
    cerrar();
    capa = document.createElement('div');
    capa.className = 'cartel-fondo';
    capa.innerHTML = html;
    capa.alCerrar = alCerrar;
    document.body.appendChild(capa);
    // En el celular, el botón "atrás" cierra el cartel en vez de salir de la app
    if (typeof historialEmpujar === 'function') { historialEmpujar('cartel'); conHistorial = true; }
    return capa;
  }
  function cerrar(porAtras) {
    if (!capa) return;
    const alCerrar = capa.alCerrar;
    capa.remove();
    capa = null;
    if (conHistorial) {
      conHistorial = false;
      if (porAtras !== true) { ignorarPop = true; history.back(); }
    }
    if (alCerrar) setTimeout(alCerrar, 250);
  }
  const abierto = () => !!capa;
  document.addEventListener('keydown', (e) => { if (capa && e.key === 'Escape') { e.stopPropagation(); cerrar(); } }, true);

  const tarjeta = (c, idBoton) => `
    <div class="cartel" role="dialog" aria-modal="true">
      ${c.imagen ? `<img class="cartel-img" src="${esc(c.imagen)}" alt="">` : `<div class="cartel-icono">${esc(c.icono || '📣')}</div>`}
      <div class="cartel-cuerpo">
        <h2>${esc(c.titulo)}</h2>
        ${c.texto ? `<p>${esc(c.texto)}</p>` : ''}
        <button type="button" class="cartel-boton" ${idBoton}>${esc(c.boton || 'Entendido')}</button>
      </div>
    </div>`;

  /* ---------- Lo que ve quien recibe ---------- */
  function siguiente() {
    const c = cola.shift();
    if (!c || !sesion) return;
    const el = abrir(tarjeta(c, 'data-ok'), () => { Nube.carteles.marcarVisto(c.id).catch(() => {}); siguiente(); });
    el.querySelector('[data-ok]').addEventListener('click', () => cerrar());
  }
  async function revisar() {
    if (revisando || capa || cola.length || !sesion || sesion.rol === 'admin') return;
    revisando = true;
    try {
      const nuevos = await Nube.carteles.pendientes(sesion.id, MM.sumarDias(MM.hoy(), -DIAS_VIGENTE), MM.hoy());
      if (!capa && nuevos.length) { cola = nuevos; siguiente(); }
    } catch (e) { console.warn('Carteles:', e?.message || e); } finally { revisando = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && typeof sesion !== 'undefined' && sesion) revisar(); });

  /* ---------- Admin: escribir y enviar ---------- */
  // Achica la foto antes de subirla (como mucho 900 px de lado)
  function achicar(archivo) {
    return new Promise((ok, mal) => {
      const lector = new FileReader();
      lector.onerror = mal;
      lector.onload = () => {
        const img = new Image();
        img.onerror = mal;
        img.onload = () => {
          const k = Math.min(1, 900 / Math.max(img.width, img.height));
          const lienzo = document.createElement('canvas');
          lienzo.width = Math.round(img.width * k);
          lienzo.height = Math.round(img.height * k);
          const g = lienzo.getContext('2d');
          g.fillStyle = '#fff';
          g.fillRect(0, 0, lienzo.width, lienzo.height);
          g.drawImage(img, 0, 0, lienzo.width, lienzo.height);
          let q = 0.85, url = lienzo.toDataURL('image/jpeg', q);
          while (url.length > 600000 && q > 0.3) { q -= 0.15; url = lienzo.toDataURL('image/jpeg', q); }
          ok(url);
        };
        img.src = lector.result;
      };
      lector.readAsDataURL(archivo);
    });
  }
  const destinatarios = () => datos.usuarios.filter((u) => u.rol !== 'admin' && u.activo !== false);
  const nombreDe = (id) => datos.usuarios.find((u) => u.id === id)?.nombre || 'Usuario';
  const dm = (f) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;

  async function historial(cont) {
    try {
      const lista = await Nube.carteles.historial();
      if (!cont.isConnected) return;
      cont.innerHTML = lista.length ? lista.map((c) => {
        const para = c.para ? [c.para] : destinatarios().map((u) => u.id);
        const vieron = para.filter((id) => c.vistos.includes(id));
        return `<div class="cartel-item">
          <div><b>${esc(c.icono)} ${esc(c.titulo)}</b><small>Enviado el ${dm(c.desde)} · ${c.para ? esc(nombreDe(c.para)) : 'todos'}</small>
          <small>Lo vieron ${vieron.length} de ${para.length}${vieron.length ? `: ${esc(vieron.map(nombreDe).join(', '))}` : ''}</small></div>
          <button type="button" data-quitar="${esc(c.id)}">Quitar</button></div>`;
      }).join('') : '<small>Todavía no enviaste ninguno.</small>';
      cont.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('¿Quitar este cartel? Ya no le va a aparecer a nadie.')) return;
        try { await Nube.carteles.quitar(b.dataset.quitar); historial(cont); } catch (e) { toast(e.message || 'No se pudo quitar', 'error'); }
      }));
    } catch (e) { if (cont.isConnected) cont.innerHTML = `<small>${esc(e.message || 'No se pudo cargar la lista')}</small>`; }
  }

  function redactar() {
    if (!sesion || sesion.rol !== 'admin') return;
    let imagen = null;
    const el = abrir(`
      <div class="cartel cartel-admin" role="dialog" aria-modal="true">
        <div class="cartel-cab"><h2>Enviar aviso o saludo</h2><button type="button" data-cerrar aria-label="Cerrar">✕</button></div>
        <form class="cartel-form" novalidate>
          <label>Tipo<select name="tipo">${Object.entries(PLANTILLAS).map(([k, p]) => `<option value="${k}">${p.icono} ${p.nombre}</option>`).join('')}</select></label>
          <label>Título<input name="titulo" maxlength="80" autocomplete="off"></label>
          <label>Mensaje<textarea name="texto" rows="3" maxlength="500"></textarea></label>
          <label>Texto del botón<input name="boton" maxlength="24" value="Entendido" autocomplete="off"></label>
          <label>Imagen (opcional)<input name="imagen" type="file" accept="image/*"></label>
          <label>Para<select name="para"><option value="">Todos</option>${destinatarios().map((u) => `<option value="${esc(u.id)}">${esc(u.nombre)}</option>`).join('')}</select></label>
          <div class="cartel-error" role="alert"></div>
          <div class="cartel-acciones"><button type="button" class="cartel-sec" data-previa>Vista previa</button><button type="submit" class="cartel-boton">Enviar</button></div>
        </form>
        <h3>Enviados</h3>
        <div class="cartel-historial"><small>Cargando…</small></div>
      </div>`);
    const form = el.querySelector('form');
    const f = form.elements;
    const error = el.querySelector('.cartel-error');
    const leer = () => ({
      titulo: f.titulo.value.trim(), texto: f.texto.value.trim(), boton: f.boton.value.trim() || 'Entendido',
      icono: PLANTILLAS[f.tipo.value].icono, imagen, para: f.para.value || null, desde: MM.hoy(),
    });
    f.tipo.addEventListener('change', () => {
      const p = PLANTILLAS[f.tipo.value];
      f.titulo.value = p.titulo; f.texto.value = p.texto; f.boton.value = p.boton;
    });
    f.imagen.addEventListener('change', async () => {
      error.textContent = ''; imagen = null;
      if (!f.imagen.files[0]) return;
      try { imagen = await achicar(f.imagen.files[0]); } catch (_) { error.textContent = 'No se pudo leer esa imagen. Probá con una foto JPG o PNG.'; f.imagen.value = ''; }
    });
    el.querySelector('[data-cerrar]').addEventListener('click', () => cerrar());
    el.querySelector('[data-previa]').addEventListener('click', () => {
      const previa = document.createElement('div');
      previa.className = 'cartel-fondo cartel-previa';
      previa.innerHTML = tarjeta(leer(), 'data-ok');
      el.appendChild(previa);
      previa.querySelector('[data-ok]').addEventListener('click', () => previa.remove());
    });
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const c = leer();
      if (!c.titulo) { error.textContent = 'Escribí un título.'; f.titulo.focus(); return; }
      const boton = form.querySelector('[type=submit]');
      boton.disabled = true;
      try {
        await Nube.carteles.crear(c);
        toast('Enviado');
        form.reset(); imagen = null; error.textContent = '';
        historial(el.querySelector('.cartel-historial'));
      } catch (e) { error.textContent = e.message || 'No se pudo enviar.'; } finally { boton.disabled = false; }
    });
    historial(el.querySelector('.cartel-historial'));
  }

  global.Carteles = { revisar, redactar, abierto, cerrar, olvidar: () => { cola = []; if (capa) { capa.alCerrar = null; cerrar(); } } };
})(typeof window !== 'undefined' ? window : globalThis);
