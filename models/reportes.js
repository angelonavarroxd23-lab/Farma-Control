'use strict';
const inv = require('./inventario');
const { byId, inRange, round2, checkPeriodo } = require('./util');
const { validation } = require('./errors');

/** Modelo de reportes: consultas agregadas sobre el almacén (kardex y ventas por periodo). */

// Fechas del negocio: se guardan ya en hora de Perú (America/Lima, UTC−5, sin horario de verano) como texto
// «AAAA-MM-DD HH:MM:SS» (SQL Server: DATETIME2 con dbo.fn_AhoraPeru()). Por eso los periodos y las agrupaciones se
// calculan sobre la parte «AAAA-MM-DD» sin convertir zonas horarias: una venta de las 23:30 del 30-nov queda en el 30-nov.
// La aritmética de días usa UTC solo como calendario neutro (nunca la zona del servidor ni la del navegador).
const aFecha = (s) => new Date(`${s}T00:00:00Z`);
const deFecha = (d) => d.toISOString().slice(0, 10);
const sumarDias = (s, n) => { const d = aFecha(s); d.setUTCDate(d.getUTCDate() + n); return deFecha(d); };
const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 864e5);
const lunesDe = (s) => sumarDias(s, -((aFecha(s).getUTCDay() + 6) % 7)); // semana de lunes a domingo
const finDeMes = (mes) => { const d = aFecha(`${mes}-01`); d.setUTCMonth(d.getUTCMonth() + 1, 0); return deFecha(d); };

// Agrupaciones: clave del grupo y rango de fechas que cubre.
const AGRUPACIONES = {
  dia: (f) => ({ clave: f, desde: f, hasta: f }),
  semana: (f) => { const l = lunesDe(f); return { clave: l, desde: l, hasta: sumarDias(l, 6) }; },
  mes: (f) => { const m = f.slice(0, 7); return { clave: m, desde: `${m}-01`, hasta: finDeMes(m) }; },
};

function resumenDe(ok, anul, det) {
  const ids = new Set(ok.map((v) => v.venta_id));
  const detOk = det.filter((d) => ids.has(d.venta_id));
  const importe = round2(ok.reduce((a, v) => a + v.total, 0));
  return { detOk, resumen: { ventas_confirmadas: ok.length, importe_total: importe, ticket_promedio: ok.length ? round2(importe / ok.length) : 0,
    unidades_vendidas: detOk.reduce((a, d) => a + d.cantidad, 0), ventas_anuladas: anul.length, importe_anulado: round2(anul.reduce((a, v) => a + v.total, 0)) } };
}
const variacion = (actual, anterior) => (anterior ? round2(((actual - anterior) / anterior) * 100) : null);

async function kardex(store, q) {
  const { desde, hasta } = checkPeriodo(q);
  const [movs, lotes, meds, users] = await Promise.all([store.list('MovimientoStock'), store.list('Lote'), store.list('Medicamento'), store.list('Usuario')]);
  const L = byId(inv.enriquecerLotes(lotes, meds), 'lote_id'), U = byId(users, 'usuario_id');
  const ventas = byId(await store.list('Venta'), 'venta_id'), compras = byId(await store.list('Compra'), 'compra_id');
  return movs.filter((m) => inRange(m.fecha, desde, hasta) && (!q.lote_id || m.lote_id === Number(q.lote_id)) && (!q.tipo || m.tipo === q.tipo)).reverse()
    .map((m) => ({ ...m, codigo_lote: L.get(m.lote_id)?.codigo_lote, medicamento: L.get(m.lote_id)?.medicamento, sku: L.get(m.lote_id)?.sku, usuario: U.get(m.usuario_id)?.nombres,
      documento: m.venta_id ? ventas.get(m.venta_id)?.numero_comprobante : compras.get(m.compra_id)?.numero_documento }));
}

async function reporteVentas(store, q) {
  const { desde, hasta } = checkPeriodo(q);
  const agrupar = q.agrupar || 'dia';
  if (!AGRUPACIONES[agrupar]) throw validation('Datos no válidos.', ['agrupar: use "dia", "semana" o "mes".']);
  const [ventas, det, lotes, meds, clientes] = await Promise.all([store.list('Venta'), store.list('DetalleVenta'), store.list('Lote'), store.list('Medicamento'), store.list('Cliente')]);
  const enr = byId(inv.enriquecerLotes(lotes, meds), 'lote_id'), C = byId(clientes, 'cliente_id');
  const enPeriodo = ventas.filter((v) => inRange(v.fecha, desde, hasta));
  const ok = enPeriodo.filter((v) => v.estado === 'CONFIRMADA'), anul = enPeriodo.filter((v) => v.estado === 'ANULADA');
  const { detOk, resumen } = resumenDe(ok, anul, det);
  // El rango de cada grupo se recorta al periodo consultado (una semana o un mes puede empezar antes de «desde»).
  const recortar = (r) => ({ ...r, desde: desde && r.desde < desde ? desde : r.desde, hasta: hasta && r.hasta > hasta ? hasta : r.hasta });
  const agrupado = (fn) => {
    const g = {};
    ok.forEach((v) => { const r = recortar(fn(v.fecha.slice(0, 10))); (g[r.clave] ||= { periodo: r.clave, desde: r.desde, hasta: r.hasta, numero: 0, importe: 0 }); g[r.clave].numero += 1; g[r.clave].importe = round2(g[r.clave].importe + v.total); });
    return Object.values(g).sort((a, b) => a.periodo.localeCompare(b.periodo));
  };
  const top = {}; detOk.forEach((d) => { const m = enr.get(d.lote_id)?.medicamento || '(sin dato)'; (top[m] ||= { medicamento: m, unidades: 0, importe: 0 }); top[m].unidades += d.cantidad; top[m].importe = round2(top[m].importe + d.subtotal); });
  // Comparación con el periodo anterior de la misma cantidad de días (p. ej., 01–30 nov frente a 02–31 oct).
  let comparacion = null;
  if (desde && hasta) {
    const n = diasEntre(desde, hasta) + 1; const pd = sumarDias(desde, -n), ph = sumarDias(desde, -1);
    const prev = ventas.filter((v) => inRange(v.fecha, pd, ph));
    const { resumen: r0 } = resumenDe(prev.filter((v) => v.estado === 'CONFIRMADA'), prev.filter((v) => v.estado === 'ANULADA'), det);
    comparacion = { dias: n, periodo_anterior: { desde: pd, hasta: ph }, resumen_anterior: r0,
      variacion_pct: { ventas_confirmadas: variacion(resumen.ventas_confirmadas, r0.ventas_confirmadas), importe_total: variacion(resumen.importe_total, r0.importe_total),
        ticket_promedio: variacion(resumen.ticket_promedio, r0.ticket_promedio), unidades_vendidas: variacion(resumen.unidades_vendidas, r0.unidades_vendidas) } };
  }
  return { periodo: { desde, hasta }, agrupar, ok, anul, detOk, C, enr, resumen,
    por_dia: agrupado(AGRUPACIONES.dia).map(({ periodo, numero, importe }) => ({ fecha: periodo, numero, importe })),
    por_periodo: agrupado(AGRUPACIONES[agrupar]),
    comparacion,
    top_productos: Object.values(top).sort((a, b) => b.unidades - a.unidades).slice(0, 10) };
}

/** Compras registradas en el periodo (hora de Perú), con proveedor y documento. Incluye las del mismo día si el periodo es un día. */
async function comprasPeriodo(store, q) {
  const { desde, hasta } = checkPeriodo(q);
  const [compras, provs] = await Promise.all([store.list('Compra'), store.list('Proveedor')]);
  const P = byId(provs, 'proveedor_id');
  const lista = compras.filter((c) => inRange(c.fecha, desde, hasta)).sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.compra_id - a.compra_id))
    .map((c) => ({ compra_id: c.compra_id, fecha: c.fecha, proveedor: P.get(c.proveedor_id)?.razon_social || '(sin dato)', numero_documento: c.numero_documento, total: c.total }));
  return { numero: lista.length, importe: round2(lista.reduce((a, c) => a + c.total, 0)), lista };
}

module.exports = { kardex, reporteVentas, comprasPeriodo, sumarDias, lunesDe };
