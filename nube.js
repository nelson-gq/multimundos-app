// Multimundos - conexión con la nube (Supabase) y trabajo sin internet.
//
// Cómo funciona:
//  * Cada usuario tiene en la PC una copia local de lo que puede ver (archivo "cache-<id>").
//  * El programa trabaja siempre sobre esa copia. Al guardar se compara con "base" (lo último
//    que se sabe que está en el servidor) y las diferencias se suben. Sin internet quedan
//    pendientes y se suben cuando vuelve la conexión.
//  * Para bajar, se piden las filas que cambiaron desde la última vez ("actualizado" lo pone
//    el servidor). Además el servidor avisa en tiempo real cuando algo cambia.
(function () {
  'use strict';
  const C = window.MM_CONFIG;
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
  });
  const correoDe = (usuario) => `${usuario}@${C.dominioUsuarios}`;

  /* ---------- Almacén local (archivo en Electron, localStorage en el navegador de prueba) ---------- */
  const Local = window.multimundos
    ? { leer: (n) => window.multimundos.leer(n), escribir: (n, d) => window.multimundos.escribir(n, d) }
    : {
        leer: async (n) => {
          try { return { datos: JSON.parse(localStorage.getItem('mm-' + n) || 'null') }; }
          catch (e) { return { datos: null, aviso: 'La copia local estaba dañada; se vuelve a descargar todo.' }; }
        },
        escribir: async (n, d) => { localStorage.setItem('mm-' + n, JSON.stringify(d)); return true; },
      };

  /* ---------- Formato del programa <-> formato de la base ---------- */
  const MAPA = {
    clientes: [['id', 'id'], ['nt', 'nt'], ['nombre', 'nombre'], ['direccion', 'direccion'], ['telefono', 'telefono'],
      ['vendedorId', 'vendedor_id'], ['wa', 'wa'], ['nacimiento', 'nacimiento'], ['creado', 'creado'], ['cargadoPor', 'cargado_por']],
    ventas: [['id', 'id'], ['clienteId', 'cliente_id'], ['articulo', 'articulo'], ['fecha', 'fecha'], ['plan', 'plan'],
      ['cuotas', 'cuotas'], ['monto', 'monto'], ['saldoInicial', 'saldo_inicial'], ['primerVenc', 'primer_venc'],
      ['adelanto', 'adelanto'], ['prestado', 'prestado'], ['creado', 'creado'], ['cargadoPor', 'cargado_por']],
    pagos: [['id', 'id'], ['ventaId', 'venta_id'], ['fecha', 'fecha'], ['monto', 'monto'], ['creado', 'creado'], ['cobradoPor', 'cobrado_por']],
    avisos: [['id', 'id'], ['clienteId', 'cliente_id'], ['ventaId', 'venta_id'], ['tipo', 'tipo'], ['vence', 'vence'], ['texto', 'texto'],
      ['creado', 'creado'], ['enviadoPor', 'enviado_por']],
    gastos: [['id', 'id'], ['motivo', 'motivo'], ['monto', 'monto'], ['fecha', 'fecha'], ['creado', 'creado'], ['usuarioId', 'usuario_id']],
  };
  const NULABLES = new Set(['vendedor_id', 'primer_venc']); // se mandan aunque estén vacíos (para poder borrarlos)
  const NUMEROS = new Set(['cuotas', 'monto', 'saldo_inicial', 'adelanto', 'prestado']);
  // Columnas nuevas que pueden faltar en la nube (si no se corrió su SQL, se sube sin ellas y nada se bloquea)
  const OPCIONALES = { ventas: ['adelanto', 'prestado'], clientes: ['wa', 'nacimiento'] };
  const sinOpcionales = (tabla, fila) => { const r = { ...fila }; for (const c of OPCIONALES[tabla] || []) delete r[c]; return r; };
  const ORDEN = ['clientes', 'ventas', 'pagos', 'avisos', 'gastos'];
  const POSTERIORES = new Set(['avisos', 'gastos']); // tablas que pueden no estar en la nube o en una copia vieja // al subir: primero el cliente, después la venta, después el cobro
  // Tabla que todavía no existe en la nube (por ejemplo, avisos antes de correr whatsapp.sql): se ignora sin romper nada
  const faltaTabla = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /Could not find the table|does not exist/i.test(e?.message || '');

  function aRemoto(tabla, x) {
    const r = {};
    for (const [l, rem] of MAPA[tabla]) {
      let v = x[l];
      // El adelanto solo viaja si hay (así las bases sin la columna nueva siguen andando)
      if ((rem === 'adelanto' || rem === 'prestado') && !(Number(v) > 0)) continue; // ídem el monto prestado de los créditos
      if (rem === 'wa' && !v) continue; // la marca de WhatsApp solo viaja si hay una
      if (rem === 'nacimiento' && !v) continue; // ídem la fecha de nacimiento
      if (v === undefined || v === null) { if (NULABLES.has(rem)) r[rem] = null; continue; }
      if (NUMEROS.has(rem)) v = Number(v);
      r[rem] = v;
    }
    return r;
  }
  function aLocal(tabla, r) {
    const x = {};
    for (const [l, rem] of MAPA[tabla]) {
      let v = r[rem];
      if (v === undefined) continue;
      if (v !== null && NUMEROS.has(rem)) v = Number(v);
      x[l] = v;
    }
    if (tabla === 'pagos' && r.recibido) x.recibido = r.recibido; // hora del servidor (solo lectura)
    return x;
  }
  function aUsuario(p) {
    return { id: p.id, nombre: p.nombre, usuario: p.usuario, rol: p.rol, activo: p.activo !== false, creado: p.creado, creadoPor: p.creado_por, foto: p.foto || null };
  }

  /* ---------- Estado ---------- */
  let ctx = null; // { perfil, clave, datos, sync, alCambiar, alEstado }
  let enLinea = false;
  let conSesionNube = false;
  let canal = null;
  let temporizador = null;
  let reloj = null;
  let trabajando = null;
  let ultimoError = '';

  const nombreCache = () => 'cache-' + ctx.perfil.id;
  function syncVacio() { return { base: {}, ultimaSync: {}, rechazados: {}, huerfanos: {} }; }

  async function persistir() {
    if (!ctx) return;
    await Local.escribir(nombreCache(), { version: 3, datos: ctx.datos, sync: ctx.sync });
  }

  // Lo que hay localmente, en formato de la base: clave "tabla:id" -> fila
  function filasLocales() {
    const m = new Map();
    for (const c of ctx.datos.clientes) {
      const fc = aRemoto('clientes', c);
      // Si antes tenía marca de WhatsApp en la nube y ahora no, se manda vacío para borrarla
      if (fc.wa === undefined && /"wa":/.test(ctx.sync.base['clientes:' + c.id] || '')) fc.wa = '';
      if (fc.nacimiento === undefined && /"nacimiento":"/.test(ctx.sync.base['clientes:' + c.id] || '')) fc.nacimiento = null;
      m.set('clientes:' + c.id, fc);
    }
    for (const v of ctx.datos.ventas) {
      const fv = aRemoto('ventas', v);
      // Si antes tenía adelanto en la nube y ahora no, se manda 0 para borrarlo
      if (fv.adelanto === undefined && /"adelanto":/.test(ctx.sync.base['ventas:' + v.id] || '')) fv.adelanto = 0;
      if (fv.prestado === undefined && /"prestado":/.test(ctx.sync.base['ventas:' + v.id] || '')) fv.prestado = 0; // dejó de ser crédito
      m.set('ventas:' + v.id, fv);
      for (const p of v.pagos || []) m.set('pagos:' + p.id, aRemoto('pagos', { ...p, ventaId: v.id }));
    }
    for (const a of ctx.datos.avisos || []) m.set('avisos:' + a.id, aRemoto('avisos', a));
    for (const g of ctx.datos.gastos || []) m.set('gastos:' + g.id, aRemoto('gastos', g));
    return m;
  }

  // Cambios locales que todavía no están en el servidor
  function pendientes() {
    const lista = [];
    const locales = filasLocales();
    const { base, rechazados } = ctx.sync;
    for (const [k, fila] of locales) {
      const s = JSON.stringify(fila);
      if (base[k] === s) continue;
      if (rechazados[k] && rechazados[k].sello === s) continue; // ya se intentó y el servidor no lo aceptó
      lista.push({ k, tabla: k.split(':')[0], fila, sello: s });
    }
    for (const k of Object.keys(base)) {
      if (!locales.has(k)) lista.push({ k, tabla: k.split(':')[0], id: k.slice(k.indexOf(':') + 1), borrar: true });
    }
    return lista;
  }

  function avisarEstado() {
    if (!ctx) return;
    const pend = pendientes().length;
    const rech = Object.keys(ctx.sync.rechazados).length;
    ctx.alEstado?.({ enLinea: enLinea && conSesionNube, pendientes: pend, rechazados: rech, trabajando: !!trabajando, error: ultimoError });
  }

  const esErrorDeRed = (e) => {
    const m = String(e?.message || e || '');
    return e?.name === 'AuthRetryableFetchError' || e?.status === 0
      || /Failed to fetch|NetworkError|network ?error|fetch failed|ERR_INTERNET|ERR_NAME|ERR_CONNECTION|timed? ?out/i.test(m);
  };

  /* ---------- Subir ---------- */
  async function subir() {
    const rol = ctx.perfil.rol;
    if (rol !== 'admin' && rol !== 'vendedor') return; // el visitante nunca sube nada
    const lista = pendientes();
    if (!lista.length) return;
    const esAdmin = rol === 'admin';
    let cambio = false;
    // Si la nube rechazó algo por una columna nueva todavía no creada (adelanto, wa), se reintenta todo lo rechazado:
    // ahora se sube sin esa columna y lo que dependía de eso ya puede seguir.
    if (Object.values(ctx.sync.rechazados).some((x) => /adelanto|prestado|'wa'|nacimiento|avisos_tipo_check/i.test(x.error || ''))) { ctx.sync.rechazados = {}; cambio = true; }
    for (const tabla of ORDEN) {
      const altas = lista.filter((x) => x.tabla === tabla && !x.borrar);
      for (let i = 0; i < altas.length; i += 200) {
        const grupo = altas.slice(i, i + 200);
        const consulta = async (filas) => {
          const subirFilas = (fs) => sb.from(tabla).upsert(fs, { onConflict: 'id', ignoreDuplicates: !esAdmin && tabla !== 'clientes' && tabla !== 'ventas' });
          let r = await subirFilas(filas.map((x) => x.fila));
          // Base sin una columna nueva (falta correr su SQL en Supabase): se sube la fila sin ese dato
          const opc = OPCIONALES[tabla] || [];
          if (r.error && opc.some((c) => (r.error.message || '').toLowerCase().includes("'" + c + "'"))) {
            r = await subirFilas(filas.map((x) => sinOpcionales(tabla, x.fila)));
            if (!r.error) {
              filas.forEach((x) => { if (opc.some((c) => x.fila[c] !== undefined)) x.parcial = true; });
              if (filas.some((x) => x.parcial)) ultimoError = tabla === 'ventas'
                ? 'Falta correr el SQL del adelanto o de los créditos en Supabase: esos montos de algunas ventas todavía no se suben a la nube.'
                : 'Falta correr un SQL en Supabase (marca de WhatsApp o cumpleaños): esos datos todavía no se suben a la nube.';
            }
          }
          return r;
        };
        // Lo subido sin esas columnas queda como pendiente (se vuelve a intentar cuando existan)
        const sello = (x) => (x.parcial ? JSON.stringify(sinOpcionales(tabla, x.fila)) : x.sello);
        const { error } = await consulta(grupo);
        if (!error) { grupo.forEach((x) => { ctx.sync.base[x.k] = sello(x); delete ctx.sync.rechazados[x.k]; }); cambio = true; continue; }
        if (esErrorDeRed(error)) throw error;
        if (faltaTabla(error)) break; // queda pendiente hasta que exista la tabla
        // Algo del grupo no fue aceptado: se prueba de a una para aislar el problema
        for (const x of grupo) {
          const r = await consulta([x]);
          if (!r.error) { ctx.sync.base[x.k] = sello(x); delete ctx.sync.rechazados[x.k]; }
          else if (esErrorDeRed(r.error)) throw r.error;
          else ctx.sync.rechazados[x.k] = { sello: x.sello, error: r.error.message, tabla, fila: x.fila, cuando: new Date().toISOString() };
          cambio = true;
        }
      }
    }
    // Bajas (en el servidor se marcan como borradas). El Admin borra todo. El vendedor puede borrar ventas de su cartera
    // y los clientes que cargó (el servidor lo controla y borra también sus cobros); un cobro suelto solo si es propio y de la semana abierta.
    let bajas = lista.filter((x) => x.borrar);
    if (bajas.length && !esAdmin) {
      let cobros = bajas.filter((x) => x.tabla === 'pagos');
      bajas = bajas.filter((x) => x.tabla !== 'pagos');
      let rechazo = false;
      // Los cobros de una venta que se borra los borra el servidor junto con la venta: no se mandan uno por uno
      const ventasBorradas = new Set(bajas.filter((x) => x.tabla === 'ventas').map((x) => x.id));
      cobros = cobros.filter((x) => {
        let vid = null;
        try { vid = JSON.parse(ctx.sync.base[x.k] || 'null')?.venta_id; } catch { /* sin dato */ }
        if (vid && ventasBorradas.has(vid)) return false;
        return true;
      });
      for (const tabla of ['ventas', 'clientes', 'gastos']) {
        const ids = bajas.filter((x) => x.tabla === tabla).map((x) => x.id);
        for (let i = 0; i < ids.length; i += 100) {
          const parte = ids.slice(i, i + 100);
          const { data, error } = await sb.from(tabla).update({ borrado: true }).in('id', parte).select('id');
          if (error) { if (esErrorDeRed(error)) throw error; if (!faltaTabla(error)) ultimoError = error.message; rechazo = true; parte.forEach((id) => delete ctx.sync.base[tabla + ':' + id]); continue; }
          const hechos = new Set((data || []).map((r) => r.id));
          for (const id of parte) {
            delete ctx.sync.base[tabla + ':' + id];
            if (!hechos.has(id)) { rechazo = true; ultimoError = `La nube no permitió eliminar ${tabla === 'ventas' ? 'una venta' : tabla === 'gastos' ? 'un gasto' : 'un cliente'}. Se volvió a cargar.`; }
          }
          cambio = true;
        }
      }
      // Los cobros de lo recién borrado ya no están en la base local: se limpian para que no se reintenten
      for (const x of lista) if (x.borrar && x.tabla === 'pagos' && !cobros.includes(x)) delete ctx.sync.base[x.k];
      bajas = bajas.filter((x) => x.tabla !== 'ventas' && x.tabla !== 'clientes' && x.tabla !== 'gastos');
      for (let i = 0; i < cobros.length; i += 100) {
        const parte = cobros.slice(i, i + 100).map((x) => x.id);
        const { data, error } = await sb.from('pagos').update({ borrado: true }).in('id', parte).select('id');
        if (error) { if (esErrorDeRed(error)) throw error; if (!faltaTabla(error)) ultimoError = error.message; rechazo = true; parte.forEach((id) => delete ctx.sync.base['pagos:' + id]); continue; }
        const hechos = new Set((data || []).map((r) => r.id));
        for (const id of parte) {
          delete ctx.sync.base['pagos:' + id];
          if (!hechos.has(id)) { rechazo = true; ultimoError = 'La nube no permitió anular un cobro (solo se puede en la semana abierta y si es tuyo). Se volvió a cargar.'; }
        }
        cambio = true;
      }
      if (rechazo) ctx.sync.ultimaSync = {};
    }
    if (bajas.length && esAdmin) {
      for (const tabla of [...ORDEN].reverse()) {
        const ids = bajas.filter((x) => x.tabla === tabla).map((x) => x.id);
        for (let i = 0; i < ids.length; i += 200) {
          const parte = ids.slice(i, i + 200);
          const { error } = await sb.from(tabla).update({ borrado: true }).in('id', parte);
          if (error) { if (esErrorDeRed(error)) throw error; if (!faltaTabla(error)) ultimoError = error.message; continue; }
          parte.forEach((id) => delete ctx.sync.base[tabla + ':' + id]);
          cambio = true;
        }
      }
    } else if (bajas.length) {
      // Un vendedor no borra: lo que desapareció localmente se vuelve a bajar
      bajas.forEach((x) => delete ctx.sync.base[x.k]);
      ctx.sync.ultimaSync = {};
    }
    if (cambio) await persistir();
  }

  /* ---------- Bajar ---------- */
  async function traerCambios(tabla, desde) {
    const filas = [];
    for (let i = 0; ; i += 1000) {
      let q = sb.from(tabla).select('*').order('actualizado', { ascending: true }).order('id', { ascending: true }).range(i, i + 999);
      if (desde) q = q.gt('actualizado', desde);
      const { data, error } = await q;
      if (error) throw error;
      filas.push(...data);
      if (data.length < 1000) break;
    }
    return filas;
  }

  function aplicar(tabla, r, pendLocales) {
    const d = ctx.datos;
    const k = tabla + ':' + r.id;
    if (tabla === 'perfiles') {
      const u = aUsuario(r);
      const i = d.usuarios.findIndex((x) => x.id === r.id);
      if (i >= 0) d.usuarios[i] = u; else d.usuarios.push(u);
      return;
    }
    if (r.borrado) {
      delete ctx.sync.base[k];
      if (tabla === 'clientes') {
        d.clientes = d.clientes.filter((x) => x.id !== r.id);
      } else if (tabla === 'ventas') {
        d.ventas = d.ventas.filter((x) => x.id !== r.id);
      } else if (tabla === 'avisos') {
        d.avisos = (d.avisos || []).filter((x) => x.id !== r.id);
      } else if (tabla === 'gastos') {
        d.gastos = (d.gastos || []).filter((x) => x.id !== r.id);
      } else {
        for (const v of d.ventas) v.pagos = (v.pagos || []).filter((p) => p.id !== r.id);
        delete ctx.sync.huerfanos[r.id];
      }
      return;
    }
    const local = aLocal(tabla, r);
    const sello = JSON.stringify(aRemoto(tabla, local));
    ctx.sync.base[k] = sello;
    if (pendLocales.has(k)) return; // hay un cambio local sin subir: se conserva y se sube después
    if (tabla === 'clientes') {
      const i = d.clientes.findIndex((x) => x.id === r.id);
      if (i >= 0) Object.assign(d.clientes[i], local); else d.clientes.push(local);
    } else if (tabla === 'ventas') {
      const i = d.ventas.findIndex((x) => x.id === r.id);
      if (i >= 0) { Object.assign(d.ventas[i], local); d.ventas[i].pagos = d.ventas[i].pagos || []; }
      else d.ventas.push({ ...local, pagos: [] });
    } else if (tabla === 'avisos') {
      d.avisos = d.avisos || [];
      const i = d.avisos.findIndex((x) => x.id === r.id);
      if (i >= 0) Object.assign(d.avisos[i], local); else d.avisos.push(local);
    } else if (tabla === 'gastos') {
      d.gastos = d.gastos || [];
      const i = d.gastos.findIndex((x) => x.id === r.id);
      if (i >= 0) Object.assign(d.gastos[i], local); else d.gastos.push(local);
    } else {
      const v = d.ventas.find((x) => x.id === local.ventaId);
      if (!v) { ctx.sync.huerfanos[r.id] = r; return; } // llegó antes que su venta
      delete ctx.sync.huerfanos[r.id];
      const { ventaId, ...pago } = local;
      const i = v.pagos.findIndex((p) => p.id === r.id);
      if (i >= 0) Object.assign(v.pagos[i], pago); else v.pagos.push(pago);
    }
  }

  async function bajar() {
    const pendLocales = new Set(pendientes().map((x) => x.k));
    const conocidos = new Set(ctx.datos.clientes.map((c) => c.id));
    const primeraVez = !ctx.sync.ultimaSync.clientes;
    let cambio = false;
    for (const tabla of ['perfiles', ...ORDEN]) {
      const ult = ctx.sync.ultimaSync[tabla];
      // Se pide con 5 segundos de margen por si dos cambios llegaron casi juntos
      const desde = ult ? new Date(Date.parse(ult) - 5000).toISOString() : null;
      let filas;
      try { filas = await traerCambios(tabla, desde); }
      catch (e) { if (faltaTabla(e)) continue; throw e; }
      for (const r of filas) aplicar(tabla, r, pendLocales);
      if (filas.length) { ctx.sync.ultimaSync[tabla] = filas[filas.length - 1].actualizado; cambio = true; }
      // Clientes que este usuario recién empieza a ver (por ejemplo, el Admin se los asignó):
      // sus ventas y cobros son viejos y no entran en "lo que cambió", así que se piden aparte.
      if (tabla === 'clientes' && !primeraVez) {
        const nuevos = filas.filter((r) => !r.borrado && !conocidos.has(r.id)).map((r) => r.id);
        for (let i = 0; i < nuevos.length; i += 100) {
          const { data: vs, error } = await sb.from('ventas').select('*').in('cliente_id', nuevos.slice(i, i + 100));
          if (error) throw error;
          vs.forEach((r) => aplicar('ventas', r, pendLocales));
          const idsV = vs.map((r) => r.id);
          for (let j = 0; j < idsV.length; j += 100) {
            const { data: ps, error: e2 } = await sb.from('pagos').select('*').in('venta_id', idsV.slice(j, j + 100));
            if (e2) throw e2;
            ps.forEach((r) => aplicar('pagos', r, pendLocales));
          }
          const { data: as, error: e3 } = await sb.from('avisos').select('*').in('cliente_id', nuevos.slice(i, i + 100));
          if (e3 && !faltaTabla(e3)) throw e3;
          (as || []).forEach((r) => aplicar('avisos', r, pendLocales));
        }
      }
    }
    // Configuración general (plantillas de WhatsApp, etc.): es chica, se baja entera
    {
      const { data, error } = await sb.from('configuracion').select('clave, valor');
      if (error && !faltaTabla(error)) throw error;
      const config = {};
      (data || []).forEach((r) => { config[r.clave] = r.valor; });
      if (JSON.stringify(config) !== JSON.stringify(ctx.datos.config || {})) { ctx.datos.config = config; cambio = true; }
    }
    // Cobros que habían llegado antes que su venta
    for (const r of Object.values(ctx.sync.huerfanos)) aplicar('pagos', r, pendLocales);
    if (cambio) { await persistir(); ctx.alCambiar?.(); }
  }

  // Ids de una tabla que este usuario puede ver en la nube (de a 1000)
  async function idsEnNube(tabla, soloVigentes = true) {
    const ids = new Set();
    for (let i = 0; ; i += 1000) {
      let q = sb.from(tabla).select('id').order('id').range(i, i + 999);
      if (soloVigentes) q = q.eq('borrado', false);
      const { data, error } = await q;
      if (error) throw error;
      data.forEach((r) => ids.add(r.id));
      if (data.length < 1000) break;
    }
    return ids;
  }

  // Quita de la copia local lo que ya no está en la nube para este usuario: clientes que el Admin
  // pasó a otro vendedor, y todo lo que se borró directamente en la base (usuarios, clientes, ventas).
  async function depurar() {
    const pendLocales = new Set(pendientes().map((x) => x.k));
    let cambio = false;

    // Usuarios borrados de la nube
    const perfiles = await idsEnNube('perfiles', false);
    const antes = ctx.datos.usuarios.length;
    ctx.datos.usuarios = ctx.datos.usuarios.filter((u) => perfiles.has(u.id) || u.id === ctx.perfil.id);
    if (ctx.datos.usuarios.length !== antes) cambio = true;
    // Mensajes de chat de usuarios borrados (en la nube se borraron junto con el usuario)
    const chat = chatLocal();
    const antesChat = chat.mensajes.length;
    chat.mensajes = chat.mensajes.filter((m) => perfiles.has(m.de) && (!m.para || perfiles.has(m.para)));
    if (chat.mensajes.length !== antesChat) cambio = true;

    // Ventas borradas de la nube (sus cobros se van con ellas)
    const ventasNube = await idsEnNube('ventas');
    const ventasFueraIds = new Set(ctx.datos.ventas.filter((v) => !ventasNube.has(v.id) && !pendLocales.has('ventas:' + v.id)).map((v) => v.id));
    if (ventasFueraIds.size) {
      for (const v of ctx.datos.ventas.filter((x) => ventasFueraIds.has(x.id))) {
        delete ctx.sync.base['ventas:' + v.id];
        (v.pagos || []).forEach((p) => delete ctx.sync.base['pagos:' + p.id]);
      }
      ctx.datos.ventas = ctx.datos.ventas.filter((v) => !ventasFueraIds.has(v.id));
      cambio = true;
    }

    const visibles = await idsEnNube('clientes');
    const fuera = ctx.datos.clientes.filter((c) => !visibles.has(c.id) && !pendLocales.has('clientes:' + c.id)).map((c) => c.id);
    if (!fuera.length) {
      if (cambio) { await persistir(); ctx.alCambiar?.(); }
      return;
    }
    const set = new Set(fuera);
    const ventasFuera = ctx.datos.ventas.filter((v) => set.has(v.clienteId));
    for (const v of ventasFuera) {
      delete ctx.sync.base['ventas:' + v.id];
      (v.pagos || []).forEach((p) => delete ctx.sync.base['pagos:' + p.id]);
    }
    fuera.forEach((id) => delete ctx.sync.base['clientes:' + id]);
    (ctx.datos.avisos || []).filter((a) => set.has(a.clienteId)).forEach((a) => delete ctx.sync.base['avisos:' + a.id]);
    ctx.datos.avisos = (ctx.datos.avisos || []).filter((a) => !set.has(a.clienteId));
    ctx.datos.ventas = ctx.datos.ventas.filter((v) => !set.has(v.clienteId));
    ctx.datos.clientes = ctx.datos.clientes.filter((c) => !set.has(c.id));
    await persistir();
    ctx.alCambiar?.();
  }

  /* ---------- Chat interno ----------
     Los mensajes se guardan en la copia local (datos.chat) y se envían apenas hay conexión.
     Sin internet quedan "pendientes" y salen solos cuando vuelve. La hora la pone el servidor. */
  const CHAT_DIAS = 30;
  const msDe = (iso) => Date.parse(iso || '') || 0;
  function chatLocal() {
    const d = ctx.datos;
    if (!d.chat || typeof d.chat !== 'object') d.chat = {};
    const c = d.chat;
    c.mensajes = Array.isArray(c.mensajes) ? c.mensajes : [];
    c.leidos = c.leidos && typeof c.leidos === 'object' ? c.leidos : {};
    c.leidosPend = c.leidosPend && typeof c.leidosPend === 'object' ? c.leidosPend : {};
    return c;
  }
  const aMensaje = (r) => ({ id: r.id, conversacion: r.conversacion, de: r.de, para: r.para || null, texto: r.texto, creado: r.creado });
  // Agrega o actualiza mensajes que vinieron del servidor. Devuelve los que son nuevos.
  function chatAplicar(filas) {
    const c = chatLocal();
    const porId = new Map(c.mensajes.map((m) => [m.id, m]));
    const nuevos = [];
    for (const r of filas) {
      const m = porId.get(r.id);
      if (m) { Object.assign(m, aMensaje(r)); delete m.pendiente; delete m.error; }
      else { const n = aMensaje(r); c.mensajes.push(n); porId.set(n.id, n); nuevos.push(n); }
    }
    if (filas.length) {
      const limite = Date.now() - CHAT_DIAS * 864e5;
      c.mensajes = c.mensajes.filter((m) => m.pendiente || msDe(m.creado) > limite).sort((a, b) => msDe(a.creado) - msDe(b.creado));
    }
    return nuevos;
  }
  async function chatSync() {
    if (!conSesionNube || ctx.chatNoDisponible) return;
    const c = chatLocal();
    let cambio = false;
    // 1) Enviar los pendientes
    for (const m of c.mensajes.filter((x) => x.pendiente)) {
      const fila = { id: m.id, conversacion: m.conversacion, para: m.para || null, texto: m.texto };
      const { data, error } = await sb.from('chat_mensajes').upsert(fila, { onConflict: 'id', ignoreDuplicates: true }).select();
      if (error) {
        if (esErrorDeRed(error)) throw error;
        if (faltaTabla(error)) { ctx.chatNoDisponible = true; return; }
        m.error = 'No se pudo enviar: ' + error.message; delete m.pendiente; cambio = true; continue;
      }
      if (data && data[0]) Object.assign(m, aMensaje(data[0]));
      delete m.pendiente; cambio = true;
    }
    // 2) Bajar lo nuevo (con 2 minutos de margen; los repetidos se descartan por id)
    const desde = c.ultima ? new Date(msDe(c.ultima) - 120000).toISOString() : new Date(Date.now() - CHAT_DIAS * 864e5).toISOString();
    const { data, error } = await sb.from('chat_mensajes').select('*').gt('creado', desde).order('creado', { ascending: true }).limit(2000);
    if (error) {
      if (faltaTabla(error)) { ctx.chatNoDisponible = true; return; }
      throw error;
    }
    const nuevos = chatAplicar(data);
    if (data.length) { c.ultima = data[data.length - 1].creado; cambio = true; }
    // 3) Marcas de leído (para que los "no leídos" sean iguales en todas las PC del usuario)
    const pend = Object.entries(c.leidosPend);
    if (pend.length) {
      const { error: e2 } = await sb.from('chat_leidos').upsert(pend.map(([conversacion, hasta]) => ({ usuario: ctx.perfil.id, conversacion, hasta })), { onConflict: 'usuario,conversacion' });
      if (e2) { if (esErrorDeRed(e2)) throw e2; } else { c.leidosPend = {}; cambio = true; }
    }
    const { data: lei, error: e3 } = await sb.from('chat_leidos').select('conversacion, hasta');
    if (!e3) for (const r of lei || []) if (msDe(r.hasta) > msDe(c.leidos[r.conversacion])) { c.leidos[r.conversacion] = r.hasta; cambio = true; }
    if (cambio) await persistir();
    if (nuevos.length || cambio) ctx.alChat?.(nuevos);
  }

  /* ---------- Ciclo de sincronización ---------- */
  async function reconectar() {
    // Ingresó sin internet (o retomó una sesión guardada): ahora se inicia la sesión en la nube
    if (!ctx.clave && !ctx.tokens) { ctx.alSesionInvalida?.('La sesión venció. Volvé a ingresar.'); return false; }
    const { data, error } = ctx.tokens
      ? await sb.auth.setSession(ctx.tokens)
      : await sb.auth.signInWithPassword({ email: correoDe(ctx.perfil.usuario), password: ctx.clave });
    if (error || !data?.user) {
      if (esErrorDeRed(error)) throw error;
      ctx.alSesionInvalida?.(ctx.tokens ? 'La sesión venció. Volvé a ingresar.' : 'Tu contraseña cambió o el usuario fue modificado. Volvé a ingresar.');
      return false;
    }
    if (data.user.id !== ctx.perfil.id) { ctx.alSesionInvalida?.('La sesión no corresponde a este usuario. Volvé a ingresar.'); return false; }
    ctx.tokens = null;
    conSesionNube = true;
    ctx.alTokens?.();
    await verificarPerfil(data.user.id);
    suscribir();
    return true;
  }

  async function verificarPerfil(id) {
    const { data: p, error } = await sb.from('perfiles').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!p || !p.activo || p.rol === 'pendiente') {
      ctx.alSesionInvalida?.(!p || p.rol === 'pendiente' ? 'Tu usuario todavía no tiene un rol asignado.' : 'Tu usuario fue desactivado. Consultá con el Admin.');
      return false;
    }
    if (p.rol !== ctx.perfil.rol || p.nombre !== ctx.perfil.nombre) { Object.assign(ctx.perfil, aUsuario(p)); ctx.alPerfil?.(ctx.perfil); }
    return true;
  }

  async function sincronizar({ depurarTambien = false } = {}) {
    if (!ctx) return;
    if (trabajando) { trabajando.otraVez = true; return trabajando.promesa; }
    const t = { otraVez: false };
    trabajando = t;
    avisarEstado();
    t.promesa = (async () => {
      try {
        if (!conSesionNube && !(await reconectar())) return;
        await subir();
        await bajar();
        await chatSync();
        if (depurarTambien) await depurar();
        enLinea = true;
        ultimoError = '';
      } catch (e) {
        enLinea = false;
        if (!esErrorDeRed(e)) { ultimoError = e.message || String(e); console.error('Sincronización:', e); }
      } finally {
        trabajando = null;
        avisarEstado();
        if (t.otraVez && ctx) programar(500);
      }
    })();
    return t.promesa;
  }

  function programar(ms = 1200) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => sincronizar(), ms);
  }

  function suscribir() {
    if (canal) return;
    canal = sb.channel('cambios-multimundos');
    for (const tabla of ['perfiles', ...ORDEN, 'configuracion']) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table: tabla }, () => programar(800));
    }
    // Mensajes de chat: se muestran al instante, sin esperar la sincronización completa
    canal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_mensajes' }, async (p) => {
      if (!ctx || !p?.new?.id) return;
      const nuevos = chatAplicar([p.new]);
      const c = chatLocal();
      if (msDe(p.new.creado) > msDe(c.ultima)) c.ultima = p.new.creado;
      await persistir();
      ctx.alChat?.(nuevos);
    });
    canal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'carteles' }, () => window.Carteles?.revisar());
    canal.subscribe();
  }

  // Cuando la nube renueva el permiso de acceso (cada hora), se avisa para guardar el nuevo
  sb.auth.onAuthStateChange((evento) => { if (evento === 'TOKEN_REFRESHED' && ctx && conSesionNube) ctx.alTokens?.(); });

  window.addEventListener('online', () => programar(300));
  window.addEventListener('offline', () => { enLinea = false; avisarEstado(); });

  /* ---------- API pública ---------- */
  // Carteles de aviso y saludos: se consultan directo (necesitan internet)
  async function consultar(pedido) {
    if (!conSesionNube) throw new Error('Necesitás internet para esto.');
    const { data, error } = await pedido;
    if (error) throw new Error(faltaTabla(error) ? 'Falta preparar la nube: correr supabase/carteles.sql.' : error.message);
    return data || [];
  }
  const carteles = {
    async pendientes(usuario, desde, hasta) {
      if (!conSesionNube) return [];
      const lista = await consultar(sb.from('carteles').select('id, para').eq('borrado', false).gte('desde', desde).lte('desde', hasta).order('desde').order('creado'));
      const mios = lista.filter((c) => !c.para || c.para === usuario).map((c) => c.id);
      if (!mios.length) return [];
      const vistos = await consultar(sb.from('carteles_vistos').select('cartel_id').eq('usuario_id', usuario).in('cartel_id', mios));
      const ya = new Set(vistos.map((v) => v.cartel_id));
      const faltan = mios.filter((id) => !ya.has(id));
      if (!faltan.length) return [];
      const completos = await consultar(sb.from('carteles').select('*').in('id', faltan));
      return faltan.map((id) => completos.find((c) => c.id === id)).filter(Boolean);
    },
    marcarVisto: (id) => consultar(sb.from('carteles_vistos').upsert({ cartel_id: id, usuario_id: ctx.perfil.id }, { onConflict: 'cartel_id,usuario_id', ignoreDuplicates: true })),
    crear: (c) => consultar(sb.from('carteles').insert(c)),
    quitar: (id) => consultar(sb.from('carteles').update({ borrado: true }).eq('id', id)),
    async historial() {
      const lista = await consultar(sb.from('carteles').select('id, titulo, icono, para, desde').eq('borrado', false).order('creado', { ascending: false }).limit(30));
      const vistos = lista.length ? await consultar(sb.from('carteles_vistos').select('cartel_id, usuario_id').in('cartel_id', lista.map((c) => c.id))) : [];
      return lista.map((c) => ({ ...c, vistos: vistos.filter((v) => v.cartel_id === c.id).map((v) => v.usuario_id) }));
    },
  };

  const Nube = {
    carteles,
    correoDe,

    // ¿Existe algún Admin en la nube? null = no se pudo consultar (sin internet o base sin preparar)
    async hayAdmin() {
      try {
        const { data, error } = await sb.rpc('hay_admin');
        if (error) return null;
        return !!data;
      } catch (e) { return null; }
    },

    // Ingreso: con internet valida en la nube; sin internet, con la última contraseña usada en esta PC
    async ingresar(usuario, clave, { hash, nuevaSal }) {
      const locales = (await Local.leer('usuarios-locales')).datos || {};
      let perfil = null;
      let offline = false;
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email: correoDe(usuario), password: clave });
        if (error) {
          if (esErrorDeRed(error)) throw error;
          if (/invalid login|invalid credentials/i.test(error.message)) return { error: 'Usuario o contraseña incorrectos.' };
          return { error: error.message };
        }
        const { data: p, error: e2 } = await sb.from('perfiles').select('*').eq('id', data.user.id).maybeSingle();
        if (e2) throw e2;
        if (!p || p.rol === 'pendiente') { await sb.auth.signOut({ scope: 'local' }); return { error: 'Tu usuario todavía no tiene un rol asignado. Consultá con el Admin.' }; }
        if (!p.activo) { await sb.auth.signOut({ scope: 'local' }); return { error: 'Este usuario está desactivado. Consultá con el Admin.' }; }
        perfil = aUsuario(p);
        // Se recuerda en esta PC para poder ingresar sin internet
        const sal = nuevaSal();
        locales[usuario] = { ...perfil, sal, hash: await hash(clave, sal) };
        await Local.escribir('usuarios-locales', locales);
        conSesionNube = true;
        enLinea = true;
      } catch (e) {
        if (!esErrorDeRed(e)) return { error: 'No se pudo ingresar: ' + (e.message || e) };
        const l = locales[usuario];
        if (!l) return { error: 'No hay conexión a internet. La primera vez que un usuario ingresa en esta PC necesita internet.' };
        if ((await hash(clave, l.sal)) !== l.hash) return { error: 'Usuario o contraseña incorrectos.' };
        if (l.activo === false) return { error: 'Este usuario está desactivado. Consultá con el Admin.' };
        const { sal: _s, hash: _h, ...resto } = l;
        perfil = resto;
        offline = true;
        conSesionNube = false;
        enLinea = false;
      }
      return { perfil, offline };
    },

    // Comprueba la contraseña contra la última usada en este equipo (sin tocar la sesión abierta)
    async comprobarClave(usuario, clave, hash) {
      const l = ((await Local.leer('usuarios-locales')).datos || {})[usuario];
      return !!l && (await hash(clave, l.sal)) === l.hash;
    },

    /* ---------- Chat ---------- */
    chat: {
      // Identificador de la conversación privada entre dos usuarios (igual al del servidor)
      privada: (a, b) => 'p:' + [String(a), String(b)].sort().join(':'),
      datos: () => (ctx ? chatLocal() : { mensajes: [], leidos: {}, leidosPend: {} }),
      disponible: () => !!ctx && !ctx.chatNoDisponible,
      async enviar(conversacion, para, texto) {
        if (!ctx) return null;
        const m = { id: crypto.randomUUID(), conversacion, de: ctx.perfil.id, para: para || null, texto, creado: new Date().toISOString(), pendiente: true };
        chatLocal().mensajes.push(m);
        await persistir();
        ctx.alChat?.([]);
        programar(100);
        return m;
      },
      // Marca como leído hasta el último mensaje de la conversación
      async marcarLeido(conversacion) {
        if (!ctx) return;
        const c = chatLocal();
        const ultimo = c.mensajes.filter((m) => m.conversacion === conversacion && !m.pendiente).at(-1);
        if (!ultimo || msDe(ultimo.creado) <= msDe(c.leidos[conversacion])) return;
        c.leidos[conversacion] = ultimo.creado;
        c.leidosPend[conversacion] = ultimo.creado;
        await persistir();
        programar(1500);
      },
      // Vuelve a intentar un mensaje que no se pudo enviar
      async reintentar(id) {
        const m = ctx && chatLocal().mensajes.find((x) => x.id === id);
        if (!m) return;
        delete m.error; m.pendiente = true;
        await persistir(); ctx.alChat?.([]); programar(100);
      },
    },

    // Permiso de acceso actual a la nube (para retomar la sesión al reabrir el programa). null si no hay.
    async tokens() {
      if (!conSesionNube) return ctx?.tokens || null; // retomada sin internet: se conserva el permiso guardado
      const { data } = await sb.auth.getSession();
      const s = data?.session;
      return s ? { access_token: s.access_token, refresh_token: s.refresh_token } : null;
    },

    // Retoma una sesión guardada: abre la copia local enseguida y se conecta a la nube con el permiso guardado
    async reanudar(guardada, ganchos) {
      conSesionNube = false;
      enLinea = false;
      return Nube.abrir(guardada.perfil, null, ganchos, guardada.tokens);
    },

    // Abre la copia local del usuario y arranca la sincronización
    async abrir(perfil, clave, ganchos, tokens = null) {
      ctx = { perfil, clave, tokens, ...ganchos, datos: null, sync: syncVacio() };
      const r = await Local.leer(nombreCache());
      const guardado = r.datos;
      ctx.datos = guardado?.datos || { clientes: [], ventas: [], usuarios: [] };
      ctx.datos.avisos = ctx.datos.avisos || [];
      ctx.datos.gastos = ctx.datos.gastos || [];
      ctx.datos.config = ctx.datos.config || {};
      chatLocal();
      ctx.sync = { ...syncVacio(), ...(guardado?.sync || {}) };
      if (!ctx.datos.usuarios.some((u) => u.id === perfil.id)) ctx.datos.usuarios.push({ ...perfil });
      if (conSesionNube) suscribir();
      sincronizar({ depurarTambien: true });
      clearInterval(reloj);
      let vueltas = 0;
      reloj = setInterval(() => { vueltas++; sincronizar({ depurarTambien: vueltas % 30 === 0 }); }, 60 * 1000);
      return { datos: ctx.datos, aviso: r.aviso };
    },

    // Se llama después de cada cambio: guarda en la PC y programa la subida
    async guardar() {
      if (!ctx) return;
      await persistir();
      avisarEstado();
      if (ctx.perfil.rol !== 'visitante') programar(400);
    },

    sincronizar: () => sincronizar(),

    async salir() {
      clearInterval(reloj); clearTimeout(temporizador);
      if (canal) { try { await sb.removeChannel(canal); } catch (_) {} canal = null; }
      if (ctx) { try { await persistir(); } catch (_) {} }
      ctx = null;
      if (conSesionNube) { try { await sb.auth.signOut({ scope: 'local' }); } catch (_) {} }
      conSesionNube = false;
    },

    /* ----- Copias de seguridad (Admin) ----- */
    // Datos de la última copia automática que hizo GitHub (la fila 'ultima_copia' de configuración)
    ultimaCopia: () => ctx?.datos?.config?.ultima_copia || null,

    // Foto de lo que hay hoy (en el mismo formato que una copia), para poder volver atrás tras restaurar
    instantanea() {
      const tablas = { clientes: [], ventas: [], pagos: [], avisos: [], gastos: [], configuracion: [], perfiles: [] };
      for (const [k, fila] of filasLocales()) tablas[k.split(':')[0]].push({ ...fila, borrado: false });
      const wa = ctx.datos.config?.whatsapp;
      if (wa !== undefined) tablas.configuracion.push({ clave: 'whatsapp', valor: wa });
      return { programa: 'Multimundos', formato: 1, tipo: 'antes-de-restaurar', generado: new Date().toISOString(), tablas };
    },

    // Columnas que se restauran de cada tabla (las del programa + el marcador de borrado)
    _columnasCopia: (tabla) => [...MAPA[tabla].map(([, r]) => r), 'borrado'],

    // Compara una copia con lo que hay hoy en la nube. No cambia nada.
    async compararCopia(copia) {
      if (!ctx || ctx.perfil.rol !== 'admin') return { error: 'Solo el Admin puede restaurar copias.' };
      if (!conSesionNube) return { error: 'Se necesita conexión a internet para esto.' };
      const t = copia?.tablas;
      if (!t || !ORDEN.every((x) => Array.isArray(t[x] || (POSTERIORES.has(x) ? [] : null)))) return { error: 'La copia no tiene el formato esperado.' };
      try {
        const resumen = {};
        for (const tabla of ORDEN) {
          if (tabla === 'gastos' && !t.gastos) continue; // copia anterior a la pestaña Gastos: no se tocan
          const enCopia = new Map((t[tabla] || []).map((r) => [r.id, r]));
          const ahora = new Map();
          for (let i = 0; ; i += 1000) {
            const { data, error } = await sb.from(tabla).select('id, borrado').order('id').range(i, i + 999);
            if (error) { if (POSTERIORES.has(tabla) && faltaTabla(error)) break; throw error; }
            data.forEach((r) => ahora.set(r.id, r.borrado));
            if (data.length < 1000) break;
          }
          let recupera = 0, quita = 0;
          for (const [id, r] of enCopia) { if (!r.borrado && (!ahora.has(id) || ahora.get(id))) recupera++; }
          for (const [id, borrado] of ahora) { const r = enCopia.get(id); if (!borrado && (!r || r.borrado)) quita++; }
          resumen[tabla] = { enCopia: [...enCopia.values()].filter((r) => !r.borrado).length, hoy: [...ahora.values()].filter((b) => !b).length, recupera, quita };
        }
        return { ok: true, resumen, generado: copia.generado };
      } catch (e) {
        return { error: esErrorDeRed(e) ? 'Se necesita conexión a internet para esto.' : e.message };
      }
    },

    // Deja la nube como estaba en la copia. Lo que hoy existe y no estaba en la copia queda marcado como borrado
    // (nada se borra de verdad). Antes de llamar a esto el programa guarda el estado actual.
    async restaurarCopia(copia, progreso) {
      if (!ctx || ctx.perfil.rol !== 'admin') return { error: 'Solo el Admin puede restaurar copias.' };
      if (!conSesionNube) return { error: 'Se necesita conexión a internet para esto.' };
      const t = copia?.tablas || {};
      try {
        for (const tabla of ORDEN) {
          if (tabla === 'gastos' && !t.gastos) continue;
          const filas = (t[tabla] || []);
          const cols = Nube._columnasCopia(tabla);
          progreso?.(tabla);
          // 1) Todo lo que figura en la copia vuelve a quedar como estaba
          for (let i = 0; i < filas.length; i += 200) {
            const lote = filas.slice(i, i + 200).map((r) => { const o = {}; for (const c of cols) if (r[c] !== undefined) o[c] = NUMEROS.has(c) && r[c] !== null ? Number(r[c]) : r[c]; return o; });
            const { error } = await sb.from(tabla).upsert(lote, { onConflict: 'id' });
            if (error) { if (POSTERIORES.has(tabla) && faltaTabla(error)) break; throw error; }
          }
          // 2) Lo que hoy está vigente y la copia no tiene, se marca como borrado
          const enCopia = new Set(filas.map((r) => r.id));
          const sobran = [];
          for (let i = 0; ; i += 1000) {
            const { data, error } = await sb.from(tabla).select('id').eq('borrado', false).order('id').range(i, i + 999);
            if (error) { if (POSTERIORES.has(tabla) && faltaTabla(error)) break; throw error; }
            data.forEach((r) => { if (!enCopia.has(r.id)) sobran.push(r.id); });
            if (data.length < 1000) break;
          }
          for (let i = 0; i < sobran.length; i += 100) {
            const { error } = await sb.from(tabla).update({ borrado: true }).in('id', sobran.slice(i, i + 100));
            if (error) throw error;
          }
        }
        // 3) Plantillas de WhatsApp
        const wa = (t.configuracion || []).find((r) => r.clave === 'whatsapp');
        if (wa) { const { error } = await sb.from('configuracion').upsert({ clave: 'whatsapp', valor: wa.valor }, { onConflict: 'clave' }); if (error) throw error; }
      } catch (e) {
        return { error: (esErrorDeRed(e) ? 'Se cortó la conexión a mitad de la restauración. Volvé a intentarlo: es seguro repetirla. ' : 'No se pudo terminar: ') + (e.message || '') };
      }
      // Se vuelve a bajar todo desde cero
      ctx.sync.ultimaSync = {};
      await persistir();
      await sincronizar({ depurarTambien: true });
      return { ok: true };
    },

    rechazados: () => (ctx ? Object.values(ctx.sync.rechazados) : []),
    // Descarta los cambios que el servidor no aceptó y vuelve a bajar la versión del servidor
    async descartarRechazados() {
      if (!ctx) return;
      const d = ctx.datos;
      for (const k of Object.keys(ctx.sync.rechazados)) {
        const [tabla, id] = [k.split(':')[0], k.slice(k.indexOf(':') + 1)];
        // Se quita la versión local (y su "base", para que no cuente como borrado a subir)
        const olvidarVenta = (v) => { delete ctx.sync.base['ventas:' + v.id]; (v.pagos || []).forEach((p) => delete ctx.sync.base['pagos:' + p.id]); };
        delete ctx.sync.base[k];
        if (tabla === 'clientes') {
          d.ventas.filter((v) => v.clienteId === id).forEach(olvidarVenta);
          d.clientes = d.clientes.filter((x) => x.id !== id); d.ventas = d.ventas.filter((v) => v.clienteId !== id);
        } else if (tabla === 'ventas') {
          d.ventas.filter((v) => v.id === id).forEach(olvidarVenta);
          d.ventas = d.ventas.filter((x) => x.id !== id);
        } else if (tabla === 'avisos') d.avisos = (d.avisos || []).filter((x) => x.id !== id);
        else if (tabla === 'gastos') d.gastos = (d.gastos || []).filter((x) => x.id !== id);
        else d.ventas.forEach((v) => { v.pagos = (v.pagos || []).filter((p) => p.id !== id); });
      }
      // Se descarta la versión local de esos registros y se vuelve a bajar todo lo del servidor
      ctx.sync.rechazados = {};
      ctx.sync.ultimaSync = {};
      await persistir();
      ctx.alCambiar?.();
      return sincronizar({ depurarTambien: true });
    },

    /* ----- Usuarios (requieren internet) ----- */
    async llamarFuncion(cuerpo) {
      const { data, error } = await sb.functions.invoke('usuarios', { body: cuerpo });
      if (error) {
        let msg = error.message;
        try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (_) {}
        if (esErrorDeRed(error) || /Failed to send/i.test(msg)) msg = 'Se necesita conexión a internet para esto.';
        return { error: msg };
      }
      if (data?.error) return { error: data.error };
      return data;
    },
    crearUsuario: (u) => Nube.llamarFuncion({ accion: 'crear', ...u }),
    cambiarClave: (id, clave) => Nube.llamarFuncion({ accion: 'clave', id, clave }),

    /* ---------- Email de recuperación ---------- */
    recuperarPedir: (usuario) => Nube.llamarFuncion({ accion: 'recuperar-pedir', usuario }),
    recuperarConfirmar: (usuario, codigo, clave) => Nube.llamarFuncion({ accion: 'recuperar-confirmar', usuario, codigo, clave }),
    emailPedir: (email) => Nube.llamarFuncion({ accion: 'email-pedir', email }),
    emailConfirmar: (codigo) => Nube.llamarFuncion({ accion: 'email-confirmar', codigo }),
    emailQuitar: () => Nube.llamarFuncion({ accion: 'email-quitar' }),
    emailAdmin: (id, email) => Nube.llamarFuncion({ accion: 'email-admin', id, email }),
    // Email registrado de un usuario (el propio, o cualquiera si es Admin). undefined = no se pudo consultar
    async emailDe(id) {
      if (!conSesionNube) return undefined;
      const { data, error } = await sb.from('cuentas_email').select('email').eq('usuario_id', id).maybeSingle();
      if (error) return undefined;
      return data?.email || null;
    },
    // Para la lista de usuarios del Admin: { usuarioId: email }
    async emails() {
      if (!conSesionNube) return null;
      const { data, error } = await sb.from('cuentas_email').select('usuario_id, email');
      if (error) return null;
      return Object.fromEntries((data || []).map((r) => [r.usuario_id, r.email]));
    },
    async actualizarPerfil(id, cambios) {
      const { error } = await sb.from('perfiles').update(cambios).eq('id', id);
      if (error) return { error: esErrorDeRed(error) ? 'Se necesita conexión a internet para esto.' : error.message };
      programar(200);
      return { ok: true };
    },

    // Elimina un usuario (solo Admin, requiere internet). modo: 'reasignar' | 'borrar'
    async eliminarUsuario(id, modo, destino) {
      const { data, error } = await sb.rpc('eliminar_usuario', { p_id: id, p_modo: modo, p_destino: destino || null });
      if (error) {
        if (esErrorDeRed(error)) return { error: 'Se necesita conexión a internet para esto.' };
        if (error.code === 'PGRST202' || /Could not find the function|eliminar_usuario/i.test(error.message) && /schema cache|find the function/i.test(error.message))
          return { error: 'Falta un paso en Supabase: correr una vez el archivo supabase/eliminar-usuarios-0.4.3.sql (SQL Editor).' };
        return { error: error.message };
      }
      // Se quita de esta copia y se vuelve a bajar lo que quedó en la nube
      if (ctx) { ctx.sync.ultimaSync = {}; await persistir(); }
      await sincronizar({ depurarTambien: true });
      return { ok: true, ...(data || {}) };
    },

    // Configuración general compartida (solo Admin, requiere internet)
    async guardarConfig(clave, valor) {
      const { error } = await sb.from('configuracion').upsert({ clave, valor }, { onConflict: 'clave' });
      if (error) return { error: esErrorDeRed(error) ? 'Se necesita conexión a internet para guardar la configuración.' : error.message };
      if (ctx) { ctx.datos.config = { ...(ctx.datos.config || {}), [clave]: valor }; await persistir(); }
      programar(300);
      return { ok: true };
    },

    // Foto de perfil del usuario con sesión (requiere internet)
    async cambiarFoto(foto) {
      const { error } = await sb.rpc('cambiar_mi_foto', { nueva: foto });
      if (error) {
        if (esErrorDeRed(error)) return { error: 'Se necesita conexión a internet para cambiar la foto.' };
        if (/cambiar_mi_foto|function/i.test(error.message)) return { error: 'Falta preparar la base para las fotos (foto-perfil.sql).' };
        return { error: error.message };
      }
      if (ctx) { ctx.perfil.foto = foto; const u = ctx.datos.usuarios.find((x) => x.id === ctx.perfil.id); if (u) u.foto = foto; await persistir(); }
      programar(300);
      return { ok: true };
    },

    async versionMinima() {
      try {
        const { data } = await sb.from('configuracion').select('valor').eq('clave', 'version_minima').maybeSingle();
        return data?.valor || null;
      } catch (e) { return null; }
    },
  };
  window.Nube = Nube;
})();
