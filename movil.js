// Multimundos móvil - app para el celular (se instala desde el navegador).
// Usa lo mismo que el programa de la PC: la nube (nube.js), el cálculo de cuotas (logica.js)
// y los mensajes de WhatsApp (whatsapp.js). Funciona sin señal y sube lo cargado cuando vuelve.
'use strict';

const VERSION_MOVIL = '1.9.0';
// En el APK (Capacitor) la app corre dentro de Android: los enlaces se abren en sus apps y la huella usa la caja fuerte del celular
const NATIVO = !!window.Capacitor?.isNativePlatform?.();
const PLUGIN = (n) => window.Capacitor?.Plugins?.[n];
async function abrirAfuera(url, alternativa) {
  if (!NATIVO) return window.open(url, '_blank', 'noopener');
  try {
    const r = await PLUGIN('AppLauncher').openUrl({ url });
    if (r && r.completed === false && alternativa) await PLUGIN('AppLauncher').openUrl({ url: alternativa });
  } catch (_) { if (alternativa) { try { await PLUGIN('AppLauncher').openUrl({ url: alternativa }); } catch (__) { toast('No se pudo abrir', 'error'); } } }
}
if (NATIVO) {
  // Llamar, Mapa y cualquier enlace a otra página: se abren en la app que corresponda
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (/^(tel:|mailto:|https?:)/i.test(href) && !href.startsWith(location.origin)) { ev.preventDefault(); ev.stopPropagation(); abrirAfuera(href); }
  }, true);
  // Botón "atrás" de Android: cierra la ventanita o la ficha; en la pantalla principal minimiza la app (no la cierra)
  PLUGIN('App')?.addListener('backButton', () => {
    if (hojaAbierta()) cerrarHoja();
    else if (ui.ficha) ACCIONES.atras();
    else if (ui.cobrosDe !== undefined) ACCIONES['cobros-volver']();
    else if (ui.carteraDe) ACCIONES['cartera-todos']();
    else if (sesion && ui.vista !== 'cartera') { ui.vista = 'cartera'; pintar(); }
    else PLUGIN('App').minimizeApp();
  });
}

/* =========================================================
   Utilidades
   ========================================================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtPesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const pesos = (n) => fmtPesos.format(Number(n) || 0);
const fecha = (s) => (s ? s.split('-').reverse().join('/') : '—');
const fechaCorta = (s) => (s ? s.split('-').reverse().slice(0, 2).join('/') : '—');
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fechaDia = (s) => (s ? `${DIAS[MM.aFecha(s).getDay()]} ${fecha(s)}` : '—');
const diaLocal = (iso) => (iso ? MM.aTexto(new Date(iso)) : null);
const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const numero = (v) => MM.leerNumero(v);
const ntNum = (nt) => { const n = parseInt(nt, 10); return isNaN(n) ? Infinity : n; };
const iniciales = (nombre) => String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONOS = {
  cartera: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.2 3.3-5 6.5-5s5.8 1.8 6.5 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.3 3.5 5"/>'),
  alerta: I('<path d="M12 8v5m0 3.5v.01M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>'),
  semana: I('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  mas: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>'),
  menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  lupa: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  volver: I('<path d="M15 6l-6 6 6 6"/>'),
  cerrar: I('<path d="M6 6l12 12M18 6 6 18"/>'),
  pesos: I('<path d="M12 3v18M16.5 7.5C15.7 6 14 5.5 12 5.5c-2.5 0-4 1.3-4 3 0 4 8.5 2.5 8.5 6.5 0 1.8-1.7 3.3-4.5 3.3-2.2 0-3.8-.8-4.5-2.3"/>'),
  whatsapp: I('<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19l-4 1Z"/><path d="M9 9.5c.3 1.8 2.2 3.8 4 4.3l1.2-1.1 1.8.8c-.2 1-1 1.7-2 1.7-3 0-6.2-3.2-6.2-6.2 0-1 .7-1.8 1.7-2l.8 1.8L9 9.5Z"/>'),
  tel: I('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  mapa: I('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  agregar: I('<path d="M12 5v14M5 12h14"/>'),
  ojo: I('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  ojoNo: I('<path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.7C3.7 8.6 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  sync: I('<path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v3.5h3.5M4 13a8 8 0 0 0 14.6 4.5M20 20v-3.5h-3.5"/>'),
  salir: I('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>'),
  chev: I('<path d="m9 6 6 6-6 6"/>'),
  camara: I('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  candado: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  huella: I('<path d="M6.5 6.5A7.5 7.5 0 0 1 19.5 12v1.5M4.5 10a7.6 7.6 0 0 0-.3 2.2V14M12 7.5A4.5 4.5 0 0 1 16.5 12v2.5c0 2-.5 3.8-1.4 5.3M7.5 12a4.5 4.5 0 0 1 2-3.7M7.5 12v2.2c0 2.2-.6 4.1-1.7 5.6M12 11.5v3c0 2.6-.8 4.9-2.2 6.7"/>'),
  tarjetas: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>'),
  editar: I('<path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/>'),
  borrar: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  bolsa: I('<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
};

/* =========================================================
   Datos y sesión
   ========================================================= */
let datos = { clientes: [], ventas: [], usuarios: [], avisos: [], config: {} };
let sesion = null;
let estadoNube = { enLinea: false, pendientes: 0, rechazados: 0 };
function normalizarDatos(d) {
  d = d && typeof d === 'object' ? d : {};
  d.clientes = Array.isArray(d.clientes) ? d.clientes : [];
  d.ventas = Array.isArray(d.ventas) ? d.ventas : [];
  d.usuarios = Array.isArray(d.usuarios) ? d.usuarios : [];
  d.avisos = Array.isArray(d.avisos) ? d.avisos : [];
  d.gastos = Array.isArray(d.gastos) ? d.gastos : [];
  d.config = d.config && typeof d.config === 'object' ? d.config : {};
  d.ventas.forEach((v) => { v.pagos = Array.isArray(v.pagos) ? v.pagos : []; });
  return d;
}
const esAdmin = () => sesion?.rol === 'admin';
const esVisitante = () => sesion?.rol === 'visitante';
// El Admin edita cualquier cliente; el vendedor solo los que cargó él y que están en su cartera
const puedeEditarCliente = (c) => !!c && !!sesion && (sesion.rol === 'admin' || (sesion.rol === 'vendedor' && c.cargadoPor === sesion.id && c.vendedorId === sesion.id));

const veTodo = () => esAdmin() || esVisitante();
const puedeCargar = () => !!sesion && !esVisitante();

const buscarCliente = (id) => datos.clientes.find((c) => c.id === id);
const buscarVenta = (id) => datos.ventas.find((v) => v.id === id);
const buscarUsuario = (id) => datos.usuarios.find((u) => u.id === id);
const nombreUsuario = (id) => (id ? buscarUsuario(id)?.nombre || 'Usuario eliminado' : 'Sin registrar');
const ventasDe = (clienteId) => datos.ventas.filter((v) => v.clienteId === clienteId).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
const clientesVisibles = () => (veTodo() ? datos.clientes : datos.clientes.filter((c) => c.vendedorId === sesion.id));
const puedeVerCliente = (c) => !!c && (veTodo() || c.vendedorId === sesion?.id);
const vendedores = () => datos.usuarios.filter((u) => u.rol === 'vendedor' && u.activo !== false)
  .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre)));

async function guardar() {
  try { await Nube.guardar(); }
  catch (e) { toast('No se pudo guardar en el celular: ' + e.message, 'error'); }
}

// Contraseña local para ingresar sin señal (igual que en la PC)
async function hashClave(clave, sal) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(sal), iterations: 120000, hash: 'SHA-256' }, k, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function nuevaSal() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- Sesión guardada: se puede volver a abrir la app sin contraseña durante 30 minutos ---------- */
const SESION_MIN = 30;
const CLAVE_SESION = 'mm-movil-sesion';
let sesionGuardadaEn = 0;
async function recordarSesion(forzar = false) {
  if (!sesion) return;
  if (!forzar && Date.now() - sesionGuardadaEn < 60000) return;
  sesionGuardadaEn = Date.now();
  try {
    const tokens = await Nube.tokens();
    if (tokens && sesion) localStorage.setItem(CLAVE_SESION, JSON.stringify({ perfil: { ...sesion }, tokens, guardada: Date.now() }));
  } catch (_) { /* no importa */ }
}
function leerSesionGuardada() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null');
    if (!s?.perfil?.id || !s.tokens) return null;
    const pasaron = Date.now() - (s.guardada || 0);
    if (pasaron < 0 || pasaron > SESION_MIN * 60000) { localStorage.removeItem(CLAVE_SESION); return null; }
    return s;
  } catch (_) { return null; }
}
const olvidarSesion = () => localStorage.removeItem(CLAVE_SESION);

/* ---------- Ingreso con huella (o cara / PIN del celular) ----------
   Usa una "llave de acceso" del celular (WebAuthn) con la extensión PRF: el celular entrega un secreto
   SOLO después de verificar la huella, y con ese secreto se cifra la contraseña guardada.
   La huella nunca sale del teléfono; sin el dedo, lo guardado es ilegible. Cada 30 días pide la contraseña. */
const CLAVE_HUELLA = 'mm-movil-huella';
const CLAVE_HUELLA_NO = 'mm-movil-huella-no';
const HUELLA_DIAS = 30;
const aB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const azar = (n) => crypto.getRandomValues(new Uint8Array(n));
let huellaPosible = false;

function huellaGuardada() {
  try {
    const h = JSON.parse(localStorage.getItem(CLAVE_HUELLA) || 'null');
    return h?.cred && h.usuario && h.datos ? h : null;
  } catch (_) { return null; }
}
const huellaVence = (h) => h.creada + HUELLA_DIAS * 864e5;
const huellaVencida = (h) => Date.now() > huellaVence(h) || Date.now() < h.creada;
const SERVIDOR_HUELLA = 'app.multimundos.movil';
const olvidarHuella = () => {
  localStorage.removeItem(CLAVE_HUELLA);
  if (NATIVO) PLUGIN('NativeBiometric')?.deleteCredentials({ server: SERVIDOR_HUELLA }).catch(() => {});
};
// Errores del lector nativo que solo significan "no se completó" (cancelar, falló el dedo, bloqueo temporal)
const cancelada = (e) => ({ name: 'NotAllowedError', message: e?.message || 'cancelado' });
const huellaDe = (usuario) => { const h = huellaGuardada(); return h && h.usuario === usuario && !huellaVencida(h) ? h : null; };

async function huellaDisponible() {
  if (NATIVO) {
    try {
      const r = await PLUGIN('NativeBiometric').isAvailable();
      return !!(r?.isAvailable && (r.strongBiometryIsAvailable ?? true));
    } catch (_) { return false; }
  }
  try {
    if (!window.isSecureContext || !window.PublicKeyCredential) return false;
    if (!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return false;
    if (PublicKeyCredential.getClientCapabilities) {
      const cap = await PublicKeyCredential.getClientCapabilities();
      if (cap && cap['extension:prf'] === false) return false;
    }
    return true;
  } catch (_) { return false; }
}

async function llaveDe(secreto) {
  const base = await crypto.subtle.importKey('raw', secreto, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode('multimundos-huella-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Pide la huella y devuelve el secreto que entrega el celular para esa llave
async function pedirSecreto(credId, sal) {
  const a = await navigator.credentials.get({ publicKey: {
    challenge: azar(32), timeout: 60000, userVerification: 'required',
    allowCredentials: [{ type: 'public-key', id: credId }],
    extensions: { prf: { eval: { first: sal } } },
  } });
  const s = a?.getClientExtensionResults?.().prf?.results?.first;
  if (!s) throw Object.assign(new Error('Este celular no permite guardar la contraseña con la huella.'), { name: 'SinPRF' });
  return s;
}

async function activarHuella(perfil, clave) {
  if (NATIVO) {
    try {
      await PLUGIN('NativeBiometric').setCredentials({
        server: SERVIDOR_HUELLA, username: perfil.usuario, password: clave, accessControl: 2,
        title: 'Activar la huella', negativeButtonText: 'Cancelar',
      });
    } catch (e) { throw Number(e?.code) === 21 || Number(e?.code) === 1 ? e : Object.assign(new Error(e?.message), cancelada(e)); }
    localStorage.setItem(CLAVE_HUELLA, JSON.stringify({ usuario: perfil.usuario, nombre: perfil.nombre, nativa: true, cred: 'nativa', datos: 'nativa', creada: Date.now() }));
    localStorage.removeItem(CLAVE_HUELLA_NO);
    return;
  }
  const sal = azar(32);
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Multimundos' },
    user: { id: azar(16), name: perfil.usuario, displayName: perfil.nombre },
    challenge: azar(32), timeout: 60000, attestation: 'none',
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
    extensions: { prf: { eval: { first: sal } } },
  } });
  const prf = cred.getClientExtensionResults?.().prf;
  if (!prf?.enabled && !prf?.results?.first) throw Object.assign(new Error('Este celular no permite guardar la contraseña con la huella.'), { name: 'SinPRF' });
  const secreto = prf.results?.first || await pedirSecreto(cred.rawId, sal);
  const iv = azar(12);
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await llaveDe(secreto),
    new TextEncoder().encode(JSON.stringify({ usuario: perfil.usuario, clave })));
  localStorage.setItem(CLAVE_HUELLA, JSON.stringify({
    usuario: perfil.usuario, nombre: perfil.nombre, cred: aB64(cred.rawId), sal: aB64(sal),
    iv: aB64(iv), datos: aB64(cifrado), creada: Date.now(),
  }));
  localStorage.removeItem(CLAVE_HUELLA_NO);
}

async function claveConHuella(h) {
  if (h.nativa) {
    if (!NATIVO) throw new Error('Huella guardada en la app instalada.');
    let c;
    try {
      c = await PLUGIN('NativeBiometric').getSecureCredentials({
        server: SERVIDOR_HUELLA, title: 'Entrar a Multimundos', subtitle: '@' + h.usuario, negativeButtonText: 'Usar contraseña',
      });
    } catch (e) {
      // 21 = no hay nada guardado o se invalidó (por ejemplo, se borraron las huellas del celular)
      if (Number(e?.code) === 21) throw new Error('La huella guardada ya no es válida.');
      throw Object.assign(new Error(e?.message), cancelada(e));
    }
    if (c?.username !== h.usuario || !c.password) throw new Error('La llave guardada no corresponde a este usuario.');
    return c.password;
  }
  const secreto = await pedirSecreto(deB64(h.cred), deB64(h.sal));
  const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(h.iv) }, await llaveDe(secreto), deB64(h.datos));
  const d = JSON.parse(new TextDecoder().decode(plano));
  if (d.usuario !== h.usuario || !d.clave) throw new Error('La llave guardada no corresponde a este usuario.');
  return d.clave;
}

/* =========================================================
   Cálculos (iguales a los de la PC)
   ========================================================= */
const ESTADOS = { aldia: 'Al día', proxima: 'Vence pronto', hoy: 'Vence hoy', atrasado: 'Atrasado', moroso: 'Moroso', cancelada: 'Cancelada', sinventas: 'Sin ventas' };
const ORDEN_ESTADO = { moroso: 0, atrasado: 1, hoy: 2, proxima: 3, aldia: 4, cancelada: 5, sinventas: 6 };
const badge = (estado) => `<span class="badge b-${estado}">${ESTADOS[estado]}</span>`;
const planChip = (p) => `<span class="plan plan-${esc(p)}">${esc(p)}</span>`;

// Cliente "liberado": tiene ventas y todas están canceladas. Su NT queda libre y con la próxima venta se le asigna uno nuevo.
function ntLiberado(c) {
  const vs = ventasDe(c.id);
  return vs.length > 0 && vs.every((v) => MM.estadoVenta(v).estado === 'cancelada');
}
function resumenCliente(c) {
  const todas = ventasDe(c.id).map((v) => ({ v, e: MM.estadoVenta(v) }));
  const liberado = todas.length > 0 && todas.every((x) => x.e.estado === 'cancelada');
  const vs = ui.verCanceladas ? todas : todas.filter((x) => x.e.estado !== 'cancelada');
  const ocultas = todas.length - vs.length;
  const activas = vs.filter((x) => x.e.estado !== 'cancelada');
  const saldo = vs.reduce((s, x) => s + x.e.saldo, 0);
  const deuda = vs.reduce((s, x) => s + x.e.deuda, 0);
  let estado = 'sinventas';
  if (activas.some((x) => x.e.estado === 'moroso')) estado = 'moroso';
  else if (activas.some((x) => x.e.estado === 'atrasado')) estado = 'atrasado';
  else if (activas.some((x) => x.e.estado === 'hoy')) estado = 'hoy';
  else if (activas.some((x) => x.e.estado === 'proxima')) estado = 'proxima';
  else if (activas.length) estado = 'aldia';
  else if (vs.length) estado = 'cancelada';
  const proximos = activas.map((x) => x.e.proximoVenc).filter(Boolean).sort();
  const diasAtraso = Math.max(0, ...vs.map((x) => x.e.diasAtraso));
  const cuota = activas.reduce((s, x) => s + (Number(x.v.monto) || 0), 0);
  return { vs, activas, saldo, deuda, estado, proximoVenc: proximos[0] || null, diasAtraso, cuota, ocultas, liberado };
}

function listaCobros({ por, desde, hasta }) {
  const out = [];
  for (const v of datos.ventas) {
    for (const p of v.pagos || []) {
      if (por !== undefined && (p.cobradoPor || null) !== por) continue;
      const fe = MM.fechaEfectiva(p.fecha, p.creado);
      if (desde && fe < desde) continue;
      if (hasta && fe > hasta) continue;
      out.push({ p, v, c: buscarCliente(v.clienteId) });
    }
    // El adelanto cuenta como cobrado el día de la venta (no reduce las cuotas)
    const ad = Number(v.adelanto) || 0;
    const quien = v.cargadoPor || null;
    if (ad > 0 && !(por !== undefined && quien !== por) && !(desde && MM.fechaEfectiva(v.fecha, v.creado) < desde) && !(hasta && MM.fechaEfectiva(v.fecha, v.creado) > hasta)) {
      out.push({ p: { id: 'adelanto-' + v.id, fecha: v.fecha, monto: ad, creado: v.creado, cobradoPor: quien, adelanto: true }, v, c: buscarCliente(v.clienteId) });
    }
  }
  return out.sort((a, b) => b.p.fecha.localeCompare(a.p.fecha) || (b.p.creado || '').localeCompare(a.p.creado || ''));
}
const sumar = (lista) => lista.reduce((s, x) => s + (Number(x.p.monto) || 0), 0);

/* ---------- WhatsApp ---------- */
const WA_BASE = { empresa: 'Multimundos', diasAviso: 2, ofrecerAlCargar: true, plantillas: {} };
// Marca de WhatsApp del cliente (la define el vendedor al probar el chat)
function waInsignia(c) {
  if (!c || !String(c.telefono || '').trim()) return '';
  if (c.wa === 'ok') return '<span class="wa-ins ok">✓ WhatsApp confirmado</span>';
  if (c.wa === 'no') return '<span class="wa-ins no">✗ Sin WhatsApp</span>';
  return '<span class="wa-ins">WhatsApp sin confirmar</span>';
}
function configWA() {
  const c = (datos.config && datos.config.whatsapp) || {};
  return { ...WA_BASE, ...c, plantillas: { ...WA.PLANTILLAS, ...(c.plantillas || {}) } };
}
const avisosDe = (clienteId) => datos.avisos.filter((a) => a.clienteId === clienteId).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
const avisoPrevio = ({ clienteId, ventaId, tipo, vence }) =>
  avisosDe(clienteId).find((a) => a.tipo === tipo && (tipo !== 'cumple' || new Date(a.creado).getFullYear() === new Date().getFullYear()) && (!ventaId || a.ventaId === ventaId) && (tipo !== 'hoy' || a.vence === vence));

/* =========================================================
   Estado de la pantalla
   ========================================================= */
// Ojito de "ventas canceladas": por defecto ocultas (no se borran); la elección se recuerda en este celular
const verCanceladasGuardado = () => { try { return localStorage.getItem('mm_ver_canceladas') === '1'; } catch { return false; } };
const ui = { verCanceladas: verCanceladasGuardado(), vista: 'cartera', busqueda: '', filtro: 'todos', ficha: null, semanaOffset: 0, tabMorosos: 'morosos', mostrar: 60 };
const VISTAS = [
  ['cartera', 'Cartera', ICONOS.cartera],
  ['morosos', 'Avisos', ICONOS.alerta],
  ['semana', 'Mi semana', ICONOS.semana],
  ['creditos', 'Créditos', ICONOS.pesos],
  ['gastos', 'Gastos', ICONOS.bolsa],
  ['mas', 'Más', ICONOS.menu],
];
// Admin y Visitante: clientes de todos, cobros por vendedor y el equipo
const VISTAS_ADMIN = [
  ['cartera', 'Clientes', ICONOS.tarjetas],
  ['morosos', 'Avisos', ICONOS.alerta],
  ['cobros', 'Cobros', ICONOS.pesos],
  ['equipo', 'Equipo', ICONOS.cartera],
  ['mas', 'Más', ICONOS.menu],
];
const vistas = () => (veTodo() ? VISTAS_ADMIN : VISTAS);

/* =========================================================
   Pantalla de ingreso
   ========================================================= */
function pantallaAcceso(mensaje = '') {
  sesion = null;
  cerrarHoja(true);
  let h = huellaGuardada();
  if (h && huellaVencida(h)) {
    olvidarHuella(); h = null;
    mensaje = mensaje || `Pasaron ${HUELLA_DIAS} días: ingresá con tu contraseña. Después podés volver a usar la huella.`;
  }
  $('#app').innerHTML = `
    <div class="acceso">
      <img class="acceso-logo" src="img/logo.png" alt="Multimundos">
      ${h ? `
      <div id="huella-acceso" class="tarjeta form huella-acceso">
        <h1>Hola, ${esc(String(h.nombre || h.usuario).split(' ')[0])}</h1>
        <p class="sub">@${esc(h.usuario)}</p>
        <div class="error-form" ${mensaje ? '' : 'hidden'}>${esc(mensaje)}</div>
        <button class="btn btn-primario btn-grande" type="button" id="btn-huella">${ICONOS.huella} Entrar con huella</button>
        <button class="btn btn-texto" type="button" id="usar-clave">Usar contraseña u otro usuario</button>
      </div>` : ''}
      <form id="f-acceso" class="tarjeta form" autocomplete="off" novalidate ${h ? 'hidden' : ''}>
        <h1>Ingresar</h1>
        <label class="campo"><span>Usuario</span><input name="usuario" maxlength="30" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username"></label>
        <label class="campo"><span>Contraseña</span><input name="clave" type="password" maxlength="72" autocomplete="current-password"></label>
        <div class="error-form" ${mensaje && !h ? '' : 'hidden'}>${esc(mensaje)}</div>
        <button class="btn btn-primario btn-grande" type="submit">Ingresar</button>
        <button class="btn btn-texto" type="button" id="olvide">¿Olvidaste tu contraseña?</button>
      </form>
      <p class="acceso-pie">Multimundos móvil · versión ${esc(VERSION_MOVIL)}</p>
    </div>`;
  const form = $('#f-acceso');
  if (h) {
    $('#usar-clave').addEventListener('click', () => {
      $('#huella-acceso').remove(); form.hidden = false;
      form.elements.usuario.value = h.usuario; form.elements.clave.focus();
    });
    $('#btn-huella').addEventListener('click', () => entrarConHuella(h));
  }
  $('#olvide').addEventListener('click', () => pantallaRecuperar(form.elements.usuario.value.trim().toLowerCase()));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const usuario = f.usuario.value.trim().toLowerCase();
    const clave = f.clave.value;
    if (!usuario || !clave) return mostrarError(form, 'Ingresá usuario y contraseña.', usuario ? 'clave' : 'usuario');
    const b = $('button[type=submit]', form);
    b.disabled = true; b.textContent = 'Ingresando…';
    const r = await Nube.ingresar(usuario, clave, { hash: hashClave, nuevaSal });
    b.disabled = false; b.textContent = 'Ingresar';
    if (r.error) { f.clave.value = ''; return mostrarError(form, r.error.replace('esta PC', 'este celular'), 'clave'); }
    await iniciarSesion(r.perfil, clave, r.offline);
  });
}

// Recuperar la contraseña con un código por email (igual que en la PC)
function pantallaRecuperar(usuarioInicial = '') {
  let usuario = usuarioInicial;
  const tarjeta = $('#f-acceso');
  const paso1 = (msg = '') => {
    tarjeta.outerHTML = `
      <form id="f-acceso" class="tarjeta form" autocomplete="off" novalidate>
        <h1>Recuperar la contraseña</h1>
        <p class="sub">Te llega un código de 6 números al email que registraste en "Mi perfil" (en la PC).</p>
        <label class="campo"><span>Tu usuario</span><input name="usuario" maxlength="30" autocapitalize="off" spellcheck="false" value="${esc(usuario)}"></label>
        <div class="error-form" ${msg ? '' : 'hidden'}>${esc(msg)}</div>
        <button class="btn btn-primario btn-grande" type="submit">Mandarme un código</button>
        <button class="btn btn-texto" type="button" data-volver>Volver</button>
      </form>`;
    const f = $('#f-acceso');
    $('[data-volver]', f).addEventListener('click', () => pantallaAcceso());
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      usuario = f.elements.usuario.value.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return mostrarError(f, 'Escribí tu usuario (el que usás para ingresar).', 'usuario');
      const b = $('button[type=submit]', f); b.disabled = true; b.textContent = 'Enviando…';
      const r = await Nube.recuperarPedir(usuario);
      b.disabled = false; b.textContent = 'Mandarme un código';
      if (r.error) return mostrarError(f, r.error);
      paso2(r.mensaje);
    });
  };
  const paso2 = (info) => {
    $('#f-acceso').outerHTML = `
      <form id="f-acceso" class="tarjeta form" autocomplete="off" novalidate>
        <h1>Contraseña nueva para @${esc(usuario)}</h1>
        <div class="aviso aviso-ok">${esc(info || '')}</div>
        <label class="campo"><span>Código del email</span><input name="codigo" inputmode="numeric" maxlength="6" placeholder="6 números"></label>
        <label class="campo"><span>Contraseña nueva</span><input name="clave" type="password" maxlength="72" autocomplete="new-password"></label>
        <label class="campo"><span>Repetir contraseña nueva</span><input name="clave2" type="password" maxlength="72" autocomplete="new-password"></label>
        <p class="sub">8 o más caracteres, con mayúscula, minúscula, número y símbolo.</p>
        <div class="error-form" hidden></div>
        <button class="btn btn-primario btn-grande" type="submit">Cambiar la contraseña</button>
        <button class="btn btn-texto" type="button" data-otro>No me llegó: pedir otro</button>
      </form>`;
    const f = $('#f-acceso');
    $('[data-otro]', f).addEventListener('click', () => paso1());
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const codigo = f.elements.codigo.value.replace(/\D/g, '');
      const clave = f.elements.clave.value;
      if (codigo.length !== 6) return mostrarError(f, 'El código tiene 6 números.', 'codigo');
      const err = errorClave(clave);
      if (err) return mostrarError(f, err, 'clave');
      if (clave !== f.elements.clave2.value) return mostrarError(f, 'Las contraseñas no coinciden.', 'clave2');
      const b = $('button[type=submit]', f); b.disabled = true; b.textContent = 'Cambiando…';
      const r = await Nube.recuperarConfirmar(usuario, codigo, clave);
      b.disabled = false; b.textContent = 'Cambiar la contraseña';
      if (r.error) return mostrarError(f, r.error, /código/i.test(r.error) ? 'codigo' : 'clave');
      pantallaAcceso();
      $('#f-acceso').elements.usuario.value = usuario;
      toast('Listo: ya podés ingresar con tu contraseña nueva');
    });
  };
  paso1();
}
function errorClave(c) {
  if (c.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (c.length > 72) return 'La contraseña es demasiado larga.';
  if (!/[A-ZÁÉÍÓÚÑ]/.test(c)) return 'Falta una letra mayúscula.';
  if (!/[a-záéíóúñ]/.test(c)) return 'Falta una letra minúscula.';
  if (!/[0-9]/.test(c)) return 'Falta un número.';
  if (!/[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ]/.test(c)) return 'Falta un símbolo (por ejemplo . - _ ! #).';
  return '';
}

async function entrarConHuella(h) {
  const tarjeta = $('#huella-acceso');
  const b = $('#btn-huella');
  const restaurar = () => { b.disabled = false; b.innerHTML = `${ICONOS.huella} Entrar con huella`; };
  b.disabled = true; b.textContent = 'Esperando la huella…';
  let clave;
  try { clave = await claveConHuella(h); }
  catch (e) {
    restaurar();
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') return mostrarError(tarjeta, 'No se leyó la huella. Probá de nuevo o usá la contraseña.');
    console.warn('Huella:', e);
    olvidarHuella();
    return pantallaAcceso('No se pudo usar la huella en este celular. Ingresá con tu contraseña.');
  }
  b.textContent = 'Ingresando…';
  const r = await Nube.ingresar(h.usuario, clave, { hash: hashClave, nuevaSal });
  if (r.error) {
    restaurar();
    if (/incorrectos/i.test(r.error)) { olvidarHuella(); return pantallaAcceso('Tu contraseña cambió: ingresá con la nueva y volvé a activar la huella.'); }
    if (/desactivado|rol asignado/i.test(r.error)) { olvidarHuella(); return pantallaAcceso(r.error); }
    return mostrarError(tarjeta, r.error);
  }
  await iniciarSesion(r.perfil, clave, r.offline, null, true);
}

// Después de ingresar con contraseña: ofrece usar la huella la próxima vez (una sola vez si dice "Ahora no")
async function ofrecerHuella(perfil, clave) {
  if (huellaDe(perfil.usuario) || localStorage.getItem(CLAVE_HUELLA_NO) === perfil.usuario) return;
  if (!(await huellaDisponible())) return;
  setTimeout(() => { if (sesion?.id === perfil.id && !hojaAbierta()) hojaHuella(clave); }, 700);
}

// Hoja para activar la huella. Si no se conoce la contraseña (sesión retomada), la pide.
function hojaHuella(clave = null) {
  const perfil = sesion;
  if (!perfil) return;
  const hoja = abrirHoja({
    titulo: 'Entrar con huella',
    sub: 'La próxima vez, sin escribir la contraseña',
    cuerpo: `
      <div class="huella-grande">${ICONOS.huella}</div>
      <p>Al abrir la app ponés el dedo y listo.${NATIVO ? ' La contraseña queda guardada en la caja fuerte del celular y solo se abre con tu huella.' : ' Si el celular no tiene lector de huella, usa la cara o el PIN de la pantalla.'}</p>
      <ul class="lista-chica">
        <li>Tu huella no sale del celular: ni la app ni la nube la ven.</li>
        <li>Cada ${HUELLA_DIAS} días te pide la contraseña otra vez.</li>
        <li><b>Cualquier huella${NATIVO ? '' : ' o PIN'} guardada en este celular abre la app:</b> activalo solo si el celular es tuyo.</li>
      </ul>
      ${clave ? '' : `<label class="campo"><span>Tu contraseña (para confirmar)</span><input name="clave" type="password" maxlength="72" autocomplete="current-password"></label>`}
      <div class="error-form" hidden></div>`,
    pie: `<div class="fila-botones"><button class="btn btn-sec" type="button" data-huella-no>Ahora no</button>
      <button class="btn btn-primario" type="button" data-huella-si>${ICONOS.huella} Usar huella</button></div>`,
  });
  const campo = $('input[name=clave]', hoja);
  const error = (msg) => { const el = $('.error-form', hoja); el.textContent = msg; el.hidden = false; };
  $('[data-huella-no]', hoja).addEventListener('click', () => { localStorage.setItem(CLAVE_HUELLA_NO, perfil.usuario); cerrarHoja(); });
  $('[data-huella-si]', hoja).addEventListener('click', async (ev) => {
    const b = ev.currentTarget;
    let c = clave;
    if (!c) {
      c = campo.value;
      if (!c) { campo.focus(); return error('Escribí tu contraseña.'); }
      if (!(await Nube.comprobarClave(perfil.usuario, c, hashClave))) { campo.value = ''; campo.focus(); return error('La contraseña no es correcta.'); }
    }
    b.disabled = true;
    try {
      await activarHuella(perfil, c);
      cerrarHoja();
      toast('Listo: la próxima vez entrás con la huella');
    } catch (e) {
      b.disabled = false;
      if (e.name === 'NotAllowedError' || e.name === 'AbortError') return error('No se completó. Probá de nuevo.');
      console.warn('Activar huella:', e);
      error(e.name === 'SinPRF' ? 'Este celular (o su versión de Chrome) no permite guardar la contraseña con la huella de forma segura. Actualizá Chrome y probá de nuevo; mientras tanto, seguí con la contraseña.' : 'No se pudo activar la huella: ' + (e.message || e));
    }
  });
}

async function iniciarSesion(perfil, clave, offline, guardada = null, conHuella = false) {
  sesion = perfil;
  const ganchos = {
    alCambiar: () => {
      if (!sesion || hojaAbierta()) return;
      if (document.activeElement?.id === 'buscar') pintarListaClientes(); else pintar();
    },
    alEstado: (e) => { estadoNube = e; pintarEstado(); },
    alPerfil: (p) => { const antes = veTodo(); sesion = p; if (antes !== veTodo()) { ui.vista = 'cartera'; armarEsqueleto(); } pintar(); recordarSesion(true); },
    alSesionInvalida: (msg) => {
      // Usuario desactivado o contraseña cambiada: la huella de ese usuario deja de servir
      if (/desactivad|contraseña cambió|rol asignado/i.test(msg || '') && huellaGuardada()?.usuario === sesion?.usuario) olvidarHuella();
      cerrarSesion(msg);
    },
    alTokens: () => recordarSesion(true),
    alChat: () => {},
  };
  const r = guardada ? await Nube.reanudar(guardada, ganchos) : await Nube.abrir(perfil, clave, ganchos);
  datos = normalizarDatos(r.datos);
  Object.assign(ui, { vista: 'cartera', busqueda: '', filtro: 'todos', ficha: null, semanaOffset: 0, mostrar: 60, cobrosDe: undefined, carteraDe: null });
  armarEsqueleto();
  pintar();
  toast(guardada ? `Hola de nuevo, ${perfil.nombre.split(' ')[0]}` : `Hola ${perfil.nombre.split(' ')[0]}${offline ? ' · sin señal: lo que cargues se sube después' : ''}`);
  if (r.aviso) toast(r.aviso, 'error');
  recordarSesion(true);
  if (clave && !conHuella) ofrecerHuella(perfil, clave);
  setTimeout(() => Guia.alIngresar(), 1200);
  setTimeout(() => Carteles.revisar(), 2000);
}

async function cerrarSesion(mensaje) {
  olvidarSesion();
  Carteles.olvidar();
  try { await Nube.salir(); } catch (_) { /* nada */ }
  datos = normalizarDatos(null);
  pantallaAcceso(mensaje || '');
}

/* =========================================================
   Esqueleto: cabecera, contenido y barra de abajo
   ========================================================= */
function armarEsqueleto() {
  $('#app').innerHTML = `
    <header class="cabecera">
      <div class="cab-izq" id="cab-izq"></div>
      <div class="cab-titulo" id="cab-titulo"></div>
      <button class="estado" id="estado" data-accion="sincronizar" aria-label="Estado de la conexión"></button>
    </header>
    <main id="contenido" class="contenido"></main>
    <nav class="barra" id="barra">
      ${vistas().map(([k, t, ic]) => `<button class="barra-btn" data-accion="vista" data-vista="${k}">${ic}<span>${t}</span><i class="barra-num" id="num-${k}" hidden></i></button>`).join('')}
    </nav>`;
  pintarEstado();
}

function pintarEstado() {
  const el = $('#estado');
  if (!el) return;
  const e = estadoNube;
  let clase = 'ok', txt = 'En línea';
  if (e.rechazados) { clase = 'error'; txt = `${e.rechazados} sin aceptar`; }
  else if (e.trabajando) { clase = 'trabajando'; txt = 'Sincronizando'; }
  else if (!e.enLinea) { clase = 'sin'; txt = e.pendientes ? `Sin señal · ${e.pendientes}` : 'Sin señal'; }
  else if (e.pendientes) { clase = 'trabajando'; txt = `Subiendo ${e.pendientes}`; }
  el.className = 'estado estado-' + clase;
  el.innerHTML = `<i></i>${esc(txt)}`;
}

function pintar() {
  if (!sesion || !$('#contenido')) return;
  MM.configurarCierre(datos.config && datos.config.cierre);
  // Barra de abajo
  $$('.barra-btn').forEach((b) => b.classList.toggle('activo', b.dataset.vista === ui.vista && !ui.ficha));
  const nMorosos = clientesVisibles().filter((c) => resumenCliente(c).estado === 'moroso').length;
  const num = $('#num-morosos');
  if (num) { num.hidden = !nMorosos; num.textContent = nMorosos > 99 ? '99+' : nMorosos; }

  const c = $('#contenido');
  if (ui.ficha) return pintarFicha(c);
  $('#cab-izq').innerHTML = `<img class="cab-logo" src="img/globo.png" alt="">`;
  if (ui.vista === 'cartera') pintarCartera(c);
  else if (ui.vista === 'morosos') pintarMorosos(c);
  else if (ui.vista === 'semana') pintarSemana(c);
  else if (ui.vista === 'creditos') pintarCreditos(c);
  else if (ui.vista === 'gastos' && !esVisitante()) pintarGastos(c);
  else if (ui.vista === 'cobros' && veTodo()) pintarCobros(c);
  else if (ui.vista === 'equipo' && veTodo()) pintarEquipo(c);
  else pintarMas(c);
}

/* =========================================================
   Cartera
   ========================================================= */
// Créditos: cuánto se prestó y a quién (solo control)
function pintarCreditos(cont) {
  $('#cab-titulo').textContent = 'Créditos';
  const ids = new Map(clientesVisibles().map((c) => [c.id, c]));
  const lista = datos.ventas.filter((x) => Number(x.prestado) > 0 && ids.has(x.clienteId))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || '').localeCompare(a.creado || ''));
  const total = lista.reduce((s, x) => s + Number(x.prestado), 0);
  cont.innerHTML = `
    <div class="total-semana"><span>Total prestado</span><b>${pesos(total)}</b><small>${lista.length} crédito${lista.length === 1 ? '' : 's'}</small></div>
    ${lista.length ? lista.map((x) => { const c = ids.get(x.clienteId); return `
      <button class="cobro" data-accion="ficha" data-id="${esc(c.id)}">
        <span class="nt">${esc(c.nt)}</span>
        <span class="cliente-txt"><b>${esc(c.nombre)}</b><small>${fecha(x.fecha)} · ${esc(x.articulo)}${veTodo() ? ` · ${esc(nombreUsuario(c.vendedorId).split(' ')[0])}` : ''}</small></span>
        <b>${pesos(x.prestado)}</b>
      </button>`; }).join('') : '<div class="vacio">Todavía no hay créditos cargados.</div>'}`;
}

// Gastos: control aparte, con las mismas semanas que los cobros
const gastosDe = (id) => datos.gastos.filter((g) => g.usuarioId === id);
const gastosViendo = () => (esAdmin() && ui.gastosDe ? ui.gastosDe : sesion.id);
function pintarGastos(cont) {
  const de = gastosViendo();
  const propio = de === sesion.id;
  ui.gastoBorrador = ui.gastoBorrador || {};
  $('#cab-titulo').textContent = propio ? 'Mis gastos' : `Gastos de ${nombreUsuario(de).split(' ')[0]}`;
  cont.innerHTML = `
    ${esAdmin() ? `<label class="sem-barra-sel">Ver <select id="gastos-de"><option value="">Mis gastos</option>${vendedores().map((u) => `<option value="${esc(u.id)}" ${de === u.id ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select></label>` : ''}
    ${htmlGastos(gastosDe(de), { propio, atrib: 'data-accion', borrador: ui.gastoBorrador })}`;
  $('#gastos-de', cont)?.addEventListener('change', (ev) => { ui.gastosDe = ev.target.value; pintar(); });
  ligarGasto(cont, ui.gastoBorrador, async ({ motivo, monto }) => {
    datos.gastos.push({ id: uid(), motivo, monto, fecha: MM.hoy(), creado: new Date().toISOString(), usuarioId: sesion.id });
    document.activeElement?.blur();
    pintar();
    await guardar();
    toast(`Gasto guardado: ${motivo} ${pesos(monto)}`);
  });
}
function verGastosSemana(inicio) {
  const d = detalleGastos(gastosDe(gastosViendo()), inicio);
  abrirHoja({ titulo: d.titulo, cuerpo: `<div class="sub">${d.sub}</div>${d.cuerpo}` });
}
async function borrarGasto(id) {
  const g = datos.gastos.find((x) => x.id === id);
  if (!g || g.usuarioId !== sesion.id) return;
  if (!confirm(`¿Borrar el gasto "${g.motivo}" de ${pesos(g.monto)}?`)) return;
  datos.gastos = datos.gastos.filter((x) => x.id !== id);
  pintar();
  await guardar();
}

const FILTROS = [['todos', 'Todos'], ['hoy', 'Vencen hoy'], ['atrasado', 'Atrasados'], ['moroso', 'Morosos'], ['aldia', 'Al día']];
function pintarCartera(cont) {
  if (ui.carteraDe && !veTodo()) ui.carteraDe = null;
  $('#cab-titulo').textContent = ui.carteraDe ? `Cartera de ${nombreUsuario(ui.carteraDe).split(' ')[0]}` : veTodo() ? 'Todos los clientes' : 'Mi cartera';
  cont.innerHTML = `
    <div class="buscador">
      ${ICONOS.lupa}
      <input id="buscar" type="search" placeholder="Buscar por nombre, NT, dirección…" value="${esc(ui.busqueda)}" autocomplete="off" enterkeyhint="search">
    </div>
    ${ui.carteraDe ? `<div class="aviso aviso-ok con-boton"><span>Viendo la cartera de <b>${esc(nombreUsuario(ui.carteraDe))}</b></span><button class="btn btn-sec btn-chico" data-accion="cartera-todos">Ver todos</button></div>` : ''}
    <div class="chips">${FILTROS.map(([k, t]) => `<button class="chip ${ui.filtro === k ? 'activo' : ''}" data-accion="filtro" data-filtro="${k}">${t}</button>`).join('')}
      <button class="chip chip-ojo ${ui.verCanceladas ? 'activo' : ''}" data-accion="ver-canceladas" aria-label="${ui.verCanceladas ? 'Ocultar ventas canceladas' : 'Mostrar ventas canceladas'}">${ui.verCanceladas ? ICONOS.ojo : ICONOS.ojoNo}<span>${ui.verCanceladas ? 'Con canceladas' : 'Canceladas ocultas'}</span></button></div>
    <div id="lista-clientes"></div>
    ${puedeCargar() ? `<button class="fab" data-accion="nuevo-cliente" aria-label="Agregar cliente">${ICONOS.agregar}<span>Cliente</span></button>` : ''}`;
  const input = $('#buscar');
  input.addEventListener('input', () => { ui.busqueda = input.value; ui.mostrar = 60; pintarListaClientes(); });
  pintarListaClientes();
}

/* Búsqueda por relevancia (igual que en Windows): NT exacto primero, luego NT que empiezan igual, nombre, dirección,
   teléfono (4 números o más) y artículo. Acepta "12", "nt 12", "nt12", "N° 12" o "#12". */
function puntajeBusqueda(q) {
  const t = normalizar(q);
  if (!t) return () => 1;
  const sinPrefijo = t.replace(/^(nt|n°|nº|nro\.?|numero|n\.?|#)\s*/, '');
  const num = /^\d+$/.test(sinPrefijo) ? sinPrefijo : null;
  const digitos = t.replace(/\D/g, '');
  const palabras = t.split(/\s+/).filter(Boolean);
  return (c, r) => {
    const nt = !ui.verCanceladas && r?.liberado ? '' : normalizar(c.nt), nombre = normalizar(c.nombre), dir = normalizar(c.direccion);
    const arts = normalizar(ventasDe(c.id).map((v) => v.articulo).join(' '));
    if (num && nt === num) return 100;
    if (nt && nt === t) return 100;
    if (num && nt.startsWith(num)) return 80;
    if (nombre.startsWith(t)) return 70;
    if (nombre.split(/\s+/).some((p) => p.startsWith(t))) return 60;
    if (nombre.includes(t)) return 50;
    if (dir.includes(t)) return 40;
    if (digitos.length >= 4 && String(c.telefono || '').replace(/\D/g, '').includes(digitos)) return 30;
    if (arts.includes(t)) return 25;
    if (palabras.length > 1 && palabras.every((p) => nombre.includes(p) || dir.includes(p) || arts.includes(p) || nt === p)) return 20;
    return 0;
  };
}

function pintarListaClientes() {
  const q = normalizar(ui.busqueda);
  let filas = clientesVisibles().filter((c) => !ui.carteraDe || c.vendedorId === ui.carteraDe).map((c) => ({ c, r: resumenCliente(c) }));
  const puntaje = puntajeBusqueda(q);
  if (q) filas = filas.map((x) => ({ ...x, p: puntaje(x.c, x.r) })).filter((x) => x.p > 0);
  if (ui.filtro === 'moroso' || ui.filtro === 'atrasado') filas = filas.filter((x) => x.r.vs.some(({ e }) => e.estado === ui.filtro));
  else if (ui.filtro === 'hoy') filas = filas.filter((x) => x.r.vs.some(({ e }) => e.estado === 'hoy'));
  else if (ui.filtro === 'aldia') filas = filas.filter((x) => x.r.estado === 'aldia');
  filas.sort((a, b) => (q && b.p !== a.p ? b.p - a.p : 0) || (ORDEN_ESTADO[a.r.estado] - ORDEN_ESTADO[b.r.estado]) || (ntNum(a.c.nt) - ntNum(b.c.nt)));
  const total = filas.length;
  const lista = $('#lista-clientes');
  if (!total) {
    lista.innerHTML = `<div class="vacio">${q || ui.filtro !== 'todos' ? 'No hay clientes que coincidan.' : 'Todavía no hay clientes en tu cartera.'}</div>`;
    return;
  }
  lista.innerHTML = `
    <div class="conteo">${total} cliente${total === 1 ? '' : 's'} · Saldo por cobrar: <b>${pesos(filas.reduce((s, x) => s + x.r.saldo, 0))}</b></div>
    ${filas.slice(0, ui.mostrar).map(({ c, r }) => tarjetaCliente(c, r)).join('')}
    ${total > ui.mostrar ? `<button class="btn btn-sec btn-ancho" data-accion="mostrar-mas">Mostrar más (${total - ui.mostrar})</button>` : ''}`;
}

// Si todas sus ventas están canceladas y se ocultan, el cliente figura sin tarjeta (se le asigna una nueva con su próxima venta)
function ntHtml(c, r) {
  if (r.liberado && !ui.verCanceladas) return '<span class="nt nt-vacio" title="Sin tarjeta">—</span>';
  return `<span class="nt">${esc(c.nt)}</span>`;
}
function tarjetaCliente(c, r) {
  let detalle;
  if (r.deuda > 0) detalle = `<b class="rojo">Debe ${pesos(r.deuda)}</b> · ${r.diasAtraso} días`;
  else if (r.proximoVenc) detalle = `Vence ${fechaCorta(r.proximoVenc)} · ${pesos(r.cuota)}`;
  else if (r.estado === 'cancelada') detalle = 'Todo pagado';
  else detalle = 'Sin ventas';
  return `
    <button class="cliente" data-accion="ficha" data-id="${esc(c.id)}">
      ${ntHtml(c, r)}
      <span class="cliente-txt">
        <b>${esc(c.nombre)}</b>
        <small>${c.direccion ? esc(c.direccion) : '<i>Sin dirección</i>'}${veTodo() ? ` · ${esc(nombreUsuario(c.vendedorId).split(' ')[0])}` : ''}</small>
        <small>${detalle}</small>
      </span>
      ${badge(r.estado)}
    </button>`;
}

/* =========================================================
   Ficha del cliente
   ========================================================= */
function abrirFicha(id) {
  ui.ficha = id;
  historialEmpujar('ficha');
  pintar();
  $('#contenido').scrollTop = 0;
  window.scrollTo(0, 0);
}
function pintarFicha(cont) {
  const c = buscarCliente(ui.ficha);
  if (!puedeVerCliente(c)) { ui.ficha = null; return pintar(); }
  const r = resumenCliente(c);
  const numeroWA = WA.numeroDe(c);
  $('#cab-izq').innerHTML = `<button class="icono-btn" data-accion="atras" aria-label="Volver">${ICONOS.volver}</button>`;
  $('#cab-titulo').textContent = r.liberado && !ui.verCanceladas ? 'Sin NT' : `NT ${c.nt}`;
  const mapa = c.direccion ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.direccion + ', Tandil')}` : null;
  cont.innerHTML = `
    <section class="ficha-cab">
      <div class="ficha-avatar">${esc(iniciales(c.nombre))}</div>
      <div class="ficha-datos">
        <h2>${esc(c.nombre)}</h2>
        <div>${badge(r.estado)}${veTodo() ? ` <span class="sub">Cartera de ${esc(nombreUsuario(c.vendedorId))}</span>` : ''}</div>
      </div>
    </section>
    <div class="acciones-rapidas">
      ${c.telefono ? `<a class="accion" href="tel:${esc(String(c.telefono).replace(/[^\d+]/g, ''))}">${ICONOS.tel}<span>Llamar</span></a>` : `<span class="accion apagada">${ICONOS.tel}<span>Sin teléfono</span></span>`}
      ${numeroWA && puedeCargar() ? `<button class="accion wa" data-accion="whatsapp" data-cliente="${esc(c.id)}">${ICONOS.whatsapp}<span>WhatsApp</span></button>` : `<span class="accion apagada">${ICONOS.whatsapp}<span>WhatsApp</span></span>`}
      ${mapa ? `<a class="accion" href="${esc(mapa)}" target="_blank" rel="noopener">${ICONOS.mapa}<span>Mapa</span></a>` : `<span class="accion apagada">${ICONOS.mapa}<span>Mapa</span></span>`}
    </div>
    <div class="ficha-info">
      <div><span>Dirección</span><b>${esc(c.direccion || '—')}</b></div>
      <div><span>Teléfono</span><b>${esc(c.telefono || '—')}</b> ${waInsignia(c)}</div>
      ${c.nacimiento ? `<div><span>Nacimiento</span><b>🎂 ${fecha(c.nacimiento)}</b></div>` : ''}
      <div><span>Saldo total</span><b>${pesos(r.saldo)}</b></div>
      <div><span>Deuda</span><b class="${r.deuda > 0 ? 'rojo' : ''}">${pesos(r.deuda)}</b></div>
    </div>
    ${puedeEditarCliente(c) ? `<div class="fila-admin"><button class="btn btn-sec btn-chico" data-accion="editar-cliente" data-cliente="${esc(c.id)}">${ICONOS.editar} ${esAdmin() ? 'Editar cliente / cambiar vendedor' : 'Editar cliente'}</button></div>` : ''}
    <div class="seccion-titulo"><h3>Ventas</h3>
      ${puedeCargar() ? `<button class="btn btn-sec btn-chico" data-accion="nueva-venta" data-cliente="${esc(c.id)}">${ICONOS.agregar} Venta</button>` : ''}</div>
    ${r.ocultas ? `<div class="aviso aviso-ocultas"><span>${ICONOS.ojoNo} ${r.ocultas === 1 ? '1 venta cancelada oculta' : `${r.ocultas} ventas canceladas ocultas`}</span><button class="btn btn-sec btn-chico" data-accion="ver-canceladas">Mostrar</button></div>` : ''}
    ${r.vs.length ? r.vs.map(({ v, e }) => tarjetaVenta(v, e)).join('') : `<div class="vacio">${r.liberado ? 'No tiene ventas en curso. Con la próxima venta se le asigna un NT nuevo.' : 'Este cliente todavía no tiene ventas.'}</div>`}`;
}

function tarjetaVenta(v, e) {
  const pct = v.cuotas > 0 ? Math.min(100, (e.cuotasPagadas / v.cuotas) * 100) : 0;
  const pagos = [...(v.pagos || [])].sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || '').localeCompare(a.creado || ''));
  let aviso = '';
  if (e.deuda > 0) aviso = `<div class="aviso aviso-malo">Debe ${e.cuotasAtrasadas} cuota(s): <b>${pesos(e.deuda)}</b> · ${e.diasAtraso} días de atraso</div>`;
  else if (e.estado === 'hoy') aviso = `<div class="aviso aviso-naranja">La cuota ${e.proximaCuota} (${fechaDia(e.proximoVenc)}) vence hoy: hay tiempo hasta el cierre.</div>`;
  else if (e.proximoVenc) aviso = `<div class="aviso aviso-ok">Próxima cuota (n° ${e.proximaCuota}) vence el ${fechaDia(e.proximoVenc)}</div>`;
  return `
    <article class="venta ${e.estado === 'cancelada' ? 'cancelada' : ''}">
      <div class="venta-cab">
        <div><b>${esc(v.articulo)}</b><small>${planChip(v.plan)} ${MM.PLANES[v.plan]?.nombre || ''} · desde ${fecha(v.fecha)}</small></div>
        ${badge(e.estado)}
      </div>
      <div class="venta-numeros">
        <div><span>Cuota</span><b>${pesos(v.monto)}</b></div>
        <div><span>Pagas</span><b>${e.cuotasPagadas}/${v.cuotas}</b></div>
        <div><span>Saldo</span><b>${pesos(e.saldo)}</b></div>
      </div>
      ${Number(v.adelanto) > 0 ? `<div class="sub">Adelanto al comprar: <b>${pesos(v.adelanto)}</b></div>` : ''}
      ${Number(v.prestado) > 0 ? `<div class="sub">Crédito · monto prestado: <b>${pesos(v.prestado)}</b></div>` : ''}
      <div class="progreso"><i style="width:${pct}%"></i></div>
      ${aviso}
      ${e.estado !== 'cancelada' && puedeCargar() ? `
        <div class="venta-botones">
          <button class="btn btn-cobrar" data-accion="cobrar" data-venta="${esc(v.id)}">${ICONOS.pesos} Cobrar</button>
          ${WA.numeroDe(buscarCliente(v.clienteId)) ? `<button class="btn btn-wa-sec" data-accion="whatsapp" data-venta="${esc(v.id)}" aria-label="Mandar WhatsApp">${ICONOS.whatsapp}</button>` : ''}
        </div>` : ''}
      ${puedeEditarVenta(v) ? `<div class="fila-admin">
        <button class="btn btn-sec btn-chico" data-accion="editar-venta" data-venta="${esc(v.id)}">${ICONOS.editar} Editar venta</button>
        ${puedeEliminarVenta(v) ? `<button class="btn btn-peligro-sec btn-chico" data-accion="eliminar-venta" data-venta="${esc(v.id)}">${ICONOS.borrar} Eliminar</button>` : ''}</div>` : ''}
      ${pagos.length ? `
        <details class="pagos" ${esAdmin() ? 'data-admin' : ''}>
          <summary>Cobros (${pagos.length}) · último ${fecha(pagos[0].fecha)}</summary>
          ${pagos.slice(0, 30).map((p) => `<div class="pago"><span>${fecha(p.fecha)}${p.creado ? ` · ${hora(p.creado)}` : ''}</span><span class="sub">${(p.cobradoPor ? esc(nombreUsuario(p.cobradoPor).split(' ')[0]) : '')}</span><b>${pesos(p.monto)}</b>${puedeCargar() ? `<button class="anular" data-accion="recibo" data-venta="${esc(v.id)}" data-pago="${esc(p.id)}" aria-label="Ver recibo">Recibo</button>` : ''}${puedeAnularPago(p) ? `<button class="anular" data-accion="anular-pago" data-venta="${esc(v.id)}" data-pago="${esc(p.id)}" aria-label="Anular cobro">${esAdmin() ? 'Anular' : 'Borrar'}</button>` : ''}</div>`).join('')}
        </details>` : ''}
    </article>`;
}

/* =========================================================
   Avisos: morosos y vencimientos próximos
   ========================================================= */
function pintarMorosos(cont) {
  $('#cab-titulo').textContent = 'Avisos';
  const grupos = { hoy: [], atrasado: [], moroso: [] };
  for (const c of clientesVisibles()) {
    for (const v of ventasDe(c.id)) {
      const e = MM.estadoVenta(v);
      grupos[e.estado]?.push({ c, v, e });
    }
  }
  const porAtraso = (a, b) => b.e.diasAtraso - a.e.diasAtraso || b.e.deuda - a.e.deuda;
  grupos.moroso.sort(porAtraso);
  grupos.atrasado.sort(porAtraso);
  grupos.hoy.sort((a, b) => (a.e.proximoVenc || '').localeCompare(b.e.proximoVenc || ''));
  const tab = ui.tabMorosos === 'morosos' ? 'moroso' : ui.tabMorosos;
  const cumples = clientesVisibles().map((c) => ({ c, k: MM.cumple(c.nacimiento) })).filter((x) => x.k && x.k.dias <= 30)
    .sort((a, b) => a.k.dias - b.k.dias || a.c.nombre.localeCompare(b.c.nombre));
  const segmento = `<div class="segmento">${[['hoy', 'Vencen hoy', grupos.hoy], ['atrasado', 'Atrasados', grupos.atrasado], ['moroso', 'Morosos', grupos.moroso], ['cumple', 'Cumples', cumples]].map(([k, t, g]) =>
    `<button class="${tab === k ? 'activo' : ''}" data-accion="tab-morosos" data-tab="${k}">${t} (${g.length})</button>`).join('')}</div>`;
  if (tab === 'cumple') {
    cont.innerHTML = `${segmento}<div class="resumen-chico">Cumpleaños de hoy y de los próximos 30 días.</div>
      ${cumples.length ? cumples.map(({ c, k }) => {
        const previo = avisoPrevio({ clienteId: c.id, tipo: 'cumple' });
        return `
        <article class="moroso">
          <button class="moroso-cab" data-accion="ficha" data-id="${esc(c.id)}">
            <span class="nt">${esc(c.nt)}</span>
            <span class="cliente-txt"><b>${esc(c.nombre)}</b><small>${k.dias === 0 ? 'Hoy 🎂' : fechaDia(k.fecha)} · cumple ${k.edad}</small></span>
            ${ICONOS.chev}
          </button>
          ${previo ? `<div class="moroso-datos"><small class="sub">Saludo enviado el ${fechaCorta(diaLocal(previo.creado))}</small></div>` : ''}
          ${puedeCargar() ? `<div class="venta-botones">${WA.numeroDe(c) ? `<button class="btn btn-wa-sec ${previo ? 'hecho' : ''}" data-accion="whatsapp" data-cliente="${esc(c.id)}" data-tipo="cumple">${ICONOS.whatsapp} Saludar</button>` : '<span class="sub">Sin celular válido</span>'}</div>` : ''}
        </article>`;
      }).join('') : '<div class="vacio">No hay cumpleaños en los próximos 30 días.</div>'}`;
    return;
  }
  const lista = grupos[tab] || grupos.moroso;
  const deuda = lista.reduce((s, x) => s + x.e.deuda, 0);
  cont.innerHTML = `
    ${segmento}
    <div class="resumen-chico">${tab === 'hoy' ? 'Cuotas de esta semana: tienen tiempo hasta el cierre.'
    : `${tab === 'atrasado' ? 'No pagaron antes del cierre (hasta 14 días)' : 'Más de 14 días de atraso'} · deuda total <b>${pesos(deuda)}</b>`}</div>
    ${lista.length ? lista.map(({ c, v, e }) => {
      const tipo = e.deuda > 0 ? 'atraso' : 'hoy';
      const hace7 = new Date(Date.now() - 7 * 864e5).toISOString();
      const previo = tipo === 'hoy'
        ? avisoPrevio({ clienteId: c.id, ventaId: v.id, tipo, vence: e.proximoVenc })
        : avisosDe(c.id).find((a) => a.tipo === 'atraso' && a.ventaId === v.id && (a.creado || '') >= hace7);
      return `
        <article class="moroso">
          <button class="moroso-cab" data-accion="ficha" data-id="${esc(c.id)}">
            <span class="nt">${esc(c.nt)}</span>
            <span class="cliente-txt"><b>${esc(c.nombre)}</b><small>${esc(v.articulo)} · ${planChip(v.plan)}</small></span>
            ${ICONOS.chev}
          </button>
          <div class="moroso-datos">
            ${e.deuda > 0
              ? `<span class="rojo"><b>${pesos(e.deuda)}</b> · ${e.cuotasAtrasadas} cuota(s) · ${e.diasAtraso} días</span>`
              : `<span>Vence el ${fechaDia(e.proximoVenc)} · <b>${pesos(v.monto)}</b></span>`}
            ${previo ? `<small class="sub">WhatsApp enviado el ${fechaCorta(diaLocal(previo.creado))}</small>` : ''}
          </div>
          ${puedeCargar() ? `<div class="venta-botones">
            <button class="btn btn-cobrar" data-accion="cobrar" data-venta="${esc(v.id)}">${ICONOS.pesos} Cobrar</button>
            ${WA.numeroDe(c) ? `<button class="btn btn-wa-sec ${previo ? 'hecho' : ''}" data-accion="whatsapp" data-venta="${esc(v.id)}" data-tipo="${tipo}">${ICONOS.whatsapp} ${tipo === 'atraso' ? 'Enviar mensaje' : 'Recordar'}</button>` : '<span class="sub">Sin celular válido</span>'}
          </div>` : ''}
        </article>`;
    }).join('') : `<div class="vacio">${{ hoy: 'No hay cuotas por vencer esta semana.', atrasado: '¡No hay atrasados! 🎉', moroso: '¡No hay morosos! 🎉' }[tab] || ''}</div>`}`;
}

/* =========================================================
   Mi semana
   ========================================================= */
// Estadísticas de semanas de cobro de una persona (por = id de usuario; undefined = todos)
function htmlHistorial(por) {
  const n = ui.semanasN === undefined ? 12 : ui.semanasN;
  const res = MM.resumenSemanas(listaCobros({ por }).map(({ p }) => ({ fecha: p.fecha, monto: p.monto, creado: p.creado })), undefined, n);
  return `<div class="sem-barra-sel" style="justify-content:space-between;margin:6px 0">
      <span>Cierre: ${MM.textoCierre()}${res.cantidadTotal > res.semanas.length ? ' · últimas ' + res.semanas.length + ' de ' + res.cantidadTotal : ''}</span>
      <label>Ver <select id="sem-n">${[[4, '4 semanas'], [12, '12 semanas'], [26, '26 semanas'], [0, 'Todas']].map(([v, t]) => `<option value="${v}" ${v === n ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    </div>${htmlSemanas(res)}`;
}
function ligarHistorial(cont) {
  $('#sem-n', cont)?.addEventListener('change', (ev) => { ui.semanasN = Number(ev.target.value); pintar(); });
}

function pintarSemana(cont) {
  const modo = ui.semanaModo === 'historial' ? 'historial' : 'semana';
  const segmento = `<div class="segmento">
      <button class="${modo === 'semana' ? 'activo' : ''}" data-accion="semana-modo" data-modo="semana">Esta semana</button>
      <button class="${modo === 'historial' ? 'activo' : ''}" data-accion="semana-modo" data-modo="historial">Historial</button></div>`;
  if (modo === 'historial') {
    $('#cab-titulo').textContent = 'Mis semanas';
    cont.innerHTML = segmento + htmlHistorial(sesion.id);
    return ligarHistorial(cont);
  }
  $('#cab-titulo').textContent = 'Mi semana';
  const sem = ui.semanaOffset === 0 ? MM.semanaActual() : MM.semana(MM.sumarDias(MM.semanaActual().fin, 7 * ui.semanaOffset));
  const cobros = listaCobros({ por: sesion.id, desde: sem.inicio, hasta: sem.fin });
  const total = sumar(cobros);
  const porDia = new Map();
  for (const x of cobros) { if (!porDia.has(x.p.fecha)) porDia.set(x.p.fecha, []); porDia.get(x.p.fecha).push(x); }
  cont.innerHTML = segmento + `
    <div class="semana-nav">
      <button class="icono-btn" data-accion="semana" data-paso="-1" aria-label="Semana anterior">${ICONOS.volver}</button>
      <div><b>${textoSemana(sem)}</b><small>${ui.semanaOffset === 0 ? 'Semana actual (cierra el ' + MM.textoCierre() + ')' : ui.semanaOffset === -1 ? 'Semana pasada' : `Hace ${-ui.semanaOffset} semanas`}</small></div>
      <button class="icono-btn girado" data-accion="semana" data-paso="1" aria-label="Semana siguiente" ${ui.semanaOffset >= 0 ? 'disabled' : ''}>${ICONOS.volver}</button>
    </div>
    <div class="total-semana"><span>Cobrado por mí</span><b>${pesos(total)}</b><small>${cobros.length} cobro${cobros.length === 1 ? '' : 's'}</small></div>
    ${cobros.length ? [...porDia.entries()].map(([dia, lista]) => `
      <div class="dia-cab"><span style="text-transform:none">${mayus(fechaDia(dia))}${!MM.horaCierre() ? '' : dia < sem.inicio ? ' · desde las ' + MM.horaCierre() : dia === sem.fin ? ' · hasta las ' + MM.horaCierre() : ''}</span><b>${pesos(sumar(lista))}</b></div>
      ${lista.map(({ p, v, c }) => `
        <div class="cobro-fila"><button class="cobro" data-accion="ficha" data-id="${esc(c?.id || '')}">
          <span class="nt">${esc(c?.nt ?? '?')}</span>
          <span class="cliente-txt"><b>${esc(c?.nombre || 'Cliente borrado')}</b><small>${esc(v.articulo)} · ${hora(p.creado)}</small></span>
          <b>${pesos(p.monto)}</b>
        </button>${p.adelanto ? '' : `<button class="btn btn-sec btn-chico" data-accion="recibo" data-venta="${esc(v.id)}" data-pago="${esc(p.id)}">Recibo</button>`}</div>`).join('')}`).join('') : '<div class="vacio">No hay cobros tuyos en esta semana.</div>'}`;
}

/* =========================================================
   Cobros por vendedor (Admin y Visitante)
   ========================================================= */
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Con cierre antes de medianoche la semana arranca el día del cierre anterior, a esa hora
const textoSemana = (s) => {
  const h = MM.horaCierre();
  const ini = h ? MM.sumarDias(s.inicio, -1) : s.inicio;
  return `${mayus(MM.nombreDia(ini))} ${fechaCorta(ini)}${h ? ' ' + h : ''} al ${MM.nombreDia(s.fin)} ${fecha(s.fin)}${h ? ' ' + h : ''}`;
};
function cobradores() {
  const ids = new Map();
  datos.usuarios.filter((u) => u.rol === 'vendedor').forEach((u) => ids.set(u.id, u));
  for (const x of listaCobros({})) {
    const key = x.p.cobradoPor || '__sin';
    if (!ids.has(key)) ids.set(key, x.p.cobradoPor ? buscarUsuario(x.p.cobradoPor) || { id: x.p.cobradoPor, nombre: 'Usuario eliminado', rol: 'vendedor' } : null);
  }
  return [...ids.entries()].map(([key, u]) => ({ key, u }))
    .sort((a, b) => (a.u?.activo === false) - (b.u?.activo === false) || (a.key === '__sin') - (b.key === '__sin') || normalizar(a.u?.nombre).localeCompare(normalizar(b.u?.nombre)));
}
const porDe = (key) => (key === '__sin' ? null : key);

function pintarCobros(cont) {
  if (ui.cobrosDe !== undefined) return pintarCobrosDe(cont, ui.cobrosDe);
  $('#cab-titulo').textContent = 'Cobros';
  const sem = MM.semanaActual();
  const anterior = MM.semana(MM.sumarDias(sem.inicio, -1));
  const lista = cobradores();
  const total = sumar(listaCobros({ desde: sem.inicio, hasta: sem.fin }));
  cont.innerHTML = `
    <div class="total-semana"><span>Total cobrado esta semana</span><b>${pesos(total)}</b><small>${textoSemana(sem)} · cierra el ${MM.textoCierre()}</small></div>
    ${lista.length ? lista.map(({ key, u }) => {
      const por = porDe(key);
      const actual = listaCobros({ por, desde: sem.inicio, hasta: sem.fin });
      const ant = listaCobros({ por, desde: anterior.inicio, hasta: anterior.fin });
      return `
        <button class="tarjeta persona ${u?.activo === false ? 'inactiva' : ''}" data-accion="cobros-de" data-key="${esc(key)}">
          <div class="persona-cab">${avatarDe(u, 'chico')}
            <div><b>${esc(u ? u.nombre : 'Cobros sin registrar')}</b><small>${u ? (u.rol === 'admin' ? 'Admin' : 'Vendedor') + (u.activo === false ? ' · desactivado' : '') : 'Cargados antes de los usuarios'}</small></div>
            ${ICONOS.chev}</div>
          <div class="persona-num">
            <div><span>Esta semana</span><b>${pesos(sumar(actual))}</b><small>${actual.length} cobro(s)</small></div>
            <div><span>Semana anterior</span><b>${pesos(sumar(ant))}</b></div>
          </div>
        </button>`;
    }).join('') : '<div class="vacio">Todavía no hay vendedores ni cobros.</div>'}`;
}

function pintarCobrosDe(cont, key) {
  const por = porDe(key);
  const nombre = por ? nombreUsuario(por) : 'Cobros sin registrar';
  $('#cab-izq').innerHTML = `<button class="icono-btn" data-accion="cobros-volver" aria-label="Volver">${ICONOS.volver}</button>`;
  $('#cab-titulo').textContent = nombre;
  const todos = listaCobros({ por });
  const actual = MM.semanaActual();
  const semanas = [];
  let s = actual;
  const primera = todos.length ? MM.semana(todos[todos.length - 1].p.fecha).inicio : actual.inicio;
  while (s.inicio >= primera) {
    const lista = todos.filter((x) => x.p.fecha >= s.inicio && x.p.fecha <= s.fin);
    if (lista.length || s.inicio === actual.inicio) semanas.push({ s, lista });
    s = MM.semana(MM.sumarDias(s.inicio, -1));
  }
  const cerradas = semanas.filter((x) => x.s.inicio !== actual.inicio);
  const promedio = cerradas.length ? Math.round(sumar(cerradas.flatMap((x) => x.lista)) / cerradas.length) : 0;
  cont.innerHTML = `
    ${htmlHistorial(por === null ? null : por)}
    <div class="seccion-titulo" style="margin-top:14px"><h3>Cobros de cada semana</h3></div>
    ${semanas.map(({ s: sem, lista }, i) => {
      const enCurso = sem.inicio === actual.inicio;
      return `
        <details class="semana-det" ${i === 0 ? 'open' : ''}>
          <summary><div><b>${textoSemana(sem)}</b><small>${enCurso ? 'En curso' : 'Cerrada'} · ${lista.length} cobro(s)</small></div><b>${pesos(sumar(lista))}</b></summary>
          ${lista.length ? lista.map(({ p, v, c }) => `
            <button class="cobro" data-accion="ficha" data-id="${esc(c?.id || '')}">
              <span class="nt">${esc(c?.nt ?? '?')}</span>
              <span class="cliente-txt"><b>${esc(c?.nombre || 'Cliente borrado')}</b><small>${fechaCorta(p.fecha)}${p.creado ? ' · ' + hora(p.creado) : ''} · ${esc(v.articulo)}</small></span>
              <b>${pesos(p.monto)}</b>
            </button>`).join('') : '<div class="vacio">Sin cobros esta semana.</div>'}
        </details>`;
    }).join('')}`;
  ligarHistorial(cont);
}

/* =========================================================
   Equipo: vendedores (Admin y Visitante) y usuarios (Admin)
   ========================================================= */
const ROLES = { admin: 'Admin', vendedor: 'Vendedor', visitante: 'Visitante' };
function pintarEquipo(cont) {
  $('#cab-titulo').textContent = 'Equipo';
  const sem = MM.semanaActual();
  const vends = datos.usuarios.filter((u) => u.rol === 'vendedor')
    .sort((a, b) => (a.activo === false) - (b.activo === false) || normalizar(a.nombre).localeCompare(normalizar(b.nombre)));
  const sinVendedor = datos.clientes.filter((c) => !c.vendedorId).length;
  const usuarios = [...datos.usuarios].sort((a, b) => (a.rol === b.rol ? normalizar(a.nombre).localeCompare(normalizar(b.nombre)) : a.rol === 'admin' ? -1 : b.rol === 'admin' ? 1 : a.rol.localeCompare(b.rol)));
  cont.innerHTML = `
    ${sinVendedor ? `<div class="aviso aviso-naranja ${esAdmin() && vendedores().length ? 'con-boton' : ''}"><span>Hay ${sinVendedor} cliente(s) sin vendedor asignado.</span>
      ${esAdmin() && vendedores().length ? '<button class="btn btn-sec btn-chico" data-accion="asignar-sin-vendedor">Asignar</button>' : ''}</div>` : ''}
    <div class="seccion-titulo"><h3>Vendedores</h3></div>
    ${vends.length ? vends.map((u) => {
      const clientes = datos.clientes.filter((c) => c.vendedorId === u.id);
      let enCurso = 0, morosos = 0;
      clientes.forEach((c) => { const r = resumenCliente(c); enCurso += r.activas.length; if (r.estado === 'moroso') morosos++; });
      const cobros = listaCobros({ por: u.id, desde: sem.inicio, hasta: sem.fin });
      return `
        <button class="tarjeta persona ${u.activo === false ? 'inactiva' : ''}" data-accion="ver-cartera" data-id="${esc(u.id)}">
          <div class="persona-cab">${avatarDe(u, 'chico')}
            <div><b>${esc(u.nombre)}</b><small>@${esc(u.usuario)}${u.activo === false ? ' · desactivado' : ''}</small></div>${ICONOS.chev}</div>
          <div class="persona-num tres">
            <div><span>Su semana</span><b>${pesos(sumar(cobros))}</b></div>
            <div><span>Clientes</span><b>${clientes.length}</b><small>${enCurso} venta(s) en curso</small></div>
            <div><span>Morosos</span><b class="${morosos ? 'rojo' : ''}">${morosos}</b></div>
          </div>
        </button>`;
    }).join('') : '<div class="vacio">Todavía no hay vendedores.</div>'}
    ${esAdmin() ? `
      <div class="seccion-titulo"><h3>Usuarios</h3><button class="btn btn-sec btn-chico" data-accion="nuevo-usuario">${ICONOS.agregar} Agregar</button></div>
      ${usuarios.map((u) => `
        <div class="tarjeta usuario ${u.activo === false ? 'inactiva' : ''}">
          <div class="persona-cab">${avatarDe(u, 'chico')}
            <div><b>${esc(u.nombre)}${u.id === sesion.id ? ' <span class="sub">(vos)</span>' : ''}</b>
              <small>@${esc(u.usuario)} · ${ROLES[u.rol] || esc(u.rol)} · ${u.activo === false ? '<span class="rojo">desactivado</span>' : 'activo'}</small></div></div>
          <div class="fila-admin">
            <button class="btn btn-sec btn-chico" data-accion="editar-usuario" data-id="${esc(u.id)}">${ICONOS.editar} Editar / contraseña</button>
            ${u.id !== sesion.id ? `<button class="btn ${u.activo === false ? 'btn-sec' : 'btn-peligro-sec'} btn-chico" data-accion="activar-usuario" data-id="${esc(u.id)}">${u.activo === false ? 'Activar' : 'Desactivar'}</button>
            <button class="btn btn-peligro-sec btn-chico" data-accion="eliminar-usuario" data-id="${esc(u.id)}">Eliminar</button>` : ''}
          </div>
        </div>`).join('')}
      ${usuarios.filter((u) => u.rol === 'admin' && u.activo !== false).length < 2 ? '<p class="sub">Hay un solo Admin: registrá tu email de recuperación en "Mi perfil" (en Más, tocando tu nombre) o creá un segundo Admin de respaldo.</p>' : ''}` : ''}`;
}

function asignarSinVendedor() {
  if (!esAdmin()) return;
  const n = datos.clientes.filter((c) => !c.vendedorId).length;
  const hoja = abrirHoja({
    titulo: 'Asignar clientes sin vendedor',
    sub: `${n} cliente(s) pasan a la cartera que elijas`,
    cuerpo: `<form id="f-asignar" class="form"><label class="campo"><span>Vendedor</span>
      <select name="vendedor">${vendedores().map((u) => `<option value="${esc(u.id)}">${esc(u.nombre)}</option>`).join('')}</select></label>
      <p class="sub">Si algún NT ya está ocupado en esa cartera, se le asigna el primero libre.</p></form>`,
    pie: '<button class="btn btn-primario btn-grande btn-ancho" type="submit" form="f-asignar">Asignar</button>',
  });
  $('#f-asignar', hoja).addEventListener('submit', (ev) => {
    ev.preventDefault();
    const id = ev.target.elements.vendedor.value;
    datos.clientes.filter((c) => !c.vendedorId).forEach((c) => {
      if (ntOcupados(id).some((x) => String(x.nt) === String(c.nt))) c.nt = String(ntLibre(id));
      c.vendedorId = id;
    });
    cerrarHoja(); guardar();
    toast(`${n} cliente(s) asignados a ${nombreUsuario(id)}`);
  });
}

function formUsuario(id) {
  if (!esAdmin()) return;
  const u = id ? buscarUsuario(id) : null;
  const yo = u && u.id === sesion.id;
  const hoja = abrirHoja({
    titulo: u ? 'Editar usuario' : 'Agregar usuario',
    sub: u ? `@${esc(u.usuario)}` : 'Normalmente, un vendedor nuevo',
    cuerpo: `
      <form id="f-usuario" class="form" autocomplete="off" novalidate>
        <label class="campo"><span>Nombre y apellido *</span><input name="nombre" maxlength="60" autocapitalize="words" value="${esc(u?.nombre)}"></label>
        <label class="campo"><span>Usuario para ingresar *</span><input name="usuario" maxlength="30" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(u?.usuario)}" ${u ? 'readonly' : ''}>
          <small class="sub">${u ? 'El usuario no se puede cambiar' : 'Sin espacios. Ej: juanp'}</small></label>
        <label class="campo"><span>Rol</span><select name="rol" ${yo ? 'disabled' : ''}>
          <option value="vendedor" ${!u || u.rol === 'vendedor' ? 'selected' : ''}>Vendedor</option>
          <option value="admin" ${u?.rol === 'admin' ? 'selected' : ''}>Admin</option>
          <option value="visitante" ${u?.rol === 'visitante' ? 'selected' : ''}>Visitante (solo lectura)</option></select></label>
        <label class="campo"><span>Email para recuperar la contraseña</span><input name="email" type="email" inputmode="email" maxlength="120" autocapitalize="off" spellcheck="false" placeholder="${u ? 'Cargando…' : 'Opcional · ej. juan@gmail.com'}"></label>
        <label class="campo"><span>${u ? 'Nueva contraseña' : 'Contraseña *'}</span><input name="clave" type="password" maxlength="72" autocomplete="new-password" placeholder="${u ? 'Dejar vacío para no cambiarla' : ''}"></label>
        <label class="campo"><span>Repetir contraseña</span><input name="clave2" type="password" maxlength="72" autocomplete="new-password"></label>
        <p class="sub">La contraseña: 8 o más caracteres, con mayúscula, minúscula, número y símbolo.</p>
        <div class="error-form" hidden></div>
      </form>`,
    pie: `<button class="btn btn-primario btn-grande btn-ancho" type="submit" form="f-usuario">${u ? 'Guardar cambios' : 'Crear usuario'}</button>`,
  });
  const form = $('#f-usuario', hoja);
  const f = form.elements;
  let emailAntes = '';
  if (u) Nube.emailDe(u.id).then((e) => {
    emailAntes = e || '';
    if (!form.isConnected) return;
    f.email.value = emailAntes;
    f.email.placeholder = e === undefined ? 'No se pudo consultar (¿sin señal?)' : 'Sin email · ej. juan@gmail.com';
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nombre = MM.presentable(f.nombre.value);
    const usuario = u ? u.usuario : f.usuario.value.trim().toLowerCase();
    const rol = yo ? u.rol : f.rol.value;
    const clave = f.clave.value;
    const email = f.email.value.trim().toLowerCase();
    if (!nombre) return mostrarError(form, 'Ingresá el nombre.', 'nombre');
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return mostrarError(form, 'El usuario debe tener al menos 3 letras o números, sin espacios.', 'usuario');
    if (datos.usuarios.some((x) => x.usuario === usuario && x.id !== u?.id)) return mostrarError(form, 'Ese usuario ya existe. Elegí otro.', 'usuario');
    if ((!u || clave) && errorClave(clave)) return mostrarError(form, errorClave(clave), 'clave');
    if (clave && clave !== f.clave2.value) return mostrarError(form, 'Las contraseñas no coinciden.', 'clave2');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return mostrarError(form, 'El email no parece válido. Revisalo.', 'email');
    if (u && u.rol === 'admin' && rol !== 'admin' && datos.usuarios.filter((x) => x.rol === 'admin' && x.activo !== false).length <= 1)
      return mostrarError(form, 'Tiene que quedar al menos un Admin activo.', 'rol');
    if (!estadoNube.enLinea) return mostrarError(form, 'Para crear o cambiar usuarios hace falta señal.');
    const boton = $('[form=f-usuario]', hoja);
    boton.disabled = true;
    const fallo = (msg) => { boton.disabled = false; mostrarError(form, msg); };
    if (u) {
      const r = await Nube.actualizarPerfil(u.id, { nombre, rol });
      if (r.error) return fallo(r.error);
      if (clave) { const r2 = await Nube.cambiarClave(u.id, clave); if (r2.error) return fallo('Se guardaron los datos, pero no la contraseña: ' + r2.error); }
      if (email !== emailAntes) { const r3 = await Nube.emailAdmin(u.id, email); if (r3.error) return fallo('Se guardaron los datos, pero no el email: ' + r3.error); }
      Object.assign(u, { nombre, rol });
      if (yo) Object.assign(sesion, { nombre, rol });
      toast(clave ? 'Usuario y contraseña actualizados' : 'Usuario actualizado');
    } else {
      const r = await Nube.crearUsuario({ nombre, usuario, clave, rol, email });
      if (r.error) return fallo(r.error);
      if (r.aviso) toast(r.aviso, 'error');
      datos.usuarios.push({ id: r.id, nombre, usuario, rol: r.rol || rol, activo: true, creado: new Date().toISOString(), creadoPor: sesion.id });
      toast(`${ROLES[rol]} ${nombre} creado. Ya puede ingresar como @${usuario}`);
    }
    cerrarHoja(); guardar(); Nube.sincronizar();
  });
}

// Eliminar un usuario: se elige qué pasa con lo que cargó y se confirma escribiendo ELIMINAR
function formEliminarUsuario(id) {
  const u = buscarUsuario(id);
  if (!esAdmin() || !u || u.id === sesion.id) return;
  if (u.rol === 'admin' && datos.usuarios.filter((x) => x.rol === 'admin' && x.activo !== false && x.id !== u.id).length < 1)
    return toast('Tiene que quedar al menos un Admin activo', 'error');
  if (!estadoNube.enLinea) return toast('Para eliminar usuarios hace falta señal', 'error');
  const cli = datos.clientes.filter((c) => c.vendedorId === u.id || c.cargadoPor === u.id);
  const ids = new Set(cli.map((c) => c.id));
  const ventas = datos.ventas.filter((v) => ids.has(v.clienteId) || v.cargadoPor === u.id);
  const cobros = ventas.reduce((s, v) => s + (v.pagos || []).length, 0);
  const destinos = datos.usuarios.filter((x) => x.id !== u.id && x.activo !== false && (x.rol === 'vendedor' || x.rol === 'admin'))
    .sort((p, q) => (p.rol === q.rol ? normalizar(p.nombre).localeCompare(normalizar(q.nombre)) : p.rol === 'vendedor' ? -1 : 1));
  const hayDatos = cli.length || ventas.length;
  const hoja = abrirHoja({
    titulo: 'Eliminar usuario', sub: `${esc(u.nombre)} · @${esc(u.usuario)}`,
    cuerpo: `<form id="f-eliminar" class="form" autocomplete="off" novalidate>
      <p>Tiene <b>${cli.length}</b> cliente(s), <b>${ventas.length}</b> venta(s) y <b>${cobros}</b> cobro(s). <b>No se puede deshacer.</b></p>
      ${hayDatos ? `
      <label class="check"><input type="radio" name="modo" value="reasignar" ${destinos.length ? 'checked' : 'disabled'}> Pasar sus clientes a otro vendedor</label>
      <label class="campo"><select name="destino" ${destinos.length ? '' : 'disabled'}>${destinos.map((x) => `<option value="${esc(x.id)}">${esc(x.nombre)}${x.rol === 'admin' ? ' (Admin)' : ''}</option>`).join('')}</select></label>
      <label class="check"><input type="radio" name="modo" value="borrar" ${destinos.length ? '' : 'checked'}> <b>Borrar también todo lo que cargó</b> (para limpiar pruebas)</label>` : '<p class="sub">No tiene datos: solo se elimina el acceso.</p>'}
      <label class="campo"><span>Para confirmar escribí ELIMINAR</span><input name="ok" autocomplete="off" autocapitalize="characters"></label>
      <div class="error-form" hidden></div></form>`,
    pie: `<button class="btn btn-peligro btn-grande btn-ancho" type="submit" form="f-eliminar">Eliminar usuario</button>`,
  });
  const form = $('#f-eliminar', hoja);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (form.elements.ok.value.trim().toUpperCase() !== 'ELIMINAR') return mostrarError(form, 'Escribí ELIMINAR para confirmar.', 'ok');
    const modo = hayDatos ? (form.elements.modo.value || 'borrar') : 'borrar';
    const r = await Nube.eliminarUsuario(u.id, modo, modo === 'reasignar' ? form.elements.destino.value : null);
    if (r.error) return mostrarError(form, r.error);
    datos.usuarios = datos.usuarios.filter((x) => x.id !== u.id);
    cerrarHoja(); guardar(); pintar();
    toast('Usuario eliminado');
  });
}

async function activarUsuario(id) {
  const u = buscarUsuario(id);
  if (!esAdmin() || !u || u.id === sesion.id) return;
  if (u.activo !== false && u.rol === 'admin' && datos.usuarios.filter((x) => x.rol === 'admin' && x.activo !== false).length <= 1)
    return toast('Tiene que quedar al menos un Admin activo', 'error');
  if (u.activo !== false && !confirm(`${u.nombre} no va a poder ingresar más. Sus clientes y cobros se conservan. ¿Desactivar?`)) return;
  if (!estadoNube.enLinea) return toast('Para activar o desactivar usuarios hace falta señal', 'error');
  const activo = u.activo === false;
  const r = await Nube.actualizarPerfil(u.id, { activo });
  if (r.error) return toast(r.error, 'error');
  u.activo = activo;
  guardar(); pintar(); toast(activo ? 'Usuario activado' : 'Usuario desactivado');
}

/* ---------- Corregir datos (solo Admin) ---------- */
// El Admin anula cualquier cobro. El vendedor solo borra los suyos, mientras su semana siga abierta.
function puedeAnularPago(p) {
  return !!sesion && !!p && (esAdmin() || (sesion.rol === 'vendedor' && p.cobradoPor === sesion.id && MM.cobroEnSemanaAbierta(p.fecha, p.creado)));
}
function anularPago(ventaId, pagoId) {
  const v = buscarVenta(ventaId);
  const p = v?.pagos.find((x) => x.id === pagoId);
  if (!p) return;
  MM.configurarCierre(datos.config && datos.config.cierre);
  if (!puedeAnularPago(p)) { toast('Ese cobro es de una semana ya cerrada (o no es tuyo): no se puede borrar', 'error'); return; }
  if (!confirm(`¿Anular el cobro de ${pesos(p.monto)} del ${fecha(p.fecha)} (${v.articulo}), registrado por ${nombreUsuario(p.cobradoPor)}? El saldo vuelve a subir.`)) return;
  v.pagos = v.pagos.filter((x) => x.id !== p.id);
  guardar(); pintar(); toast('Cobro anulado');
}
function eliminarVenta(ventaId) {
  const v = buscarVenta(ventaId);
  if (!puedeEliminarVenta(v)) return;
  if (!confirm(`¿Eliminar la venta "${v.articulo}" y sus ${(v.pagos || []).length} cobro(s)? No se puede deshacer.`)) return;
  datos.ventas = datos.ventas.filter((x) => x.id !== v.id);
  guardar(); pintar(); toast('Venta eliminada');
}
function eliminarCliente(clienteId) {
  const c = buscarCliente(clienteId);
  if (!puedeEliminarCliente(c)) return;
  const n = datos.ventas.filter((v) => v.clienteId === c.id).length;
  if (!confirm(`¿Eliminar a ${c.nombre} (NT ${c.nt})${n ? ` junto con sus ${n} venta(s) y todos sus cobros` : ''}? No se puede deshacer.`)) return;
  datos.ventas = datos.ventas.filter((v) => v.clienteId !== c.id);
  datos.clientes = datos.clientes.filter((x) => x.id !== c.id);
  cerrarHoja(true);
  if (history.state?.mm === 'hoja') history.replaceState({ mm: 'ficha' }, '');
  ui.ficha = null;
  guardar(); pintar(); toast('Cliente eliminado');
}

/* =========================================================
   Mi perfil: foto y email para recuperar la contraseña
   ========================================================= */
// Foto de perfil o, si no tiene, sus iniciales
const avatarDe = (u, clase = '') => (u?.foto
  ? `<div class="ficha-avatar con-foto ${clase}"><img src="${esc(u.foto)}" alt=""></div>`
  : `<div class="ficha-avatar ${clase}">${esc(u ? iniciales(u.nombre) : '?')}</div>`);

// Recorta la imagen elegida a un cuadrado de 160 px (queda liviana para guardarla en la nube)
function prepararFoto(archivo) {
  return new Promise((resolver, rechazar) => {
    if (!archivo || !/^image\//.test(archivo.type)) return rechazar(new Error('Elegí una imagen (foto JPG o PNG).'));
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer la imagen.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => rechazar(new Error('No se pudo abrir la imagen.'));
      img.onload = () => {
        const lado = 160, cv = document.createElement('canvas');
        cv.width = cv.height = lado;
        const m = Math.min(img.naturalWidth, img.naturalHeight);
        const g = cv.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, lado, lado);
        resolver(cv.toDataURL('image/jpeg', 0.85));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

function miPerfil() {
  const yo = buscarUsuario(sesion.id) || sesion;
  let foto = yo.foto || null;
  const fotoAntes = foto;
  const hoja = abrirHoja({
    titulo: 'Mi perfil',
    sub: `@${esc(yo.usuario)} · ${esc(ROLES[yo.rol] || yo.rol)}`,
    cuerpo: `
      <div class="perfil-foto">
        <div id="perfil-vista">${avatarDe({ ...yo, foto }, 'grande')}</div>
        <input id="perfil-archivo" type="file" accept="image/*" hidden>
        <div class="fila-botones">
          <button class="btn btn-sec" type="button" id="perfil-elegir">${ICONOS.camara || ''} ${foto ? 'Cambiar foto' : 'Poner foto'}</button>
          <button class="btn btn-peligro-sec" type="button" id="perfil-quitar" ${foto ? '' : 'hidden'}>Quitar</button>
        </div>
        <small class="sub">Se recorta en cuadrado. La ven los demás usuarios.</small>
        <div class="error-form" hidden></div>
      </div>
      <div class="perfil-email">
        <h3>${ICONOS.candado || ''} Email para recuperar la contraseña</h3>
        <div id="perfil-email">Consultando…</div>
      </div>`,
    pie: '<button class="btn btn-primario btn-grande btn-ancho" id="perfil-guardar" hidden>Guardar foto</button>',
  });
  const vista = () => {
    $('#perfil-vista', hoja).innerHTML = avatarDe({ ...yo, foto }, 'grande');
    $('#perfil-quitar', hoja).hidden = !foto;
    $('#perfil-elegir', hoja).lastChild.textContent = foto ? ' Cambiar foto' : ' Poner foto';
    $('#perfil-guardar', hoja).hidden = foto === fotoAntes;
  };
  const error = (msg) => { const e = $('.error-form', hoja); e.textContent = msg; e.hidden = !msg; };
  $('#perfil-elegir', hoja).addEventListener('click', () => $('#perfil-archivo', hoja).click());
  $('#perfil-archivo', hoja).addEventListener('change', async (ev) => {
    try { foto = await prepararFoto(ev.target.files[0]); error(''); vista(); } catch (e) { error(e.message); }
    ev.target.value = '';
  });
  $('#perfil-quitar', hoja).addEventListener('click', () => { foto = null; vista(); });
  $('#perfil-guardar', hoja).addEventListener('click', async (ev) => {
    if (!estadoNube.enLinea) return error('Para cambiar la foto hace falta señal.');
    ev.target.disabled = true; ev.target.textContent = 'Guardando…';
    const r = await Nube.cambiarFoto(foto);
    if (r.error) { ev.target.disabled = false; ev.target.textContent = 'Guardar foto'; return error(r.error); }
    yo.foto = foto; sesion.foto = foto;
    recordarSesion(true);
    cerrarHoja(); toast(foto ? 'Foto de perfil actualizada' : 'Foto de perfil quitada');
  });
  seccionEmailPerfil($('#perfil-email', hoja));
}

// Registrar, cambiar o quitar el email de recuperación (se verifica con un código de 6 números)
async function seccionEmailPerfil(cont) {
  if (!cont) return;
  const error = (msg) => `<div class="error-form">${esc(msg)}</div>`;
  const estado = async (msg = '') => {
    cont.innerHTML = '<p class="sub">Consultando…</p>';
    const actual = await Nube.emailDe(sesion.id);
    if (!cont.isConnected) return;
    if (actual === undefined) { cont.innerHTML = '<p class="sub">Hace falta señal para ver o cambiar el email.</p>'; return; }
    if (actual) {
      cont.innerHTML = `<div class="aviso aviso-ok">✓ ${esc(actual)}</div>
        <div class="fila-botones"><button class="btn btn-sec btn-chico" type="button" data-cambiar>Cambiar</button>
        <button class="btn btn-peligro-sec btn-chico" type="button" data-quitar>Quitar</button></div>${msg}`;
      $('[data-cambiar]', cont).addEventListener('click', () => pedir());
      $('[data-quitar]', cont).addEventListener('click', async (ev) => {
        if (!confirm('Sin email, si te olvidás la contraseña solo el Admin te la puede cambiar. ¿Quitarlo?')) return;
        ev.target.disabled = true;
        const r = await Nube.emailQuitar();
        estado(r.error ? error(r.error) : '');
      });
    } else {
      cont.innerHTML = `<p class="sub">No tenés email registrado: si te olvidás la contraseña, solo el Admin te la puede cambiar.</p>${msg}`;
      pedir(msg, true);
    }
  };
  const pedir = (msg = '', agregar = false) => {
    const html = `
      <label class="campo"><span>Tu email</span><input type="email" inputmode="email" maxlength="120" placeholder="tu.email@gmail.com" autocapitalize="off" autocorrect="off" spellcheck="false" data-email></label>
      <button class="btn btn-primario btn-ancho" type="button" data-enviar>Mandarme un código</button>`;
    if (agregar) cont.insertAdjacentHTML('beforeend', html); else cont.innerHTML = html + msg;
    const input = $('[data-email]', cont);
    const enviar = $('[data-enviar]', cont);
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); enviar.click(); } });
    enviar.addEventListener('click', async () => {
      const email = input.value.trim().toLowerCase();
      cont.querySelector('.error-form')?.remove();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { input.classList.add('invalido'); cont.insertAdjacentHTML('beforeend', error('El email no parece válido. Revisalo.')); input.focus(); return; }
      if (!estadoNube.enLinea) { cont.insertAdjacentHTML('beforeend', error('Hace falta señal para registrar el email.')); return; }
      enviar.disabled = true; enviar.textContent = 'Enviando…';
      const r = await Nube.emailPedir(email);
      if (!cont.isConnected) return;
      if (r.error) { enviar.disabled = false; enviar.textContent = 'Mandarme un código'; cont.insertAdjacentHTML('beforeend', error(r.error)); return; }
      confirmarCodigo(r.mensaje || `Te mandamos un código de 6 números a ${email}. Puede tardar un minuto; mirá también en Spam.`);
    });
  };
  const confirmarCodigo = (info) => {
    cont.innerHTML = `
      <div class="aviso aviso-ok">${esc(info)}</div>
      <label class="campo"><span>Código de 6 números</span><input inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="codigo-input" data-codigo></label>
      <div class="fila-botones">
        <button class="btn btn-primario" type="button" data-confirmar>Confirmar</button>
        <button class="btn btn-sec" type="button" data-cancelar>Cancelar</button>
      </div>`;
    const input = $('[data-codigo]', cont);
    const boton = $('[data-confirmar]', cont);
    input.focus();
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); boton.click(); } });
    $('[data-cancelar]', cont).addEventListener('click', () => estado());
    boton.addEventListener('click', async () => {
      const codigo = input.value.replace(/\D/g, '');
      cont.querySelector('.error-form')?.remove();
      if (codigo.length !== 6) { input.classList.add('invalido'); input.focus(); return; }
      boton.disabled = true;
      const r = await Nube.emailConfirmar(codigo);
      if (!cont.isConnected) return;
      boton.disabled = false;
      if (r.error) { cont.insertAdjacentHTML('beforeend', error(r.error)); input.select(); return; }
      toast('Email registrado: ya podés recuperar tu contraseña si te la olvidás');
      estado();
    });
  };
  estado();
}

/* =========================================================
   Más: usuario, sincronización, instalar, salir
   ========================================================= */
let avisoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); avisoInstalar = e; if (ui.vista === 'mas') pintar(); });
const instalada = () => NATIVO || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function pintarMas(cont) {
  $('#cab-titulo').textContent = 'Más';
  const e = estadoNube;
  const rech = Nube.rechazados();
  cont.innerHTML = `
    <section class="tarjeta perfil" data-accion="mi-perfil" role="button">
      ${avatarDe(buscarUsuario(sesion.id) || sesion)}
      <div class="perfil-txt"><b>${esc(sesion.nombre)}</b><small>@${esc(sesion.usuario)} · ${esc({ admin: 'Admin', vendedor: 'Vendedor', visitante: 'Visitante (solo lectura)' }[sesion.rol] || sesion.rol)}</small>
        <small class="perfil-link">${ICONOS.camara} Foto y email para recuperar la contraseña</small></div>
      ${ICONOS.chev}
    </section>
    <section class="tarjeta">
      <h3>Conexión</h3>
      <p>${e.enLinea ? 'Conectado a la nube.' : 'Sin señal: todo lo que cargues queda guardado en el celular y se sube solo cuando vuelva la conexión.'}
        ${e.pendientes ? `<br><b>${e.pendientes} cambio(s) esperando para subir.</b>` : ''}</p>
      <button class="btn btn-sec btn-ancho" data-accion="sincronizar">${ICONOS.sync} Sincronizar ahora</button>
      ${rech.length ? `
        <div class="aviso aviso-malo" style="margin-top:12px">La nube no aceptó ${rech.length} cambio(s). Suele pasar cuando un vendedor carga algo que no corresponde a su cartera o fuera de fecha.
          ${rech.slice(0, 5).map((x) => `<br>· ${describirRechazo(x)}`).join('')}</div>
        <button class="btn btn-peligro btn-ancho" data-accion="descartar-rechazados">Descartar esos cambios</button>` : ''}
    </section>
    ${veTodo() ? `<section class="tarjeta"><h3>Créditos</h3><p>Cuánto se prestó y a quién.</p>
      <button class="btn btn-sec btn-ancho" data-accion="ver-creditos">${ICONOS.pesos} Ver créditos</button></section>` : ''}
    ${esAdmin() ? `<section class="tarjeta"><h3>Avisos y saludos</h3><p>Mandales un cartel con imagen a tus vendedores.</p>
      <button class="btn btn-primario btn-ancho" data-accion="carteles">📣 Enviar aviso o saludo</button></section>` : ''}
    ${esAdmin() ? `<section class="tarjeta"><h3>Gastos</h3><p>Tus gastos y los de cada vendedor.</p>
      <button class="btn btn-sec btn-ancho" data-accion="ver-gastos">${ICONOS.bolsa} Ver gastos</button></section>` : ''}
    ${!instalada() ? `
      <section class="tarjeta">
        <h3>Instalar en el celular</h3>
        ${avisoInstalar
          ? `<p>Queda con su ícono, como cualquier aplicación.</p><button class="btn btn-primario btn-ancho" data-accion="instalar">Instalar Multimundos</button>`
          : '<p>En Chrome: tocá el menú <b>⋮</b> y elegí <b>Instalar aplicación</b> (o <b>Agregar a la pantalla principal</b>). En iPhone: botón <b>Compartir</b> → <b>Agregar a inicio</b>.</p>'}
      </section>` : ''}
    ${esAdmin() ? `<section class="tarjeta">
      <h3>Cierre de la semana de cobro</h3>
      <p>Al llegar ese día y hora la semana se cierra: los vendedores ya no pueden borrar cobros de ella.</p>
      <div class="fila-botones" style="flex-wrap:wrap">
        <select id="cierre-dia">${[1, 2, 3, 4, 5, 6, 0].map((n) => `<option value="${n}" ${MM.configurarCierre(datos.config && datos.config.cierre).dia === n ? 'selected' : ''}>${mayus(MM.DIAS[n])}</option>`).join('')}</select>
        <input type="time" id="cierre-hora" value="${MM.configurarCierre(datos.config && datos.config.cierre).hora}">
      </div>
      <button class="btn btn-primario btn-ancho" data-accion="guardar-cierre" style="margin-top:8px">Guardar cierre</button>
      <p class="sub" style="margin-top:6px">Ahora cierra el ${MM.textoCierre()}.</p>
    </section>` : ''}
    <section class="tarjeta">
      <h3>Apariencia</h3>
      <div class="fila-botones">${[['auto', 'Automática'], ['claro', 'Clara'], ['oscuro', 'Oscura']].map(([k, t]) => `<button class="btn ${Tema.leer() === k ? 'btn-primario' : 'btn-sec'} btn-chico" data-accion="tema" data-valor="${k}">${t}</button>`).join('')}</div>
    </section>
    <section class="tarjeta">
      <h3>Ayuda</h3>
      <div class="fila-botones"><button class="btn btn-sec btn-chico" data-accion="ver-tutorial">Ver tutorial</button><button class="btn btn-sec btn-chico" data-accion="ver-novedades">Novedades</button></div>
    </section>
    <section class="tarjeta">
      <h3>Seguridad</h3>
      <p>Si cerrás la app, durante ${SESION_MIN} minutos se vuelve a abrir sin contraseña. Si prestás el celular o lo dejás en algún lado, tocá <b>Salir</b>.</p>
      ${(() => {
        const h = huellaDe(sesion.usuario);
        if (h) return `<div class="aviso aviso-ok">${ICONOS.huella} Entrada con huella <b>activada</b> en este celular (hasta el ${new Date(huellaVence(h)).toLocaleDateString('es-AR')}).</div>
          <button class="btn btn-sec btn-ancho" data-accion="huella-quitar">Dejar de usar la huella</button>`;
        return huellaPosible ? `<button class="btn btn-sec btn-ancho" data-accion="huella-activar">${ICONOS.huella} Entrar con huella</button>` : '';
      })()}
      <button class="btn btn-peligro-sec btn-ancho" data-accion="salir">${ICONOS.salir} Salir</button>
    </section>
    ${NATIVO ? `
      <section class="tarjeta">
        <h3>Actualizaciones</h3>
        <p>La app se actualiza sola cuando hay una versión nueva (con señal).${act.lista ? ` <b>La versión ${esc(act.lista)} ya está lista.</b>` : ''}</p>
        ${act.lista ? '<button class="btn btn-primario btn-ancho" data-accion="aplicar-act">Actualizar ahora</button>'
          : `<button class="btn btn-sec btn-ancho" data-accion="buscar-act" ${act.buscando ? 'disabled' : ''}>${ICONOS.sync} ${act.buscando ? 'Buscando…' : 'Buscar actualización'}</button>`}
        ${act.apkNuevo ? '<div class="aviso aviso-naranja" style="margin-top:12px">Hay un instalador nuevo de la app. Bajalo e instalalo encima (no se pierde nada).</div><button class="btn btn-sec btn-ancho" data-accion="bajar-apk">Bajar la app nueva</button>' : ''}
      </section>` : ''}
    <p class="acceso-pie">Multimundos móvil · versión ${esc(VERSION_MOVIL)}</p>`;
}

/* =========================================================
   Hojas (ventanas que suben desde abajo)
   ========================================================= */
function describirRechazo(x) {
  const f = x.fila || {};
  let que;
  if (x.tabla === 'clientes') que = `Cliente NT ${esc(f.nt)} ${esc(f.nombre)}`;
  else if (x.tabla === 'ventas') que = `Venta ${esc(f.articulo)} del ${fecha(f.fecha)}`;
  else if (x.tabla === 'avisos') que = 'Registro de WhatsApp';
  else que = `Cobro de ${pesos(f.monto)} del ${fecha(f.fecha)}`;
  const err = String(x.error || '');
  const motivo = /row-level security/i.test(err) ? 'la nube no lo permitió' : /foreign key/i.test(err) ? 'falta el cliente o la venta en la nube' : esc(err);
  return `${que}: ${motivo}`;
}

const hojaAbierta = () => !!$('#hoja-root .hoja');
function abrirHoja({ titulo, sub = '', cuerpo, pie = '' }) {
  cerrarHoja(true);
  $('#hoja-root').innerHTML = `
    <div class="hoja-fondo" data-accion="cerrar-hoja"></div>
    <section class="hoja" role="dialog" aria-modal="true">
      <div class="hoja-cab">
        <div><h2>${titulo}</h2>${sub ? `<small>${sub}</small>` : ''}</div>
        <button class="icono-btn" data-accion="cerrar-hoja" aria-label="Cerrar">${ICONOS.cerrar}</button>
      </div>
      <div class="hoja-cuerpo">${cuerpo}</div>
      ${pie ? `<div class="hoja-pie">${pie}</div>` : ''}
    </section>`;
  document.body.classList.add('con-hoja');
  historialEmpujar('hoja');
  return $('#hoja-root .hoja');
}
function cerrarHoja(sinHistorial = false) {
  if (!hojaAbierta()) return;
  $('#hoja-root').innerHTML = '';
  document.body.classList.remove('con-hoja');
  if (!sinHistorial && history.state?.mm === 'hoja') { ignorarPop = true; history.back(); }
  pintar();
}
function mostrarError(form, msg, campo) {
  const el = $('.error-form', form);
  if (el) { el.textContent = msg; el.hidden = false; }
  const input = campo && form.elements[campo];
  if (input) { input.focus(); input.classList.add('con-error'); input.addEventListener('input', () => input.classList.remove('con-error'), { once: true }); }
}

/* ---------- Botón "atrás" del celular: cierra la hoja o la ficha en vez de salir de la app ---------- */
let ignorarPop = false;
function historialEmpujar(que) { history.pushState({ mm: que }, ''); }
window.addEventListener('popstate', () => {
  if (ignorarPop) { ignorarPop = false; return; }
  if (Carteles.abierto()) { Carteles.cerrar(true); return; }
  if (hojaAbierta()) { cerrarHoja(true); return; }
  if (ui.ficha) { ui.ficha = null; pintar(); return; }
  if (ui.cobrosDe !== undefined) { ui.cobrosDe = undefined; pintar(); }
});

/* =========================================================
   Cobrar
   ========================================================= */
function formCobro(ventaId) {
  if (!puedeCargar()) return;
  const v = buscarVenta(ventaId);
  const c = v && buscarCliente(v.clienteId);
  if (!puedeVerCliente(c)) return;
  const e = MM.estadoVenta(v);
  if (e.saldo <= 0) return toast('Esta venta ya está pagada', 'error');
  const restantes = Math.max(1, Math.ceil(e.saldo / v.monto - 1e-9));
  const tieneWA = !!WA.numeroDe(c);
  const hoja = abrirHoja({
    titulo: 'Registrar cobro',
    sub: `${esc(c.nombre)} · NT ${esc(c.nt)} · ${esc(v.articulo)}`,
    cuerpo: `
      <div class="venta-numeros">
        <div><span>Cuota</span><b>${pesos(v.monto)}</b></div>
        <div><span>Pagas</span><b>${e.cuotasPagadas}/${v.cuotas}</b></div>
        <div><span>Saldo</span><b>${pesos(e.saldo)}</b></div>
      </div>
      ${e.deuda > 0 ? `
        <div class="aviso aviso-malo con-boton"><span>Debe ${e.cuotasAtrasadas} cuota(s): <b>${pesos(e.deuda)}</b></span>
          <button type="button" class="btn btn-chico btn-peligro" id="al-dia">Cobrar lo atrasado</button></div>` : ''}
      <form id="f-cobro" class="form" autocomplete="off" novalidate>
        <div class="campo"><span>Cuotas que paga</span>
          <div class="stepper"><button type="button" data-paso="-1" aria-label="Una menos">−</button><input name="cant" inputmode="numeric" value="1"><button type="button" data-paso="1" aria-label="Una más">+</button></div>
        </div>
        <label class="campo"><span>Monto que cobrás</span><div class="prefijo"><i>$</i><input name="monto" inputmode="decimal" value="${Math.min(v.monto, e.saldo)}"></div></label>
        <div class="resumen-box" id="resumen-cobro"></div>
        <label class="check"><input type="checkbox" name="comprobante" ${localStorage.getItem('mmpc-wa-comprobante') === '0' ? '' : 'checked'}> Armar el recibo del cobro (para mandarlo por WhatsApp)</label>
        <div class="error-form" hidden></div>
      </form>`,
    pie: `<button class="btn btn-cobrar btn-grande btn-ancho" type="submit" form="f-cobro">${ICONOS.pesos} Registrar cobro</button>`,
  });
  const form = $('#f-cobro', hoja);
  const f = form.elements;
  const resumen = () => {
    const m = numero(f.monto.value);
    const box = $('#resumen-cobro', hoja);
    if (!(m > 0)) { box.innerHTML = 'Ingresá el monto que paga el cliente.'; return; }
    const nuevo = Math.max(0, Math.round((e.saldo - m) * 100) / 100);
    box.innerHTML = `Saldo después: <b>${pesos(nuevo)}</b>${nuevo === 0 ? ' · <b class="verde">¡Venta cancelada!</b>' : ''}
      ${m > e.saldo ? `<br><span class="rojo">Supera el saldo (${pesos(e.saldo)}).</span>` : ''}<br><small>Queda registrado con la fecha y hora de ahora.</small>`;
  };
  const ponerCant = (n) => {
    n = Math.max(1, Math.min(restantes, n || 1));
    f.cant.value = n;
    f.monto.value = String(Math.min(Math.round(n * v.monto * 100) / 100, e.saldo));
    resumen();
  };
  $$('[data-paso]', form).forEach((b) => b.addEventListener('click', () => ponerCant((parseInt(f.cant.value, 10) || 1) + Number(b.dataset.paso))));
  f.cant.addEventListener('input', () => { const n = parseInt(f.cant.value, 10); if (n > 0) ponerCant(n); });
  f.monto.addEventListener('input', resumen);
  $('#al-dia', hoja)?.addEventListener('click', () => { ponerCant(e.cuotasAtrasadas); f.monto.value = String(Math.min(e.deuda, e.saldo)); resumen(); });
  resumen();
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const m = Math.round(numero(f.monto.value) * 100) / 100;
    if (!(m > 0)) return mostrarError(form, 'Ingresá un monto mayor a cero.', 'monto');
    if (m > e.saldo + 0.001) return mostrarError(form, `El monto no puede superar el saldo de ${pesos(e.saldo)}.`, 'monto');
    const hoy = MM.hoy();
    if (hoy < v.fecha) return mostrarError(form, 'La fecha del celular es anterior a la venta: revisá la fecha y hora del teléfono.');
    const pago = { id: uid(), fecha: hoy, monto: m, creado: new Date().toISOString(), cobradoPor: sesion.id };
    v.pagos.push(pago);
    const comprobante = f.comprobante?.checked;
    if (f.comprobante) localStorage.setItem('mmpc-wa-comprobante', comprobante ? '1' : '0');
    cerrarHoja();
    guardar();
    const n = MM.estadoVenta(v);
    const sem = MM.semana(hoy);
    const miSemana = sumar(listaCobros({ por: sesion.id, desde: sem.inicio, hasta: sem.fin }));
    toast(`Cobro de ${pesos(m)} registrado${n.estado === 'cancelada' ? ` · ¡${v.articulo} quedó pagado!` : ''} · mi semana: ${pesos(miSemana)}`);
    if (comprobante) setTimeout(() => abrirRecibo({ ventaId: v.id, pagoId: pago.id }), 250);
  });
}

/* =========================================================
   WhatsApp: arma el mensaje y abre la aplicación de WhatsApp
   ========================================================= */
function formWhatsApp({ clienteId, ventaId, tipo, pago } = {}) {
  if (!puedeCargar()) return;
  const c = buscarCliente(clienteId) || buscarCliente(buscarVenta(ventaId)?.clienteId);
  if (!puedeVerCliente(c)) return;
  const numeroWA = WA.numeroDe(c);
  if (!numeroWA) return toast(c.wa === 'no' ? 'Este cliente está marcado como sin WhatsApp (se cambia en Editar)' : 'El teléfono de este cliente no sirve para WhatsApp', 'error');
  if (tipo === 'cumple') return abrirSaludo(c.id);
  const ventas = ventasDe(c.id);
  let venta = ventaId ? buscarVenta(ventaId) : null;
  if (!venta && tipo !== 'bienvenida') venta = ventas.find((v) => MM.estadoVenta(v).estado !== 'cancelada') || ventas[0] || null;
  if (!tipo) {
    const e = venta ? MM.estadoVenta(venta) : null;
    tipo = !venta ? 'bienvenida' : e.deuda > 0 ? 'atraso' : 'hoy';
  }
  const cfg = configWA();
  const yaBienvenida = !!avisoPrevio({ clienteId: c.id, tipo: 'bienvenida' });
  const tipos = Object.entries(WA.TIPOS).filter(([k]) => (k === 'cumple' ? !!c.nacimiento : (k === 'bienvenida' || venta) && (k !== 'cobro' || pago || (venta && venta.pagos.length))));
  const hoja = abrirHoja({
    titulo: 'Mensaje de WhatsApp',
    sub: `${esc(c.nombre)} · ${esc(WA.telefonoLegible(numeroWA))}`,
    cuerpo: `
      <form id="f-wa" class="form" autocomplete="off" novalidate>
        <label class="campo"><span>Tipo de mensaje</span>
          <select name="tipo">${tipos.map(([k, t]) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${esc(t.titulo)}</option>`).join('')}</select></label>
        ${ventas.length > 1 ? `<label class="campo"><span>Venta</span>
          <select name="venta">${ventas.map((v) => `<option value="${esc(v.id)}" ${venta && v.id === venta.id ? 'selected' : ''}>${esc(v.articulo)} · ${fecha(v.fecha)}</option>`).join('')}</select></label>` : ''}
        <label class="check" id="con-bienvenida" hidden><input type="checkbox" name="bienvenida" ${yaBienvenida ? '' : 'checked'}> Incluir la bienvenida al principio</label>
        <div id="wa-previo"></div>
        <label class="campo"><span>Mensaje (lo podés cambiar)</span><textarea name="texto" rows="8" maxlength="3000"></textarea></label>
        <div class="error-form" hidden></div>
      </form>`,
    pie: `<button class="btn btn-wa btn-grande btn-ancho" type="submit" form="f-wa">${ICONOS.whatsapp} Abrir WhatsApp</button>`,
  });
  const form = $('#f-wa', hoja);
  const f = form.elements;
  const ventaElegida = () => (f.venta ? buscarVenta(f.venta.value) : venta);
  const armar = () => {
    const t = f.tipo.value;
    const v = ventaElegida();
    const ultimoPago = pago || v?.pagos.slice().sort((a, b) => (a.creado || '').localeCompare(b.creado || '')).at(-1);
    const vars = WA.variables(c, t === 'bienvenida' || t === 'cumple' ? null : v, { empresa: cfg.empresa, tipo: t, pago: t === 'cobro' ? ultimoPago : null });
    let texto = WA.completar(cfg.plantillas[t], vars);
    $('#con-bienvenida', form).hidden = t !== 'venta';
    if (t === 'venta' && f.bienvenida.checked) texto = WA.completar(cfg.plantillas.bienvenida, vars) + '\n\n' + texto;
    f.texto.value = texto;
    const e = v ? MM.estadoVenta(v) : null;
    const previo = avisoPrevio({ clienteId: c.id, ventaId: t === 'bienvenida' || t === 'cumple' ? null : v?.id, tipo: t, vence: e?.proximoVenc });
    $('#wa-previo', form).innerHTML = previo
      ? `<div class="aviso aviso-naranja">Este mensaje ya se mandó el ${fechaCorta(diaLocal(previo.creado))} a las ${hora(previo.creado)} (${esc(nombreUsuario(previo.enviadoPor))}).</div>` : '';
  };
  f.tipo.addEventListener('change', () => (f.tipo.value === 'cumple' ? abrirSaludo(c.id) : armar()));
  f.venta?.addEventListener('change', armar);
  f.bienvenida.addEventListener('change', armar);
  armar();
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const t = f.tipo.value;
    const v = t === 'bienvenida' || t === 'cumple' ? null : ventaElegida();
    const texto = f.texto.value.trim();
    if (!texto) return mostrarError(form, 'El mensaje está vacío.', 'texto');
    const ahora = new Date().toISOString();
    const registrar = (tp) => datos.avisos.push({
      id: uid(), clienteId: c.id, ventaId: v ? v.id : null, tipo: tp,
      vence: tp === 'hoy' && v ? MM.estadoVenta(v).proximoVenc : null,
      texto: tp === t ? texto : '', creado: ahora, enviadoPor: sesion.id,
    });
    registrar(t);
    if (t === 'venta' && f.bienvenida.checked && !yaBienvenida) registrar('bienvenida');
    guardar();
    cerrarHoja();
    // En el celular, este enlace abre directamente la aplicación de WhatsApp
    if (NATIVO) abrirAfuera(WA.enlace(numeroWA, texto, 'escritorio'), WA.enlace(numeroWA, texto, 'web'));
    else window.open(WA.enlace(numeroWA, texto, 'web'), '_blank', 'noopener');
  });
}

/* =========================================================
   Alta de cliente
   ========================================================= */
const deCartera = (vendedorId) => datos.clientes.filter((c) => (c.vendedorId || null) === (vendedorId || null));
// los NT de clientes con todas las ventas canceladas cuentan como libres
const ntOcupados = (vendedorId) => deCartera(vendedorId).filter((c) => !ntLiberado(c));
function ntLibre(vendedorId) {
  const usados = new Set(ntOcupados(vendedorId).map((c) => parseInt(c.nt, 10)).filter((n) => !isNaN(n)));
  let n = 1;
  while (usados.has(n)) n++;
  return n;
}
function formCliente(clienteId) {
  if (!puedeCargar()) return;
  const c = clienteId ? buscarCliente(clienteId) : null;
  if (clienteId && !puedeEditarCliente(c)) return;
  const cartera0 = c ? (c.vendedorId || null) : esAdmin() ? (ui.carteraDe || null) : sesion.id;
  const hoja = abrirHoja({
    titulo: c ? 'Editar cliente' : 'Agregar cliente',
    sub: c ? `NT ${esc(c.nt)} · ${esc(c.nombre)}` : esAdmin() ? 'Elegí en qué cartera queda' : 'Queda en tu cartera',
    cuerpo: `
      <form id="f-cliente" class="form" autocomplete="off" novalidate>
        <label class="campo"><span>Nombre y apellido *</span><input name="nombre" maxlength="80" autocapitalize="words" value="${esc(c?.nombre)}"></label>
        <label class="campo"><span>Dirección</span><input name="direccion" maxlength="120" autocapitalize="words" value="${esc(c?.direccion)}"></label>
        <label class="campo"><span>Fecha de nacimiento</span><input name="nacimiento" type="date" min="1900-01-01" max="${MM.hoy()}" value="${esc(c?.nacimiento)}"></label>
        <label class="campo"><span>Teléfono celular</span><input name="telefono" type="tel" inputmode="tel" maxlength="30" placeholder="Ej: 249 401-0249" value="${esc(c?.telefono)}"><small id="ayuda-tel" class="sub"></small></label>
        <div class="campo wa-estado"><span>¿Ese número tiene WhatsApp?</span>
          <select name="wa">
            <option value="" ${!c?.wa ? 'selected' : ''}>Sin confirmar</option>
            <option value="ok" ${c?.wa === 'ok' ? 'selected' : ''}>✓ Confirmado: tiene WhatsApp</option>
            <option value="no" ${c?.wa === 'no' ? 'selected' : ''}>✗ No tiene WhatsApp</option>
          </select>
          <button type="button" class="btn btn-sec btn-ancho" id="wa-probar">${ICONOS.whatsapp} Probar WhatsApp</button>
          <small class="sub">Tocá "Probar" para abrir el chat. Si abre bien, marcá "Confirmado"; si WhatsApp dice que el número no existe, marcá "No tiene".</small>
        </div>
        ${esAdmin() ? `<label class="campo"><span>Vendedor (cartera)</span><select name="vendedor"><option value="">Sin vendedor</option>
          ${vendedores().map((u) => `<option value="${esc(u.id)}" ${cartera0 === u.id ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select></label>` : ''}
        <label class="campo"><span>NT · número de tarjeta *</span><input name="nt" inputmode="numeric" maxlength="8" value="${c ? esc(c.nt) : ntLibre(cartera0)}"><small class="sub" id="nt-ayuda">${c ? 'Si cambiás de vendedor y el número está ocupado en esa cartera, te sugerimos uno libre.' : 'Sugerido: el primer número libre de la cartera'}</small></label>
        ${c ? '' : '<label class="check"><input type="checkbox" name="seguir" checked> Cargar una venta para este cliente</label>'}
        <div class="error-form" hidden></div>
        ${c && puedeEliminarCliente(c) ? `<button class="btn btn-peligro-sec btn-ancho" type="button" data-accion="eliminar-cliente" data-cliente="${esc(c.id)}">${ICONOS.borrar} Eliminar cliente</button>` : ''}
      </form>`,
    pie: `<button class="btn btn-primario btn-grande btn-ancho" type="submit" form="f-cliente">${c ? 'Guardar cambios' : 'Guardar cliente'}</button>`,
  });
  const form = $('#f-cliente', hoja);
  const f = form.elements;
  const ayudaTel = () => {
    const t = f.telefono.value.trim();
    const n = WA.telefonoWhatsApp(t);
    $('#ayuda-tel', form).innerHTML = !t ? 'Con código de área, para poder mandarle WhatsApp.'
      : n ? `<span class="verde">✓ Número bien escrito: ${esc(WA.telefonoLegible(n))} (no se puede comprobar si tiene WhatsApp)</span>` : '<span class="rojo">Falta el código de área (por ejemplo 249).</span>';
  };
  f.telefono.addEventListener('input', ayudaTel);
  ayudaTel();
  // Si se cambia el número, la confirmación anterior ya no vale
  const telOriginal = f.telefono.value.trim();
  f.telefono.addEventListener('input', () => { if (f.telefono.value.trim() !== telOriginal) f.wa.value = ''; });
  $('#wa-probar', form).addEventListener('click', () => {
    const n = WA.telefonoWhatsApp(f.telefono.value);
    if (!n) return toast('Primero escribí un número válido, con código de área', 'error');
    if (NATIVO) abrirAfuera(WA.enlace(n, '', 'escritorio'), WA.enlace(n, '', 'web'));
    else window.open(WA.enlace(n, '', 'web'), '_blank', 'noopener');
    toast('Se abrió el chat: si WhatsApp lo muestra bien marcá "Confirmado"; si dice que no existe, "No tiene"');
  });
  f.vendedor?.addEventListener('change', () => {
    const dest = f.vendedor.value || null;
    if (!c) { f.nt.value = ntLibre(dest); return; }
    // Al pasar el cliente a otra cartera: si su NT ya está ocupado allá, se sugiere el primero libre
    const ocupado = ntOcupados(dest).some((x) => String(x.nt) === String(f.nt.value.trim()) && x.id !== c.id);
    if (ocupado) { const libre = ntLibre(dest); $('#nt-ayuda', form).innerHTML = `<span class="naranja">El NT ${esc(f.nt.value)} ya está usado en esa cartera: te pusimos el ${libre}.</span>`; f.nt.value = libre; }
  });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nombre = f.nombre.value.trim().replace(/\s+/g, ' ');
    const nt = f.nt.value.trim();
    if (!nombre) return mostrarError(form, 'Ingresá el nombre y apellido.', 'nombre');
    if (!/^\d+$/.test(nt) || parseInt(nt, 10) < 1) return mostrarError(form, 'El NT tiene que ser un número entero (por ejemplo 125).', 'nt');
    const ntLimpio = String(parseInt(nt, 10));
    const cartera = esAdmin() ? (f.vendedor.value || null) : sesion.id;
    const repetido = ntOcupados(cartera).find((x) => String(x.nt) === ntLimpio && x.id !== c?.id);
    if (repetido) return mostrarError(form, `El NT ${ntLimpio} ya es de ${repetido.nombre}. Usá otro (el ${ntLibre(cartera)} está libre).`, 'nt');
    if (c) {
      const cambioCartera = (c.vendedorId || null) !== cartera;
      Object.assign(c, { nombre: MM.presentable(nombre), nt: ntLimpio, direccion: MM.presentable(f.direccion.value), telefono: f.telefono.value.trim(), wa: f.telefono.value.trim() ? f.wa.value : '', nacimiento: f.nacimiento.value, vendedorId: cartera });
      cerrarHoja();
      guardar();
      toast(cambioCartera ? `Cliente pasado a la cartera de ${cartera ? nombreUsuario(cartera) : 'nadie (sin vendedor)'}` : 'Cliente actualizado');
      return;
    }
    const id = uid();
    datos.clientes.push({
      id, nombre: MM.presentable(nombre), nt: ntLimpio, direccion: MM.presentable(f.direccion.value), telefono: f.telefono.value.trim(), wa: f.telefono.value.trim() ? f.wa.value : '', nacimiento: f.nacimiento.value,
      vendedorId: cartera, creado: new Date().toISOString(), cargadoPor: sesion.id,
    });
    const seguir = f.seguir.checked;
    cerrarHoja(true);
    guardar();
    toast(`Cliente ${nombre} agregado (NT ${ntLimpio})`);
    ui.ficha = id;
    if (history.state?.mm === 'hoja') history.replaceState({ mm: 'ficha' }, ''); else historialEmpujar('ficha');
    pintar();
    window.scrollTo(0, 0);
    if (seguir) setTimeout(() => formVenta(id), 150);
    else if (configWA().ofrecerAlCargar && WA.telefonoWhatsApp(f.telefono.value) && f.wa.value !== 'no') setTimeout(() => formWhatsApp({ clienteId: id, tipo: 'bienvenida' }), 150);
  });
}

/* =========================================================
   Alta de venta
   ========================================================= */
const DIAS_ATRAS_VENDEDOR = 7;
// El Admin edita cualquier venta. El vendedor, las de su cartera: artículo y plan siempre;
// cuotas y monto solo si todavía no tiene cobros; la fecha y el adelanto no los puede cambiar.
// Eliminar: el Admin todo; el vendedor las ventas de su cartera y los clientes que cargó él (los cobros se borran junto con la venta)
// Aviso al cambiar cuotas o monto de una venta que ya tiene cobros
const textoCambio = (cambio, cuotas) => `Ya pagó <b>${cambio.pagas}</b> cuota${cambio.pagas === 1 ? '' : 's'}${cambio.aCuenta > 0 ? ` y ${pesos(cambio.aCuenta)} a cuenta` : ''} (se respeta) · le faltan <b>${Math.max(0, cuotas - cambio.pagas)}</b> · quedaría debiendo <b>${pesos(cambio.saldo)}</b>`;
const puedeEliminarCliente = (c) => puedeEditarCliente(c);
const puedeEliminarVenta = (v) => !!sesion && !!v && (esAdmin() || (sesion.rol === 'vendedor' && buscarCliente(v.clienteId)?.vendedorId === sesion.id));
const puedeEditarVenta = (v) => !!sesion && !!v && (esAdmin() || (sesion.rol === 'vendedor' && buscarCliente(v.clienteId)?.vendedorId === sesion.id));
function formVenta(clienteId, ventaId) {
  if (!puedeCargar()) return;
  const v = ventaId ? buscarVenta(ventaId) : null;
  if (ventaId && (!v || !puedeEditarVenta(v))) return;
  const limitado = !!v && !esAdmin();
  const c = buscarCliente(v ? v.clienteId : clienteId);
  if (!puedeVerCliente(c)) return;
  const plan0 = v?.plan || 'S';
  const hoy = MM.hoy();
  const min = esAdmin() || v ? MM.sumarMeses(hoy, -36) : MM.sumarDias(hoy, -DIAS_ATRAS_VENDEDOR);
  const hoja = abrirHoja({
    titulo: v ? 'Editar venta' : 'Agregar venta',
    sub: `${esc(c.nombre)} · ${!v && ntLiberado(c) ? 'se le asignará un NT nuevo' : 'NT ' + esc(c.nt)}`,
    cuerpo: `
      <form id="f-venta" class="form" autocomplete="off" novalidate>
        ${v ? `<label class="campo"><span>Cliente de esta venta</span>
          <select name="cliente">${deCartera(c.vendedorId).slice().sort((a, b) => ntNum(a.nt) - ntNum(b.nt)).map((x) => `<option value="${esc(x.id)}" ${x.id === c.id ? 'selected' : ''}>NT ${esc(x.nt)} · ${esc(x.nombre)}</option>`).join('')}</select>
          <small class="sub">Si la cargaron a otro cliente por error, elegí el correcto.</small></label>` : ''}
        <div class="campo"><span>Tipo de venta *</span>
          <div class="planes" style="grid-template-columns:1fr 1fr">${[['producto', 'Producto'], ['credito', 'Crédito']].map(([k, t]) => `
            <label class="plan-opcion"><input type="radio" name="tipo" value="${k}" ${(Number(v?.prestado) > 0 ? 'credito' : 'producto') === k ? 'checked' : ''}><span><b>${t}</b></span></label>`).join('')}
          </div></div>
        <label class="campo" id="campo-prestado" ${Number(v?.prestado) > 0 ? '' : 'hidden'}><span>Monto a prestar *</span><div class="prefijo"><i>$</i><input name="prestado" inputmode="decimal" maxlength="12" value="${esc(v?.prestado || '')}"></div></label>
        <label class="campo"><span>Artículo o producto *</span><input name="articulo" maxlength="80" placeholder="Ej: Ventilador de pie" value="${esc(v?.articulo)}"></label>
        <label class="campo"><span>Fecha de venta *</span><input name="fecha" type="date" value="${esc(v?.fecha || hoy)}" max="${hoy}" min="${min}">
          ${esAdmin() || v ? '' : `<small class="sub">Hasta ${DIAS_ATRAS_VENDEDOR} días atrás. Para fechas anteriores, pedíselo al Admin.</small>`}</label>
        <div class="campo"><span>Plan *</span>
          <div class="planes">${['S', 'Q', 'M'].map((p) => `
            <label class="plan-opcion"><input type="radio" name="plan" value="${p}" ${p === plan0 ? 'checked' : ''}>
              <span>${planChip(p)}<b>${MM.PLANES[p].nombre}</b><small>${p === 'S' ? 'Cada 7 días' : p === 'Q' ? 'Cada 15 días' : 'Cada mes'}</small></span></label>`).join('')}
          </div></div>
        <div class="fila2">
          <label class="campo"><span>Cuotas *</span><input name="cuotas" inputmode="numeric" maxlength="3" value="${esc(v?.cuotas ?? '')}"></label>
          <label class="campo"><span>Monto de cuota *</span><div class="prefijo"><i>$</i><input name="monto" inputmode="decimal" maxlength="12" value="${esc(v?.monto ?? '')}"></div></label>
        </div>
        <label class="campo"><span>Adelanto (opcional)</span><div class="prefijo"><i>$</i><input name="adelanto" inputmode="decimal" maxlength="12" placeholder="0" value="${esc(v?.adelanto || '')}"></div>
          <small class="sub">Lo que deja al comprar. Se suma a lo cobrado ese día y no descuenta cuotas.</small></label>
        <div class="resumen-box" id="resumen-venta"></div>
        <div class="error-form" hidden></div>
      </form>`,
    pie: `<button class="btn btn-primario btn-grande btn-ancho" type="submit" form="f-venta">${v ? 'Guardar cambios' : 'Guardar venta'}</button>`,
  });
  const form = $('#f-venta', hoja);
  const f = form.elements;
  const leer = () => ({
    articulo: MM.presentable(f.articulo.value), fecha: f.fecha.value,
    plan: $('input[name=plan]:checked', form)?.value || 'S',
    cuotas: parseInt(f.cuotas.value, 10), monto: numero(f.monto.value),
    adelanto: f.adelanto.value.trim() ? numero(f.adelanto.value) : 0,
    credito: form.querySelector('input[name=tipo]:checked')?.value === 'credito',
    prestado: f.prestado.value.trim() ? numero(f.prestado.value) : 0,
  });
  const actualizar = () => {
    const x = leer();
    const box = $('#resumen-venta', hoja);
    const total = x.cuotas > 0 && x.monto > 0 ? Math.round(x.cuotas * x.monto * 100) / 100 : NaN;
    if (isNaN(total) || !x.fecha) { box.innerHTML = 'Completá cuotas y monto para ver el plan de pagos.'; return; }
    const prueba = { fecha: x.fecha, plan: x.plan, cuotas: x.cuotas, monto: x.monto };
    const cambio = v ? MM.cambiarCuotas(v, x.cuotas, x.monto) : null;
    box.innerHTML = `${cambio && cambio.pagas > 0 ? 'Plan de' : `Total: <b>${pesos(total)}</b> en`} ${x.cuotas} cuota${x.cuotas === 1 ? '' : 's'} de <b>${pesos(x.monto)}</b>
${cambio && (cambio.pagas > 0 || cambio.aCuenta > 0) ? `<br>${textoCambio(cambio, x.cuotas)}` : ''}
      <br>Primera cuota: <b>${fechaDia(MM.vencimiento(prueba, 1))}</b> · última: <b>${fecha(MM.vencimiento(prueba, x.cuotas))}</b>`;
  };
  ['cuotas', 'monto', 'fecha', 'adelanto'].forEach((n) => f[n].addEventListener('input', actualizar));
  $$('input[name=tipo]', form).forEach((r) => r.addEventListener('change', () => {
    const credito = r.value === 'credito';
    $('#campo-prestado', form).hidden = !credito;
    if (credito && !f.articulo.value.trim()) f.articulo.value = 'Crédito';
    else if (!credito && f.articulo.value.trim() === 'Crédito') f.articulo.value = '';
  }));
  $$('input[name=plan]', form).forEach((r) => r.addEventListener('change', actualizar));
  actualizar();
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const x = leer();
    if (!x.articulo) return mostrarError(form, 'Ingresá el artículo o producto.', 'articulo');
    if (!x.fecha) return mostrarError(form, 'Ingresá la fecha de venta.', 'fecha');
    if (x.fecha > MM.hoy()) return mostrarError(form, 'La fecha de venta no puede ser posterior a hoy.', 'fecha');
    if (x.fecha < min && !limitado) return mostrarError(form, esAdmin() ? 'La fecha tiene más de 3 años: revisá el año.' : `Solo podés cargar ventas de los últimos ${DIAS_ATRAS_VENDEDOR} días.`, 'fecha');
    if (!(x.cuotas >= 1 && x.cuotas <= 520)) return mostrarError(form, 'La cantidad de cuotas tiene que ser entre 1 y 520.', 'cuotas');
    if (!(x.monto > 0)) return mostrarError(form, 'Ingresá el monto de cada cuota.', 'monto');
    const cambio = v ? MM.cambiarCuotas(v, x.cuotas, x.monto) : null;
    if (cambio && x.cuotas < cambio.pagas) return mostrarError(form, `Ya pagó ${cambio.pagas} cuotas: la cantidad no puede ser menor.`, 'cuotas');
    if (isNaN(x.adelanto) || x.adelanto < 0) return mostrarError(form, 'El adelanto tiene que ser un monto (o dejalo vacío).', 'adelanto');
    if (x.credito && !(x.prestado > 0)) return mostrarError(form, 'Ingresá el monto que se presta.', 'prestado');
    const prestado = x.credito ? Math.round(x.prestado * 100) / 100 : 0;
    const adelanto = Math.round(x.adelanto * 100) / 100;
    const total = Math.round(x.cuotas * x.monto * 100) / 100;
    if (v) {
      const destino = f.cliente && f.cliente.value !== v.clienteId ? buscarCliente(f.cliente.value) : null;
      if (destino) { if (!deCartera(c.vendedorId).some((z) => z.id === destino.id)) return mostrarError(form, 'Ese cliente no es de la misma cartera.', 'cliente'); v.clienteId = destino.id; }
      if (v.primerVenc && v.primerVenc === v.fecha) v.primerVenc = x.fecha;
      Object.assign(v, { articulo: x.articulo, fecha: x.fecha, plan: x.plan, cuotas: x.cuotas, monto: x.monto, adelanto, prestado, saldoInicial: cambio.saldoInicial });
      cerrarHoja();
      guardar();
      toast(destino ? `Venta pasada a ${destino.nombre} (NT ${destino.nt})` : 'Venta actualizada');
      return;
    }
    const id = uid();
    let ntNuevo = null;
    if (ntLiberado(c)) { c.nt = String(ntLibre(c.vendedorId)); ntNuevo = c.nt; } // tenía todo cancelado: recibe una tarjeta nueva
    datos.ventas.push({ id, clienteId: c.id, articulo: x.articulo, fecha: x.fecha, plan: x.plan, cuotas: x.cuotas, monto: x.monto, adelanto, prestado,
      saldoInicial: total, pagos: [], creado: new Date().toISOString(), cargadoPor: sesion.id });
    cerrarHoja();
    guardar();
    toast(`Venta cargada: ${x.articulo}${ntNuevo ? ` · NT nuevo: ${ntNuevo}` : ''}${adelanto ? ` · adelanto de ${pesos(adelanto)} sumado a la semana` : ''}`);
    if (configWA().ofrecerAlCargar && WA.numeroDe(c)) setTimeout(() => formWhatsApp({ ventaId: id, tipo: 'venta' }), 250);
  });
}

/* =========================================================
   Avisos cortos
   ========================================================= */
function toast(msg, tipo) {
  const el = document.createElement('div');
  el.className = 'toast' + (tipo ? ' ' + tipo : '');
  el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => { el.classList.add('saliendo'); setTimeout(() => el.remove(), 320); }, tipo === 'error' ? 5000 : 3400);
}

/* =========================================================
   Clics
   ========================================================= */
const ACCIONES = {
  'guardar-cierre': async () => {
    const hora = $('#cierre-hora').value;
    if (!/^\d{1,2}:\d{2}$/.test(hora)) return toast('Elegí una hora válida', 'error');
    const r = await Nube.guardarConfig('cierre', { dia: Number($('#cierre-dia').value), hora });
    if (r.error) return toast(r.error, 'error');
    MM.configurarCierre(datos.config && datos.config.cierre);
    toast('Cierre guardado: ' + MM.textoCierre()); pintar();
  },
  'semana-modo': (d) => { ui.semanaModo = d.modo; pintar(); },
  vista: (d) => { ui.vista = d.vista; ui.ficha = null; ui.cobrosDe = undefined; if (d.vista !== 'cartera') ui.carteraDe = null; pintar(); window.scrollTo(0, 0); },
  'ver-creditos': () => { ui.vista = 'creditos'; pintar(); },
  'ver-gastos': () => { ui.vista = 'gastos'; pintar(); },
  'gastos-semana': (d) => verGastosSemana(d.inicio),
  'borrar-gasto': (d) => borrarGasto(d.id),
  filtro: (d) => { ui.filtro = d.filtro; ui.mostrar = 60; pintar(); },
  'ver-canceladas': () => { ui.verCanceladas = !ui.verCanceladas; try { localStorage.setItem('mm_ver_canceladas', ui.verCanceladas ? '1' : '0'); } catch { /* sin almacenamiento */ } pintar(); toast(ui.verCanceladas ? 'Mostrando también las ventas canceladas' : 'Ventas canceladas ocultas (no se borraron)'); },
  'mostrar-mas': () => { ui.mostrar += 100; pintarListaClientes(); },
  ficha: (d) => { if (d.id) abrirFicha(d.id); },
  atras: () => { if (history.state?.mm === 'ficha') history.back(); else { ui.ficha = null; pintar(); } },
  'cerrar-hoja': () => cerrarHoja(),
  cobrar: (d) => formCobro(d.venta),
  whatsapp: (d) => formWhatsApp({ clienteId: d.cliente, ventaId: d.venta, tipo: d.tipo }),
  'nuevo-cliente': () => formCliente(),
  'nueva-venta': (d) => formVenta(d.cliente),
  'aplicar-act': () => aplicarActualizacion(),
  'cerrar-aviso-act': () => $('#aviso-act')?.remove(),
  'buscar-act': () => buscarActualizacion(true),
  'bajar-apk': () => abrirAfuera(ACT_URL + 'Multimundos.apk'),
  'mi-perfil': () => miPerfil(),
  'editar-cliente': (d) => formCliente(d.cliente),
  'editar-venta': (d) => formVenta(null, d.venta),
  'eliminar-cliente': (d) => eliminarCliente(d.cliente),
  'eliminar-venta': (d) => eliminarVenta(d.venta),
  'anular-pago': (d) => anularPago(d.venta, d.pago),
  'cobros-de': (d) => { ui.cobrosDe = d.key; historialEmpujar('sub'); pintar(); window.scrollTo(0, 0); },
  'cobros-volver': () => { if (history.state?.mm === 'sub') history.back(); else { ui.cobrosDe = undefined; pintar(); } },
  'ver-cartera': (d) => { ui.carteraDe = d.id; ui.vista = 'cartera'; ui.filtro = 'todos'; ui.busqueda = ''; pintar(); window.scrollTo(0, 0); },
  'cartera-todos': () => { ui.carteraDe = null; pintar(); },
  'asignar-sin-vendedor': () => asignarSinVendedor(),
  'nuevo-usuario': () => formUsuario(),
  'editar-usuario': (d) => formUsuario(d.id),
  'activar-usuario': (d) => activarUsuario(d.id),
  'eliminar-usuario': (d) => formEliminarUsuario(d.id),
  recibo: (d) => abrirRecibo({ ventaId: d.venta, pagoId: d.pago }),
  'tema': (d) => { Tema.poner(d.valor); pintar(); },
  'ver-tutorial': () => Guia.verTutorial(),
  'ver-novedades': () => Guia.verTodasLasNovedades(),
  carteles: () => Carteles.redactar(),
  'tab-morosos': (d) => { ui.tabMorosos = d.tab; pintar(); },
  semana: (d) => { ui.semanaOffset = Math.min(0, ui.semanaOffset + Number(d.paso)); pintar(); },
  sincronizar: () => { Nube.sincronizar(); toast(estadoNube.enLinea ? 'Sincronizando…' : 'Sin señal: se intenta solo cuando vuelva'); },
  'descartar-rechazados': async () => {
    if (!confirm('Se descartan los cambios que la nube no aceptó y se vuelve a bajar la versión de la nube. ¿Seguir?')) return;
    await Nube.descartarRechazados();
    toast('Listo: se descartaron');
  },
  'huella-activar': () => hojaHuella(),
  'huella-quitar': () => {
    if (!confirm('¿Dejar de entrar con la huella en este celular? Vas a ingresar con la contraseña.')) return;
    olvidarHuella(); localStorage.setItem(CLAVE_HUELLA_NO, sesion.usuario);
    toast('Listo: ya no se usa la huella'); pintar();
  },
  instalar: async () => { if (!avisoInstalar) return; avisoInstalar.prompt(); await avisoInstalar.userChoice; avisoInstalar = null; pintar(); },
  salir: () => { if (estadoNube.pendientes && !confirm(`Hay ${estadoNube.pendientes} cambio(s) sin subir. Si salís, se suben la próxima vez que ingreses en este celular. ¿Salir igual?`)) return; cerrarSesion(); },
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-accion]');
  if (!el || el.disabled) return;
  const fn = ACCIONES[el.dataset.accion];
  if (fn) { ev.preventDefault(); fn(el.dataset); }
  recordarSesion();
});

/* ---------- Actividad: renueva los 30 minutos; al volver a la app revisa si venció ---------- */
document.addEventListener('visibilitychange', () => {
  if (!sesion) return;
  if (document.visibilityState === 'hidden') recordarSesion(true);
  else if (!leerSesionGuardada()) cerrarSesion('Pasaron más de 30 minutos sin usar la app: ingresá de nuevo.');
  else { recordarSesion(true); Nube.sincronizar(); }
});

/* =========================================================
   Actualizaciones de la app (service worker)
   ========================================================= */
function registrarServiceWorker() {
  if (NATIVO || !('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const avisar = (w) => {
      if (!w || !navigator.serviceWorker.controller) return;
      const el = document.createElement('button');
      el.className = 'aviso-version';
      el.textContent = 'Hay una versión nueva de la app · Tocá para actualizar';
      el.addEventListener('click', () => w.postMessage('actualizar'));
      document.body.appendChild(el);
    };
    if (reg.waiting) avisar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') avisar(w); });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => { /* sin service worker la app igual funciona con señal */ });
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargando) { recargando = true; location.reload(); } });
}

/* =========================================================
   Actualización automática (solo en el APK)
   Baja la versión nueva desde la página publicada, verifica la firma digital
   (solo nosotros podemos firmarla) y la huella de cada archivo, y la deja lista.
   ========================================================= */
const ACT_URL = 'https://nelson-gq.github.io/multimundos-app/';
const ACT_CLAVE = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQoxB8AUr9uW76AAoeaHDp70eSXGsnkf0jTeFEXNTHwo4Nhy2LgKwYs6wqHM+clG7JBX/vezXzV5vL5HZRATvkg==';
const ACT_CADA_MS = 6 * 3600 * 1000;
const act = { buscando: false, lista: null, apkNuevo: false, ultimo: 0, error: '' };

const compararVersion = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};
const deBase64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
function aBase64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function leerActualizacion() {
  const r = await fetch(ACT_URL + 'actualizacion.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('No se pudo consultar (' + r.status + ')');
  const { cuerpo, firma } = await r.json();
  const llave = await crypto.subtle.importKey('spki', deBase64(ACT_CLAVE), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, llave, deBase64(firma), new TextEncoder().encode(cuerpo));
  if (!ok) throw new Error('La actualización no tiene una firma válida');
  return JSON.parse(cuerpo);
}

async function buscarActualizacion(manual = false) {
  const FS = PLUGIN('Filesystem'), WV = PLUGIN('WebView');
  if (!NATIVO || !FS || !WV || act.buscando) return;
  if (!manual && Date.now() - act.ultimo < ACT_CADA_MS) return;
  act.buscando = true; act.error = ''; act.ultimo = Date.now();
  try {
    const info = await leerActualizacion();
    const build = Number((await PLUGIN('App').getInfo()).build) || 0;
    act.apkNuevo = build < (info.apkUltimo || 0);
    if (build < (info.apkMinimo || 0) || compararVersion(info.version, VERSION_MOVIL) <= 0) {
      if (manual) toast(act.apkNuevo && build < info.apkMinimo ? 'Hay una versión nueva que necesita instalar la app otra vez' : 'Ya tenés la última versión');
      return;
    }
    if (act.lista === info.version) return;
    const carpeta = 'web/' + info.version;
    for (const [ruta, sha] of Object.entries(info.archivos)) {
      if (ruta.includes('..')) throw new Error('Ruta inválida');
      const r = await fetch(ACT_URL + ruta + '?h=' + sha.slice(0, 12), { cache: 'no-store' });
      if (!r.ok) throw new Error('Falta ' + ruta);
      const buf = await r.arrayBuffer();
      if (hex(await crypto.subtle.digest('SHA-256', buf)) !== sha) throw new Error('El archivo ' + ruta + ' no coincide (¿se está publicando?)');
      await FS.writeFile({ path: carpeta + '/' + ruta, data: aBase64(buf), directory: 'DATA', recursive: true });
    }
    const { uri } = await FS.getUri({ path: carpeta, directory: 'DATA' });
    const ruta = decodeURIComponent(uri.replace(/^file:\/\//, ''));
    // Queda pendiente: se aplica al abrir la app (o con "Actualizar ahora").
    // La versión actual sigue guardada hasta que la nueva arranque bien.
    act.lista = info.version; act.ruta = ruta;
    localStorage.setItem('mm-act-pendiente', JSON.stringify({ version: info.version, ruta, intentos: 0 }));
    avisoActualizacion();
  } catch (e) {
    act.error = e.message || String(e);
    console.warn('Actualización:', e);
    if (manual) toast('No se pudo actualizar: ' + act.error, 'error');
  } finally {
    act.buscando = false;
    if (sesion && ui.vista === 'mas' && !hojaAbierta()) pintar();
  }
}

function avisoActualizacion() {
  if (!act.lista || $('#aviso-act')) return;
  const d = document.createElement('div');
  d.id = 'aviso-act'; d.className = 'aviso-act';
  d.innerHTML = `<span><b>Versión ${esc(act.lista)} lista.</b> Se aplica sola la próxima vez que abras la app.</span>
    <button class="btn btn-primario btn-chico" data-accion="aplicar-act">Actualizar ahora</button>
    <button class="icono-btn" data-accion="cerrar-aviso-act" aria-label="Cerrar">${ICONOS.cerrar || '×'}</button>`;
  document.body.appendChild(d);
}
async function aplicarActualizacion() {
  if (!act.ruta) return;
  if (hojaAbierta() && !confirm('Hay un formulario abierto: si actualizás ahora se pierde lo que no guardaste. ¿Actualizar igual?')) return;
  await guardar();
  await PLUGIN('WebView').setServerBasePath({ path: act.ruta });
}
const actPendiente = () => { try { return JSON.parse(localStorage.getItem('mm-act-pendiente')) || null; } catch { return null; } };

// Al abrir la app: si hay una versión nueva descargada, pasar a ella (2 intentos como máximo)
async function aplicarPendiente() {
  const p = actPendiente(), WV = PLUGIN('WebView');
  if (!NATIVO || !WV || !p) return false;
  if (compararVersion(p.version, VERSION_MOVIL) <= 0 || p.intentos >= 2) { localStorage.removeItem('mm-act-pendiente'); return false; }
  p.intentos++; localStorage.setItem('mm-act-pendiente', JSON.stringify(p));
  try { await WV.setServerBasePath({ path: p.ruta }); return true; } catch { return false; }
}

// Al arrancar una versión nueva: confirmar que anda y borrar las versiones viejas
async function limpiarVersiones() {
  const FS = PLUGIN('Filesystem');
  if (!NATIVO || !FS) return;
  const p = actPendiente();
  if (p && compararVersion(p.version, VERSION_MOVIL) <= 0) localStorage.removeItem('mm-act-pendiente');
  // Esta versión arrancó bien: queda como la versión de la app (también al cerrarla y abrirla)
  await PLUGIN('WebView')?.persistServerBasePath().catch(() => {});
  try {
    const { files } = await FS.readdir({ path: 'web', directory: 'DATA' });
    const pendiente = actPendiente()?.version;
    for (const f of files) {
      const n = f.name || f;
      if (n !== VERSION_MOVIL && n !== pendiente) await FS.rmdir({ path: 'web/' + n, directory: 'DATA', recursive: true }).catch(() => {});
    }
  } catch { /* todavía no hay carpeta web */ }
}

/* =========================================================
   Arranque
   ========================================================= */
(async function arrancar() {
  registrarServiceWorker();
  if (NATIVO) {
    if (await aplicarPendiente()) return;
    limpiarVersiones();
    setTimeout(() => buscarActualizacion(), 5000);
    PLUGIN('App')?.addListener('resume', () => buscarActualizacion());
  }
  huellaDisponible().then((v) => { huellaPosible = v; if (sesion && ui.vista === 'mas' && !hojaAbierta()) pintar(); });
  const guardada = leerSesionGuardada();
  if (guardada) {
    try { await iniciarSesion(guardada.perfil, null, false, guardada); return; }
    catch (e) { console.warn('No se pudo retomar la sesión:', e); olvidarSesion(); }
  }
  pantallaAcceso();
})();

// A la medianoche y a la hora del cierre cambian "vence hoy", "atrasado" y "moroso"
{
  const marca = () => MM.hoy() + MM.semanaActual().fin;
  let antes = marca();
  setInterval(() => { if (marca() !== antes) { antes = marca(); if (sesion && !hojaAbierta()) pintar(); } }, 60 * 1000);
}
