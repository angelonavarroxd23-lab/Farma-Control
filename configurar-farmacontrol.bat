@echo off
rem =====================================================================
rem  FarmaControl - configuracion inicial en Windows (sin permisos de administrador)
rem  Uso: doble clic, o desde la carpeta del proyecto: configurar-farmacontrol.bat
rem       Opcion /nopausa: sin preguntas ni pausas (el archivo .env debe existir).
rem  Pasos: 1) Node.js  2) npm install  3) archivo .env  4) base de datos
rem  El paso 4 ejecuta database\FarmaControl_Database.sql: crea la base si no
rem  existe y, si ya existe, solo agrega lo que falta (no borra datos).
rem  No pide ni guarda contrasenas: con usuario SQL se escriben en .env.
rem =====================================================================
setlocal EnableExtensions
cd /d "%~dp0"
title FarmaControl - configuracion
set "PAUSA=1"
if /i "%~1"=="/nopausa" set "PAUSA="

echo.
echo  FarmaControl - configuracion inicial
echo  ------------------------------------

rem --- 1. Node.js (instalado o portable) -------------------------------
where node >nul 2>&1
if not errorlevel 1 goto :node_ok
if exist "%~dp0tools\node\node.exe" set "PATH=%~dp0tools\node;%PATH%"
if exist "%USERPROFILE%\node\node.exe" set "PATH=%USERPROFILE%\node;%PATH%"
where node >nul 2>&1
if errorlevel 1 goto :sin_node
:node_ok
for /f "delims=" %%V in ('node -v') do echo  [1/4] Node.js %%V

rem --- 2. Dependencias ---------------------------------------------------
echo  [2/4] Instalando dependencias: npm install
call npm install --no-audit --no-fund
if errorlevel 1 goto :error_npm

rem --- 3. Archivo .env ---------------------------------------------------
if exist ".env" goto :env_existe
if not defined PAUSA goto :sin_env
echo  [3/4] Creacion del archivo .env - no se piden contrasenas
echo        Servidor de SQL Server. Ejemplos: localhost   localhost\SQLEXPRESS   (localdb)\MSSQLLocalDB
set "SRV=localhost"
set /p "SRV=       Servidor [localhost]: "
set "AUT=W"
set /p "AUT=       Autenticacion: W = Windows, sin contrasena / S = usuario SQL [W]: "
set "PW=3000"
set /p "PW=       Puerto web de FarmaControl [3000]: "
set "AUTH=windows"
if /i "%AUT%"=="S" set "AUTH=sql"
node scripts\crear-env.js --auth %AUTH% --servidor "%SRV%" --puerto-web %PW%
if errorlevel 1 goto :error
if /i not "%AUTH%"=="sql" goto :env_ok
echo        Escriba DB_USER y DB_PASSWORD en el Bloc de notas, guarde y cierrelo para continuar.
notepad ".env"
goto :env_ok
:env_existe
echo  [3/4] Ya existe .env: se conserva sin cambios.
:env_ok

rem --- 4. Base de datos --------------------------------------------------
echo  [4/4] Creando o actualizando la base de datos - no borra datos existentes
node scripts\db-setup.js
if errorlevel 1 goto :error_db
node scripts\db-check.js
if errorlevel 1 goto :error_db

echo.
echo  Configuracion terminada. Inicie el sistema con iniciar-farmacontrol.bat
goto :fin_ok

:sin_node
echo  [ERROR] No se encontro Node.js. Sin permisos de administrador descargue la version
echo          portable (ZIP) y descomprimala en %USERPROFILE%\node. Vea INSTALACION_LOCAL.md, paso 1.
goto :fin_error

:error_npm
echo  [ERROR] npm install no termino correctamente. Revise la conexion a Internet o el proxy.
goto :fin_error

:sin_env
echo  [ERROR] Falta .env. Creelo con: node scripts\crear-env.js --auth windows --servidor localhost
goto :fin_error

:error_db
echo.
echo  [ERROR] No se pudo preparar la base de datos. Revise en .env DB_SERVER, DB_AUTH y,
echo          con usuario SQL, DB_USER y DB_PASSWORD. Si el mensaje dice que no tiene permiso
echo          para crear bases, pida una base al encargado o use LocalDB. Vea INSTALACION_LOCAL.md.
goto :fin_error

:error
echo  [ERROR] La configuracion no termino.
goto :fin_error

:fin_ok
echo.
if defined PAUSA pause
endlocal
exit /b 0

:fin_error
echo.
if defined PAUSA pause
endlocal
exit /b 1
