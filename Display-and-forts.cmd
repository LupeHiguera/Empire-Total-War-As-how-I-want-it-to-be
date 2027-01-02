@echo off
setlocal
cd /d "%~dp0"
echo Empire - display and settlement fortifications
echo.
echo 1   Dual screen, 3200 x 1800 window, edge scroll off
echo 2   Fullscreen, 3840 x 2160
echo 3   Windowed, 2560 x 1440
echo 4   Windowed, 1920 x 1080 for scaled desktops
echo 5   Omit DME_Forts_OFF in the prepared DarthMod list
echo 6   Restore previous display settings
echo 7   Restore previous prepared mod list
echo 8   Easy Alt+Tab, movable 1920 x 1080 window, keep graphics and controls
echo Q   Exit
choice /c 12345678Q /n /m "Select a profile or restore action "
set "picked=%errorlevel%"
if "%picked%"=="7" goto restoreforts
if "%picked%"=="6" goto restoredisplay
set "profile="
if "%picked%"=="1" set "profile=dual"
if "%picked%"=="2" set "profile=4k"
if "%picked%"=="3" set "profile=readable"
if "%picked%"=="4" set "profile=compact"
if "%picked%"=="5" set "profile=forts"
if "%picked%"=="8" set "profile=alt-tab"
if not defined profile exit /b
node profiles.cjs preview %profile%
if errorlevel 1 goto done
choice /c YN /m "Apply the previewed changes with a backup"
if errorlevel 2 exit /b
node profiles.cjs apply %profile%
goto done
:restoredisplay
node profiles.cjs restore dual
goto done
:restoreforts
node profiles.cjs restore forts
:done
pause
