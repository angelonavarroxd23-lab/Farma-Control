import { api, qs } from '../api.js';
import { h, title, table, badge, formDialog, confirmDialog, modal, toast, debounce, fdate, today } from '../ui.js';
import { nuevaReceta } from './recetaForm.js';

// Fábrica de pantallas de mantenimiento (listado + búsqueda + alta/edición en diálogo).
function maestro({ titulo, sub, endpoint, searchable, cols, fields, canWrite, canDelete, delName, newLabel, okNew, okEdit, extra, idKey }) {
  return {
    async render(el, ctx) {
      const w = ctx.can(canWrite); const d = !!canDelete && ctx.can(canDelete);
      el.innerHTML = title(titulo, sub) + `<div class="panel"><div class="actions">${searchable ? '<input class="input" id="q" placeholder="Buscar…" aria-label="Buscar">' : '<span></span>'}${w ? `<button class="btn primary" id="new">${newLabel}</button>` : ''}</div><div id="tbl"></div></div>`;
      const $ = (s) => el.querySelector(s); let rows = [];
      const load = async () => { rows = await api.get(endpoint + (searchable ? qs({ q: $('#q').value }) : ''));
        $('#tbl').innerHTML = table([...cols(ctx), ...(w || d ? [{ label: '', html: (r) => `<div class="rowButtons">${w ? `<button class="btn small" data-edit="${r[idKey]}">Editar</button>` : ''}${d ? `<button class="btn small danger" data-del="${r[idKey]}" aria-label="Eliminar ${h(delName ? delName(r) : '')}">Eliminar</button>` : ''}</div>` }] : [])], rows, 'Sin registros.'); };
      $('#q')?.addEventListener('input', debounce(load));
      $('#new')?.addEventListener('click', async () => formDialog({ title: newLabel.replace('+ ', ''), fields: await fields(false), wide: true, values: { activo: true }, onSubmit: async (v) => { await api.post(endpoint, v); toast(okNew); await load(); } }));
      $('#tbl').addEventListener('click', async (e) => {
        const x = e.target.closest('[data-del]');
        if (x) { const r = rows.find((y) => y[idKey] === Number(x.dataset.del));
          return confirmDialog({ title: 'Eliminar registro', danger: true, confirmLabel: 'Eliminar', message: `¿Eliminar a ${delName ? delName(r) : 'este registro'}? Esta acción no se puede deshacer. Si tiene ventas o recetas registradas, el sistema no lo eliminará para conservar el historial.`,
            onConfirm: async () => { await api.del(`${endpoint}/${r[idKey]}`); toast('Registro eliminado.'); await load(); } }); }
        const b = e.target.closest('[data-edit]'); if (!b) return; const r = rows.find((x) => x[idKey] === Number(b.dataset.edit));
        formDialog({ title: 'Editar registro', fields: await fields(true), values: r, wide: true, onSubmit: async (v) => { await api.patch(`${endpoint}/${r[idKey]}`, v); toast(okEdit); await load(); } }); });
      await load();
    },
  };
}

const DOC = [{ value: 'DNI', label: 'DNI' }, { value: 'CE', label: 'Carné de extranjería' }, { value: 'RUC', label: 'RUC' }, { value: 'OTR', label: 'Otro documento' }];

// CU-02 Gestionar clientes
export const clientes = maestro({
  titulo: 'Clientes', sub: 'Registro y consulta de compradores. El documento es único por tipo.', endpoint: '/api/clientes', searchable: true, idKey: 'cliente_id',
  canWrite: 'clientes:write', canDelete: 'clientes:delete', delName: (c) => c.nombre_razon_social, newLabel: '+ Nuevo cliente', okNew: 'Cliente registrado.', okEdit: 'Cliente actualizado.',
  cols: () => [{ label: 'Documento', html: (c) => `${badge(c.tipo_documento, 'info')} ${h(c.numero_documento)}` }, { label: 'Nombre / razón social', html: (c) => `<b>${h(c.nombre_razon_social)}</b>` }, { label: 'Teléfono', key: 'telefono' }],
  fields: async () => clienteFields(),
});

// Campos del cliente, compartidos por Clientes y por el ticket de Nueva venta.
export const clienteFields = () => [{ name: 'tipo_documento', label: 'Tipo de documento', type: 'select', req: true, options: DOC }, { name: 'numero_documento', label: 'Número de documento', req: true, max: 15, hint: 'DNI: 8 dígitos · RUC: 11 dígitos.' },
  { name: 'nombre_razon_social', label: 'Nombre o razón social', req: true, max: 160 }, { name: 'telefono', label: 'Teléfono (opcional)', max: 20 }];

// Revisión en el navegador antes de enviar (el servidor vuelve a validar y rechaza documentos repetidos con 409).
function validarCliente(v) {
  const det = []; const num = String(v.numero_documento || '').trim(); const nom = String(v.nombre_razon_social || '').trim();
  if (!v.tipo_documento) det.push('Tipo de documento: es obligatorio.');
  if (!num) det.push('Número de documento: es obligatorio.');
  else if (v.tipo_documento === 'DNI' && !/^\d{8}$/.test(num)) det.push('Número de documento: el DNI tiene 8 dígitos.');
  else if (v.tipo_documento === 'RUC' && !/^\d{11}$/.test(num)) det.push('Número de documento: el RUC tiene 11 dígitos.');
  if (!nom) det.push('Nombre o razón social: es obligatorio.');
  if (det.length) throw Object.assign(new Error('Revise los datos del cliente.'), { details: det });
  return { ...v, numero_documento: num, nombre_razon_social: nom, telefono: String(v.telefono || '').trim() || null };
}

/** «+ Nuevo cliente» desde el ticket de venta: registra al cliente y lo entrega a onCreated sin salir de la venta. */
export function nuevoClienteDialog({ onCreated }) {
  return formDialog({ title: 'Nuevo cliente', submitLabel: 'Guardar cliente', wide: true, fields: clienteFields(), values: { tipo_documento: 'DNI' },
    onSubmit: async (v) => { const c = await api.post('/api/clientes', validarCliente(v)); toast(`Cliente ${c.nombre_razon_social} registrado y seleccionado.`); await onCreated(c); } });
}

// Proveedores (mantenimiento de apoyo a CU-07)
export const proveedores = maestro({
  titulo: 'Proveedores', sub: 'Empresas que entregan mercadería. Solo los proveedores activos pueden registrar compras.', endpoint: '/api/proveedores', searchable: false, idKey: 'proveedor_id',
  canWrite: 'catalogo:write', newLabel: '+ Nuevo proveedor', okNew: 'Proveedor registrado.', okEdit: 'Proveedor actualizado.',
  cols: () => [{ label: 'RUC', key: 'ruc' }, { label: 'Razón social', html: (p) => `<b>${h(p.razon_social)}</b>` }, { label: 'Contacto', key: 'contacto' }, { label: 'Teléfono', key: 'telefono' }, { label: 'Estado', html: (p) => (p.activo ? badge('Activo') : badge('Inactivo', 'muted')) }],
  fields: async () => [{ name: 'ruc', label: 'RUC', req: true, max: 11, hint: '11 dígitos.' }, { name: 'razon_social', label: 'Razón social', req: true, max: 180 }, { name: 'contacto', label: 'Contacto', max: 120 }, { name: 'telefono', label: 'Teléfono', max: 20 }, { name: 'activo', label: 'Activo', type: 'checkbox' }],
});

// CU-04 Registrar y validar referencia de receta
export const recetas = {
  async render(el, ctx) {
    const w = ctx.can('recetas:write'); const c = ctx.can('recetas:create');
    el.innerHTML = title('Recetas', 'Referencias de recetas vinculadas al cliente. El sistema verifica registro, estado y vigencia; no evalúa el contenido clínico.') + `<div class="panel"><div class="actions"><span></span>${c ? '<button class="btn primary" id="new">+ Registrar receta</button>' : ''}</div><div id="tbl"></div></div>`;
    const $ = (s) => el.querySelector(s); let rows = [];
    const load = async () => { rows = await api.get('/api/recetas');
      $('#tbl').innerHTML = table([{ label: 'N.º receta', html: (r) => `<b>${h(r.numero_receta)}</b>` }, { label: 'Cliente', key: 'cliente' }, { label: 'Prescriptor', key: 'nombre_prescriptor' }, { label: 'Emisión', val: (r) => fdate(r.fecha_emision) }, { label: 'Vence', val: (r) => fdate(r.fecha_vencimiento) },
        { label: 'Estado', html: (r) => (r.estado === 'ANULADA' ? badge('Anulada', 'error') : r.vigente ? badge('Vigente') : badge('No vigente', 'alert')) },
        { label: '', html: (r) => `<div class="rowButtons"><button class="btn small" data-ver="${r.receta_id}">Detalle</button>${w && r.estado === 'VALIDA' ? `<button class="btn small danger" data-anular="${r.receta_id}">Anular</button>` : ''}</div>` }], rows, 'Aún no hay recetas registradas.'); };
    $('#new')?.addEventListener('click', async () => nuevaReceta({ clientes: await api.get('/api/clientes'), onCreated: load }));
    $('#tbl').addEventListener('click', async (e) => { const v = e.target.closest('[data-ver]');
      if (v) { const r = await api.get(`/api/recetas/${v.dataset.ver}`);
        return modal({ title: `Receta ${r.numero_receta}`, wide: true, body: `<p class="muted">${h(r.cliente)} · ${h(r.nombre_prescriptor)} · emitida ${fdate(r.fecha_emision)} · vence ${fdate(r.fecha_vencimiento)} · ${r.estado === 'ANULADA' ? 'anulada' : r.vigente ? 'vigente' : 'no vigente'}</p>${r.detalle.length ? table([
          { label: 'Medicamento', html: (d) => `<b>${h(d.medicamento)}</b><br><span class="muted">${h(d.presentacion)}</span>` }, { label: 'Prescrito', num: true, key: 'cantidad' }, { label: 'Dispensado', num: true, key: 'dispensado' }, { label: 'Pendiente', num: true, html: (d) => `<b>${d.pendiente}</b>` }, { label: 'Indicaciones', key: 'indicaciones' }], r.detalle) : '<p class="empty">Receta registrada sin detalle de medicamentos.</p>'}` }); }
      const b = e.target.closest('[data-anular]'); if (!b) return;
      try { await api.patch(`/api/recetas/${b.dataset.anular}`, { estado: 'ANULADA' }); toast('Receta anulada.'); await load(); } catch (x) { toast(x.message, 'error'); } });
    await load();
  },
};
