@echo off
setlocal EnableExtensions
title Heliocentric Orrery - Desktop Launcher

pushd "%~dp0.."
if not exist "desktop\app\index.html" (
  echo Building web app bundle first...
  call npm install --legacy-peer-deps --no-audit --no-fund
  if errorlevel 1 goto :fail_root
  call npm run build
  if errorlevel 1 goto :fail_root
  if exist "desktop\app" rmdir /s /q "desktop\app"
  xcopy /e /i /y "dist" "desktop\app" >nul
  if errorlevel 1 goto :fail_root
)
popd

pushd "%~dp0"
if not exist "node_modules\electron" (
  echo Installing Electron...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :fail_desktop
)
call npm start
if errorlevel 1 goto :fail_desktop
popd
exit /b 0

:fail_root
popd
goto :fail

:fail_desktop
popd

:fail
echo.
echo [ERROR] Could not launch desktop app. See message above.
pause
exit /b 1
