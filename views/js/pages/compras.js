import { api } from '../api.js';
import { h, money, title, fdt, fdate, table, modal, toast, formDialog } from '../ui.js';
import { nuevoMedicamentoDialog } from './medicamentoForm.js';

// CU-07 Registrar compra (versión 2.3): por cada línea se elige el medicamento —o se registra uno nuevo sin salir de la
// pantalla—, se indica el código y el vencimiento del lote, la cantidad y el costo de compra unitaria. El lote se crea
// en la misma operación; si el medicamento ya tiene ese lote con la misma fecha de vencimiento, recibe las unidades.
export async function render(el, ctx) {
  el.innerHTML = title('Compras y recepción de mercadería', 'Cada compra incrementa el stock de los lotes y conserva su movimiento de entrada.') + `
  <div class="tabs"><button class="tab active" data-tab="nueva">Nueva compra</button><button class="tab" data-tab="hist">Historial</button></div><div id="view"></div>`;
  const $ = (s) => el.querySelector(s); const view = () => $('#view');
  const canMed = ctx.can('catalogo:write'); // alta de medicamentos: Administrador y Almacenero (el servidor lo vuelve a comprobar)
  let lines = [];

  async function nueva() {
    let [provs, meds] = await Promise.all([api.get('/api/proveedores'), api.get('/api/medicamentos?activo=true')]);
    meds.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    lines = [];
    const provOpts = () => provs.filter((p) => p.activo).map((p) => `<option value="${p.proveedor_id}">${h(p.razon_social)}</option>`).join('');
    const medOpts = () => `<option value="">Seleccionar medicamento…</option>${meds.map((m) => `<option value="${m.medicamento_id}">${h(m.nombre)} — ${h(m.presentacion)}</option>`).join('')}`;
    view().innerHTML = `<div class="grid2"><div class="panel"><h3>Datos de la recepción</h3><div data-error></div>
      <div class="field"><label for="prov">Proveedor</label><div class="inlineRow"><select class="input" id="prov">${provOpts()}</select><button class="btn small" type="button" id="newProv">+ Nuevo proveedor</button></div></div>
      <div class="field"><label for="doc">Documento de compra</label><input class="input" id="doc" maxlength="40" placeholder="Ej.: FAC-2026-0002"><span class="hint">Debe ser único por proveedor.</span></div>
      <h3 style="margin-top:22px">Agregar lote</h3>
      <div class="field"><label for="nmed">Medicamento</label><div class="inlineRow medRow"><select class="input" id="nmed">${medOpts()}</select>${canMed ? '<button class="btn small" type="button" id="newMed">+ Agregar nuevo medicamento</button>' : ''}</div></div>
      <div class="grid2e"><div class="field"><label for="ncod">Código de lote</label><input class="input" id="ncod" maxlength="60"></div><div class="field"><label for="nven">Fecha de vencimiento</label><input class="input" id="nven" type="date"></div></div>
      <div class="grid2e"><div class="field"><label for="cant">Cantidad</label><input class="input" id="cant" type="number" min="1" value="10"></div><div class="field"><label for="costo">Costo de compra unitaria (S/)</label><input class="input" id="costo" type="number" min="0" step="0.01" value="5.00"></div></div>
      <span class="hint" style="display:block;margin:-4px 0 12px">El lote se crea al registrar la compra y queda asociado al proveedor. Si ese medicamento ya tiene un lote con el mismo código y vencimiento, las unidades se suman a ese lote.</span>
      <button class="btn" id="add">+ Agregar a la compra</button></div>
      <div class="panel"><h3>Detalle de la compra</h3><div id="lines"></div><div class="totals"><span>Total</span><span id="tot">${money(0)}</span></div>
      <button class="btn primary" id="save" style="margin-top:16px;width:100%">Registrar compra</button>
      <div class="notice" style="margin-top:16px">La compra es la única forma de ingresar unidades al inventario. El subtotal de cada lote es la cantidad por el costo de compra unitaria.</div></div></div>`;
    const draw = () => { $('#lines').innerHTML = lines.length ? lines.map((x, i) => `<div class="detailLine"><div><b>${h(x.nombre)}</b><small>${x.cantidad} × ${money(x.costo_unitario)} (costo de compra unitaria)</small></div><div><b>${money(x.cantidad * x.costo_unitario)}</b> <button class="btn small danger" data-del="${i}">Quitar</button></div></div>`).join('') : '<p class="empty">Agregue al menos un lote.</p>';
      $('#tot').textContent = money(lines.reduce((a, x) => a + x.cantidad * x.costo_unitario, 0)); };
    $('#newProv').addEventListener('click', () => formDialog({ title: 'Nuevo proveedor', fields: [{ name: 'ruc', label: 'RUC', req: true, max: 11, hint: '11 dígitos.' }, { name: 'razon_social', label: 'Razón social', req: true, max: 180 }, { name: 'contacto', label: 'Contacto', max: 120 }, { name: 'telefono', label: 'Teléfono', max: 20 }],
      onSubmit: async (v) => { const p = await api.post('/api/proveedores', { ...v, activo: true }); provs = await api.get('/api/proveedores'); $('#prov').innerHTML = provOpts(); $('#prov').value = String(p.proveedor_id); toast('Proveedor registrado y seleccionado.'); } }));
    // + Agregar nuevo medicamento: modal con los campos reales del medicamento; al guardarse se agrega al selector y queda
    // elegido. No se recarga la pantalla ni se borran los datos ya escritos (código, vencimiento, cantidad, costo, detalle).
    $('#newMed')?.addEventListener('click', () => nuevoMedicamentoDialog({ proveedorId: Number($('#prov').value) || null,
      onCreated: async (m) => {
        meds = [...meds.filter((x) => x.medicamento_id !== m.medicamento_id), m].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        $('#nmed').innerHTML = medOpts(); $('#nmed').value = String(m.medicamento_id); $('#ncod').focus();
      } }));
    $('#add').addEventListener('click', () => {
      const cantidad = Number($('#cant').value), costo = Number($('#costo').value);
      const medicamento_id = Number($('#nmed').value), codigo_lote = $('#ncod').value.trim(), fecha_vencimiento = $('#nven').value;
      if (!medicamento_id) return toast('Seleccione el medicamento o agregue uno nuevo.', 'error');
      if (!codigo_lote) return toast('Indique el código del lote.', 'error');
      if (codigo_lote.length > 60) return toast('El código del lote admite como máximo 60 caracteres.', 'error');
      if (!fecha_vencimiento) return toast('Indique la fecha de vencimiento.', 'error');
      if (!Number.isInteger(cantidad) || cantidad < 1) return toast('La cantidad debe ser un entero mayor que cero.', 'error');
      if ($('#costo').value === '' || !(costo >= 0)) return toast('El costo de compra unitaria debe ser un número mayor o igual a cero.', 'error');
      if (lines.some((x) => x.nuevo.medicamento_id === medicamento_id && x.nuevo.codigo_lote.toLowerCase() === codigo_lote.toLowerCase())) return toast('Ese lote ya está en la compra.', 'error');
      lines.push({ nuevo: { medicamento_id, codigo_lote, fecha_vencimiento }, cantidad, costo_unitario: Math.round(costo * 100) / 100, nombre: `${$('#nmed').selectedOptions[0].textContent} · lote ${codigo_lote} (vence ${fdate(fecha_vencimiento)})` });
      $('#ncod').value = '';
      draw();
    });
    view().onclick = (e) => { const d = e.target.closest('[data-del]'); if (d) { lines.splice(Number(d.dataset.del), 1); draw(); } };
    $('#save').addEventListener('click', async () => {
      const box = view().querySelector('[data-error]'); box.innerHTML = ''; const btn = $('#save'); btn.disabled = true;
      try {
        const r = await api.post('/api/compras', { proveedor_id: Number($('#prov').value), numero_documento: $('#doc').value,
          items: lines.map(({ nuevo, cantidad, costo_unitario }) => ({ nuevo_lote: nuevo, cantidad, costo_unitario })) });
        const n = r.lotes_creados?.length || 0, e = r.lotes_existentes?.length || 0;
        toast(`Compra #${r.compra_id} registrada: existencias actualizadas (${[n ? `${n} lote(s) nuevo(s)` : '', e ? `${e} lote(s) ya registrado(s)` : ''].filter(Boolean).join(' y ')}).`);
        if (r.advertencias?.length) toast(r.advertencias.join(' '), 'error');
        await nueva();
      } catch (err) { const l = (err.details || []).map((d) => `<li>${h(d)}</li>`).join(''); box.innerHTML = `<div class="formError" role="alert">${h(err.message)}${l ? `<ul>${l}</ul>` : ''}</div>`; }
      finally { btn.disabled = false; }
    });
    draw();
  }

  async function hist() {
    view().innerHTML = '<div class="panel" id="p"></div>';
    const rows = await api.get('/api/compras');
    $('#p').innerHTML = table([{ label: 'N.º', key: 'compra_id' }, { label: 'Fecha', val: (c) => fdt(c.fecha) }, { label: 'Proveedor', key: 'proveedor' }, { label: 'Documento', key: 'numero_documento' }, { label: 'Registró', key: 'usuario' },
      { label: 'Total', num: true, html: (c) => `<span class="money">${money(c.total)}</span>` }, { label: '', html: (c) => `<button class="btn small" data-ver="${c.compra_id}">Detalle</button>` }], rows, 'Aún no hay compras registradas.');
    $('#p').onclick = async (e) => { const b = e.target.closest('[data-ver]'); if (!b) return;
      const c = await api.get(`/api/compras/${b.dataset.ver}`);
      modal({ title: `Compra #${c.compra_id} · ${c.numero_documento}`, wide: true, body: `<p class="muted">${h(c.proveedor)} · ${fdt(c.fecha)} · registrada por ${h(c.usuario)}</p>${table([{ label: 'Medicamento', key: 'medicamento' }, { label: 'Lote', key: 'codigo_lote' }, { label: 'Cantidad', num: true, key: 'cantidad' }, { label: 'Costo de compra unitaria', num: true, html: (d) => money(d.costo_unitario) }, { label: 'Subtotal', num: true, html: (d) => money(d.subtotal) }], c.detalle)}<div class="totals"><span>Total</span><span>${money(c.total)}</span></div>`, footer: '<button class="btn" data-close>Cerrar</button>' }); };
  }

  el.querySelector('.tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (!t) return;
    el.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t)); (t.dataset.tab === 'nueva' ? nueva : hist)().catch((x) => toast(x.message, 'error')); });
  await nueva();
}
