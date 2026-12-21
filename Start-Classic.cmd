@echo off
rem Munder Difflin Classic launcher for Windows. Double-click to start the app.
rem
rem It runs the dev build (npm run dev) with its own settings folder, so it never
rem shares settings with an installed copy of Munder Difflin. MD_USER_DATA is
rem honoured only by a dev build, see src/main/index.ts.
rem
rem Only one app can run an office at a time: quit any other Munder Difflin
rem that has the same office open before starting this one.

setlocal
title Munder Difflin Classic
cd /d "%~dp0"

set "MD_USER_DATA=%APPDATA%\munder-difflin-classic"

where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Install Node.js 20 to 24 from https://nodejs.org and try again.
  pause
  exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo The app's packages are not installed in this folder yet.
  echo Run "npm install" here first, then start this launcher again.
  pause
  exit /b 1
)

echo Starting Munder Difflin Classic...
echo Settings: %MD_USER_DATA%
echo Keep this window open while you use the app. Closing it quits the app.
echo.

call npm run dev
if errorlevel 1 (
  echo.
  echo Munder Difflin Classic stopped with an error. The messages above say why.
  pause
)
