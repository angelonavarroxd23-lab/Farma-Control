'use strict';
// Recorrido de la interfaz para la revisión del 30-nov-2026 (7 requerimientos) con Chromium (Playwright).
// Reproduce el caso del enunciado: una venta de las 23:30 del 30-nov en Perú, con el SERVIDOR en UTC y el NAVEGADOR
// en Tokio (ambos ya en el 1-dic), debe verse el 30-nov a las 23:30 en el historial, los reportes y las exportaciones.
// Ejecución (modo demostración en memoria, sin SQL Server; arranca su propio servidor en el puerto 3120):
//   TZ=UTC node docs/evidencias/recorrido_ui_revision_30nov.js docs/capturas_revision_30nov
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { start } = require('../../server');
const { config } = require('../../config/config');
const { fechaPeru, ahoraPeru } = require('../../models/fecha');

const OUT = process.argv[2] || 'docs/capturas_revision_30nov';
const PUERTO = 3120; const BASE = `http://localhost:${PUERTO}/`;
const log = []; const ok = (n, c, x = '') => log.push(`${c ? 'OK   ' : 'FALLO'} ${n}${x ? ' — ' + x : ''}`);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await start({ ...config, driver: 'memory', port: PUERTO, serveFrontend: true, corsOrigin: '', jwtSecret: 'recorrido-solo-para-pruebas-0123456789abcdef', tokenTtlMinutes: 60 });
  const api = async (m, u, body, tk) => { const r = await fetch(`http://127.0.0.1:${PUERTO}${u}`, { method: m, headers: { 'Content-Type': 'application/json', ...(tk ? { Authorization: `Bearer ${tk}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json().catch(() => null) }; };
  const tok = async (c, k) => (await api('POST', '/api/auth/login', { correo: c, contrasena: k })).data.token;

  // Caso del enunciado: venta registrada y luego fijada a las 23:30 del día de hoy en Perú (venta y su movimiento).
  const hoy = fechaPeru(); const v2330 = `${hoy} 23:30:00`;
  const cajeroTk = await tok('cajero@farmacontrol.local', 'Cajero#2026Fc');
  const lote = (await api('GET', '/api/lotes', null, cajeroTk)).data.find((l) => !l.vencido && l.stock_actual >= 3);
  const cli = (await api('GET', '/api/clientes', null, cajeroTk)).data.find((c) => c.tipo_documento === 'DNI');
  const venta = (await api('POST', '/api/ventas', { cliente_id: cli.cliente_id, tipo_comprobante: 'BOLETA', items: [{ lote_id: lote.lote_id, cantidad: 1 }] }, cajeroTk)).data;
  await srv.store.update('Venta', venta.venta_id, { fecha: v2330 });
  for (const m of await srv.store.list('MovimientoStock', { venta_id: venta.venta_id })) await srv.store.update('MovimientoStock', m.movimiento_id, { fecha: v2330 });
  const comp = (await api('GET', `/api/ventas/${venta.venta_id}`, null, await tok('admin@farmacontrol.local', 'Admin#2026Fc'))).data.numero_comprobante;
  log.push(`Contexto: hora de Perú ${ahoraPeru()} · servidor TZ=${process.env.TZ || '(sistema)'} (${new Date().toISOString().slice(0, 16)} UTC) · navegador Asia/Tokyo · venta ${comp} fijada a ${v2330}`);

  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tokyo', acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/40[0139]|409|422/.test(m.text())) errs.push(m.text()); });
  p.on('response', (r) => { if (r.status() >= 500) errs.push(`HTTP ${r.status()} ${r.url()}`); });
  const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(800); };
  const shot = (n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
  const login = async (c, k) => { await p.goto(BASE); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.goto(BASE); await p.waitForSelector('#loginForm'); await p.fill('#correo', c); await p.fill('#contrasena', k); await p.click('#loginForm button[type=submit]'); await p.waitForSelector('#sidebar a.nav'); await p.waitForTimeout(500); };
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);

  await login('admin@farmacontrol.local', 'Admin#2026Fc');
  // 1 y 2: sin reposición y sin stock mínimo en los lotes existentes
  ok('R2 el menú no tiene «Reposición»', !/reposici/i.test(await p.locator('#sidebar').innerHTML()));
  await go('#/reposicion'); ok('R2 la ruta #/reposicion vuelve al Resumen (sin enlace roto)', (await p.evaluate(() => location.hash)) === '#/inicio');
  await go('#/medicamentos'); await p.click('[data-tab=lotes]'); await p.waitForTimeout(700);
  const cab = await p.locator('#tbl thead').innerText();
  ok('R1 «Lotes y vencimientos» sin columna de stock mínimo ni de orden de reposición', !/m[ií]nimo|orden|reposici/i.test(cab), cab.replace(/\s+/g, ' '));
  await p.locator('#tbl [data-edit]').first().click(); await p.waitForSelector('.modal'); await p.waitForTimeout(400); // fin de la animación del modal
  const ed = await p.locator('.modal').innerText();
  ok('R1 «Editar lote» ya no tiene «Stock mínimo (umbral de alerta)»', !/m[ií]nimo|umbral|orden de reposici/i.test(ed) && (await p.locator('.modal [name=stock_minimo]').count()) === 0);
  await shot('01_editar_lote_sin_stock_minimo');
  await p.click('.modal [data-submit]'); await p.waitForTimeout(600); ok('R1 el lote se guarda solo con la fecha de vencimiento', (await p.locator('.modal').count()) === 0 && /actualizado/i.test(await p.locator('#toast').innerText()));
  await p.click('[data-tab=med]'); await p.waitForTimeout(600); await p.locator('[data-lotes]').first().click(); await p.waitForSelector('.modal');
  ok('R1 lotes del medicamento: sin columna ni texto de stock mínimo', !/m[ií]nimo/i.test(await p.locator('.modal').innerText()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await go('#/alertas'); ok('R1 Alertas sin columna «Mínimo»; la alerta de stock bajo sigue funcionando', !/M[ií]nimo/.test(await p.locator('#tbl thead').innerText()) && /Stock bajo/.test(await p.locator('#content').innerText()));
  await shot('02_alertas');

  // 4: Nuevo lote con «+ Agregar nuevo medicamento»
  await go('#/medicamentos'); await p.click('[data-tab=lotes]'); await p.waitForSelector('#newLote'); await p.click('#newLote'); await p.waitForSelector('#nl_med');
  const s1 = await p.locator('#nl_med').boundingBox(), b1 = await p.locator('#nl_newMed').boundingBox();
  ok('R4 «+ Agregar nuevo medicamento» al costado del selector', !!b1 && Math.abs(b1.y - s1.y) < 12 && b1.x > s1.x + s1.width - 2);
  ok('R1 el formulario de nuevo lote no pide stock mínimo ni orden', !/m[ií]nimo|orden de reposici/i.test(await p.locator('.modal').innerText()));
  const codL = 'NL-' + stamp; const vence = (() => { const d = new Date(`${hoy}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 300); return d.toISOString().slice(0, 10); })();
  await p.fill('#nl_cod', codL); await p.fill('#nl_ven', vence);
  await p.click('#nl_newMed'); await p.waitForSelector('.modal [name=sku]');
  await p.locator('.modal [data-submit]').last().click(); await p.waitForTimeout(300);
  ok('R4 el modal valida los campos obligatorios', /obligatorio/i.test(await p.locator('.modal .formError').last().innerText()));
  await p.fill('.modal [name=sku]', 'MED-001'); await p.fill('.modal [name=nombre]', 'Duplicado'); await p.fill('.modal [name=presentacion]', 'Caja x 10'); await p.selectOption('.modal [name=categoria_id]', { index: 1 }); await p.fill('.modal [name=precio_venta]', '5');
  await p.locator('.modal [data-submit]').last().click(); await p.waitForTimeout(500);
  ok('R4 SKU duplicado: el servidor lo rechaza y no se crea otro medicamento', /SKU/.test(await p.locator('.modal .formError').last().innerText()));
  const nom = 'Losartán Rev ' + stamp; await p.fill('.modal [name=sku]', 'REV-' + stamp); await p.fill('.modal [name=nombre]', nom);
  await shot('03_nuevo_lote_modal_medicamento');
  await p.locator('.modal [data-submit]').last().click(); await p.waitForTimeout(600);
  ok('R4 el medicamento nuevo queda seleccionado y se conservan código y vencimiento', (await p.evaluate(() => document.querySelector('#nl_med').selectedOptions[0].textContent)).includes(nom) && (await p.inputValue('#nl_cod')) === codL && (await p.inputValue('#nl_ven')) === vence);
  await shot('04_nuevo_lote_medicamento_seleccionado');
  await p.locator('.modal [data-submit]').click(); await p.waitForTimeout(700);
  ok('R4 el lote se crea y aparece en la lista', (await p.locator('#tbl tr', { hasText: codL }).count()) === 1);

  // 3: Costo de compra unitaria
  await go('#/compras'); await p.waitForSelector('#nmed'); const form = await p.locator('#view .panel').first().innerText();
  ok('R3 el formulario dice «Costo de compra unitaria» (y no «Costo unitario»)', /Costo de compra unitaria/.test(form) && !/Costo unitario|compra unitario/.test(form));
  ok('R2/R1 compras sin «Lote existente», «Orden de reposición» ni «Stock mínimo»', !/Lote existente|Orden de reposici|Stock m[ií]nimo/i.test(form));
  await p.selectOption('#nmed', { label: (await p.locator(`#nmed option:has-text("${nom}")`).first().textContent()).trim() });
  await p.fill('#doc', 'FAC-REV-' + stamp); await p.fill('#ncod', codL); await p.fill('#nven', vence); await p.fill('#cant', '12'); await p.fill('#costo', '2.50'); await p.click('#add'); await p.waitForTimeout(300);
  ok('R3 el detalle muestra cantidad × costo de compra unitaria (cálculo sin cambios)', /12 × S\/\s?2\.50 \(costo de compra unitaria\)[\s\S]*S\/\s?30\.00/.test(await p.locator('#lines').innerText()));
  await shot('05_compra_costo_de_compra_unitaria');
  await p.click('#save'); await p.waitForTimeout(900);
  await p.getByText('Historial', { exact: true }).first().click().catch(() => {}); await p.waitForTimeout(600); await p.locator('[data-ver]').first().click(); await p.waitForTimeout(500);
  const detCompra = await p.locator('.modal').innerText(); // los encabezados de tabla se muestran en mayúsculas por CSS
  ok('R3 el detalle de la compra muestra la columna «Costo de compra unitaria»', /Costo de compra unitaria/i.test(detCompra) && !/costo unitario|compra unitario\b/i.test(detCompra));
  await shot('05b_detalle_compra');
  await p.locator('#modalRoot [data-close]').first().click(); await p.waitForTimeout(200);

  // 5: Nuevo cliente desde el ticket de venta
  await go('#/venta'); await p.waitForSelector('#lotes table'); await p.fill('#q', nom); await p.waitForTimeout(800);
  await p.locator('[data-qty]').first().fill('2'); await p.locator('[data-add]').first().click(); await p.waitForTimeout(300);
  const carrito = await p.locator('#cart').innerText(); const sc = await p.locator('#cli').boundingBox(), bc = await p.locator('#newCli').boundingBox();
  ok('R5 «+ Nuevo cliente» junto al selector de clientes del ticket', !!bc && Math.abs(bc.y - sc.y) < 40);
  const totCli = (await api('GET', '/api/clientes', null, cajeroTk)).data.length;
  await p.fill('#cliQ', String(cli.numero_documento)); await p.waitForTimeout(200);
  const filtrados = await p.locator('#cli option').allInnerTexts();
  ok('Buscador de clientes: por documento muestra el cliente y reduce la lista', filtrados.some((t) => t.includes(String(cli.numero_documento))) && filtrados.length < totCli, `${filtrados.length} de ${totCli}`);
  await p.fill('#cliQ', cli.nombre_razon_social.slice(0, 6)); await p.waitForTimeout(200);
  ok('Buscador de clientes: por nombre', (await p.locator('#cli option').allInnerTexts()).some((t) => t.includes(cli.nombre_razon_social)));
  await p.fill('#cliQ', ''); await p.waitForTimeout(200); ok('Buscador vacío: vuelven todos los clientes', (await p.locator('#cli option').count()) === totCli);
  const num = (t) => parseFloat(String(t).replace(/[^0-9.]/g, ''));
  const tb = num(await p.locator('#base').innerText()), ti = num(await p.locator('#igv').innerText()), tt = num(await p.locator('#total').innerText());
  ok('Ticket: IGV 18 % desglosado (base + IGV = total)', Math.abs(tb + ti - tt) < 0.011 && Math.abs(ti - tb * 0.18) < 0.011 && tt > 0, `base ${tb} · IGV ${ti} · total ${tt}`);
  await shot('5b_ticket_igv_buscador');
  await p.click('#newCli'); await p.waitForSelector('.modal [name=numero_documento]');
  await p.fill('.modal [name=numero_documento]', '123'); await p.fill('.modal [name=nombre_razon_social]', 'X'); await p.click('.modal [data-submit]'); await p.waitForTimeout(300);
  ok('R5 DNI inválido se rechaza en el formulario', /8 dígitos/.test(await p.locator('.modal .formError').innerText()));
  const antesCli = (await api('GET', '/api/clientes?q=12345678', null, cajeroTk)).data.length;
  await p.fill('.modal [name=numero_documento]', '12345678'); await p.fill('.modal [name=nombre_razon_social]', 'Duplicado Rev'); await p.click('.modal [data-submit]'); await p.waitForTimeout(500);
  ok('R5 documento ya registrado: el servidor lo rechaza, el modal sigue abierto y no se duplica', /Ya existe|registrad/i.test(await p.locator('.modal .formError').innerText()) && (await p.locator('.modal').count()) === 1 && (await api('GET', '/api/clientes?q=12345678', null, cajeroTk)).data.length === antesCli);
  await shot('06_nuevo_cliente_duplicado');
  const dni = String(Date.now()).slice(-8); const nomC = 'Cliente Rev ' + stamp;
  await p.fill('.modal [name=numero_documento]', dni); await p.fill('.modal [name=nombre_razon_social]', nomC); await p.click('.modal [data-submit]'); await p.waitForTimeout(600);
  ok('R5 el cliente nuevo queda seleccionado y el carrito se conserva', (await p.evaluate(() => document.querySelector('#cli').selectedOptions[0].textContent)).includes(nomC) && (await p.locator('#cart').innerText()) === carrito);
  await shot('07_venta_cliente_seleccionado');
  await p.click('#confirm'); await p.waitForTimeout(1000); ok('R5 la venta se registra para el cliente nuevo', (await p.locator('.receipt').count()) > 0 && new RegExp(nomC).test(await p.locator('.receipt').innerText()));
  ok('Constancia: IGV desglosado y total que incluye IGV', /IGV \(18 %\)/.test(await p.locator('.receipt').innerText()) && /incluye IGV/.test(await p.locator('.receipt').innerText()));
  await p.locator('#modalRoot [data-close]').first().click().catch(() => {});

  // 6: Reportes de gestión en hora de Perú (navegador en Tokio, servidor en UTC)
  const [y, mo, d] = hoy.split('-'); const ddmm = `${d}/${mo}`;
  await go('#/reportes'); await p.waitForSelector('#gen:not(:empty)');
  ok('R6 «Hasta» es hoy en Perú y «Desde» el día 1 del mes de Perú', (await p.inputValue('#a')) === hoy && (await p.inputValue('#d')) === `${y}-${mo}-01`, `${await p.inputValue('#d')} → ${await p.inputValue('#a')}`);
  const gen = await p.locator('#gen').innerText();
  ok('R6 fecha de generación del reporte en hora de Perú', gen.includes(`Generado el ${d}/${mo}/${y}`) && /hora de Perú/.test(gen), gen);
  ok('R6 la venta de las 23:30 figura en el día de Perú (no en el día siguiente)', new RegExp(ddmm).test(await p.locator('.chart').innerText()) && !new RegExp(`Sem\\.|\\b0?1/12`).test(await p.locator('.chart').innerText()));
  ok('R6 comparación con el periodo anterior visible', (await p.locator('#comparacion').count()) === 1 && /Periodo anterior/.test(await p.locator('#comparacion').innerText()));
  ok('Reportes: el periodo que llega a hoy indica la hora de corte (hora de Perú)', /Incluye hoy: operaciones registradas hasta las \d{2}:\d{2} \(hora de Perú\)/.test(await p.locator('#gen').innerText()));
  ok('Reportes: la compra registrada hoy aparece en «Compras registradas en el periodo»', (await p.locator('#compras').innerText()).includes('FAC-REV-' + stamp) && /Compras registradas/.test(await p.locator('#out .stat').nth(4).innerText()));
  await shot('08_reportes_dia'); await p.screenshot({ path: path.join(OUT, '08b_reportes_comparacion.png'), fullPage: true });
  await p.selectOption('#ag', 'semana'); await p.waitForTimeout(600);
  ok('R6 agrupación por semana', /Ventas por semana/.test(await p.locator('#chartTitle').innerText()) && /Sem\./.test(await p.locator('.chart').innerText()));
  await shot('09_reportes_semana');
  await p.selectOption('#ag', 'mes'); await p.waitForTimeout(600);
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  ok('R6 agrupación por mes', /Ventas por mes/.test(await p.locator('#chartTitle').innerText()) && new RegExp(`${meses[Number(mo) - 1]} ${y}`).test(await p.locator('.chart').innerText()));
  await shot('10_reportes_mes');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-csv=ventas]')]);
  const ruta = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(ruta); const csv = fs.readFileSync(ruta, 'utf8');
  ok('R6 CSV de ventas: nombre con el periodo y la venta con su hora de Perú', dl.suggestedFilename() === `ventas_${y}-${mo}-01_a_${hoy}.csv` && csv.includes(`${comp},${v2330}`), dl.suggestedFilename());
  fs.unlinkSync(ruta);
  await go('#/ventas'); await p.waitForTimeout(600);
  ok('R6 historial: la venta se muestra el día de Perú a las 23:30', new RegExp(`${d}/${mo}/${y} 23:30`).test(await p.locator('#content tbody tr', { hasText: comp }).innerText()));
  await shot('11_historial_23_30');
  await go('#/movimientos'); await p.waitForTimeout(600);
  ok('R6 movimientos: la salida de esa venta figura a las 23:30 del día de Perú', new RegExp(`${d}/${mo}/${y} 23:30`).test(await p.locator('#content tbody tr', { hasText: comp }).first().innerText()));

  // Regresión rápida con los demás perfiles
  await login('cajero@farmacontrol.local', 'Cajero#2026Fc'); ok('cajero: sin Reportes, Compras ni Reposición en el menú', !/Reportes|Compras|Reposici/.test(await p.locator('#sidebar').innerHTML()));
  await login('almacen@farmacontrol.local', 'Almacen#2026Fc'); ok('almacenero: Compras disponible y sin Reposición', /Compras/.test(await p.locator('#sidebar').innerHTML()) && !/Reposici/.test(await p.locator('#sidebar').innerHTML()));
  ok('sin errores de JavaScript ni respuestas 5xx', errs.length === 0, errs.join(' | ').slice(0, 300));

  await b.close(); await srv.close();
  const fallos = log.filter((l) => l.startsWith('FALLO')).length;
  log.push(`\n${log.length - fallos - 1} comprobaciones aprobadas, ${fallos} fallidas.`);
  fs.writeFileSync(path.join(OUT, '..', 'evidencias', 'recorrido_ui_revision_30nov.txt'), log.join('\n') + '\n');
  console.log(log.join('\n'));
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
