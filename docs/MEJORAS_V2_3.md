# FarmaControl 2.3 — Simplificación de compras e inventario

Fecha: 29-nov-2026 · Rama: `feature/farmacontrol-2.3` · Base: versión 2.2 (sin reconstruir el sistema ni cambiar la arquitectura MVC).

## Cambios solicitados y cómo se resolvieron

| N.º | Solicitud | Resolución |
|---|---|---|
| 1 | Quitar el botón «Lote existente» | Se retiró el selector de modo (*Lote existente / Lote nuevo*), su lista de lotes y sus eventos. Cada línea de la compra indica **medicamento + código + vencimiento** (`nuevo_lote`). Para no dejar sin uso los lotes creados en *Medicamentos y lotes* (stock 0), si el medicamento ya tiene un lote con el mismo código (sin distinguir mayúsculas) **y la misma fecha de vencimiento**, la compra le suma las unidades; si el código coincide y la fecha no, se rechaza con 409 y no cambia nada. |
| 2 | Quitar «Orden de reposición» | Campo, detalle de la orden y botón «Usar» retirados del formulario. `comprasController` ya no lee `orden_id` (si un cliente antiguo lo envía, se ignora) y no valida ni cierra órdenes. |
| 3 | Quitar «Stock mínimo (umbral de alerta)» del alta de lotes | Retirado del formulario de compra y del alta de lote en *Medicamentos y lotes*. El valor se guarda en `Lote.stock_minimo` (columna con valor predeterminado 5); el servidor usa 5 si no llega. **Se conserva** en *Lotes y vencimientos › Editar*, en la tabla de lotes, en Alertas (stock bajo = stock ≤ mínimo), en la vista `vw_AlertasLote` y en el CSV de inventario. |
| 4 | Retirar el módulo «Reposición de mercadería» | Interfaz: opción del menú, icono, pantalla `views/js/pages/reposicion.js`. Backend: `controllers/ordenesController.js`, 5 rutas (`/api/reposicion/sugerencias`, `/api/ordenes`, `/api/ordenes/:id`, `POST /api/ordenes`, `POST /api/ordenes/:id/anular`; ahora 404), permisos `reposicion:read/write` (servidor e interfaz), función `sugerenciasReposicion` de `models/inventario.js`, entidades del modelo de la aplicación (`models/schema.js`, reglas de `memory.js`) y la orden de la semilla. |
| 5 | «Costo unitario» → «Costo de compra unitario» | Etiqueta del formulario, líneas del detalle, columna del detalle de compra (historial) y mensajes de validación. Sin cambios en cálculo (`subtotal = cantidad × costo_unitario`, columna calculada en SQL Server), tipo de dato ni nombres de columnas. |
| 6 | «+ Agregar nuevo medicamento» junto al selector | Botón al costado del selector de medicamento de la compra (debajo en pantallas de menos de 560 px). Abre un modal con los **campos reales** de `Medicamento`: SKU, nombre comercial, principio activo, presentación, categoría, precio de venta, proveedor habitual (se propone el de la compra) y «requiere receta»; se crea activo. Validación en el navegador (`validarMedicamento`) y en el servidor (`V.clean`, SKU único → 409, categoría o proveedor inexistentes → 409 con mensaje específico). Al guardar: se cierra el modal, el medicamento se agrega al selector y queda elegido, sin recargar ni borrar lo escrito. Si se cierra sin guardar o hay error, el formulario de la compra no cambia. Visible solo con `catalogo:write` (Administrador y Almacenero, los mismos perfiles que registran compras); el servidor vuelve a comprobarlo. |

| 7 | «+ Agregar nuevo medicamento» también al crear un lote | En *Lotes y vencimientos*, **«+ Nuevo lote»** abre un formulario con el selector de medicamento y, a su costado, «+ Agregar nuevo medicamento» (mismo modal y validaciones). El medicamento creado queda seleccionado y se conservan código y vencimiento. En `ui.js`, con diálogos anidados, Esc cierra solo el de arriba. |
| 8 | «Agregar nuevo cliente» en el ticket de *Nueva venta* | **«+ Nuevo cliente»** junto al selector de cliente (permiso `clientes:write`: Administrador y Cajero). Formulario con los campos del cliente; DNI de 8 dígitos y RUC de 11 se validan en el navegador y en el servidor (documento repetido → 409). El cliente queda seleccionado (se recargan sus recetas) y el carrito se conserva. |
| 9 | Fecha de *Reportes de gestión* en hora peruana | Toda la aplicación usa la hora de Perú (America/Lima, UTC−5): `models/fecha.js` (`fechaPeru`, `ahoraPeru`) para «hoy», fechas del controlador en memoria y `/api/health` (`hora_peru`); la vista calcula «hoy» con `Intl` en America/Lima; SQL Server usa `dbo.fn_AhoraPeru()` (`SYSDATETIMEOFFSET() AT TIME ZONE 'SA Pacific Standard Time'`) en los DEFAULT de fecha, los procedimientos (vencidos, recetas vigentes, anulación) y las vistas. Antes, con el servidor en UTC (Codespaces, contenedores), una venta de las 23:30 figuraba el día siguiente a las 04:30. |

No se agregaron columnas: el modelo real no tiene «concentración»; la concentración se escribe en el nombre comercial (p. ej. «Omeprazol 20 mg»), como en los datos existentes.

## Base de datos (SQL Server)

Análisis previo a retirar el módulo:

1. **Relación con compras:** la clave foránea va de la orden a la compra (`OrdenReposicion.compra_id → Compra`); `Compra` no referencia órdenes.
2. **Compra sin orden:** siempre fue posible (`orden_id` era opcional).
3. **Historial:** una base en uso puede tener órdenes registradas; borrarlas perdería información.
4. **Integridad:** `FK_Orden_Proveedor`, `FK_Orden_Usuario`, `FK_Orden_Compra`, `FK_DetOrden_Orden`, `FK_DetOrden_Medicamento`; la aplicación no elimina proveedores, usuarios, compras ni medicamentos, así que conservarlas no bloquea nada.
5. **Reportes y auditoría:** los reportes no consultan órdenes; la auditoría conserva las acciones `ORDEN_*` antiguas como texto.

Decisión para la reposición: **sin cambios de esquema**. Las tablas quedan como **históricas** (17 tablas y 28 FK, `db:check` sin cambios). El script ya no crea la orden de demostración y la cuenta de mínimo privilegio (`FarmaControl_UsuarioAplicacion.sql`) pasa de `GRANT` a `DENY INSERT, UPDATE, DELETE` sobre esas tablas. Si en el futuro se decide borrarlas, debe hacerse con una migración aparte y un respaldo previo.

**Hora de Perú (cambio de esquema controlado):** se crea `dbo.fn_AhoraPeru()` (solo si no existe) y se cambian los DEFAULT `DF_Compra_Fecha`, `DF_Venta_Fecha`, `DF_MovStock_Fecha` y `DF_Aud_Fecha`. La migración está dentro de `FarmaControl_Database.sql`, es re-ejecutable, no modifica filas y es reversible (volver a `DEFAULT (SYSDATETIME())`). En un SQL Server configurado con la hora de Perú el resultado es el mismo que antes; las filas ya guardadas en un servidor en UTC no se convierten. `db:check` comprueba la función y los 4 DEFAULT.

## Pruebas

| Prueba | Qué comprueba |
|---|---|
| COM-11 | Compra sin orden (y con un `orden_id` antiguo, que se ignora); las 5 rutas de reposición responden 404. |
| COM-12 | Lote sin stock mínimo → 5; aparece en Alertas como stock bajo; al editar el mínimo sale de la alerta. |
| COM-13 | Lote con el mismo código y vencimiento recibe las unidades; con otro vencimiento → 409 sin cambios. |
| COM-14 | Subtotal y total = cantidad × costo de compra unitario; mensaje de validación con la nueva denominación. |
| MED-04 | Alta de medicamento: 403 para cajero y químico, obligatorios, longitud, categoría y proveedor inexistentes, SKU duplicado; el medicamento se usa enseguida en una compra; queda auditado. |
| SQL-14 (reescrita) | En SQL Server: compra sin orden, las tablas históricas siguen y no cambian; subtotal calculado por la base. |
| SQL-16 | En SQL Server: lote sin stock mínimo queda en 5; compra que reutiliza el lote (un solo lote, un movimiento de entrada); otro vencimiento → 409. |
| HOR-01 a HOR-03 | Fecha de Perú con el proceso en otra zona; `/api/health`; venta, movimientos, reporte y resumen en la fecha y hora de Perú. |
| SQL-17 | `dbo.fn_AhoraPeru()` = UTC − 300 min; los 4 DEFAULT la usan; la venta queda con hora de Perú (en GitHub Actions SQL Server está en UTC). |
| SQL-18 | Migración: una base con el DEFAULT antiguo pasa a la hora de Perú al re-ejecutar el script, sin cambiar el número de filas. |

Se retiraron ORD-01 a ORD-04 (módulo eliminado). Total: **92 pruebas** (74 de API + 18 de integración). Las fechas de las pruebas se calculan en hora de Perú y la suite se ejecutó con `TZ=UTC`, `TZ=America/Lima` y `TZ=Asia/Tokyo`.

Resultados:
- **SQL Server 2022 (GitHub Actions, contenedor en UTC):** 92/92 aprobadas, 0 omitidas; `db:setup` y `db:check` sin fallos — `docs/evidencias/pruebas_sqlserver_ci_v23.txt` ([ejecución 46354670929](https://github.com/angelonavarroxd23-lab/Farma-Control/actions/runs/46354670929)).
- **Controlador en memoria:** 74 aprobadas, 18 omitidas (requieren SQL Server) — `docs/evidencias/pruebas_automatizadas_memoria.txt`.
- **Interfaz (Chromium, modo memoria con el servidor en UTC y el navegador en Asia/Tokio):** 55/55 comprobaciones — `docs/evidencias/recorrido_ui_v23_capturas.txt`. Incluye: menú sin Reposición en los cuatro perfiles, formulario sin los campos retirados, botón al costado del selector, modal (cerrar sin guardar, vacío, SKU duplicado, servidor sin respuesta simulado, guardado con selección automática y datos conservados), compra, inventario, alertas, movimientos, venta posterior, tema oscuro y móvil (390 px, sin desplazamiento horizontal), «+ Nuevo lote» con alta de medicamento y Esc en diálogos anidados, «+ Nuevo cliente» en el ticket sin perder el carrito, fecha de Reportes e historial en hora de Perú; sin errores de consola ni peticiones fallidas inesperadas.
- **Demostración de GitHub Pages:** `node scripts/build-pages.js` genera el sitio sin errores; se comprobó el alta de medicamento desde la compra en el sitio generado. La publicación ocurre al integrar en `main`.

## Límites

- La regla de reutilizar un lote por código y vencimiento es nueva: un error de digitación en el código crea un lote distinto (como antes con «Lote nuevo»).
- Las pruebas en SQL Server se ejecutaron en un contenedor efímero de GitHub Actions, no en la instancia local del equipo; para repetirlas localmente: `npm run db:setup`, `npm run db:check`, `npm run test:sqlserver`.
