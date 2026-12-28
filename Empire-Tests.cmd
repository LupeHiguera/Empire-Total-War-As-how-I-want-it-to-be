@echo off
setlocal
cd /d "%~dp0"
title Empire - Offline project checks
echo Running offline checks. No Empire launch.
node coordination\empire.cjs check
set result=%errorlevel%
node coordination\empire.cjs status
echo.
echo The latest detailed report is in local\coordination\report.md
pause
exit /b %result%
