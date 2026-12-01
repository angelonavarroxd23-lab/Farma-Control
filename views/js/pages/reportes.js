import { api, qs } from '../api.js';
import { h, money, title, table, fdate, fdt, toast, today } from '../ui.js';

// CU-10 Generar reportes: ventas confirmadas del periodo (excluye anuladas) + exportación CSV.
// Fechas y horas en hora de Perú (America/Lima, UTC−5): el servidor guarda y agrupa con la fecha de Perú y aquí se
// muestran tal como llegan (sin convertirlas a la zona horaria del navegador).
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const AGRUPAR = { dia: ['Día', 'Ventas por día'], semana: ['Semana (lunes a domingo)', 'Ventas por semana'], mes: ['Mes', 'Ventas por mes'] };
const etiqueta = (agrupar, p) => (agrupar === 'mes' ? `${MESES[Number(p.periodo.slice(5, 7)) - 1]} ${p.periodo.slice(0, 4)}`
  : agrupar === 'semana' ? `Sem. ${fdate(p.periodo).slice(0, 5)}` : fdate(p.periodo).slice(0, 5)); // semana: la clave es su lunes
const pct = (v) => (v === null || v === undefined ? '<span class="muted">—</span>' : `${v > 0 ? '+' : ''}${v.toLocaleString('es-PE', { maximumFractionDigits: 2 })} %`);

export async function render(el) {
  const first = today().slice(0, 8) + '01';
  el.innerHTML = title('Reportes de gestión', 'Indicadores calculados con las operaciones registradas en la base de datos. Fechas y horas en hora de Perú (UTC−5).') + `
  <div class="panel"><div class="actions"><div class="filters"><div class="field"><label for="d">Desde</label><input class="input" type="date" id="d" value="${first}"></div><div class="field"><label for="a">Hasta</label><input class="input" type="date" id="a" value="${today()}"></div>
  <div class="field"><label for="ag">Agrupar por</label><select class="input" id="ag">${Object.entries(AGRUPAR).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></div><button class="btn primary" id="go">Generar</button></div>
  <div class="rowButtons"><button class="btn" data-csv="ventas">CSV de ventas</button><button class="btn" data-csv="inventario">CSV de inventario</button><button class="btn" data-csv="movimientos">CSV de movimientos</button></div></div><div data-error></div><p class="muted" id="gen" style="margin:8px 0 0"></p></div><div id="out"></div>`;
  const $ = (s) => el.querySelector(s); const per = () => ({ desde: $('#d').value, hasta: $('#a').value });
  async function load() {
    $('[data-error]').innerHTML = '';
    try {
      const ag = $('#ag').value;
      const r = await api.get('/api/reportes/resumen' + qs({ ...per(), agrupar: ag })); const s = r.resumen; const max = Math.max(1, ...r.por_periodo.map((x) => x.importe));
      // Si el periodo llega hasta hoy (hora de Perú), las operaciones de hoy aparecen solo hasta el momento de generar el reporte.
      const incluyeHoy = !r.periodo.hasta || r.periodo.hasta >= today();
      const corte = incluyeHoy ? `Incluye hoy: operaciones registradas hasta las ${fdt(r.generado).slice(-5)} (hora de Perú).` : 'Días completos (00:00 a 23:59, hora de Perú).';
      $('#gen').textContent = `Generado el ${fdt(r.generado)} (hora de Perú, UTC−5) · Periodo: ${r.periodo.desde ? fdate(r.periodo.desde) : 'inicio'} al ${r.periodo.hasta ? fdate(r.periodo.hasta) : 'hoy'}. ${corte}`;
      const c = r.comparacion; const co = r.compras;
      $('#out').innerHTML = `<div class="stats"><div class="stat"><span class="label">Ventas confirmadas</span><strong>${s.ventas_confirmadas}</strong><small>${s.ventas_anuladas} anulada(s) excluidas</small></div>
      <div class="stat"><span class="label">Importe total</span><strong>${money(s.importe_total)}</strong><small>Anulado: ${money(s.importe_anulado)}</small></div>
      <div class="stat"><span class="label">Ticket promedio</span><strong>${money(s.ticket_promedio)}</strong><small>Por venta confirmada</small></div>
      <div class="stat"><span class="label">Unidades vendidas</span><strong>${s.unidades_vendidas}</strong><small>Inventario vendible: ${r.inventario.unidades_vendibles} u.</small></div>
      <div class="stat"><span class="label">Compras registradas</span><strong>${co.numero}</strong><small>Importe: ${money(co.importe)}</small></div></div>
      <div class="grid2" style="margin-top:20px"><div class="panel"><h3 id="chartTitle">${AGRUPAR[r.agrupar][1]}</h3>${r.por_periodo.length ? `<div class="chart" role="img" aria-label="Importe de ventas agrupado por ${h(AGRUPAR[r.agrupar][0].toLowerCase())}">${r.por_periodo.map((x) => `<div class="bar" style="height:${Math.max(4, (x.importe / max) * 100)}%" title="${h(fdate(x.desde))}${x.hasta !== x.desde ? ` al ${h(fdate(x.hasta))}` : ''}: ${x.numero} venta(s)"><span>${money(x.importe)}</span><small>${h(etiqueta(r.agrupar, x))}</small></div>`).join('')}</div><div style="height:26px"></div>` : '<p class="empty">Sin ventas en el periodo.</p>'}</div>
      <div class="panel"><h3>Productos más vendidos</h3>${table([{ label: 'Medicamento', key: 'medicamento' }, { label: 'Unid.', num: true, key: 'unidades' }, { label: 'Importe', num: true, html: (t) => money(t.importe) }], r.top_productos, 'Sin ventas en el periodo.')}</div></div>
      <div class="panel" id="compras" style="margin-top:20px"><h3>Compras registradas en el periodo</h3>${table([{ label: 'Fecha y hora', html: (x) => fdt(x.fecha) }, { label: 'Proveedor', key: 'proveedor' }, { label: 'Documento', key: 'numero_documento' }, { label: 'Total', num: true, html: (x) => money(x.total) }], co.lista, 'No hay compras registradas en el periodo.')}</div>
      ${c ? `<div class="panel" id="comparacion"><h3>Comparación con el periodo anterior</h3><p class="muted">Periodo anterior de ${c.dias} día(s): ${fdate(c.periodo_anterior.desde)} al ${fdate(c.periodo_anterior.hasta)}.</p>
      ${table([{ label: 'Indicador', key: 'n' }, { label: 'Periodo consultado', num: true, html: (x) => x.a }, { label: 'Periodo anterior', num: true, html: (x) => x.b }, { label: 'Variación', num: true, html: (x) => pct(x.v) }], [
        { n: 'Ventas confirmadas', a: s.ventas_confirmadas, b: c.resumen_anterior.ventas_confirmadas, v: c.variacion_pct.ventas_confirmadas },
        { n: 'Importe total', a: money(s.importe_total), b: money(c.resumen_anterior.importe_total), v: c.variacion_pct.importe_total },
        { n: 'Ticket promedio', a: money(s.ticket_promedio), b: money(c.resumen_anterior.ticket_promedio), v: c.variacion_pct.ticket_promedio },
        { n: 'Unidades vendidas', a: s.unidades_vendidas, b: c.resumen_anterior.unidades_vendidas, v: c.variacion_pct.unidades_vendidas }])}</div>` : ''}
      <div class="panel"><h3>Inventario actual</h3><p class="muted">${r.inventario.lotes} lotes · ${r.inventario.unidades_vendibles} unidades vendibles (valor de venta ${money(r.inventario.valor_venta_vendible)}) · ${r.inventario.unidades_vencidas} unidades vencidas.</p></div>`;
    } catch (e) { $('[data-error]').innerHTML = `<div class="formError" role="alert">${h(e.message)}</div>`; $('#out').innerHTML = ''; $('#gen').textContent = ''; }
  }
  $('#go').addEventListener('click', load); $('#ag').addEventListener('change', load);
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-csv]'); if (!b) return; const n = b.dataset.csv; const p = per();
    const nombre = n === 'inventario' ? `inventario_${today()}.csv` : `${n}_${p.desde || 'inicio'}_a_${p.hasta || today()}.csv`;
    api.download(`/api/reportes/${n}.csv` + (n === 'inventario' ? '' : qs(p)), nombre).then(() => toast(`Archivo ${nombre} generado.`)).catch((x) => toast(x.message, 'error')); });
  await load();
}
