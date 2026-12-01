# FarmaControl 2.3 — Sistema de gestión de ventas de farmacia

## Revisión del 30-nov-2026 (siete requerimientos) y Windows sin administrador
Detalle, estado de cada requerimiento, pruebas y evidencias en [`docs/REVISION_30NOV_REQUERIMIENTOS.md`](docs/REVISION_30NOV_REQUERIMIENTOS.md).
1. **Stock mínimo fuera de los lotes existentes:** ya no aparece en *Editar lote*, en las tablas de lotes, en *Alertas* ni en el CSV de inventario (tampoco en el alta, desde 2.3). La columna `Lote.stock_minimo` se **conserva** porque la usa la alerta «Stock bajo» (los lotes nuevos toman 5). Sin orden de reposición en ningún formulario.
2. **«Costo de compra unitaria»** (antes «Costo de compra unitario») en el formulario, el detalle, el historial y el mensaje de validación de compras. Solo cambia el texto.
3. **Reportes de gestión en hora de Perú:** fecha y hora de generación, agrupación por **día, semana (lunes a domingo) o mes**, **comparación con el periodo anterior** de igual duración y CSV con el periodo en el nombre. Una venta de las 23:30 del 30-nov se cuenta el 30-nov aunque el servidor o el navegador ya estén en el 1-dic (pruebas REP-04 a REP-07 y recorrido con navegador en Tokio y servidor en UTC).
4. Ya existían desde 2.3 y se volvieron a comprobar: módulo Reposición retirado, «+ Agregar nuevo medicamento» en *Nuevo lote* y «+ Nuevo cliente» en el ticket de *Nueva venta* (sin duplicados).
5. **Windows sin permisos de administrador:** [`INSTALACION_LOCAL.md`](INSTALACION_LOCAL.md), `configurar-farmacontrol.bat`, `iniciar-farmacontrol.bat` y `detener-farmacontrol.bat` (Node portable), `scripts/crear-env.js` y `npm run test:sqlserver:local` (pruebas en una base aparte, `FarmaControlBD_Pruebas`).

**Verificación de la revisión:** [CI 46557225893](https://github.com/angelonavarroxd23-lab/Farma-Control/actions/runs/46557225893) — **96/96 contra SQL Server 2022** (contenedor) y **96/96 en Windows con SQL Server Express LocalDB** (autenticación de Windows, base aislada), scripts `.bat` de inicio y detención correctos; en memoria 78 aprobadas + 18 omitidas en cuatro zonas horarias; recorrido de interfaz 34/34 y regresión 2.3 55/55. Evidencias en `docs/evidencias/*revision_30nov*`.

## Novedades de la versión 2.3 (29-nov-2026)
Simplificación de compras e inventario. Detalle técnico, decisiones y límites en [`docs/MEJORAS_V2_3.md`](docs/MEJORAS_V2_3.md).
1. **Compras más simples:** el formulario ya no tiene el botón «Lote existente», el campo «Orden de reposición» ni el campo «Stock mínimo (umbral de alerta)». En cada línea se elige el medicamento y se indican el código y el vencimiento del lote. Si ese medicamento ya tiene un lote con el mismo código y vencimiento (por ejemplo, creado en *Medicamentos y lotes*), las unidades se suman a ese lote; si el código coincide pero la fecha no, la compra se rechaza (409) sin cambios.
2. **Módulo Reposición retirado** por completo: pantalla, opción del menú, permisos `reposicion:*`, controlador y rutas `/api/reposicion/sugerencias` y `/api/ordenes` (ahora responden 404). Ninguna compra depende de una orden.
3. **Stock mínimo:** el alta de lotes ya no lo pide; el lote toma **5** (valor predeterminado de la columna `Lote.stock_minimo`) y se ajusta en *Lotes y vencimientos › Editar*. Las alertas de stock bajo y de vencimiento no cambian.
4. **«Costo unitario» → «Costo de compra unitario»** en el formulario, el detalle y el historial de compras. Solo cambia la denominación: el cálculo (subtotal = cantidad × costo) y la columna `costo_unitario` siguen iguales.
5. **«+ Agregar nuevo medicamento»** al costado del selector de medicamento de la compra: abre un modal con los campos reales del medicamento, valida en el navegador y en el servidor (obligatorios, longitudes, SKU único, categoría y proveedor existentes), guarda en la base, cierra el modal, agrega el medicamento al selector y lo deja elegido sin perder lo ya escrito. Solo Administrador y Almacenero (permiso `catalogo:write`, comprobado también en el servidor).
6. **«+ Nuevo lote»** en *Medicamentos y lotes › Lotes y vencimientos*: selector de medicamento con **«+ Agregar nuevo medicamento»** al costado; el medicamento creado queda seleccionado sin perder el código ni el vencimiento (con diálogos anidados, Esc cierra solo el de arriba).
7. **«+ Nuevo cliente» en el ticket de *Nueva venta*** (Administrador y Cajero): valida DNI/RUC en el navegador y en el servidor; el cliente queda seleccionado y el carrito se conserva.
8. **Hora de Perú (America/Lima, UTC−5)** en todo el sistema: fechas de ventas, compras, movimientos y auditoría, «hoy» (vencimientos, resumen) y el periodo de *Reportes de gestión*, aunque el servidor (Codespaces, contenedores: UTC) o el navegador estén en otra zona. En la aplicación, `models/fecha.js`; en SQL Server, la función `dbo.fn_AhoraPeru()` usada por los DEFAULT de fecha, los procedimientos y las vistas.

**SQL Server:** para la hora de Perú se agrega `dbo.fn_AhoraPeru()` y se cambian solo los DEFAULT de `fecha` (Compra, Venta, MovimientoStock, AuditoriaOperacion); `npm run db:setup` migra una base 2.1/2.2 sin tocar filas (probado con SQL-18). `OrdenReposicion` y `DetalleOrdenReposicion` se **conservan** como tablas históricas (no se borra información); la aplicación ya no las lee ni las escribe y la cuenta de mínimo privilegio tiene `DENY` de escritura sobre ellas.

**Verificación 2.3:** 92 pruebas automatizadas — **92/92 aprobadas contra SQL Server 2022** en GitHub Actions ([ejecución 46354670929](https://github.com/angelonavarroxd23-lab/Farma-Control/actions/runs/46354670929), `docs/evidencias/pruebas_sqlserver_ci_v23.txt`) y 74 aprobadas + 18 omitidas en memoria; recorrido de interfaz con Chromium (servidor en UTC, navegador en Asia/Tokio): 55/55 comprobaciones (`docs/evidencias/recorrido_ui_v23_capturas.txt`, capturas en `docs/capturas_v23/sistema/`).

**Versión 2.2 (apariencia y perfil):** menú en riel de iconos, caja con ticket, tipografía Fraunces + Inter, tablas en cuadrícula, animaciones, **Preferencias** con tema claro (predeterminado) u oscuro y eliminación de clientes sin historial (`DELETE /api/clientes/:id`, solo Administrador). Detalle en [`docs/APARIENCIA_V2_2.md`](docs/APARIENCIA_V2_2.md).

Proyecto académico (UPN · Diseño y Arquitectura de Software · 2026-2). Todos los datos son ficticios.
Arquitectura de tres capas: **vista** (SPA en JavaScript) → **API REST** (Node.js) → **SQL Server**.

## Observaciones subsanadas (revisión del avance, Grupo 3)
Atendidas en el informe `docs/FarmaControl_Informe.docx` / `.pdf` (actualizado a la versión 2.3, 29-nov-2026). Las páginas corresponden al PDF.

1. **Avance del informe hasta 5.7.1:** el informe se completó hasta 5.10, con conclusiones, referencias y anexos (págs. 30–109).
2. **Diagramas de la sección 5.6:** clases (págs. 30–33), secuencia (34–35), actividades (36), estados (36–37), modelo de datos (38–42), componentes (43) y despliegue (44).
3. **Sustento técnico de los diagramas UML:** descripción de elementos, relaciones, responsabilidades y funcionamiento de cada diagrama (págs. 30–44).
4. **Modelo de datos:** entidades, relaciones, claves y restricciones de integridad, con diccionario de las 17 tablas (5.6.5, págs. 38–42; diccionario e integridad en págs. 40–41).
5. **Prototipos en 5.7.1:** pantallas P-01 a P-14 relacionadas con sus requisitos funcionales y casos de uso (págs. 48–62).
6. **Trazabilidad ampliada:** requisito ↔ caso de uso ↔ diagramas ↔ tablas ↔ prototipo ↔ pruebas (págs. 22–23 y 62–63).
7. **Arquitectura implementada frente a propuesta:** entrega anterior con almacenamiento local, arquitectura implementada (SPA, API REST y SQL Server) y arquitectura propuesta para producción (5.6.8, págs. 45–46).
8. **Criterio de participación al 100 %:** explicado en la portada (pág. 1).
9. **Evidencias de validación:** escenarios, condiciones de ejecución y resultados (5.7.2, págs. 63–68; registro de evidencias en págs. 67–68; relación de las 92 pruebas en el Anexo 1, págs. 106–107).
10. **Índices, figuras, referencias y numeración:** índices general, de tablas, de figuras y de anexos (págs. 2–7), referencias en APA 7 (pág. 105) y matriz de atención de observaciones (Anexo 2, pág. 108).

## 🌐 Demostración en línea (GitHub Pages)
**https://angelonavarroxd23-lab.github.io/desarrollo-de-software/** — usuario `admin@farmacontrol.local`, contraseña `Admin#2026Fc`.

GitHub Pages solo publica archivos estáticos, así que esta demostración ejecuta **en el navegador** la misma aplicación del servidor
(`app.js`, rutas, controladores y modelos, empaquetados por `scripts/build-pages.js`) con datos de ejemplo en memoria. **No usa SQL Server**:
los cambios se pierden al recargar y las contraseñas usan una derivación HMAC-SHA256 de demostración en lugar de scrypt.
Se publica automáticamente con `.github/workflows/pages.yml` (rama `gh-pages`). Recorrido verificado: `docs/evidencias/recorrido_github_pages.txt`.
La versión completa con SQL Server se ejecuta en su PC (secciones 4–6) o en Codespaces (abajo).

## ▶ Ejecutar en GitHub (enlace para visualizar)
[![Abrir en GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/angelonavarroxd23-lab/desarrollo-de-software?quickstart=1)

1. Pulse el botón (requiere iniciar sesión en GitHub). Se crea un entorno con Node.js 22 y **SQL Server 2022** en contenedor.
2. Espere a que la terminal muestre `FarmaControl API en http://localhost:3000 (base de datos: mssql)` (la primera vez tarda unos minutos).
3. Se abre el navegador con la aplicación; si no, pestaña **PORTS** → puerto **3000** → icono del globo. Ese es el enlace (`https://…-3000.app.github.dev`).
4. Para compartirlo con otra persona: clic derecho en el puerto 3000 → *Port Visibility* → *Public*.

El script `scripts/codespace-start.sh` genera un `.env` con contraseñas aleatorias (no se suben al repositorio), inicia SQL Server, ejecuta
`db:setup` y `db:check` y arranca la aplicación. Usuarios de demostración en la sección 7. Detenga el Codespace al terminar para no consumir horas gratuitas.
GitHub Pages **no** sirve: solo publica archivos estáticos y FarmaControl necesita el servidor Node.js y SQL Server.

> **Estado de verificación (léase antes de evaluar el proyecto)**
> | Componente | Estado | Evidencia |
> |---|---|---|
> | **Versión 2.0** (antes de las mejoras 2.1): API + reglas contra **SQL Server 2022** | Verificado: **62/62 pruebas aprobadas** (51 de API + 11 de integración que consultan las tablas) | `docs/evidencias/pruebas_automatizadas_sqlserver.txt` |
> | **Versión 2.0**: base de datos (14 tablas, 19 FK, 3 procedimientos, 5 vistas, 0 disparadores) | Verificada con `npm run db:check` | `docs/evidencias/db_check_sqlserver.txt` |
> | Interfaz web conectada a SQL Server | Recorrido automatizado con Edge: 18/18 pasos, contrastados con consultas a la base | `docs/evidencias/recorrido_ui_sqlserver.txt`, `docs/capturas_sqlserver/` |
> | **Versión 2.2** contra **SQL Server 2022** (17 tablas, 28 FK) | Verificada en GitHub Actions (contenedor SQL Server 2022): **85/85 aprobadas**, 0 omitidas (24-nov-2026) | `docs/evidencias/pruebas_sqlserver_ci_v22.txt` |
> | **Versión 2.3** contra **SQL Server 2022** (`db:setup` + `db:check` + `test:sqlserver`) | Verificada en GitHub Actions (contenedor SQL Server 2022, en UTC): **92/92 aprobadas**, 0 omitidas; `db:check` sin fallos, incluida la hora de Perú (30-nov-2026 UTC) | `docs/evidencias/pruebas_sqlserver_ci_v23.txt` |
> | **Versión 2.3** en memoria + interfaz | 74 aprobadas, 18 de integración SQL omitidas; recorrido Chromium 55/55 (escritorio, móvil 390 px, tema oscuro, cuatro perfiles, hora de Perú) | `docs/evidencias/pruebas_automatizadas_memoria.txt`, `docs/evidencias/recorrido_ui_v23_capturas.txt` |
>
> **Conversión a MVC (9-nov-2026):** posterior a la verificación en SQL Server de la tabla anterior. Tras la conversión se comprobaron 51 pruebas en memoria; la ejecución contra SQL Server la hace el workflow de *Actions* (`pruebas-sqlserver`) y, en su PC, `npm run test:sqlserver`.
>
> **Reservas honestas:** la instancia usada es SQL Server 2022 **Evaluation** (caduca a los ~180 días; recomendable pasar a Developer);
> las pruebas locales se ejecutaron con una cuenta administradora (Autenticación de Windows) y las de GitHub Actions con `sa` en un contenedor efímero. El script de cuenta de mínimo privilegio y
> `DB_AUTH=sql` **no se han ejecutado**. Pendientes del equipo: aprobación con usuarios, pruebas de usabilidad con participantes,
> video, repositorio público y prueba de impresión física de la constancia.

## Novedades de la versión 2.1 (23-nov-2026)
Incorporan las observaciones recibidas del docente (recetas, lote, proveedor). Detalle y límites en `docs/MEJORAS_V2_1.md`.
- **Receta en caja:** en *Nueva venta* el botón **+ Nueva receta** registra la receta del cliente (con los medicamentos prescritos) sin salir de la pantalla; la receta queda seleccionada y su saldo pendiente se carga al carrito. El cajero puede registrarla; anularla sigue siendo del químico o el administrador.
- **Detalle de receta:** nueva tabla `DetalleReceta`. Si la receta tiene detalle, solo se venden los medicamentos prescritos y hasta la cantidad pendiente (lo ya dispensado se calcula desde las ventas confirmadas).
- **Lote en la compra:** en *Compras* se puede crear el lote nuevo al registrar la compra; el lote se elimina si la compra falla (en la 2.3 es la única forma de indicar el lote).
- **Proveedor:** el proveedor se puede crear desde la pantalla de compras; cada lote guarda su proveedor (`Lote.proveedor_id`) y cada medicamento su proveedor habitual (`Medicamento.proveedor_id`).
- ~~**Reposición:**~~ *(retirada en la versión 2.3)* pantalla *Reposición* con sugerencias (existencias vendibles ≤ suma de mínimos) y **órdenes de reposición** a proveedor (`OrdenReposicion`, `DetalleOrdenReposicion`); la orden pasa a «Recibida» al registrar la compra asociada. Cubre el caso de negocio BN-04.
- **FEFO:** la lista de venta ordena los lotes por vencimiento y marca el que vence primero (sugerencia; no se impone).

**Actualizar una base existente (v2.0 → v2.1):** `npm run db:setup` es re-ejecutable y agrega las columnas y tablas nuevas sin borrar datos (los datos de demostración nuevos, p. ej. el detalle de las recetas de ejemplo, solo se cargan con `npm run db:reset -- --confirmar`). Si usa la cuenta de mínimo privilegio, vuelva a ejecutar `database/FarmaControl_UsuarioAplicacion.sql`.

## 1. Requisitos
- **Node.js 20 o superior** (desarrollado con Node 22) y npm.
- **SQL Server 2019 o superior** (Express, Developer o Evaluation); verificado en 2022. SSMS es opcional.
- Autenticación de Windows (`DB_AUTH=windows`, requiere *ODBC Driver 18 for SQL Server*; no necesita TCP/IP) o usuario SQL (`DB_AUTH=sql`, requiere modo mixto y TCP/IP).
- Navegador moderno (Chrome, Edge, Firefox).

## 2. Tecnologías
Node.js (módulos `http`, `crypto`, `node:test`), `mssql` (tedious; `msnodesqlv8` opcional para Autenticación de Windows), SQL Server (T-SQL),
frontend en HTML + CSS + JavaScript ES modules sin framework. Hash de contraseñas con scrypt, tokens JWT HS256.

## 3. Estructura de carpetas (patrón MVC)
```
FarmaControl/
├── models/             MODELO: reglas de negocio y acceso a datos
│                       (schema, validate, inventario, reportes, util, errors, mssql = SQL Server, memory = pruebas, seed)
├── views/              VISTA: SPA (index.html, css/, js/, js/pages/) y serve.js opcional
├── controllers/        CONTROLADOR: auth, usuarios, clientes, proveedores, catalogo, recetas, compras,
│                       ventas, inventario, reportes, auditoria (+ presenters.js)
├── routes/index.js     Tabla de rutas: método + URL + permiso → método del controlador
├── config/config.js    Lectura de .env y validación de la configuración
├── lib/                Servicios transversales: auth/ (scrypt, JWT, permisos) y http/ (enrutador, utilidades)
├── app.js · server.js  Aplicación HTTP (autenticación, permisos, auditoría) y punto de entrada
├── scripts/            db:setup, db:check, db:reset, lanzador de pruebas, modo memoria
├── tests/              96 pruebas automatizadas (78 de API + 18 de integración con SQL Server)
├── database/           FarmaControl_Database.sql · _UsuarioAplicacion.sql · _Reset.sql
├── docs/               Informe, manual, arquitectura (incl. ARQUITECTURA_MVC.md), evidencias, capturas, diagramas
├── original/           Recursos de la entrega anterior, conservados sin modificar
├── .github/workflows/  CI: pruebas en memoria y contra SQL Server 2022 (GitHub Actions)
└── package.json · .env.example
```

## 4. Base de datos
Desde la carpeta del proyecto (usa `.env`; con `DB_AUTH=windows` no hay contraseñas):
```
npm run db:setup            # ejecuta database/FarmaControl_Database.sql (crea FarmaControlBD, 17 tablas, procedimientos, vistas y datos). Re-ejecutable
npm run db:check            # verifica tablas, FK, CHECK, procedimientos, vistas, índices, 0 disparadores, usuarios y coherencia de stock
npm run db:reset -- --confirmar   # BORRA y recrea la base (solo desarrollo; úselo antes de grabar el video)
```
Alternativa manual: `sqlcmd -S localhost -E -i database/FarmaControl_Database.sql`.
Cuenta de aplicación con privilegios mínimos (recomendada, **no ejecutada en esta entrega**): `database/FarmaControl_UsuarioAplicacion.sql`.

**Modelo:** 13 tablas del informe original + `AuditoriaOperacion` (RF-18) + `DetalleReceta`, `OrdenReposicion` y `DetalleOrdenReposicion` (2.1). Desde la 2.3 las dos tablas de órdenes son históricas (sin uso por la aplicación). Cambios justificados en el encabezado del script.

## 5. Configuración
```
cd FarmaControl
npm install
copy .env.example .env      # Linux/macOS: cp .env.example .env
```
Edite `.env`: `DB_DRIVER=mssql`, `DB_AUTH` (`windows` o `sql`), `DB_SERVER` (p. ej. `DESKTOP-0L15125` o `localhost`), `DB_NAME=FarmaControlBD`,
`DB_USER`/`DB_PASSWORD` solo si `DB_AUTH=sql`, y `JWT_SECRET` (genere uno con
`node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`).
**Las credenciales viven solo en `.env` (raíz del proyecto)** (excluido del control de versiones y de la entrega); el navegador nunca las recibe.
**No hay respaldo silencioso:** si SQL Server no responde, `npm start` termina con un error claro y no cambia a memoria.

## 6. Ejecución
```
npm start                   # http://localhost:3000  (sirve API y frontend)
```
En Windows: `configurar-farmacontrol.bat` (una vez), `iniciar-farmacontrol.bat` y `detener-farmacontrol.bat`; sin permisos de administrador, vea [`INSTALACION_LOCAL.md`](INSTALACION_LOCAL.md).
Abra `http://localhost:3000`. Frontend por separado (opcional): `node views/serve.js` (puerto 5173), definir
`CORS_ORIGIN=http://localhost:5173` en `.env` y definir `window.FARMACONTROL_API` en `views/js/config.js`.
Vista previa **sin SQL Server** (solo demostración, datos volátiles, opt-in explícito): `npm run start:memory`.
Comprobación: `http://localhost:3000/api/health` debe mostrar `"driver":"mssql"`.

## 7. Usuarios de demostración (solo entorno de prueba)
| Perfil | Correo | Contraseña |
|---|---|---|
| Administrador | admin@farmacontrol.local | Admin#2026Fc |
| Cajero | cajero@farmacontrol.local | Cajero#2026Fc |
| Almacenero | almacen@farmacontrol.local | Almacen#2026Fc |
| Químico farmacéutico | quimico@farmacontrol.local | Quimico#2026Fc |

En la base solo se guardan hashes scrypt. **Cambie estas contraseñas antes de cualquier uso fuera del aula.**

## 8. Pruebas
```
npm run test:sqlserver      # 96 pruebas contra la base de .env (78 de API + 18 de integración SQL-01…SQL-18), en serie
npm run test:sqlserver:local  # las mismas 96 en una base aparte (FarmaControlBD_Pruebas); no agrega datos de prueba a FarmaControlBD
npm test                    # 78 pruebas con el controlador en memoria (18 de integración omitidas)
```
Se ejecutan en serie (`--test-concurrency=1`) porque comparten la base. `test:sqlserver` crea datos con códigos únicos y es repetible,
pero **modifica la base configurada**; úselo solo en desarrollo. Resultado real (9-nov-2026, SQL Server 2022 Evaluation, Node v24.22.0):
62 aprobadas, 0 fallidas, 0 omitidas en la versión 2.0 (`docs/evidencias/pruebas_automatizadas_sqlserver.txt`). En GitHub Actions (contenedor SQL Server 2022): versión 2.2, 85/85; versión 2.3, **92/92** (`docs/evidencias/pruebas_sqlserver_ci_v22.txt` y `_v23.txt`).

## 9. Reglas de negocio garantizadas
Venta ≤ stock disponible; no se venden lotes vencidos; compras suman y ventas restan; anulación repone el stock una sola vez
(motivo obligatorio, solo Administrador); movimientos sin duplicar (índices únicos filtrados) y con origen, lote y responsable;
receta vigente, válida y del mismo cliente para medicamentos con receta (y, si la receta tiene detalle, solo los medicamentos prescritos y hasta el saldo pendiente; regla aplicada por la API, no por el procedimiento almacenado); alertas calculadas del estado real; compras, ventas y
anulaciones transaccionales (procedimientos con `XACT_ABORT`, `UPDLOCK/HOLDLOCK`).
Las constancias son comprobantes **simulados**, sin integración tributaria.

## 10. Solución de errores frecuentes
| Síntoma | Causa probable y solución |
|---|---|
| `JWT_SECRET debe definirse…` | Falta o es corto el secreto en `.env` (mínimo 32 caracteres). |
| `No se pudo conectar a SQL Server…` | Instancia detenida, `DB_SERVER` incorrecto o base inexistente (ejecute `npm run db:setup`). El sistema no cambia de almacenamiento. |
| `Login failed for user` | Con `DB_AUTH=sql`: credenciales erróneas o modo mixto deshabilitado. Con `windows`: su usuario no tiene acceso a la instancia. |
| `ECONNREFUSED` (solo `DB_AUTH=sql`) | TCP/IP deshabilitado: actívelo en el Administrador de configuración de SQL Server y reinicie el servicio, o use `DB_AUTH=windows`. |
| `msnodesqlv8` / `Data source name not found` | Instale *ODBC Driver 18 for SQL Server* y ejecute `npm install` (módulo opcional); o defina `DB_ODBC_DRIVER`. |
| `self-signed certificate` | Use `DB_TRUST_SERVER_CERT=true` (desarrollo). |
| `Cannot open database "FarmaControlBD"` | No se ejecutó `npm run db:setup`, o la cuenta no tiene acceso. |
| Error 429 al iniciar sesión | Límite de intentos fallidos; espere unos minutos. |
| Pantalla en blanco | Abra `http://localhost:3000` (no el HTML directamente); revise la consola del navegador. |
