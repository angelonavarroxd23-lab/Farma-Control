import { api, qs } from '../api.js';
import { h, money, title, fdate, table, badge, estadoLote, formDialog, confirmDialog, modal, toast, debounce, today, ALERTA } from '../ui.js';
import { medFields, validarMedicamento, nuevoMedicamentoDialog } from './medicamentoForm.js';

// CU-03 Consultar medicamentos y CU-08 Gestionar medicamentos, lotes, categorías y presentaciones.
export async function render(el, ctx) {
  const canW = ctx.can('catalogo:write');
  let tab = 'med';
  el.innerHTML = title('Medicamentos y lotes', 'Catálogo, existencias por lote y fechas de vencimiento.') + `
  <div class="tabs" role="tablist"><button class="tab active" data-tab="med" role="tab">Medicamentos</button><button class="tab" data-tab="lotes" role="tab">Lotes y vencimientos</button><button class="tab" data-tab="cat" role="tab">Categorías</button></div><div id="view"></div>`;
  const $ = (s) => el.querySelector(s);
  const view = () => $('#view');

  async function showMed() {
    view().innerHTML = `<div class="panel"><div class="actions"><div class="filters"><input class="input" id="q" placeholder="Buscar por nombre, SKU o principio activo…" aria-label="Buscar medicamento"><select class="input" id="cat" aria-label="Filtrar por categoría"></select></div>${canW ? '<button class="btn primary" id="new">+ Nuevo medicamento</button>' : ''}</div><div id="tbl"></div></div>`;
    const cats = await api.get('/api/categorias');
    const provs = canW ? await api.get('/api/proveedores').catch(() => []) : [];
    $('#cat').innerHTML = '<option value="">Todas las categorías</option>' + cats.map((c) => `<option value="${c.categoria_id}">${h(c.nombre)}</option>`).join('');
    async function load() {
      const rows = await api.get('/api/medicamentos' + qs({ q: $('#q').value, categoria_id: $('#cat').value }));
      $('#tbl').innerHTML = table([
        { label: 'SKU', key: 'sku' }, { label: 'Medicamento', html: (m) => `<b>${h(m.nombre)}</b><br><span class="muted">${h(m.principio_activo || '')}</span>` },
        { label: 'Presentación', key: 'presentacion' }, { label: 'Categoría', key: 'categoria' }, { label: 'Proveedor habitual', html: (m) => (m.proveedor ? h(m.proveedor) : '<span class="muted">—</span>') },
        { label: 'Precio', num: true, html: (m) => money(m.precio_venta) },
        { label: 'Stock vendible', num: true, html: (m) => `<b>${m.stock_vendible}</b>${m.stock_vencido ? `<br><span class="badge error">${m.stock_vencido} vencidas</span>` : ''}` },
        { label: 'Estado', html: (m) => `${m.activo ? badge('Activo') : badge('Inactivo', 'muted')} ${m.requiere_receta ? badge('Con receta', 'alert') : ''}` },
        { label: '', html: (m) => `<div class="rowButtons"><button class="btn small" data-lotes="${m.medicamento_id}">Lotes (${m.lotes})</button>${canW ? `<button class="btn small" data-edit="${m.medicamento_id}">Editar</button>` : ''}</div>` }], rows, 'No se encontraron medicamentos.');
      view().__rows = rows;
    }
    $('#q').addEventListener('input', debounce(load)); $('#cat').addEventListener('change', load);
    $('#new')?.addEventListener('click', () => formDialog({ title: 'Nuevo medicamento', fields: medFields(cats, provs), values: { activo: true }, wide: true,
      onSubmit: async (v) => { await api.post('/api/medicamentos', validarMedicamento(v, cats)); toast('Medicamento registrado.'); await load(); } }));
    view().onclick = (e) => {
      const ed = e.target.closest('[data-edit]'); const lo = e.target.closest('[data-lotes]');
      if (ed) { const m = view().__rows.find((x) => x.medicamento_id === Number(ed.dataset.edit)); formDialog({ title: `Editar ${m.nombre}`, fields: medFields(cats, provs), values: m, wide: true,
        onSubmit: async (v) => { await api.patch(`/api/medicamentos/${m.medicamento_id}`, validarMedicamento(v, cats)); toast('Medicamento actualizado.'); await load(); } }); }
      if (lo) lotesDeMedicamento(Number(lo.dataset.lotes), load);
    };
    await load();
  }

  // Versión 2.3: el lote se crea sin pedir el stock mínimo; toma el valor predeterminado (5) y se ajusta al editarlo.
  const loteFields = () => [{ name: 'codigo_lote', label: 'Código de lote', req: true, max: 60 },
    { name: 'fecha_vencimiento', label: 'Fecha de vencimiento', type: 'date', req: true }];

  async function lotesDeMedicamento(id, after) {
    const m = await api.get(`/api/medicamentos/${id}`);
    const body = () => `<p class="muted">${h(m.presentacion)} · ${m.requiere_receta ? 'requiere receta' : 'venta libre'}. Un lote nuevo empieza con stock 0; sus unidades ingresan al registrar una compra con el mismo código y fecha de vencimiento (el lote también puede crearse directamente desde Compras). Su stock mínimo de alerta es 5 y se ajusta en Lotes y vencimientos › Editar.</p>${table([
      { label: 'Lote', key: 'codigo_lote' }, { label: 'Vencimiento', val: (l) => fdate(l.fecha_vencimiento) }, { label: 'Stock', num: true, key: 'stock_actual' }, { label: 'Mínimo', num: true, key: 'stock_minimo' }, { label: 'Proveedor', html: (l) => (l.proveedor ? h(l.proveedor) : '<span class="muted">—</span>') }, { label: 'Estado', html: estadoLote }], m.lotes, 'Este medicamento aún no tiene lotes.')}`;
    const mm = modal({ title: m.nombre, wide: true, body: `<div id="lb">${body()}</div>`, footer: `<button class="btn" data-close>Cerrar</button>${canW ? '<button class="btn primary" data-newlot>+ Nuevo lote</button>' : ''}`, onClose: after });
    mm.el.querySelector('[data-newlot]')?.addEventListener('click', () => formDialog({ title: `Nuevo lote de ${m.nombre}`, fields: loteFields(), submitLabel: 'Crear lote',
      onSubmit: async (v) => { await api.post('/api/lotes', { ...v, medicamento_id: id }); toast('Lote creado con stock 0. Para ingresar unidades registre una compra con el mismo código y vencimiento.');
        const f = await api.get(`/api/medicamentos/${id}`); m.lotes = f.lotes; mm.el.querySelector('#lb').innerHTML = body(); } }));
  }

  async function showLotes() {
    view().innerHTML = `<div class="panel"><div class="actions"><div class="filters"><input class="input" id="q" placeholder="Buscar por medicamento, SKU o lote…" aria-label="Buscar lote"><select class="input" id="al" aria-label="Filtrar por estado"><option value="">Todos los estados</option>${Object.entries(ALERTA).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></div>${canW ? '<button class="btn primary" id="newLote">+ Nuevo lote</button>' : ''}</div><div id="tbl"></div></div>`;
    async function load() {
      const rows = await api.get('/api/lotes' + qs({ q: $('#q').value, alerta: $('#al').value }));
      $('#tbl').innerHTML = table([
        { label: 'Medicamento', html: (l) => `<b>${h(l.medicamento)}</b><br><span class="muted">${h(l.sku)}</span>` }, { label: 'Lote', key: 'codigo_lote' },
        { label: 'Vencimiento', html: (l) => `${fdate(l.fecha_vencimiento)}<br><span class="muted">${l.vencido ? 'vencido' : `en ${l.dias_para_vencer} días`}</span>` },
        { label: 'Stock', num: true, html: (l) => `<b>${l.stock_actual}</b>` }, { label: 'Mínimo', num: true, key: 'stock_minimo' }, { label: 'Proveedor', html: (l) => (l.proveedor ? h(l.proveedor) : '<span class="muted">—</span>') }, { label: 'Estado', html: estadoLote },
        { label: '', html: (l) => canW ? `<button class="btn small" data-edit="${l.lote_id}">Editar</button>` : '' }], rows, 'No hay lotes para el criterio indicado.');
      view().__rows = rows;
    }
    $('#q').addEventListener('input', debounce(load)); $('#al').addEventListener('change', load);
    $('#newLote')?.addEventListener('click', () => nuevoLote(load).catch((x) => toast(x.message, 'error')));
    view().onclick = (e) => { const ed = e.target.closest('[data-edit]'); if (!ed) return;
      const l = view().__rows.find((x) => x.lote_id === Number(ed.dataset.edit));
      formDialog({ title: `Editar lote ${l.codigo_lote}`, fields: [{ name: 'fecha_vencimiento', label: 'Fecha de vencimiento', type: 'date', req: true }, { name: 'stock_minimo', label: 'Stock mínimo (umbral de alerta)', type: 'number', min: 0, req: true, hint: 'Con esta cantidad o menos, el lote aparece en Alertas como stock bajo.' }], values: l,
        onSubmit: async (v) => { await api.patch(`/api/lotes/${l.lote_id}`, v); toast('Lote actualizado.'); await load(); } }); };
    await load();
  }

  // Nuevo lote con selección del medicamento y, a su costado, «+ Agregar nuevo medicamento» (versión 2.3). El medicamento
  // creado queda seleccionado y no se pierden el código ni el vencimiento ya escritos. El stock inicia en 0 y el mínimo en 5.
  async function nuevoLote(after) {
    const meds = (await api.get('/api/medicamentos?activo=true')).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const opts = () => `<option value="">Seleccionar medicamento…</option>${meds.map((m) => `<option value="${m.medicamento_id}">${h(m.nombre)} — ${h(m.presentacion)}</option>`).join('')}`;
    const mm = modal({ title: 'Nuevo lote', wide: true, body: `<form novalidate class="formGrid"><div data-error></div>
      <div class="field" style="grid-column:1/-1"><label for="nl_med">Medicamento *</label><div class="inlineRow medRow"><select class="input" id="nl_med" required>${opts()}</select><button class="btn small" type="button" id="nl_newMed">+ Agregar nuevo medicamento</button></div></div>
      <div class="field"><label for="nl_cod">Código de lote *</label><input class="input" id="nl_cod" maxlength="60" required></div>
      <div class="field"><label for="nl_ven">Fecha de vencimiento *</label><input class="input" id="nl_ven" type="date" min="${today()}" required></div>
      <span class="hint" style="grid-column:1/-1">El lote empieza con stock 0 y stock mínimo de alerta 5 (se ajusta con Editar). Las unidades ingresan al registrar una compra con el mismo código y vencimiento.</span></form>`,
      footer: '<button class="btn" data-close type="button">Cancelar</button><button class="btn primary" data-submit type="button">Crear lote</button>' });
    const q = (s) => mm.el.querySelector(s);
    q('#nl_newMed').addEventListener('click', () => nuevoMedicamentoDialog({ proveedorId: null, onCreated: async (m) => {
      meds.push(m); meds.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); q('#nl_med').innerHTML = opts(); q('#nl_med').value = String(m.medicamento_id); q('#nl_cod').focus(); } }));
    const enviar = async () => {
      const btn = q('[data-submit]'); const box = q('[data-error]'); box.innerHTML = '';
      const v = { medicamento_id: Number(q('#nl_med').value), codigo_lote: q('#nl_cod').value.trim(), fecha_vencimiento: q('#nl_ven').value };
      const det = [];
      if (!v.medicamento_id) det.push('Medicamento: seleccione uno o agréguelo con «+ Agregar nuevo medicamento».');
      if (!v.codigo_lote) det.push('Código de lote: es obligatorio.');
      if (!v.fecha_vencimiento) det.push('Fecha de vencimiento: es obligatoria.'); else if (v.fecha_vencimiento < today()) det.push('Fecha de vencimiento: no puede ser pasada.');
      if (det.length) { box.innerHTML = `<div class="formError" role="alert">Revise los datos del lote.<ul>${det.map((d) => `<li>${h(d)}</li>`).join('')}</ul></div>`; return; }
      btn.disabled = true;
      try { await api.post('/api/lotes', v); toast('Lote creado con stock 0. Para ingresar unidades registre una compra con el mismo código y vencimiento.'); mm.close(); await after(); }
      catch (e) { const l = (e.details || []).map((d) => `<li>${h(d)}</li>`).join(''); box.innerHTML = `<div class="formError" role="alert">${h(e.message)}${l ? `<ul>${l}</ul>` : ''}</div>`; }
      finally { btn.disabled = false; }
    };
    q('[data-submit]').addEventListener('click', enviar);
    q('form').addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
  }

  async function showCat() {
    view().innerHTML = `<div class="panel"><div class="actions"><span class="muted">Las categorías agrupan el catálogo. La presentación (caja, frasco, etc.) se registra en cada medicamento.</span>${canW ? '<button class="btn primary" id="new">+ Nueva categoría</button>' : ''}</div><div id="tbl"></div></div>`;
    const f = [{ name: 'nombre', label: 'Nombre de la categoría', req: true, max: 90 }];
    async function load() {
      const rows = await api.get('/api/categorias');
      $('#tbl').innerHTML = table([{ label: 'Categoría', key: 'nombre' }, { label: '', html: (c) => canW ? `<div class="rowButtons"><button class="btn small" data-edit="${c.categoria_id}">Renombrar</button><button class="btn small danger" data-del="${c.categoria_id}">Eliminar</button></div>` : '' }], rows);
      view().__rows = rows;
    }
    $('#new')?.addEventListener('click', () => formDialog({ title: 'Nueva categoría', fields: f, onSubmit: async (v) => { await api.post('/api/categorias', v); toast('Categoría creada.'); await load(); } }));
    view().onclick = (e) => { const ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]');
      if (ed) { const c = view().__rows.find((x) => x.categoria_id === Number(ed.dataset.edit)); formDialog({ title: 'Renombrar categoría', fields: f, values: c, onSubmit: async (v) => { await api.patch(`/api/categorias/${c.categoria_id}`, v); await load(); } }); }
      if (dl) confirmDialog({ title: 'Eliminar categoría', message: 'Solo puede eliminarse si no tiene medicamentos asociados.', danger: true, confirmLabel: 'Eliminar', onConfirm: async () => { await api.del(`/api/categorias/${dl.dataset.del}`); toast('Categoría eliminada.'); await load(); } }); };
    await load();
  }

  const tabs = { med: showMed, lotes: showLotes, cat: showCat };
  el.querySelector('.tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (!t) return; tab = t.dataset.tab;
    el.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t)); tabs[tab]().catch((x) => toast(x.message, 'error')); });
  await showMed();
}
