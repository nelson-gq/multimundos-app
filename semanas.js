// Multimundos - estadísticas de semanas de cobro (compartido por Windows y celular)
// Usa MM.resumenSemanas (logica.js) y las funciones globales esc() y pesos() de cada programa.
(function (global) {
  const dm = (f) => String(f).slice(8, 10) + '/' + String(f).slice(5, 7);
  const flecha = (p) => (p === null || p === undefined ? '<span class="sem-neutro">—</span>'
    : p >= 0 ? `<span class="sem-sube">▲ ${p}%</span>` : `<span class="sem-baja">▼ ${Math.abs(p)}%</span>`);

  // res: resultado de MM.resumenSemanas
  function htmlSemanas(res) {
    const orden = res.semanas.slice().reverse(); // de la más vieja a la más nueva, para el gráfico
    const max = Math.max(1, ...orden.map((s) => s.total));
    const lineaProm = res.promedio > 0 ? `<div class="sem-prom" style="bottom:${(res.promedio / max) * 100}%"><span>promedio ${esc(pesos(Math.round(res.promedio)))}</span></div>` : '';
    const paso = orden.length > 16 ? Math.ceil(orden.length / 8) : orden.length > 8 ? 2 : 1;
    const barras = orden.map((s) => {
      const clase = s.enCurso ? 'actual' : res.mejor && s.inicio === res.mejor.inicio ? 'mejor' : '';
      const alto = s.total > 0 ? Math.max(2, (s.total / max) * 100) : 0;
      return `<div class="sem-col" title="${esc(dm(s.inicio))} al ${esc(dm(s.fin))}: ${esc(pesos(s.total))} · ${s.cobros} cobro(s)"><div class="sem-barra ${clase}" style="height:${alto}%"></div></div>`;
    }).join('');
    const etiquetas = orden.map((s, i) => `<span class="sem-et">${(orden.length - 1 - i) % paso === 0 ? esc(dm(s.inicio)) : ''}</span>`).join('');
    const filas = res.semanas.map((s) => `
      <tr class="${s.enCurso ? 'sem-fila-actual' : ''}">
        <td>${esc(dm(s.inicio))} al ${esc(dm(s.fin))}
          ${s.enCurso ? '<span class="sem-chip">en curso</span>' : res.mejor && s.inicio === res.mejor.inicio ? '<span class="sem-chip ok">mejor</span>' : ''}</td>
        <td class="num">${s.cobros}</td><td class="num"><b>${esc(pesos(s.total))}</b></td><td class="num">${flecha(s.vsAnterior)}</td>
      </tr>`).join('');
    return `
      <div class="sem-stats">
        <div class="sem-stat"><span>Total cobrado</span><b>${esc(pesos(res.total))}</b><small>en ${res.semanas.length} semana(s)</small></div>
        <div class="sem-stat"><span>Promedio por semana</span><b>${esc(pesos(Math.round(res.promedio)))}</b><small>&nbsp;</small></div>
        <div class="sem-stat"><span>Mejor semana</span><b>${res.mejor ? esc(pesos(res.mejor.total)) : '—'}</b><small>${res.mejor ? esc(dm(res.mejor.inicio)) + ' al ' + esc(dm(res.mejor.fin)) : 'todavía sin cobros'}</small></div>
        <div class="sem-stat"><span>Esta semana vs anterior</span><b>${flecha(res.vsAnterior)}</b><small>semana en curso</small></div>
      </div>
      <div class="sem-cols">
        <div class="sem-caja">
          <div class="sem-titulo">Cobrado por semana</div>
          <div class="sem-grafico"><div class="sem-area">${lineaProm}<div class="sem-barras">${barras}</div></div>
            <div class="sem-ets">${etiquetas}</div></div>
          <div class="sem-nota">Pasá el mouse (o tocá) una barra para ver el monto y los cobros. Resaltadas: la semana en curso y la mejor.</div>
        </div>
        <div class="sem-caja sem-tabla">
          <table><thead><tr><th>Semana</th><th class="num">Cobros</th><th class="num">Total</th><th class="num">Vs anterior</th></tr></thead>
            <tbody>${filas}</tbody></table>
        </div>
      </div>`;
  }
  global.htmlSemanas = htmlSemanas;
})(typeof window !== 'undefined' ? window : globalThis);
