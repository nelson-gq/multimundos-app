/* Multimundos - tema claro / oscuro / automático (como Windows). Se guarda por PC. */
'use strict';
const Tema = (() => {
  const CLAVE = 'mmpc-tema';
  const oscuroDeWindows = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const leer = () => { try { const v = localStorage.getItem(CLAVE); return ['claro', 'oscuro', 'auto'].includes(v) ? v : 'auto'; } catch (_) { return 'auto'; } };
  function aplicar() {
    const v = leer();
    const oscuro = v === 'oscuro' || (v === 'auto' && !!oscuroDeWindows?.matches);
    document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  }
  function poner(v) {
    try { localStorage.setItem(CLAVE, v); } catch (_) { /* sin almacenamiento */ }
    aplicar();
  }
  oscuroDeWindows?.addEventListener?.('change', aplicar);
  aplicar();
  return { leer, poner, aplicar };
})();
