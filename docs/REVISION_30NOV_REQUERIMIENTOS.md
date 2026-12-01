# Revisión del 30-nov-2026: auditoría e implementación de siete requerimientos

Rama: `feature/farmacontrol-2.3` · Base de la revisión: `822f221` (versión 2.3) · Fecha: 30-nov-2026 (hora de Perú).

## 1. Auditoría previa

| Capa | Componentes revisados |
|---|---|
| Frontend (SPA) | `views/js/pages/catalogo.js` (medicamentos, lotes, categorías, *Nuevo lote*), `compras.js`, `inventario.js` (alertas y movimientos), `venta.js`, `maestros.js` (clientes), `medicamentoForm.js`, `reportes.js`, `ui.js` (fechas `fdate`/`fdt`/`today`) |
| Backend (API) | `routes/index.js`, `controllers/comprasController.js`, `catalogoController.js`, `reportesController.js`, `models/reportes.js`, `models/inventario.js`, `models/fecha.js`, `models/util.js` |
| Base de datos | `Lote.stock_minimo` (DEFAULT 5, CHECK ≥ 0), `DetalleCompra.costo_unitario`, `Venta.fecha`, `Compra.fecha`, `MovimientoStock.fecha` (DATETIME2 con `dbo.fn_AhoraPeru()`), `OrdenReposicion`/`DetalleOrdenReposicion` (históricas), vista `vw_AlertasLote` |

Dependencias encontradas antes de cambiar nada:
- `Lote.stock_minimo` la usan la alerta **Stock bajo** (`models/inventario.js` → `estadoLote`) y la vista `vw_AlertasLote`. Por eso la
  columna **no se elimina**: se retira de la interfaz y de los procesos de edición; los lotes nuevos toman 5 y los ya registrados
  conservan su nivel (no se alteran datos).
- Las fechas se guardan como hora de pared de Perú (`AAAA-MM-DD HH:MM:SS`): en SQL Server con `dbo.fn_AhoraPeru()` y en la
  aplicación con `models/fecha.js`. Los reportes filtran por la parte `AAAA-MM-DD` (incluye ambos extremos) y la interfaz muestra la
  cadena sin convertirla a la zona del navegador. No hubo que modificar fechas de la base.

## 2. Estado de los siete requerimientos

| Requerimiento | Estado inicial | Acción realizada | Resultado |
|---|---|---|---|
| Retirar orden de reposición | Ya existía y funcionaba (2.3): sin campo en compras ni en lotes; tablas históricas conservadas | Verificado en formularios, tablas, rutas y menús; sin cambios | Sin presencia en la interfaz; recorrido R1/R2 |
| Retirar stock mínimo de alerta | Ya existía, pero necesitaba correcciones: retirado del alta (2.3), pero visible y editable en *Editar lote*, en las tablas de lotes, en *Alertas* y en el CSV de inventario | Retirado de *Editar lote* (solo queda la fecha de vencimiento), de las 3 tablas, del texto del modal de lotes y del CSV; leyenda de alertas aclarada; columna conservada | Recorrido R1 (7 comprobaciones) y REP-07 |
| Retirar reposición de mercadería | Ya existía y funcionaba (2.3): sin pantalla, menú, permisos, rutas ni controlador | Verificado (menú, ruta `#/reposicion`, API 404 en COM-11); compras independientes intactas | Recorrido R2; COM-11 |
| Cambiar costo unitario | Ya existía, pero necesitaba correcciones: decía «Costo de compra unitario» | Cambiado a **«Costo de compra unitaria»** en etiqueta, detalle de líneas, columna del historial, aviso y mensaje del servidor; sin cambios en cálculos ni columnas | COM-14; recorrido R3 (subtotal 12 × 2,50 = 30,00) |
| Crear medicamento desde Nuevo Lote | Ya existía y funcionaba (2.3) | Verificado: botón al costado, validación, duplicado rechazado, selección automática, se conservan código y vencimiento; reutiliza `medicamentoForm.js` | Recorrido R4 (5 comprobaciones); MED-04 |
| Crear cliente desde Nueva Venta | Ya existía y funcionaba (2.3) | Verificado: DNI inválido, documento duplicado rechazado sin crear otro, selección automática y carrito intacto; reutiliza `maestros.js` | Recorrido R5 (5 comprobaciones); CLI-03 |
| Corregir fechas de Reportes de Gestión | Ya existía, pero necesitaba correcciones: fechas en hora de Perú desde 2.3, pero sin fecha de generación, sin agrupación por semana/mes ni comparación de periodos | Fecha y hora de generación, agrupación día/semana/mes (recortada al periodo), comparación con el periodo anterior, CSV con el periodo en el nombre; pruebas de medianoche | REP-04 a REP-07; recorrido R6 (9 comprobaciones) |

## 3. Archivos modificados y creados (respecto de `822f221`)
- Requerimientos: `views/js/pages/catalogo.js`, `inventario.js`, `compras.js`, `reportes.js`, `controllers/reportesController.js`,
  `controllers/comprasController.js`, `models/reportes.js`.
- Pruebas: `tests/08_reportes_periodos.test.js` (nuevo, REP-04 a REP-07), `tests/06_receta_lote_compra.test.js` (texto de COM-14),
  `tests/05_integracion_sqlserver.test.js` (SQL-01 usa la base configurada).
- Windows sin administrador: `INSTALACION_LOCAL.md`, `configurar-farmacontrol.bat`, `iniciar-farmacontrol.bat`, `detener-farmacontrol.bat`,
  `scripts/crear-env.js`, `scripts/salud-local.js`, `scripts/detener-local.js`, `scripts/db-lib.js`, `db-setup.js`, `db-reset.js`,
  `run-tests.js`, `package.json` (`test:sqlserver:local`, `env:crear`), `.env.example`, `.gitattributes`, `.gitignore`.
- Robustez: `models/mssql.js` y `scripts/db-lib.js` (motivo real del error ODBC), `scripts/crear-env.js` (LocalDB sin cifrado). CI: `.github/workflows/ci.yml` (trabajo `windows-sin-admin`), `pages.yml`.
- Documentación y evidencias: `README.md`, `docs/matriz_trazabilidad_requisitos.csv`, `docs/matriz_pruebas_automatizadas.csv`,
  `docs/evidencias/pruebas_memoria_revision_30nov.txt`, `pruebas_sqlserver_ci_revision_30nov.txt`,
  `pruebas_windows_localdb_ci_revision_30nov.txt`, `recorrido_ui_revision_30nov.js/.txt`, `docs/capturas_revision_30nov/`,
  `docs/REVISION_30NOV_REQUERIMIENTOS.md`.

## 4. Cambios en la base de datos
**Ninguno.** No se modificó el esquema, los procedimientos, las vistas ni los datos. `Lote.stock_minimo`, `OrdenReposicion` y
`DetalleOrdenReposicion` se conservan. Las pruebas que cambian fechas (REP-04) lo hacen sobre ventas creadas por la propia prueba
y, en SQL Server, solo en bases de prueba (contenedor de la CI o `FarmaControlBD_Pruebas`).

## 5. Pruebas ejecutadas
| Prueba | Entorno | Resultado | Evidencia |
|---|---|---|---|
| Pruebas automatizadas (controlador en memoria) | Nube, Node 22; proceso en UTC, America/Lima, Asia/Tokio y Pacific/Kiritimati (UTC+14) | 96 pruebas: **78 aprobadas, 0 fallidas**, 18 omitidas (las de SQL Server) en las cuatro zonas | `docs/evidencias/pruebas_memoria_revision_30nov.txt` |
| Recorrido de interfaz de la revisión (Chromium) | Servidor en UTC (ya 1-dic), navegador en Asia/Tokio (ya 1-dic), venta fijada a las **23:30 del 30-nov** | **34/34** comprobaciones (R1 a R6 y regresión de perfiles), sin errores de JavaScript ni respuestas 5xx | `docs/evidencias/recorrido_ui_revision_30nov.txt`, `docs/capturas_revision_30nov/` |
| Recorrido completo de la versión 2.3 como regresión | Igual que el anterior | **55/55** (3 comprobaciones actualizadas a los cambios pedidos: costo «unitaria» y lotes sin mínimo) | Ejecutado sobre una copia del script de 2.3 |
| Sintaxis de todo el código | Nube | 61 archivos de servidor, scripts y pruebas + 20 módulos del frontend: **0 errores** | — |
| **SQL Server 2022** (contenedor, base efímera) | GitHub Actions, ubuntu-latest, autenticación SQL | `db:setup` + `db:check` correctos; **96/96 aprobadas** (incluye REP-04 a REP-07 y SQL-01 a SQL-18) | `docs/evidencias/pruebas_sqlserver_ci_revision_30nov.txt` |
| **Windows + SQL Server Express LocalDB 17.0.4025.3 (SQL Server 2025)** | GitHub Actions, windows-latest, autenticación de Windows (msnodesqlv8 + ODBC Driver 17) | `configurar-farmacontrol.bat` crea `.env`, instala y crea/verifica la base; `npm run test:sqlserver:local` **96/96** en `FarmaControlBD_Pruebas`; `iniciar`/`detener` (inicio, «ya estaba en ejecución», simulación, detención, detención repetida, reinicio) correctos; error controlado con base inexistente muestra el motivo real | `docs/evidencias/pruebas_windows_localdb_ci_revision_30nov.txt` |
| Arranque completo con el script de Codespaces + verificación HTTP | GitHub Actions + SQL Server 2022 | Salud, pantalla de inicio e inicio de sesión: correctos | Ejecución 46557225893 |

Ejecución de la CI con todo en verde: [46557225893](https://github.com/angelonavarroxd23-lab/Farma-Control/actions/runs/46557225893)
(commit `60a0463`, 4 de 4 trabajos aprobados). Las ejecuciones anteriores de esta revisión fallaron en el trabajo de Windows y
sirvieron para encontrar los errores 6, 8 y 9 de la sección siguiente: 46556240261 (`4a8bd2a`, SQL Server 96/96),
46556582439 (`a79399b`) y 46556825174 (`36e5454`, LocalDB 96/96; falló solo el paso de verificación).

Casos de medianoche en Perú comprobados (REP-04, REP-05, REP-06, recorrido R6): una venta a las 00:00:00 y otra a las 23:30:00
del 29-feb-2020 cuentan en ese día, y la de las 00:00:00 del 01-mar-2020 no. La semana del sábado 29-feb y del domingo 01-mar
es la del lunes 24-feb. Febrero bisiesto termina el 29. El periodo anterior de 01–30 nov es 02–31 oct. La venta de las
23:30 del 30-nov se muestra el 30-nov en el reporte, en el historial, en movimientos y en el CSV, aunque el servidor y el
navegador ya estén en el 1-dic.

## 6. Errores encontrados y corregidos
1. Stock mínimo todavía visible y editable en lotes existentes, alertas y CSV (requerimiento 1 incompleto en 2.3).
2. Reportes sin fecha de generación, sin agrupación por semana o mes y sin comparación con el periodo anterior.
3. En el recorrido: el rango de una semana o mes podía salir del periodo consultado (p. ej., la semana del lunes 26-oct en un periodo
   que empieza el 1-nov). Ahora se recorta al periodo.
4. La leyenda de *Alertas* no explicaba los niveles ya registrados en cada lote una vez oculto el umbral. Corregida.
5. SQL-01 suponía siempre la base `FarmaControlBD`; ahora usa `DB_NAME` (necesario para la base de pruebas aislada).
6. Con autenticación de Windows, un error de conexión se mostraba como `[object Object]` al iniciar el servidor **y en
   `db:setup`/`db:check`/`db:reset`** (este último caso lo detectó la CI de Windows). Ahora se muestra el motivo de ODBC.
7. Durante la edición se cambió sin querer el fin de línea (CRLF) de `docs/matriz_trazabilidad_requisitos.csv`; se restauró.
8. Con LocalDB la conexión fallaba con «Encryption not supported on SQL Server»: `crear-env.js` ahora pone `DB_ENCRYPT=false`
   cuando el servidor es `(localdb)\…` (LocalDB solo acepta conexiones de la misma computadora). Documentado.
9. En el script de la CI, un `echo` final no reiniciaba el código de error de `cmd`; el paso termina ahora con `exit /b 0`.
10. En el recorrido, una comprobación no reconocía el encabezado de tabla porque la interfaz lo muestra en mayúsculas (CSS);
    era un error de la prueba, no de la aplicación.

## 7. Pendientes y límites
- **SQL Server real de la computadora de casa:** no accesible desde el entorno en la nube. Para validarlo en Windows:
  `npm run test:sqlserver:local` (base aparte) y `npm run db:check` (ver `INSTALACION_LOCAL.md`, paso 6).
- **Computadora de la UPN:** no probada (permisos y software varían). El runner `windows-latest` de la CI tiene permisos de
  administrador, de modo que demuestra que los scripts funcionan en Windows pero no que funcionen sin esos permisos. Lo que sí
  se revisó en el código: ningún script inicia servicios, instala programas ni escribe en el registro (solo lee la lista de
  controladores ODBC).
- **Base de datos real:** no se usó ni se modificó ninguna base con datos reales. Las pruebas usaron bases efímeras (CI) o la
  base de pruebas aislada.
- **Informe y manual (.docx/.pdf):** no se regeneraron en esta revisión porque el README cita números de página del informe y
  rehacerlo puede desplazarlos. Siguen describiendo la versión 2.3: «Costo de compra unitario» aparece 17 veces en el informe y
  3 en el manual, y ambos dicen que el stock mínimo «se ajusta al editar el lote». La aplicación y esta documentación en Markdown
  ya reflejan la revisión.
## Cambios posteriores (1-dic-2026): ticket de venta, clientes y reportes

- **Ticket de venta:** buscador de clientes por nombre o documento (filtra el selector; el cliente elegido no cambia al buscar). «+ Nuevo cliente» visible para Administrador y Cajero, los roles que registran ventas.
- **IGV 18 %:** el ticket y la constancia muestran la base imponible, el IGV y el total con IGV. Supuesto: los precios de venta incluyen IGV, así que base = total ÷ 1,18. Es solo un desglose de visualización; no se guardan subtotales de IGV ni hay comprobante tributario.
- **Reportes de gestión:** cuentan las compras registradas en el periodo (con proveedor, documento y hora de Perú). Si el periodo llega a hoy, indican hasta qué hora se incluyen las operaciones de hoy.
- **Reposición y «Lote existente»:** en esta rama ya no existen en la interfaz ni en la API; las capturas que mostraban «Orden de reposición» y «Lote existente» correspondían a la versión 2.1 de `main`. Las tablas `OrdenReposicion` y `DetalleOrdenReposicion` se conservan como historial.
- **Pruebas:** 97 pruebas (79 de API con el controlador en memoria, +REP-08; 18 de SQL Server, pendientes de ejecutar en CI para este cambio). Recorrido de navegador: 41/41 comprobaciones (`docs/evidencias/recorrido_ui_revision_30nov.txt`).
