'use strict';
// Recorrido de la interfaz 2.3 con Chromium (Playwright): comprobaciones de los cambios de la versión 2.3 (compras sin
// reposición, lote sin stock mínimo, costo de compra unitario y «+ Agregar nuevo medicamento») y regresión del resto,
// con las capturas usadas en el Informe y el Manual.
// Ejecución: PORT=3116 node scripts/start-memory.js  (modo demostración, datos en memoria, SIN SQL Server)
//            node docs/evidencias/recorrido_ui_v23_capturas.js http://localhost:3116/ docs/capturas_v23/sistema
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:3116/'; const OUT = process.argv[3] || 'docs/capturas_v23/sistema';
const log = []; const ok = (name, cond, extra = '') => { log.push(`${cond ? 'OK   ' : 'FALLO'} ${name}${extra ? ' — ' + extra : ''}`); };
(async () => {
  const b = await chromium.launch(); const errs = []; let simulandoCaida = false;
  const nueva = async () => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
    p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/40[01349]|422/.test(m.text()) && !(simulandoCaida && /ERR_CONNECTION_REFUSED/.test(m.text()))) errs.push(m.text()); });
    p.on('response', (r) => { if (r.status() >= 500) errs.push(`HTTP ${r.status()} ${r.url()}`); if (r.status() === 404 && r.url().includes('/api/')) errs.push(`HTTP 404 ${r.url()}`); });
    p.on('requestfailed', (r) => { if (!r.url().includes('/api/medicamentos') || r.method() !== 'POST') errs.push(`petición fallida ${r.method()} ${r.url()}`); }); return p; };
  let p = await nueva();
  const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(900); };
  const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
  const login = async (c, k) => { await p.goto(BASE); await p.waitForSelector('#loginForm'); await p.fill('#correo', c); await p.fill('#contrasena', k); await p.click('#loginForm button[type=submit]'); await p.waitForSelector('#sidebar .nav'); await p.waitForTimeout(700); };
  const stamp = Date.now().toString(36).toUpperCase(); const sku = 'UI-' + stamp; const lote = 'L-' + stamp; const dni = String(Date.now()).slice(-8); const nombreCli = 'Cliente UI ' + stamp;

  await p.goto(BASE); await p.waitForSelector('#loginForm'); await p.waitForTimeout(800); await shot('01_login');
  await p.fill('#correo', 'admin@farmacontrol.local'); await p.fill('#contrasena', 'incorrecta'); await p.click('#loginForm button[type=submit]'); await p.waitForTimeout(700);
  ok('credenciales incorrectas muestran un mensaje', await p.locator('.formError').count() > 0); await shot('02_login_error');
  await p.fill('#contrasena', 'Admin#2026Fc'); await p.click('#loginForm button[type=submit]'); await p.waitForSelector('#sidebar .nav'); await p.waitForTimeout(900);
  ok('ingreso como administrador; nombre y rol bajo el perfil', /Ana Administradora[\s\S]*Administrador/.test(await p.locator('#perfilBtn').innerText())); await shot('03_resumen');
  ok('el menú ya no tiene Reposición', !/reposici/i.test(await p.locator('#sidebar').innerHTML()));
  await go('#/reposicion'); ok('la ruta #/reposicion lleva al Resumen sin errores', (await p.evaluate(() => location.hash)) === '#/inicio');

  await go('#/clientes'); await p.click('#new'); await p.waitForTimeout(300);
  await p.selectOption('[name=tipo_documento]', 'DNI'); await p.fill('[name=numero_documento]', dni); await p.fill('[name=nombre_razon_social]', nombreCli); await p.fill('[name=telefono]', '987654321'); await shot('04_cliente_form');
  await p.click('[data-submit]'); await p.waitForTimeout(800); await shot('05_clientes');
  ok('cliente registrado', (await p.locator(`text=${nombreCli}`).count()) === 1);
  await p.locator('[data-del]').first().click(); await p.click('.modal [data-ok]'); await p.waitForTimeout(600); await shot('05b_cliente_con_historial');
  ok('un cliente con ventas o recetas no se elimina', /No se puede eliminar/.test(await p.locator('.modal').innerText())); await p.keyboard.press('Escape');

  await go('#/medicamentos'); await p.click('#new'); await p.waitForTimeout(300);
  await p.fill('[name=sku]', sku); await p.fill('[name=nombre]', 'Medicamento UI ' + stamp); await p.fill('[name=principio_activo]', 'Paracetamol'); await p.fill('[name=presentacion]', 'Caja x 20 tabletas');
  await p.selectOption('[name=categoria_id]', { index: 1 }); await p.fill('[name=precio_venta]', '12.50'); await shot('06_medicamento_form');
  await p.click('[data-submit]'); await p.waitForTimeout(800); await p.fill('#q', sku); await p.waitForTimeout(900); await shot('07_medicamentos_busqueda');
  await p.locator('[data-lotes]').first().click(); await p.waitForTimeout(600); await p.locator('[data-newlot]').click(); await p.waitForTimeout(300);
  const vence = new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10);
  ok('el alta de lote ya no pide stock mínimo', (await p.locator('.modal [name=stock_minimo]').count()) === 0);
  await p.fill('[name=codigo_lote]', lote); await p.fill('[name=fecha_vencimiento]', vence); await shot('08_lote_form');
  await p.click('[data-submit]'); await p.waitForTimeout(800); await shot('08_lote_nuevo');
  ok('el lote creado toma el stock mínimo 5', /\b5\b/.test(await p.locator('.modal tr', { hasText: lote }).innerText()));
  await p.keyboard.press('Escape'); await p.locator('#modalRoot [data-close]').first().click().catch(() => {}); await p.waitForTimeout(300);

  await go('#/compras'); await p.waitForSelector('#nmed'); await shot('09a_compra_formulario');
  const form = await p.locator('#view .panel').first().innerText();
  ok('compras: sin «Lote existente», sin «Orden de reposición» y sin «Stock mínimo»', !/Lote existente|Orden de reposici|Stock m[ií]nimo/i.test(form));
  ok('compras: la etiqueta dice «Costo de compra unitario»', /Costo de compra unitario/.test(form) && !/Costo unitario/.test(form));
  const bs = await p.locator('#nmed').boundingBox(), bb = await p.locator('#newMed').boundingBox();
  ok('«+ Agregar nuevo medicamento» está al costado del selector', bb && bs && Math.abs(bb.y - bs.y) < 12 && bb.x > bs.x + bs.width - 2);
  await p.selectOption('#prov', { index: 0 }); await p.fill('#doc', 'FAC-UI-' + stamp);
  await p.selectOption('#nmed', { label: (await p.locator(`#nmed option:has-text("Medicamento UI ${stamp}")`).first().textContent()).trim() });
  await p.fill('#ncod', lote); await p.fill('#nven', vence); await p.fill('#cant', '40'); await p.fill('#costo', '3.50'); await p.click('#add'); await p.waitForTimeout(300); await shot('09_compra');
  ok('el detalle muestra cantidad × costo de compra unitario', /40 × S\/\s?3\.50[\s\S]*S\/\s?140\.00/.test(await p.locator('#lines').innerText()));
  await p.click('#save'); await p.waitForTimeout(1000); ok('compra registrada sobre el lote ya creado en el catálogo', /registrada[\s\S]*1 lote\(s\) ya registrado/i.test(await p.locator('#toast').innerText()));
  await p.getByText('Historial', { exact: true }).first().click().catch(() => {}); await p.waitForTimeout(700); await shot('10_compras_historial');
  await p.locator('[data-ver]').first().click(); await p.waitForTimeout(600); await shot('10b_compra_detalle');
  ok('el detalle de la compra muestra «Costo de compra unitario»', /Costo de compra unitario/i.test(await p.locator('.modal').innerText()));
  await p.locator('#modalRoot [data-close]').first().click(); await p.waitForTimeout(300);

  await go('#/venta'); await p.selectOption('#cli', { label: (await p.locator(`#cli option:has-text("${nombreCli}")`).first().textContent()).trim() });
  await p.fill('#q', sku); await p.waitForTimeout(900); await p.locator('[data-qty]').first().fill('9999'); await p.locator('[data-add]').first().click(); await p.waitForTimeout(500); await shot('11_venta_stock_excedido');
  ok('el carrito rechaza más unidades que el stock', /disponibles/i.test(await p.locator('#toast').innerText()));
  await p.locator('[data-qty]').first().fill('6'); await p.locator('[data-add]').first().click(); await p.waitForTimeout(500); await shot('12_venta_carrito');
  await p.click('#confirm'); await p.waitForTimeout(1200); await shot('13_constancia');
  ok('venta confirmada y constancia abierta', await p.locator('.receipt').count() > 0);
  await p.locator('#modalRoot [data-close]').first().click().catch(() => {}); await p.waitForTimeout(300);
  await go('#/ventas'); await shot('14_historial');
  await p.locator('[data-anular]').first().click(); await p.waitForTimeout(400); await p.fill('textarea, input[name=motivo]', 'Error de digitación (recorrido de interfaz)'); await shot('15_anular_dialogo');
  await p.click('[data-submit]'); await p.waitForTimeout(1000); await shot('16_anulada');
  ok('venta anulada en el historial', /Anulada/i.test(await p.locator('#content').innerText()));
  await go('#/movimientos'); await shot('17_movimientos'); ok('movimientos muestra el reverso', /Reverso/i.test(await p.locator('#content').innerText()));
  await go('#/medicamentos'); await p.getByText('Lotes y vencimientos').click(); await p.waitForTimeout(700); await shot('18_lotes');
  await go('#/alertas'); await shot('19_alertas');
  await go('#/reportes'); await p.getByRole('button', { name: /Generar/i }).click().catch(() => {}); await p.waitForTimeout(900); await shot('20_reportes');
  await p.click('#perfilBtn'); await p.waitForSelector('#adminUsers [data-edit]'); await p.waitForTimeout(600); await shot('21_perfil_usuarios');
  ok('el administrador gestiona usuarios desde Perfil', await p.locator('#adminUsers [data-edit]').count() >= 4);
  await go('#/auditoria'); await shot('22_auditoria'); ok('auditoría registra la anulación', /ANULADA/i.test(await p.locator('#content').innerText()));
  await go('#/recetas'); await shot('23_recetas');
  await p.click('#prefBtn'); await p.waitForSelector('.themeCard'); await p.waitForTimeout(500); await shot('25_preferencias');
  await p.click('[data-tema=oscuro]'); await p.waitForTimeout(400); await go('#/venta'); await shot('26_venta_oscuro');
  ok('el tema oscuro se aplica', (await p.evaluate(() => document.documentElement.dataset.theme)) === 'oscuro'); await p.evaluate(() => window.FCPrefs.tema('claro'));

  // Cajero: menú reducido, receta en caja, venta con receta
  p = await nueva(); await login('cajero@farmacontrol.local', 'Cajero#2026Fc'); await shot('24_menu_cajero');
  ok('el menú del cajero no incluye Reportes, Auditoría, Compras ni Reposición', !/Reportes|Auditor|Compras|Reposici/.test(await p.locator('#sidebar').innerHTML()));
  await go('#/venta'); await p.waitForSelector('#lotes table');
  const optLuis = await p.locator('#cli option', { hasText: 'Luis Paredes' }).getAttribute('value'); await p.selectOption('#cli', optLuis); await p.waitForTimeout(400);
  await p.click('#newRec'); await p.waitForSelector('#rf_num'); await p.fill('#rf_num', 'REC-UI-' + stamp.slice(-4)); await p.fill('#rf_pre', 'Dr. Interfaz');
  const d = new Date(); d.setDate(d.getDate() + 15); await p.fill('#rf_vc', d.toISOString().slice(0, 10));
  await p.selectOption('#rf_med', { index: 1 }); await p.fill('#rf_cant', '2'); await p.fill('#rf_ind', '1 cada 8 horas'); await p.click('#rf_add'); await shot('27_receta_en_caja');
  await p.click('[data-save]'); await p.waitForTimeout(700); await p.click('[data-fefo]'); await p.waitForTimeout(600); await shot('28_venta_con_receta');
  ok('el saldo de la receta se agrega al ticket', await p.locator('#cart .detailLine').count() >= 1);

  // Almacenero: compra con un medicamento nuevo registrado desde el mismo formulario (modal) y regresión de venta
  p = await nueva(); await login('almacen@farmacontrol.local', 'Almacen#2026Fc');
  ok('el almacenero no ve Reposición en el menú', !/reposici/i.test(await p.locator('#sidebar').innerHTML()));
  await go('#/compras'); await p.waitForSelector('#newMed');
  const cod2 = 'NM-' + stamp.slice(-5); const f = new Date(); f.setDate(f.getDate() + 200); const ven2 = f.toISOString().slice(0, 10);
  await p.fill('#doc', 'FAC-NM-' + stamp); await p.fill('#ncod', cod2); await p.fill('#nven', ven2); await p.fill('#cant', '25'); await p.fill('#costo', '2.80');
  const antes = await p.evaluate(() => ['#doc', '#ncod', '#nven', '#cant', '#costo', '#nmed', '#prov'].map((x) => document.querySelector(x).value).join('|'));
  await p.click('#newMed'); await p.waitForSelector('.modal [name=sku]');
  ok('el modal tiene los campos reales del medicamento', (await p.locator('.modal [name=sku], .modal [name=nombre], .modal [name=principio_activo], .modal [name=presentacion], .modal [name=categoria_id], .modal [name=precio_venta], .modal [name=proveedor_id], .modal [name=requiere_receta]').count()) === 8);
  ok('el proveedor de la compra se propone como habitual', (await p.inputValue('.modal [name=proveedor_id]')) === (await p.inputValue('#prov')));
  await p.fill('.modal [name=sku]', 'MED-OME-20'); await p.fill('.modal [name=nombre]', 'Omeprazol 20 mg'); await p.fill('.modal [name=principio_activo]', 'Omeprazol');
  await p.fill('.modal [name=presentacion]', 'Caja x 14 cápsulas'); await p.selectOption('.modal [name=categoria_id]', { index: 1 }); await p.fill('.modal [name=precio_venta]', '18.90');
  await shot('33_nuevo_medicamento_modal');
  await p.click('.modal [data-close]:not([aria-label])'); await p.waitForTimeout(300);
  const tras = await p.evaluate(() => ['#doc', '#ncod', '#nven', '#cant', '#costo', '#nmed', '#prov'].map((x) => document.querySelector(x).value).join('|'));
  ok('cerrar el modal sin guardar no altera el formulario de la compra', antes === tras);
  await p.click('#newMed'); await p.waitForSelector('.modal [name=sku]'); await p.click('.modal [data-submit]'); await p.waitForTimeout(400);
  ok('modal vacío: muestra los campos obligatorios y no guarda', /obligatorio/i.test(await p.locator('.modal .formError').innerText()) && (await p.locator('.modal').count()) === 1);
  await p.fill('.modal [name=sku]', 'MED-001'); await p.fill('.modal [name=nombre]', 'Duplicado UI'); await p.fill('.modal [name=presentacion]', 'Caja x 10');
  await p.selectOption('.modal [name=categoria_id]', { index: 1 }); await p.fill('.modal [name=precio_venta]', '5'); await p.click('.modal [data-submit]'); await p.waitForTimeout(600);
  ok('SKU duplicado: el servidor lo rechaza y el modal sigue abierto', /SKU/.test(await p.locator('.modal .formError').innerText())); await shot('34_nuevo_medicamento_error');
  simulandoCaida = true; await p.route('**/api/medicamentos', (r) => (r.request().method() === 'POST' ? r.abort('connectionrefused') : r.continue()));
  await p.fill('.modal [name=sku]', 'UI2-' + stamp); await p.click('.modal [data-submit]'); await p.waitForTimeout(600);
  ok('servidor sin respuesta: mensaje claro y el modal conserva los datos', /No se pudo conectar/.test(await p.locator('.modal .formError').innerText()) && (await p.inputValue('.modal [name=nombre]')) === 'Duplicado UI'); await shot('36_nuevo_medicamento_sin_conexion');
  await p.unroute('**/api/medicamentos'); await p.waitForTimeout(200); simulandoCaida = false;
  const nombreNuevo = 'Omeprazol UI ' + stamp.slice(-4);
  await p.fill('.modal [name=nombre]', nombreNuevo); await p.fill('.modal [name=principio_activo]', 'Omeprazol'); await p.fill('.modal [name=presentacion]', 'Caja x 14 cápsulas'); await p.fill('.modal [name=precio_venta]', '18.90');
  await p.click('.modal [data-submit]'); await p.waitForTimeout(800);
  ok('al guardar se cierra el modal', (await p.locator('.modal').count()) === 0);
  const sel = await p.evaluate(() => document.querySelector('#nmed').selectedOptions[0].textContent);
  ok('el medicamento nuevo queda seleccionado', sel.includes(nombreNuevo), sel);
  const desp = await p.evaluate(() => ['#doc', '#ncod', '#nven', '#cant', '#costo', '#prov'].map((x) => document.querySelector(x).value).join('|'));
  ok('se conservan los datos ya escritos del lote y de la compra', antes.split('|').filter((_, i) => i !== 5).join('|') === desp);
  await shot('35_medicamento_seleccionado');
  await p.click('#add'); await p.waitForTimeout(300); await shot('31_compra_lote_nuevo');
  await p.click('#save'); await p.waitForTimeout(900); ok('compra con el medicamento nuevo registrada (1 lote nuevo)', /registrada[\s\S]*1 lote\(s\) nuevo/i.test(await p.locator('#toast').innerText()));
  await go('#/medicamentos'); await p.fill('#q', nombreNuevo); await p.waitForTimeout(900);
  ok('el inventario muestra 25 unidades del medicamento nuevo', /25/.test(await p.locator('#tbl tr', { hasText: nombreNuevo }).innerText()));
  await go('#/alertas'); await p.waitForTimeout(400); ok('alertas de stock y vencimiento cargan', /Stock bajo|Por vencer|Vencido|Agotado/i.test(await p.locator('#content').innerText()));
  await go('#/movimientos'); ok('movimientos muestra la entrada de la compra', new RegExp(nombreNuevo).test(await p.locator('#content').innerText()));
  // Tema oscuro y móvil en compras
  await p.evaluate(() => window.FCPrefs.tema('oscuro')); await go('#/compras'); await p.waitForSelector('#newMed'); await shot('38_compra_oscuro');
  ok('compras en tema oscuro', (await p.evaluate(() => document.documentElement.dataset.theme)) === 'oscuro'); await p.evaluate(() => window.FCPrefs.tema('claro'));
  await p.setViewportSize({ width: 390, height: 844 }); await go('#/compras'); await p.waitForSelector('#newMed'); await p.locator('#newMed').scrollIntoViewIfNeeded(); await shot('37_compra_movil');
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); const bm = await p.locator('#newMed').boundingBox(); const sm = await p.locator('#nmed').boundingBox();
  ok('móvil (390 px): sin desplazamiento horizontal y el botón pasa debajo del selector', sw <= 390 && bm.y > sm.y + sm.height - 2, `scrollWidth ${sw}`);
  await p.click('#newMed'); await p.waitForSelector('.modal [name=sku]'); await shot('39_nuevo_medicamento_movil');
  ok('móvil: el modal cabe en la pantalla', (await p.evaluate(() => document.documentElement.scrollWidth)) <= 390); await p.keyboard.press('Escape');

  // Cajero: vende el medicamento comprado (regresión de ventas después de la compra)
  p = await nueva(); await login('cajero@farmacontrol.local', 'Cajero#2026Fc'); await go('#/venta'); await p.waitForSelector('#lotes table');
  await p.fill('#q', nombreNuevo); await p.waitForTimeout(900); await p.locator('[data-qty]').first().fill('2'); await p.locator('[data-add]').first().click(); await p.waitForTimeout(400);
  await p.click('#confirm'); await p.waitForTimeout(1200); ok('venta del medicamento nuevo después de la compra', await p.locator('.receipt').count() > 0);

  // Químico farmacéutico: sin Compras ni Reposición
  p = await nueva(); await login('quimico@farmacontrol.local', 'Quimico#2026Fc');
  ok('el químico farmacéutico no ve Compras ni Reposición', !/Compras|reposici/i.test(await p.locator('#sidebar').innerHTML()));
  await go('#/compras'); ok('el químico no puede abrir Compras (vuelve al Resumen)', (await p.evaluate(() => location.hash)) === '#/inicio');

  ok('sin errores de JavaScript inesperados', errs.length === 0, errs.join(' | ').slice(0, 300));
  console.log(log.join('\n')); await b.close();
  if (log.some((l) => l.startsWith('FALLO'))) process.exitCode = 1;
})().catch((e) => { console.log(log.join('\n')); console.error('ERROR', e.message); process.exit(1); });
