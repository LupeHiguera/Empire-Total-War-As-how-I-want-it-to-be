@echo off
setlocal
cd /d "%~dp0"
title Empire - DarthMod borderless
if exist "local\display\active.json" goto recover
echo Keep this window open until Empire closes.
node display\play.cjs play
if errorlevel 1 pause
exit /b
:recover
echo A previous run is still active or was interrupted.
echo Close Empire first and wait for any open launcher to finish.
choice /c YN /m "Recover the display settings and temporary DarthMod list"
if errorlevel 2 exit /b
node display\play.cjs restore
pause
