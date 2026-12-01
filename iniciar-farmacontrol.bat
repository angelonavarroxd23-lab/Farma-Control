@echo off
rem =====================================================================
rem  FarmaControl - iniciar el sistema en esta computadora (Windows)
rem  Uso: doble clic, o desde la carpeta del proyecto: iniciar-farmacontrol.bat
rem       Opcion /nopausa: no espera una tecla al terminar (uso desde otra consola).
rem  Requisitos: Node.js 20+ (instalado o portable en tools\node o %USERPROFILE%\node),
rem  SQL Server accesible y archivo .env (lo crea configurar-farmacontrol.bat).
rem  No necesita permisos de administrador. No lee ni muestra credenciales.
rem =====================================================================
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title FarmaControl - inicio
set "PAUSA=1"
if /i "%~1"=="/nopausa" set "PAUSA="

echo.
echo  FarmaControl - inicio local
echo  ----------------------------

rem --- 1. Node.js (instalado o portable, sin administrador) ---------------
where node >nul 2>&1
if not errorlevel 1 goto :node_ok
if exist "%~dp0tools\node\node.exe" set "PATH=%~dp0tools\node;%PATH%"
if exist "%USERPROFILE%\node\node.exe" set "PATH=%USERPROFILE%\node;%PATH%"
where node >nul 2>&1
if errorlevel 1 goto :sin_node
:node_ok
for /f "delims=" %%V in ('node -v') do echo  Node.js %%V

rem --- 2. Archivo .env y dependencias ---------------------------------------
if not exist ".env" goto :sin_env
if exist "node_modules\mssql\package.json" goto :deps_ok
echo  Instalando dependencias: npm install
call npm install --no-audit --no-fund
if errorlevel 1 goto :error_npm
:deps_ok

rem --- 3. Lee PORT, DB_DRIVER y DB_SERVER del .env (solo esos valores) ----
set "PUERTO=3000"
set "DRIVER=mssql"
set "SERVIDOR=localhost"
for /f "usebackq eol=# tokens=1,* delims==" %%A in (".env") do (
  if /i "%%A"=="PORT" if not "%%B"=="" set "PUERTO=%%B"
  if /i "%%A"=="DB_DRIVER" if not "%%B"=="" set "DRIVER=%%B"
  if /i "%%A"=="DB_SERVER" if not "%%B"=="" set "SERVIDOR=%%B"
)
set "URL=http://localhost:%PUERTO%"

rem --- 4. Ya esta en ejecucion? ---------------------------------------------
node scripts\salud-local.js %PUERTO% 0 >nul 2>&1
if errorlevel 2 goto :puerto_ocupado
if not errorlevel 1 goto :ya_iniciado

rem --- 5. Servicio de SQL Server (solo si es una instancia de esta computadora)
if /i not "%DRIVER%"=="mssql" goto :sql_ok
set "HOST=%SERVIDOR%"
set "INSTANCIA="
for /f "tokens=1,2 delims=\" %%I in ("%SERVIDOR%") do (
  set "HOST=%%I"
  set "INSTANCIA=%%J"
)
for /f "tokens=1 delims=," %%I in ("!HOST!") do set "HOST=%%I"
if defined INSTANCIA for /f "tokens=1 delims=," %%I in ("!INSTANCIA!") do set "INSTANCIA=%%I"
if /i "!HOST!"=="(localdb)" goto :sql_localdb
set "LOCAL="
for %%H in (localhost . "(local)" 127.0.0.1 %COMPUTERNAME%) do if /i "!HOST!"=="%%~H" set "LOCAL=1"
if not defined LOCAL goto :sql_remoto
set "SERVICIO=MSSQLSERVER"
if defined INSTANCIA set "SERVICIO=MSSQL$!INSTANCIA!"
powershell -NoProfile -NonInteractive -Command "$s = Get-Service -Name '!SERVICIO!' -ErrorAction SilentlyContinue; if (-not $s) { exit 3 }; if ($s.Status -ne 'Running') { exit 2 }; exit 0" 2>nul
set "EST=!errorlevel!"
if "!EST!"=="0" echo  SQL Server: servicio !SERVICIO! en ejecucion.
if "!EST!"=="2" goto :sql_detenido
if "!EST!"=="3" echo  Aviso: no se encontro el servicio !SERVICIO!; si SQL Server corre de otra forma, se continua.
if not "!EST!"=="0" if not "!EST!"=="2" if not "!EST!"=="3" echo  Aviso: no se pudo revisar el servicio !SERVICIO!; se continua.
goto :sql_ok
:sql_localdb
echo  SQL Server Express LocalDB: se inicia solo al conectarse.
goto :sql_ok
:sql_remoto
echo  SQL Server: !SERVIDOR! no es una instancia de esta computadora; no se revisa el servicio.
:sql_ok

rem --- 6. Inicia el servidor en segundo plano (ventana minimizada) -------
if not exist "logs\" mkdir "logs"
if exist "logs\servidor.log" move /y "logs\servidor.log" "logs\servidor.anterior.log" >nul
start "FarmaControl - servidor (no cerrar)" /min cmd /c "node server.js > logs\servidor.log 2>&1"
echo  Iniciando el servidor en %URL% ...
node scripts\salud-local.js %PUERTO% 40 --registro logs\servidor.log
if errorlevel 1 goto :no_arranco

echo.
echo  FarmaControl esta en ejecucion: %URL%
echo  Registro del servidor: %CD%\logs\servidor.log
echo  Para detenerlo ejecute detener-farmacontrol.bat
if defined PAUSA start "" "%URL%"
goto :fin_ok

rem --- Mensajes y salidas ------------------------------------------------
:ya_iniciado
echo  FarmaControl ya estaba en ejecucion en %URL%
if defined PAUSA start "" "%URL%"
goto :fin_ok

:no_arranco
echo.
echo  [ERROR] El servidor no respondio. Registro del servidor:
echo  ---------------------------------------------------------
node -e "process.stdout.write(require('fs').readFileSync('logs/servidor.log','utf8'))"
echo  ---------------------------------------------------------
echo  Revise los datos de conexion de .env y que SQL Server este disponible.
echo  Para probar solo la conexion: npm run db:check  (vea INSTALACION_LOCAL.md, problemas frecuentes)
goto :fin_error

:puerto_ocupado
echo  [ERROR] El puerto %PUERTO% esta ocupado por otro programa que no es FarmaControl.
echo          Cambie PORT en .env (por ejemplo, PORT=3100) y vuelva a intentarlo.
goto :fin_error

:sin_node
echo  [ERROR] No se encontro Node.js. Sin permisos de administrador puede usar la version
echo          portable (ZIP) descomprimida en %USERPROFILE%\node. Vea INSTALACION_LOCAL.md, paso 1.
goto :fin_error

:sin_env
echo  [ERROR] Falta el archivo .env en %CD%
echo          Ejecute primero configurar-farmacontrol.bat (vea INSTALACION_LOCAL.md).
goto :fin_error

:error_npm
echo  [ERROR] npm install no termino correctamente. Revise la conexion a Internet o el proxy.
goto :fin_error

:sql_detenido
echo  [ERROR] El servicio de SQL Server !SERVICIO! esta detenido.
echo          Inicielo desde Servicios (services.msc). Si su cuenta no tiene permiso,
echo          pida al encargado del laboratorio que lo inicie o use otra instancia.
goto :fin_error

:fin_ok
echo.
if defined PAUSA timeout /t 10
endlocal
exit /b 0

:fin_error
echo.
if defined PAUSA pause
endlocal
exit /b 1
