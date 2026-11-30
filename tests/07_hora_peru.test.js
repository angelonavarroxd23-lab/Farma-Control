'use strict';
// Versión 2.3: la fecha y la hora del negocio son las de Perú (America/Lima, UTC−5), aunque el servidor, la base o el
// navegador estén en otra zona horaria. Se ejecuta con ambos controladores de datos; en GitHub Actions el servidor
// y SQL Server están en UTC, por lo que estas pruebas detectan cualquier fecha calculada con la hora del servidor.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers');
const { fechaPeru, ahoraPeru, ZONA_HORARIA } = require('../models/fecha');
const inv = require('../models/inventario');
let t;
before(async () => { t = await boot(); });
after(async () => { await t.close(); });

const minutos = (a, b) => (new Date(`${a.replace(' ', 'T')}Z`) - new Date(`${b.replace(' ', 'T')}Z`)) / 60000;
const utcPared = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

test('HOR-01 la fecha de Perú se calcula con UTC−5 aunque el proceso esté en otra zona', () => {
  assert.equal(ZONA_HORARIA, 'America/Lima');
  assert.equal(ahoraPeru(new Date('2026-11-30T03:30:00Z')), '2026-11-29 22:30:00'); // 22:30 en Lima: todavía es 29
  assert.equal(fechaPeru(new Date('2026-11-30T04:59:59Z')), '2026-11-29');
  assert.equal(ahoraPeru(new Date('2026-11-30T05:00:00Z')), '2026-11-30 00:00:00');
  assert.equal(inv.todayStr(new Date('2026-01-01T02:00:00Z')), '2025-12-31');
  const l = { stock_actual: 5, stock_minimo: 1, fecha_vencimiento: '2026-11-29' }; // vence «hoy» en Lima a las 22:30
  assert.equal(inv.estadoLote(l, inv.todayStr(new Date('2026-11-30T03:30:00Z'))), 'POR_VENCER'); // aún no vencido
});
test('HOR-02 /api/health informa la hora de Perú', async () => {
  const h = (await t.call('GET', '/api/health')).data;
  assert.equal(h.zona_horaria, 'America/Lima');
  assert.ok(Math.abs(minutos(h.hora_peru, ahoraPeru())) <= 2, h.hora_peru);
});
test('HOR-03 la venta se registra con hora de Perú y el reporte y el resumen la cuentan en la fecha de Perú', async () => {
  const m = await t.crearMedicamento({ precio: 7 }); const l = await t.crearLote(m, { stock: 10 }); const c = await t.crearCliente();
  const admin = await t.login('admin'); const hoy = fechaPeru();
  const antes = (await t.call('GET', '/api/resumen', undefined, admin)).data.ventas_hoy.numero;
  const r = await t.call('POST', '/api/ventas', { cliente_id: c.cliente_id, tipo_comprobante: 'BOLETA', items: [{ lote_id: l.lote_id, cantidad: 2 }] }, await t.login('cajero'));
  assert.equal(r.status, 201);
  const v = (await t.call('GET', `/api/ventas/${r.data.venta_id}`, undefined, admin)).data;
  assert.ok(Math.abs(minutos(v.fecha, ahoraPeru())) <= 3, `fecha ${v.fecha} frente a ${ahoraPeru()} (Perú)`);
  assert.ok(Math.abs(minutos(v.fecha, utcPared()) + 300) <= 3, 'debe ir 5 horas por detrás de UTC');
  if (v.fecha.slice(0, 10) === hoy) { // fuera del minuto de medianoche
    const rep = (await t.call('GET', `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`, undefined, admin)).data;
    assert.ok(rep.por_dia.some((d) => d.fecha === hoy && d.numero >= 1));
    assert.equal((await t.call('GET', '/api/resumen', undefined, admin)).data.ventas_hoy.numero, antes + 1);
  }
  const mov = (await t.call('GET', `/api/movimientos?lote_id=${l.lote_id}`, undefined, admin)).data;
  assert.ok(mov.every((x) => Math.abs(minutos(x.fecha, ahoraPeru())) <= 3), 'los movimientos también usan la hora de Perú');
});
