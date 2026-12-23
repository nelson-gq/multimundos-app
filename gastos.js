// Multimundos - pestaña Gastos (compartido por Windows y celular). Control aparte: no toca cobros ni ventas.
// Usa MM.resumenSemanas (mismos cierres que los cobros) y las funciones globales esc() y pesos() de cada programa.
(function (global) {
  const dm = (f) => String(f).slice(8, 10) + '/' + String(f).slice(5, 7);
  const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const semanaDe = (g) => MM.semana(MM.fechaEfectiva(g.fecha, g.creado)).inicio;
  const ultimoPrimero = (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.creado || '').localeCompare(a.creado || '');
  const suma = (l) => l.reduce((s, g) => s + (Number(g.monto) || 0), 0);
  const cuantos = (n) => `${n} gasto${n === 1 ? '' : 's'}`;
  const diaHora = (g) => {
    const h = g.creado ? new Date(g.creado) : null;
    const dia = `${DIAS[MM.aFecha(g.fecha).getDay()]} ${dm(g.fecha)}`;
    return h && MM.aTexto(h) === g.fecha ? `${dia} · ${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}` : dia;
  };
  // Con cierre antes de medianoche la semana arranca el día del cierre anterior
  const rango = (inicio) => `${dm(MM.horaCierre() ? MM.sumarDias(inicio, -1) : inicio)} al ${dm(MM.sumarDias(inicio, 6))}`;

  function tabla(lista, borrar, atrib) {
    return `<table><thead><tr><th>Día y hora</th><th>Motivo</th><th class="num">Monto</th>${borrar ? '<th></th>' : ''}</tr></thead>
      <tbody>${lista.map((g) => `<tr><td>${esc(diaHora(g))}</td><td class="gasto-motivo">${esc(g.motivo)}</td><td class="num"><b>${esc(pesos(g.monto))}</b></td>
        ${borrar ? `<td class="num"><button class="gasto-borrar" type="button" ${atrib}="borrar-gasto" data-id="${esc(g.id)}" title="Borrar este gasto">Borrar</button></td>` : ''}</tr>`).join('')}</tbody></table>`;
  }

  // gastos: los de UNA persona. propio: puede cargar y borrar. atrib: 'data-action' (Windows) o 'data-accion' (celular)
  function htmlGastos(gastos, { propio, atrib, borrador = {} }) {
    const actual = MM.semanaActual().inicio;
    const semana = gastos.filter((g) => semanaDe(g) === actual).sort(ultimoPrimero);
    const res = MM.resumenSemanas(gastos.map((g) => ({ fecha: g.fecha, monto: g.monto, creado: g.creado })), undefined, 0);
    const conGastos = res.semanas.filter((s) => s.total > 0);
    const mayor = conGastos.reduce((m, s) => (!m || s.total > m.total ? s : m), null);
    const promedio = conGastos.length ? Math.round(conGastos.reduce((t, s) => t + s.total, 0) / conGastos.length) : 0;
    const vs = res.semanas[0] ? res.semanas[0].vsAnterior : null;
    const flecha = vs === null || vs === undefined ? '<span class="sem-neutro">—</span>'
      : vs > 0 ? `<span class="sem-baja">▲ ${vs}%</span>` : `<span class="sem-sube">▼ ${Math.abs(vs)}%</span>`;
    const ultimas = res.semanas.slice(0, 8).reverse();
    const max = Math.max(1, ...ultimas.map((s) => s.total));
    const anteriores = conGastos.filter((s) => !s.enCurso);
    const h = MM.horaCierre();
    return `
      <div class="sub gasto-rango">Semana del ${esc(rango(actual))}${h ? ` (de ${esc(h)} a ${esc(h)})` : ''} · cierra el ${esc(MM.textoCierre())}</div>
      ${propio ? `<form id="f-gasto" class="sem-caja gasto-form" novalidate>
        <label class="gasto-campo gasto-campo-motivo"><span>Motivo o en qué se gastó</span><input name="motivo" maxlength="80" placeholder="Ej: Nafta" autocomplete="off" value="${esc(borrador.motivo || '')}"></label>
        <label class="gasto-campo"><span>Monto</span><input name="monto" inputmode="decimal" maxlength="12" placeholder="$ 0" autocomplete="off" value="${esc(borrador.monto || '')}"></label>
        <button class="btn btn-primary btn-primario" type="submit">Guardar gasto</button>
        <div class="gasto-error" role="alert"></div>
      </form>` : ''}
      <div class="sem-stats">
        <div class="sem-stat"><span>Gastado esta semana</span><b>${esc(pesos(suma(semana)))}</b><small>${cuantos(semana.length)}</small></div>
        <div class="sem-stat"><span>Promedio por semana</span><b>${esc(pesos(promedio))}</b><small>en semanas con gastos</small></div>
        <div class="sem-stat"><span>Semana con más gasto</span><b>${mayor ? esc(pesos(mayor.total)) : '—'}</b><small>${mayor ? esc(rango(mayor.inicio)) : 'todavía sin gastos'}</small></div>
        <div class="sem-stat"><span>Contra la anterior</span><b>${flecha}</b><small>semana en curso</small></div>
      </div>
      <div class="sem-caja">
        <div class="sem-titulo">Gastos de esta semana · ${esc(pesos(suma(semana)))}</div>
        <div class="gasto-lista">${semana.length ? tabla(semana, propio, atrib) : '<div class="sub gasto-vacio">Todavía no hay gastos en esta semana.</div>'}</div>
      </div>
      <div class="sem-cols">
        <div class="sem-caja">
          <div class="sem-titulo">Gastado por semana</div>
          <div class="gasto-barras">${ultimas.map((s) => `<div class="gasto-col" title="${esc(rango(s.inicio))}: ${esc(pesos(s.total))}"><div class="gasto-alto"><div class="sem-barra ${s.enCurso ? 'actual' : ''}" style="height:${s.total > 0 ? Math.max(3, (s.total / max) * 100) : 0}%"></div></div><span>${esc(dm(s.inicio))}</span></div>`).join('')}</div>
        </div>
        <div class="sem-caja">
          <div class="sem-titulo">Semanas anteriores</div>
          <div class="gasto-lista">${anteriores.length ? anteriores.map((s) => `
            <button class="gasto-semana" type="button" ${atrib}="gastos-semana" data-inicio="${esc(s.inicio)}"><span>${esc(rango(s.inicio))}<small>${cuantos(s.cobros)}</small></span><b>${esc(pesos(s.total))}</b><i>›</i></button>`).join('')
    : '<div class="sub gasto-vacio">Cuando cierre la semana, aparece acá.</div>'}</div>
        </div>
      </div>`;
  }

  function detalleGastos(gastos, inicio) {
    const lista = gastos.filter((g) => semanaDe(g) === inicio).sort(ultimoPrimero);
    return {
      titulo: `Gastos del ${rango(inicio)}`,
      sub: `${cuantos(lista.length)} · total ${pesos(suma(lista))}`,
      cuerpo: `<div class="gasto-lista gasto-detalle">${tabla(lista, false, '')}</div>`,
    };
  }

  // El formulario: recuerda lo escrito si la pantalla se redibuja y avisa el gasto listo para guardar
  function ligarGasto(cont, borrador, alGuardar) {
    const form = cont.querySelector('#f-gasto');
    if (!form) return;
    const f = form.elements;
    const error = form.querySelector('.gasto-error');
    form.addEventListener('input', () => { borrador.motivo = f.motivo.value; borrador.monto = f.monto.value; error.textContent = ''; });
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const motivo = MM.presentable(f.motivo.value);
      const monto = MM.leerNumero(f.monto.value);
      if (!motivo) { error.textContent = 'Escribí en qué se gastó.'; f.motivo.focus(); return; }
      if (!(monto > 0)) { error.textContent = 'Ingresá un monto mayor a cero.'; f.monto.focus(); return; }
      borrador.motivo = ''; borrador.monto = '';
      alGuardar({ motivo, monto: Math.round(monto * 100) / 100 });
    });
  }

  global.htmlGastos = htmlGastos;
  global.detalleGastos = detalleGastos;
  global.ligarGasto = ligarGasto;
})(typeof window !== 'undefined' ? window : globalThis);
