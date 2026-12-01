@echo off
rem =====================================================================
rem  FarmaControl - detener el servidor local (Windows)
rem  Uso: doble clic, o desde la carpeta del proyecto: detener-farmacontrol.bat
rem       Opcion /nopausa: no espera una tecla al terminar.
rem  Solo detiene el proceso node.exe que responde como FarmaControl en el
rem  puerto de .env (3000 por defecto). No toca SQL Server ni otros programas
rem  que usen el mismo puerto. No necesita permisos de administrador.
rem  La logica esta en scripts\detener-local.js.
rem =====================================================================
setlocal EnableExtensions
cd /d "%~dp0"
title FarmaControl - detener
set "RC=1"
where node >nul 2>&1
if not errorlevel 1 goto :node_ok
if exist "%~dp0tools\node\node.exe" set "PATH=%~dp0tools\node;%PATH%"
if exist "%USERPROFILE%\node\node.exe" set "PATH=%USERPROFILE%\node;%PATH%"
where node >nul 2>&1
if not errorlevel 1 goto :node_ok
echo  [ERROR] No se encontro Node.js (instalado ni portable).
goto :fin
:node_ok
node scripts\detener-local.js
set "RC=%errorlevel%"
:fin
echo.
if /i not "%~1"=="/nopausa" pause
endlocal & exit /b %RC%
