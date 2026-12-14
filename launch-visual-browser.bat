@echo off
setlocal
cd /d "%~dp0"

echo Starting EffectCraft Studio Visual Browser...

netstat -ano -p tcp | findstr /C:"127.0.0.1:9877 " | findstr "LISTENING" >nul
if errorlevel 1 (
  echo Launching EffectCraft with --control 9877...
  start "" "C:\Program Files\EffectCraft\effectcraft.exe" --control 9877
  for /L %%i in (1,1,15) do (
    timeout /t 1 /nobreak >nul
    netstat -ano -p tcp | findstr /C:"127.0.0.1:9877 " | findstr "LISTENING" >nul && goto :CONTROL_READY
  )
)
:CONTROL_READY

netstat -ano -p tcp | findstr /C:"127.0.0.1:47321 " | findstr "LISTENING" >nul
if errorlevel 1 (
  echo Starting Visual Browser server on 127.0.0.1:47321...
  start "EffectCraft Visual Browser Server" /min node preview-browser\server.mjs
  for /L %%i in (1,1,5) do (
    timeout /t 1 /nobreak >nul
    netstat -ano -p tcp | findstr /C:"127.0.0.1:47321 " | findstr "LISTENING" >nul && goto :HTTP_READY
  )
)
:HTTP_READY

start "" "http://127.0.0.1:47321"
