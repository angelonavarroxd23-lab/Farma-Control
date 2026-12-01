# Instalación local de FarmaControl en Windows (sin permisos de administrador)

Esta guía instala y ejecuta FarmaControl en una computadora con Windows 10/11 **sin pedir permisos de administrador**
(por ejemplo, una computadora de laboratorio). La arquitectura no cambia: SPA → API Node.js → **SQL Server**.
El sistema **no** reemplaza SQL Server por otra base: si SQL Server no está disponible, el servidor no arranca.

| Componente | ¿Necesita administrador? | Cómo obtenerlo sin administrador |
|---|---|---|
| Node.js 20 o superior | No, con la versión portable (.zip) | Paso 1 |
| Proyecto FarmaControl | No | Paso 2 (descarga ZIP desde GitHub o `git clone`) |
| Dependencias (`mssql`, `msnodesqlv8` opcional) | No | Las instala `configurar-farmacontrol.bat` (`npm install`) |
| SQL Server | **Instalarlo sí**; **usarlo no** | Paso 3: instancia ya instalada, LocalDB o un servidor de la red |
| Navegador | No | Chrome, Edge o Firefox |

## Paso 1. Node.js portable

1. Abra <https://nodejs.org/dist/latest-v22.x/> y descargue el archivo `node-v22.…-win-x64.zip`.
2. Descomprímalo y cambie el nombre de la carpeta para que quede así: `%USERPROFILE%\node\node.exe`
   (por ejemplo, `C:\Users\<su usuario>\node\node.exe`). También vale `tools\node\node.exe` dentro de la carpeta del proyecto.
3. No hace falta tocar el PATH: los scripts `.bat` buscan Node en esas dos ubicaciones.
   Si quiere usar `node` y `npm` en cualquier consola, agregue esa carpeta en *Editar las variables de entorno de esta cuenta*
   (variables de **usuario**, no requiere administrador).

Comprobación (Símbolo del sistema): `"%USERPROFILE%\node\node.exe" -v` debe mostrar `v22.…` (o 20 o superior).

## Paso 2. Obtener el proyecto

- **Sin Git:** en GitHub, rama `feature/farmacontrol-2.3` → **Code → Download ZIP**; descomprima en una carpeta sin
  caracteres especiales, por ejemplo `C:\Users\<su usuario>\Documents\Farma-Control`.
- **Con Git** (si está instalado o en su versión portable):
  `git clone -b feature/farmacontrol-2.3 https://github.com/angelonavarroxd23-lab/Farma-Control.git`

## Paso 3. SQL Server (elija una opción)

| Opción | Cuándo usarla | Valor de `DB_SERVER` | Autenticación |
|---|---|---|---|
| **A. Instancia ya instalada** en la computadora (SQL Server Express/Developer) | Laboratorios con SQL Server | `localhost` o `localhost\SQLEXPRESS` | Windows (`W`) |
| **B. SQL Server Express LocalDB** (viene con Visual Studio) | Si `SqlLocalDB info` responde | `(localdb)\MSSQLLocalDB` | Windows (`W`) |
| **C. Servidor de otra computadora** de la red (grupo, curso) | Si hay un servidor con TCP/IP abierto | nombre o IP del servidor | Usuario SQL (`S`) |

Cómo comprobarlo sin administrador (PowerShell o Símbolo del sistema):
- Instancias instaladas: `powershell -Command "Get-Service MSSQL*"` → `MSSQLSERVER` = `localhost`; `MSSQL$SQLEXPRESS` = `localhost\SQLEXPRESS`.
- LocalDB: `SqlLocalDB info` (si responde `MSSQLLocalDB`, puede usar la opción B; LocalDB se inicia sola al conectarse).

Requisitos de cada opción:
- **A y B (autenticación de Windows):** un controlador ODBC de SQL Server (18, 17, Native Client 11 o el clásico «SQL Server»).
  `crear-env.js` detecta el instalado y lo escribe en `DB_ODBC_DRIVER`. Para **crear** la base, su cuenta necesita permiso
  `CREATE DATABASE` (en LocalDB siempre lo tiene: la instancia es suya). Si no lo tiene, pida al encargado una base vacía
  llamada `FarmaControlBD` con su usuario como propietario (`db_owner`).
- **C (usuario SQL):** TCP/IP habilitado en el servidor, modo de autenticación mixto y un usuario con permiso sobre la base.
  Puede usar la cuenta de mínimo privilegio de `database/FarmaControl_UsuarioAplicacion.sql`. La contraseña se escribe solo en `.env`.

> Azure SQL Database **no** es compatible sin adaptar el script (no admite `USE` ni crear la base desde el script).

## Paso 4. Configuración (una sola vez)

Haga doble clic en **`configurar-farmacontrol.bat`**. El script:
1. busca Node.js (instalado o portable);
2. ejecuta `npm install` (si `msnodesqlv8` no se instala, el sistema funciona con usuario SQL);
3. si no existe `.env`, pregunta el servidor, el tipo de autenticación (W = Windows, S = usuario SQL) y el puerto web, y crea
   `.env` con `scripts/crear-env.js` (genera un `JWT_SECRET` aleatorio; **no pide ni guarda contraseñas**: con usuario SQL abre
   el Bloc de notas para que usted escriba `DB_USER` y `DB_PASSWORD`);
4. crea o actualiza la base con `database/FarmaControl_Database.sql` (**no borra datos**: si la base existe, solo agrega lo que
   falta) y la verifica con `npm run db:check`.

Equivalente manual (consola en la carpeta del proyecto):
```
node scripts\crear-env.js --auth windows --servidor "(localdb)\MSSQLLocalDB"
npm install
npm run db:setup
npm run db:check
```

## Paso 5. Iniciar y detener

- **`iniciar-farmacontrol.bat`**: revisa Node, `.env` y el servicio de SQL Server (si es una instancia local), inicia el servidor
  en una ventana minimizada, espera a que `/api/health` responda y abre el navegador. Si no arranca, muestra el motivo
  (por ejemplo, `Login failed…` o `Cannot open database…`) leído de `logs\servidor.log`.
- **`detener-farmacontrol.bat`**: detiene **solo** el proceso `node.exe` que responde como FarmaControl en el puerto de `.env`;
  no toca SQL Server ni otros programas que usen ese puerto (`node scripts\detener-local.js --simular` muestra qué detendría).
- Si el puerto 3000 está ocupado por otro programa, cambie `PORT` en `.env` (por ejemplo, `PORT=3100`).

Usuarios de demostración: ver `README.md`, sección 7 (cambie las contraseñas fuera del aula).

## Paso 6. Pruebas en Windows

```
npm test                        :: 96 pruebas; con el controlador en memoria se ejecutan 78 y se omiten 18 de SQL Server
npm run test:sqlserver:local    :: 96 pruebas contra SQL Server en una base APARTE (FarmaControlBD_Pruebas); no toca FarmaControlBD
npm run db:check                :: verificación estructural de la base de trabajo
```
`test:sqlserver:local` crea o actualiza `FarmaControlBD_Pruebas` (otro nombre con `DB_NAME_PRUEBAS`) y ejecuta allí las pruebas,
por lo que la base de trabajo no recibe datos de prueba. Necesita permiso para crear esa base.

## Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `No se encontró Node.js` | Paso 1: `%USERPROFILE%\node\node.exe` debe existir. |
| `npm install` falla | Red o proxy de la institución; reintente o configure `npm config set proxy …` (usuario, sin administrador). |
| `Login failed for user …` | Su cuenta de Windows no tiene acceso a esa instancia, o usuario/contraseña SQL incorrectos. Use LocalDB u otra opción. |
| `Cannot open database "FarmaControlBD"` | Ejecute `configurar-farmacontrol.bat` (o `npm run db:setup`). |
| `CREATE DATABASE permission denied` | Pida una base vacía al encargado o use LocalDB (paso 3). |
| `Encryption not supported on SQL Server` | Ocurre con LocalDB: ponga `DB_ENCRYPT=false` en `.env` (`crear-env.js` ya lo hace cuando el servidor es `(localdb)\…`). |
| `Data source name not found` / ODBC | No hay controlador ODBC: use usuario SQL (`DB_AUTH=sql`) o defina `DB_ODBC_DRIVER` con uno instalado. |
| `El servicio … esta detenido` | Inicie el servicio desde *Servicios*; si no tiene permiso, pídalo al encargado o use LocalDB. |
| `El puerto … esta ocupado` | Cambie `PORT` en `.env`. |
| PowerShell restringido | Los scripts siguen funcionando: si no pueden revisar el servicio, avisan y continúan; la detención usa `netstat`. |

## Qué se verificó y qué no
- **Verificado:** pruebas en memoria (Node 22, en la nube, con el proceso en UTC, America/Lima y Asia/Tokio), recorridos de
  interfaz con Chromium y CI de GitHub Actions (SQL Server 2022 en contenedor y un trabajo en `windows-latest` que ejecuta
  los `.bat`). Resultados y enlaces en `docs/REVISION_30NOV_REQUERIMIENTOS.md`.
- **En una computadora con Windows real** (30-nov-2026, SQL Server 2022 Evaluation, autenticación de Windows, Node 24):
  migración 2.0 → 2.3 sobre una copia restaurada, `npm run test:sqlserver:local` 92/92 antes de esta revisión, y una versión
  previa de los scripts de inicio y detención, incluido el caso con el puerto 3000 ocupado por otros programas. La versión
  actual de los scripts se comprueba en el trabajo `windows-latest` de la CI.
- **No verificado:** una computadora de la UPN concreta (permisos y software varían) ni un servidor SQL de la red (opción C).
