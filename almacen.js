// Multimundos móvil - almacén local del celular (IndexedDB).
// nube.js guarda su copia local con window.multimundos.leer/escribir (en la PC es un archivo cifrado).
// En el celular se usa IndexedDB, que tiene mucho más lugar que localStorage.
'use strict';
(function () {
  const BASE = 'multimundos';
  const TABLA = 'archivos';
  let abrirPromesa = null;
  function db() {
    if (!abrirPromesa) {
      abrirPromesa = new Promise((ok, mal) => {
        const r = indexedDB.open(BASE, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(TABLA);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => mal(r.error);
      });
    }
    return abrirPromesa;
  }
  const pedido = (modo, fn) => db().then((d) => new Promise((ok, mal) => {
    const t = d.transaction(TABLA, modo);
    const r = fn(t.objectStore(TABLA));
    t.oncomplete = () => ok(r && r.result);
    t.onerror = () => mal(t.error);
    t.onabort = () => mal(t.error);
  }));

  window.multimundos = {
    async leer(nombre) {
      try {
        const v = await pedido('readonly', (s) => s.get(String(nombre)));
        return { datos: v === undefined ? null : v };
      } catch (e) {
        return { datos: null, aviso: 'No se pudo leer la copia del celular; se vuelve a descargar todo.' };
      }
    },
    async escribir(nombre, datos) {
      if (!datos || typeof datos !== 'object') throw new Error('Datos inválidos: no se guardaron');
      // Se guarda una copia "limpia" (sin referencias raras) para que IndexedDB la acepte siempre
      await pedido('readwrite', (s) => s.put(JSON.parse(JSON.stringify(datos)), String(nombre)));
      return true;
    },
    async borrarTodo() {
      await pedido('readwrite', (s) => s.clear());
    },
  };

  // Pide al navegador que no borre estos datos aunque falte lugar
  try { navigator.storage?.persist?.(); } catch (_) { /* no importa */ }
})();
