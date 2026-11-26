@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.12 or newer, then run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm.cmd ci --no-fund
  if errorlevel 1 goto failed
)
call npm.cmd run setup
if errorlevel 1 goto failed
call npm.cmd run build
if errorlevel 1 goto failed
echo.
echo Make sure MongoDB is running.
echo Open Google Chrome to http://127.0.0.1:4000 once the server says it is ready.
echo Press Ctrl+C in this window to stop Chapterhouse.
echo.
call npm.cmd start
if errorlevel 1 goto failed
exit /b 0
:failed
echo.
echo Startup failed. See the error above and README.md for troubleshooting.
pause
exit /b 1
