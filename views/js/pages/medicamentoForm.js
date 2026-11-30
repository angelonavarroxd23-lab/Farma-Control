import { api } from '../api.js';
import { formDialog, toast } from '../ui.js';

// Formulario de medicamento compartido por «Medicamentos y lotes» (CU-08) y por el registro de compras (CU-07).
// Usa solo los campos reales de la tabla Medicamento; el servidor vuelve a validar todo y aplica los permisos.

export const medFields = (cats, provs = [], { conActivo = true } = {}) => [
  { name: 'sku', label: 'SKU', req: true, max: 30, hint: 'Código interno único, sin tildes ni eñes.' },
  { name: 'nombre', label: 'Nombre comercial', req: true, max: 160 },
  { name: 'principio_activo', label: 'Principio activo', max: 160 },
  { name: 'presentacion', label: 'Presentación', req: true, max: 90, hint: 'Ej.: Caja x 20 tabletas, Frasco 250 ml.' },
  { name: 'categoria_id', label: 'Categoría', type: 'select', req: true, placeholder: 'Seleccione…', options: cats.map((c) => ({ value: c.categoria_id, label: c.nombre })) },
  { name: 'precio_venta', label: 'Precio de venta (S/)', type: 'number', req: true, min: 0, step: '0.01' },
  { name: 'proveedor_id', label: 'Proveedor habitual (opcional)', type: 'select', placeholder: '— Sin proveedor habitual —', options: provs.filter((p) => p.activo).map((p) => ({ value: p.proveedor_id, label: p.razon_social })), hint: 'Al registrar una compra se completa si estaba vacío.' },
  { name: 'requiere_receta', label: 'Requiere receta', type: 'checkbox' },
  ...(conActivo ? [{ name: 'activo', label: 'Activo (disponible para la venta)', type: 'checkbox' }] : []),
];

// Validación en el navegador: evita enviar un medicamento incompleto. El servidor repite estas reglas.
export function validarMedicamento(v, cats = []) {
  const det = [];
  const texto = (k, etiqueta, max, req) => {
    const s = String(v[k] ?? '').trim(); v[k] = s;
    if (req && !s) det.push(`${etiqueta}: es obligatorio.`);
    else if (s.length > max) det.push(`${etiqueta}: máximo ${max} caracteres.`);
  };
  texto('sku', 'SKU', 30, true); texto('nombre', 'Nombre comercial', 160, true);
  texto('principio_activo', 'Principio activo', 160, false); texto('presentacion', 'Presentación', 90, true);
  if (v.sku && !/^[\x20-\x7E]+$/.test(v.sku)) det.push('SKU: use solo letras sin tilde, números y signos simples.');
  if (!v.categoria_id) det.push('Categoría: seleccione una categoría.');
  else if (cats.length && !cats.some((c) => String(c.categoria_id) === String(v.categoria_id))) det.push('Categoría: la categoría seleccionada ya no existe.');
  if (v.precio_venta === '' || v.precio_venta == null || Number.isNaN(Number(v.precio_venta))) det.push('Precio de venta: indique un número.');
  else if (Number(v.precio_venta) < 0) det.push('Precio de venta: no puede ser negativo.');
  if (det.length) throw Object.assign(new Error('Revise los datos del medicamento.'), { details: det });
  v.categoria_id = Number(v.categoria_id); v.precio_venta = Number(v.precio_venta);
  v.proveedor_id = v.proveedor_id ? Number(v.proveedor_id) : null;
  if (!v.principio_activo) v.principio_activo = null;
  return v;
}

/**
 * «+ Agregar nuevo medicamento» desde el formulario de compra: abre el modal, registra el medicamento en el servidor
 * y entrega el registro creado a onCreated (que lo agrega al selector y lo deja elegido). Si se cierra sin guardar o
 * hay un error, no se toca el formulario que lo abrió.
 */
export async function nuevoMedicamentoDialog({ proveedorId, onCreated }) {
  let cats, provs;
  try { [cats, provs] = await Promise.all([api.get('/api/categorias'), api.get('/api/proveedores').catch(() => [])]); }
  catch (e) { toast(`No se pudo abrir el formulario: ${e.message}`, 'error'); return null; }
  if (!cats.length) { toast('Primero registre una categoría en Medicamentos y lotes › Categorías.', 'error'); return null; }
  return formDialog({
    title: 'Agregar nuevo medicamento', submitLabel: 'Guardar medicamento', wide: true,
    fields: medFields(cats, provs, { conActivo: false }),
    values: { proveedor_id: proveedorId || '' },
    onSubmit: async (v) => {
      const m = await api.post('/api/medicamentos', { ...validarMedicamento(v, cats), activo: true });
      toast(`Medicamento ${m.nombre} registrado y seleccionado.`);
      await onCreated(m);
    },
  });
}
