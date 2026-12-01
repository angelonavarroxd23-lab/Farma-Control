'use strict';
// Reportes de gestión con la fecha de Perú (revisión del 30-nov-2026): límites del periodo, agrupación por día,
// semana y mes, comparación con el periodo anterior, fecha de generación y exportaciones. Se ejecuta con ambos
// controladores. Las ventas se crean por la API y luego se les asigna una fecha fija del pasado (29-feb-2020, año
// bisiesto, y 01-mar-2020) para comprobar los bordes del día sin depender del día en que se ejecute la prueba.
// Las comprobaciones comparan «antes» y «después», por lo que la suite puede repetirse sobre la misma base.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers');
const { ahoraPeru, fechaPeru } = require('../models/fecha');
const { lunesDe, sumarDias } = require('../models/reportes');
let t; let admin;
before(async () => { t = await boot(); admin = await t.login('admin'); });
after(async () => { await t.close(); });

const rep = async (q) => (await t.call('GET', `/api/reportes/resumen?${q}`, undefined, admin)).data;
const grupo = (r, clave) => r.por_periodo.find((p) => p.periodo === clave) || { numero: 0, importe: 0 };
const minutos = (a, b) => (new Date(`${a.replace(' ', 'T')}Z`) - new Date(`${b.replace(' ', 'T')}Z`)) / 60000;

// Crea una venta (2 u. × S/ 7) y la mueve, junto con su movimiento de salida, a la fecha y hora de Perú indicada.
async function ventaEn(fecha, l, c) {
  const r = await t.call('POST', '/api/ventas', { cliente_id: c.cliente_id, tipo_comprobante: 'BOLETA', items: [{ lote_id: l.lote_id, cantidad: 2 }] }, await t.login('cajero'));
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const store = t.srv.store;
  await store.update('Venta', r.data.venta_id, { fecha });
  for (const m of await store.list('MovimientoStock', { venta_id: r.data.venta_id })) await store.update('MovimientoStock', m.movimiento_id, { fecha });
  return (await t.call('GET', `/api/ventas/${r.data.venta_id}`, undefined, admin)).data;
}

let A, B, C0, antes;
test('REP-04 límites del día en hora de Perú: 00:00 y 23:30 cuentan en su fecha; 00:00 del día siguiente, no', async () => {
  const m = await t.crearMedicamento({ precio: 7 }); const l = await t.crearLote(m, { stock: 20 }); const c = await t.crearCliente();
  antes = {
    d29: await rep('desde=2020-02-29&hasta=2020-02-29'), d01: await rep('desde=2020-03-01&hasta=2020-03-01'),
    sem: await rep('desde=2020-02-24&hasta=2020-03-08&agrupar=semana'), mes: await rep('desde=2020-02-01&hasta=2020-03-31&agrupar=mes'),
  };
  A = await ventaEn('2020-02-29 00:00:00', l, c);
  B = await ventaEn('2020-02-29 23:30:00', l, c);
  C0 = await ventaEn('2020-03-01 00:00:00', l, c);
  assert.equal(B.fecha, '2020-02-29 23:30:00', 'la fecha guardada se lee sin desplazamiento de zona horaria');
  const d29 = await rep('desde=2020-02-29&hasta=2020-02-29');
  assert.equal(d29.resumen.ventas_confirmadas - antes.d29.resumen.ventas_confirmadas, 2, '00:00 y 23:30 del 29-feb');
  assert.equal(Math.round((d29.resumen.importe_total - antes.d29.resumen.importe_total) * 100) / 100, 28);
  assert.equal((d29.por_dia.find((x) => x.fecha === '2020-02-29')?.numero || 0) - (antes.d29.por_dia.find((x) => x.fecha === '2020-02-29')?.numero || 0), 2);
  assert.ok(!d29.por_dia.some((x) => x.fecha !== '2020-02-29'), 'ninguna venta del periodo pasa a otro día');
  const d01 = await rep('desde=2020-03-01&hasta=2020-03-01');
  assert.equal(d01.resumen.ventas_confirmadas - antes.d01.resumen.ventas_confirmadas, 1, 'la venta de las 00:00 del 01-mar es del 01-mar');
});

test('REP-05 agrupación por día, semana (lunes a domingo) y mes; agrupación no válida → 400', async () => {
  assert.equal(lunesDe('2020-02-29'), '2020-02-24'); assert.equal(lunesDe('2020-03-01'), '2020-02-24'); assert.equal(lunesDe('2026-11-30'), '2026-11-30');
  assert.equal(sumarDias('2020-02-28', 1), '2020-02-29'); assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
  const sem = await rep('desde=2020-02-24&hasta=2020-03-08&agrupar=semana');
  assert.equal(sem.agrupar, 'semana');
  const g = grupo(sem, '2020-02-24');
  assert.equal(g.numero - grupo(antes.sem, '2020-02-24').numero, 3, 'sábado 29-feb y domingo 01-mar son de la semana del lunes 24-feb');
  assert.equal(g.desde, '2020-02-24'); assert.equal(g.hasta, '2020-03-01');
  const mes = await rep('desde=2020-02-01&hasta=2020-03-31&agrupar=mes');
  assert.equal(grupo(mes, '2020-02').numero - grupo(antes.mes, '2020-02').numero, 2);
  assert.equal(grupo(mes, '2020-03').numero - grupo(antes.mes, '2020-03').numero, 1);
  assert.equal(grupo(mes, '2020-02').hasta, '2020-02-29', 'febrero bisiesto termina el 29');
  const rec = grupo(await rep('desde=2020-02-26&hasta=2020-02-29&agrupar=semana'), '2020-02-24');
  assert.equal(rec.desde, '2020-02-26', 'el rango de la semana se recorta al inicio del periodo'); assert.equal(rec.hasta, '2020-02-29');
  const dia = await rep('desde=2020-02-29&hasta=2020-03-01');
  assert.deepEqual(dia.por_periodo.map((p) => p.periodo).filter((p) => p.startsWith('2020')), ['2020-02-29', '2020-03-01']);
  assert.equal((await t.call('GET', '/api/reportes/resumen?agrupar=anio', undefined, admin)).status, 400);
});

test('REP-06 comparación con el periodo anterior de igual duración, fecha de generación y zona horaria', async () => {
  const r = await rep('desde=2020-03-01&hasta=2020-03-01');
  assert.deepEqual(r.comparacion.periodo_anterior, { desde: '2020-02-29', hasta: '2020-02-29' });
  assert.equal(r.comparacion.dias, 1);
  assert.equal(r.comparacion.resumen_anterior.ventas_confirmadas - antes.d29.resumen.ventas_confirmadas, 2);
  const s = await rep('desde=2020-03-02&hasta=2020-03-08');
  assert.deepEqual(s.comparacion.periodo_anterior, { desde: '2020-02-24', hasta: '2020-03-01' });
  const nov = await rep('desde=2026-11-01&hasta=2026-11-30');
  assert.deepEqual(nov.comparacion.periodo_anterior, { desde: '2026-10-02', hasta: '2026-10-31' });
  assert.equal(r.zona_horaria, 'America/Lima');
  assert.ok(Math.abs(minutos(r.generado, ahoraPeru())) <= 3, `generado ${r.generado} frente a ${ahoraPeru()} (Perú)`);
  assert.equal((await rep('desde=2020-03-01')).comparacion, null, 'sin fecha final no hay comparación');
});

test('REP-07 exportaciones: CSV de ventas y de movimientos filtrados por periodo con la hora de Perú; CSV de inventario sin stock mínimo', async () => {
  const csv = async (u) => { const r = await fetch(`${t.base}${u}`, { headers: { Authorization: `Bearer ${admin}` } }); assert.equal(r.status, 200); return { texto: (await r.text()).replace(/^﻿/, ''), nombre: r.headers.get('content-disposition') }; };
  const v = await csv('/api/reportes/ventas.csv?desde=2020-02-29&hasta=2020-02-29');
  assert.match(v.nombre, /filename="ventas_2020-02-29_a_2020-02-29\.csv"/);
  assert.ok(v.texto.includes(`${B.numero_comprobante},2020-02-29 23:30:00`), 'la venta de las 23:30 sale con su fecha y hora de Perú');
  assert.ok(v.texto.includes(`${A.numero_comprobante},2020-02-29 00:00:00`));
  assert.ok(!v.texto.includes(C0.numero_comprobante), 'la venta del 01-mar no entra en el periodo del 29-feb');
  const mv = await csv('/api/reportes/movimientos.csv?desde=2020-02-29&hasta=2020-02-29');
  assert.ok(mv.texto.split('\n').some((x) => x.includes(',2020-02-29 23:30:00,SALIDA_VENTA,') && x.includes(B.numero_comprobante)));
  const inv = await csv('/api/reportes/inventario.csv');
  assert.ok(inv.texto.startsWith('sku,medicamento,lote,vencimiento,stock,precio_venta,estado'));
  assert.ok(!/stock_minimo/.test(inv.texto.split('\n')[0]));
});

test('REP-08 compras del día: el periodo de hoy (hora de Perú) incluye las compras registradas hoy, con proveedor y documento', async () => {
  const hoy = fechaPeru();
  const m = await t.crearMedicamento({ precio: 4 }); const l = await t.crearLote(m, { stock: 0 });
  const c = await t.comprar(l, 6, 2);
  const r = (await t.call('GET', `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`, undefined, admin)).data;
  const fila = r.compras.lista.find((x) => x.compra_id === c.compra_id);
  assert.ok(fila, 'la compra de hoy debe aparecer en el periodo de hoy');
  assert.match(fila.numero_documento, /^F/, "con el número de documento de la compra");
  assert.ok(fila.proveedor, 'con el nombre del proveedor');
  assert.ok(Math.abs(minutos(fila.fecha, ahoraPeru())) <= 3, `fecha ${fila.fecha} frente a ${ahoraPeru()} (Perú)`);
  assert.equal(r.compras.numero, r.compras.lista.length);
  assert.equal(r.compras.importe, Math.round(r.compras.lista.reduce((a, x) => a + x.total, 0) * 100) / 100);
  const pasado = await rep('desde=2020-03-01&hasta=2020-03-01');
  assert.equal(pasado.compras.numero, 0, 'un día pasado sin compras no muestra las de hoy');
});
